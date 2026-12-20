'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Engine = require('../src/js/engine.js');
const Storage = require('../src/js/storage.js');
const Sound = require('../src/js/sound.js');

const SRC_DIR = path.resolve(__dirname, '../src');

function srgbToLinear(ch) {
  const s = ch / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
function lum(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}
function contrast(a, b) {
  const la = lum(a);
  const lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

test('getIntervals and averageIntervals compute exact inter-key deltas and 3-rep mean', () => {
  assert.deepEqual(Engine.getIntervals([100, 250, 410, 610]), [150, 160, 200]);
  assert.deepEqual(Engine.getIntervals([100]), []);
  assert.deepEqual(Engine.getIntervals([]), []);
  const avg = Engine.averageIntervals([
    [100, 200, 300],
    [130, 190, 330],
    [130, 210, 270]
  ]);
  assert.deepEqual(avg, [120, 200, 300]);
});

test('Q02 exact score: 200ms saved vs 300ms typed = 50.0%, and tolerance slider moves pass threshold', () => {
  const atDefault = Engine.scoreIntervals([200], [300], 35, 'strict');
  assert.equal(atDefault.score, 50.0);
  assert.equal(atDefault.threshold, 65.0);
  assert.equal(atDefault.granted, false);

  const atExactBoundary = Engine.scoreIntervals([200], [300], 50, 'strict');
  assert.equal(atExactBoundary.score, 50.0);
  assert.equal(atExactBoundary.threshold, 50.0);
  assert.equal(atExactBoundary.granted, true);

  const relaxed = Engine.scoreIntervals([200], [300], 60, 'strict');
  assert.equal(relaxed.score, 50.0);
  assert.equal(relaxed.threshold, 40.0);
  assert.equal(relaxed.granted, true);
});

test('Normalized Rhythm Mode (#9 bonus) matches same relative cadence typed 2x slower', () => {
  const enrolled = [100, 200, 100];
  const halfSpeed = [200, 400, 200];

  const strict = Engine.scoreIntervals(enrolled, halfSpeed, 35, 'strict');
  assert.equal(strict.granted, false);
  assert.equal(strict.score, 0.0);

  const norm = Engine.scoreIntervals(enrolled, halfSpeed, 35, 'normalized');
  assert.equal(norm.granted, true);
  assert.equal(norm.score, 100.0);
});

test('Q01 keydown tracker: 5 letters, 2 Backspaces, held Shift repeat, capital letter stays synced', () => {
  const tr = Engine.createKeystrokeTracker();
  const base = 1000;
  ['h', 'e', 'l', 'x', 'y'].forEach((ch, idx) => {
    tr.recordKeydown({ key: ch, repeat: false }, idx, idx, base + idx * 100);
  });
  assert.equal(tr.getEntries().length, 5);

  // Two Backspaces
  tr.recordKeydown({ key: 'Backspace', repeat: false }, 5, 5, base + 600);
  tr.recordKeydown({ key: 'Backspace', repeat: false }, 4, 4, base + 700);
  assert.equal(tr.getEntries().length, 3);

  // Hold Shift (initial + auto-repeat) -> completely ignored!
  const sh1 = tr.recordKeydown({ key: 'Shift', repeat: false }, 3, 3, base + 800);
  const sh2 = tr.recordKeydown({ key: 'Shift', repeat: true }, 3, 3, base + 900);
  assert.equal(sh1.action, 'ignored-modifier');
  assert.equal(sh2.action, 'ignored-repeat');
  assert.equal(tr.getEntries().length, 3);

  // Type capital 'L' (plus an ignored held-down repeat of 'L')
  tr.recordKeydown({ key: 'L', repeat: false }, 3, 3, base + 950);
  tr.recordKeydown({ key: 'L', repeat: true }, 4, 4, base + 1000);
  assert.equal(tr.getEntries().length, 4);
  assert.equal(tr.getEntries().map((e) => e.char).join(''), 'helL');
  assert.equal(tr.getStats().ignoredRepeats, 2);
  assert.equal(tr.syncWithValue('helL').synced, true);
  assert.deepEqual(Engine.getIntervals(tr.getTimestamps()), [100, 100, 750]);

  // Selection range deletion & clear
  tr.recordKeydown({ key: 'Backspace', repeat: false }, 1, 3, base + 1100);
  assert.equal(tr.getEntries().map((e) => e.char).join(''), 'hL');
  assert.equal(tr.syncWithValue('').synced, true);
  assert.equal(tr.getEntries().length, 0);
});

test('localStorage persistence validates profile and last-5 attempt history cleanly', () => {
  const mem = new Map();
  const mockStore = {
    setItem(k, v) { mem.set(k, v); },
    getItem(k) { return mem.has(k) ? mem.get(k) : null; },
    removeItem(k) { mem.delete(k); }
  };

  const profile = {
    version: 1,
    passphrase: 'script wars 2026',
    expected: new Array(15).fill(120),
    enrolledAt: '2026-12-20T00:00:00.000Z'
  };
  assert.equal(Storage.saveProfile(profile, mockStore).ok, true);
  const loaded = Storage.loadProfile(mockStore);
  assert.equal(loaded.status, 'ok');
  assert.deepEqual(loaded.profile.expected, profile.expected);

  // Invalid length rejected
  assert.equal(Storage.validateProfile({ version: 1, passphrase: 'abcd', expected: [100] }), null);

  // History capped at 5
  const hist = [];
  for (let i = 0; i < 8; i += 1) {
    hist.push({ at: '12:00:0' + i, mode: 'strict', score: 80 + i, threshold: 65, textMatched: true, granted: true });
  }
  Storage.saveHistory(hist, mockStore);
  assert.equal(Storage.loadHistory(mockStore).length, 5);

  // Quota error fallback
  const quotaStore = {
    setItem() { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; },
    getItem() { return null; }
  };
  assert.equal(Storage.saveProfile(profile, quotaStore).ok, false);
});

test('static hygiene: zero external URLs/libs, semantic HTML5 tags, performance.now(), zero unsafe sinks', () => {
  const files = ['index.html', 'styles.css', 'js/engine.js', 'js/storage.js', 'js/sound.js', 'js/app.js'];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(SRC_DIR, rel), 'utf8');
    const scrubbed = content.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '');
    assert.ok(!/https?:\/\//i.test(scrubbed), rel + ' has external URL');
    assert.ok(!/@import\b|@font-face\b/i.test(scrubbed), rel + ' has @import/@font-face');
    assert.ok(!/\b(React|Vue|Svelte|TensorFlow|ml5|mathjs)\b/.test(scrubbed), rel + ' references banned lib');
    assert.ok(!/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function)\b/.test(scrubbed), rel + ' has unsafe sink');
    assert.ok(!/\bconsole\.(log|warn|error|info|debug)\s*\(/.test(scrubbed), rel + ' has console.*');
    assert.ok(!/\bDate\.now\s*\(/.test(scrubbed), rel + ' uses Date.now() instead of performance.now()');
  }
  const html = fs.readFileSync(path.join(SRC_DIR, 'index.html'), 'utf8');
  for (const tag of ['<main', '<section', '<form', '<output']) {
    assert.ok(html.includes(tag), 'index.html missing semantic tag ' + tag);
  }
  const app = fs.readFileSync(path.join(SRC_DIR, 'js/app.js'), 'utf8');
  assert.ok(app.includes('performance.now()'), 'app.js must capture performance.now()');
});

test('Warm Stationery Oat palette (blueberry match + caramel drift) meets WCAG 2.1 AA contrast', () => {
  const bg = '#F3EFE9';
  const card = '#FFFDF9';
  const well = '#F7F3EE';
  const border = '#867E75';
  const ink = '#2D2A26';
  const muted = '#5F5850';
  const ghost = '#665E55';
  const accent = '#3C3630';
  const match = '#2B5294';
  const matchBg = '#EBF2FC';
  const drift = '#8E4B14';
  const driftBg = '#FCF0E1';
  const alertCol = '#5F3D7A';
  const alertBg = '#F4EEF9';
  const exp = '#686056';
  const pairs = [
    ['ink on bg', ink, bg, 4.5],
    ['ink on card', ink, card, 4.5],
    ['ink on well', ink, well, 4.5],
    ['muted on bg', muted, bg, 4.5],
    ['muted on card', muted, card, 4.5],
    ['muted on well', muted, well, 4.5],
    ['ghost on well', ghost, well, 4.5],
    ['ghost on card', ghost, card, 4.5],
    ['card on accent btn', card, accent, 4.5],
    ['match on matchBg', match, matchBg, 4.5],
    ['match on card', match, card, 4.5],
    ['drift on driftBg', drift, driftBg, 4.5],
    ['drift on card', drift, card, 4.5],
    ['alert on alertBg', alertCol, alertBg, 4.5],
    ['exp on card', exp, card, 4.5],
    ['border on bg', border, bg, 3.0],
    ['border on card', border, card, 3.0],
    ['border on well', border, well, 3.0]
  ];
  for (const [label, fg, bgCol, min] of pairs) {
    const r = contrast(fg, bgCol);
    assert.ok(r >= min, label + ' contrast ' + r.toFixed(2) + ' < ' + min);
  }
});

test('Sound module toggles preference cleanly and safely no-ops without AudioContext', () => {
  const mem = new Map();
  const mockStore = {
    setItem(k, v) { mem.set(k, v); },
    getItem(k) { return mem.has(k) ? mem.get(k) : null; }
  };
  assert.equal(Sound.init(mockStore), true);
  assert.equal(Sound.isEnabled(), true);
  Sound.playKey('t');
  Sound.playKey(' ');
  Sound.playBackspace();
  Sound.playBlocked();
  Sound.playChime('unlock');
  assert.equal(Sound.toggle(mockStore), false);
  assert.equal(mem.get(Sound.SOUND_KEY), 'off');
  assert.equal(Sound.init(mockStore), false);
  assert.equal(Sound.setEnabled(true, mockStore), true);
  assert.equal(mem.get(Sound.SOUND_KEY), 'on');
});
