'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const C = require('../src/js/constants.js');
const History = require('../src/js/history.js');
const Storage = require('../src/js/storage.js');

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

test('5-cell drag stroke groups into 1 undoStack entry and revisiting a cell preserves original before color (Q01)', () => {
  const st = History.createState();
  // Pre-paint cell 0 with blue, cell 2 with green
  History.beginStroke(st, 'brush', '#1F4D8F');
  History.applyStrokeCell(st, 0);
  History.commitStroke(st);

  History.beginStroke(st, 'brush', '#1E5647');
  History.applyStrokeCell(st, 2);
  History.commitStroke(st);

  assert.equal(st.undoStack.length, 2);

  // Now drag across 5 cells (0, 1, 2, 3, 4) and revisit cell 0 & cell 2
  History.beginStroke(st, 'brush', '#C83E2B');
  History.applyStrokeCell(st, 0);
  History.applyStrokeCell(st, 1);
  History.applyStrokeCell(st, 2);
  History.applyStrokeCell(st, 0); // revisit!
  History.applyStrokeCell(st, 3);
  History.applyStrokeCell(st, 2); // revisit!
  History.applyStrokeCell(st, 4);
  const committed = History.commitStroke(st);

  assert.ok(committed);
  assert.equal(st.undoStack.length, 3, '5-cell drag must push exactly 1 grouped stroke');
  assert.equal(committed.changes.length, 5, 'Revisiting cells must deduplicate via seen Map');

  const c0 = committed.changes.find((c) => c.index === 0);
  const c2 = committed.changes.find((c) => c.index === 2);
  assert.equal(c0.before, '#1F4D8F', 'Original blue before color preserved');
  assert.equal(c0.after, '#C83E2B');
  assert.equal(c2.before, '#1E5647', 'Original green before color preserved');
  assert.equal(c2.after, '#C83E2B');

  // Replaying Undo restores exact original colors on all 5 cells
  History.undo(st);
  assert.equal(st.cells[0], '#1F4D8F');
  assert.equal(st.cells[1], null);
  assert.equal(st.cells[2], '#1E5647');
  assert.equal(st.cells[3], null);
  assert.equal(st.cells[4], null);
});

test('branching Undo/Redo clears redoStack on new edit and keeps replayLog synchronized', () => {
  const st = History.createState();
  History.beginStroke(st, 'brush', '#FF7A63');
  History.applyStrokeCell(st, 10);
  History.applyStrokeCell(st, 11);
  History.commitStroke(st);

  History.beginStroke(st, 'brush', '#F0BE45');
  History.applyStrokeCell(st, 20);
  History.commitStroke(st);

  assert.equal(st.replayLog.length, 3);
  History.undo(st);
  assert.equal(st.undoStack.length, 1);
  assert.equal(st.redoStack.length, 1);
  assert.equal(st.replayLog.length, 2);

  // Redo restores stroke 2 and replayLog
  History.redo(st);
  assert.equal(st.undoStack.length, 2);
  assert.equal(st.redoStack.length, 0);
  assert.equal(st.cells[20], '#F0BE45');
  assert.equal(st.replayLog.length, 3);

  // Undo then paint a NEW pixel -> redo branch must clear!
  History.undo(st);
  assert.equal(st.redoStack.length, 1);
  History.beginStroke(st, 'brush', '#3E9C7B');
  History.applyStrokeCell(st, 30);
  History.commitStroke(st);
  assert.equal(st.redoStack.length, 0, 'New edit must clear redoStack');
  assert.equal(st.cells[20], null);
  assert.equal(st.cells[30], '#3E9C7B');
  assert.equal(st.replayLog.length, 3);
});

test('eraser, no-op strokes, and Clear Board integrate cleanly with Undo and replayLog', () => {
  const st = History.createState();
  // No-op erase on empty cell produces null commit
  History.beginStroke(st, 'eraser', null);
  History.applyStrokeCell(st, 5);
  assert.equal(History.commitStroke(st), null);
  assert.equal(st.undoStack.length, 0);

  // Paint then erase
  History.beginStroke(st, 'brush', '#1B1D1F');
  History.applyStrokeCell(st, 5);
  History.applyStrokeCell(st, 6);
  History.commitStroke(st);

  History.beginStroke(st, 'eraser', null);
  History.applyStrokeCell(st, 5);
  const erased = History.commitStroke(st);
  assert.equal(erased.tool, 'eraser');
  assert.equal(st.cells[5], null);
  assert.equal(st.cells[6], '#1B1D1F');
  assert.equal(st.replayLog.length, 3);

  // Clear Board resets cells + replayLog while remaining undoable!
  const cleared = History.applyClearBoard(st);
  assert.ok(cleared);
  assert.equal(History.countFilledCells(st.cells), 0);
  assert.equal(st.replayLog.length, 0);

  History.undo(st);
  assert.equal(History.countFilledCells(st.cells), 1);
  assert.equal(st.cells[6], '#1B1D1F');
  assert.equal(st.replayLog.length, 3);
});

test('iterative 4-connected BFS flood fill works cleanly with zero recursion', () => {
  const st = History.createState();
  // Build a 3x3 enclosed border around cell (1,1)=17
  const border = [0, 1, 2, 16, 18, 32, 33, 34];
  History.beginStroke(st, 'brush', '#1B1D1F');
  for (const idx of border) History.applyStrokeCell(st, idx);
  History.commitStroke(st);

  const fillInside = History.computeFloodFillChanges(st.cells, 17, '#F0BE45');
  assert.equal(fillInside.length, 1, 'Enclosed center should fill strictly 1 cell');
  assert.deepEqual(fillInside[0], { index: 17, before: null, after: '#F0BE45' });

  const sameColor = History.computeFloodFillChanges(st.cells, 0, '#1B1D1F');
  assert.equal(sameColor.length, 0);

  const fillOutside = History.computeFloodFillChanges(st.cells, 255, '#66B3FF');
  assert.equal(fillOutside.length, 256 - 8 - 1);
});

test('sample artwork and localStorage persistence handle round-trip, quota, security, and corruption', () => {
  const st = History.createState();
  History.loadSampleArtwork(st);
  assert.ok(History.countFilledCells(st.cells) > 40);
  assert.equal(st.undoStack.length, 3);

  const mem = new Map();
  const mockStore = {
    setItem(k, v) { mem.set(k, v); },
    getItem(k) { return mem.has(k) ? mem.get(k) : null; }
  };
  assert.equal(Storage.saveState(st, mockStore).ok, true);
  const loaded = Storage.loadState(mockStore);
  assert.equal(loaded.status, 'ok');
  assert.deepEqual(loaded.state.cells, st.cells);
  assert.equal(loaded.state.undoStack.length, 3);
  assert.equal(loaded.state.replayLog.length, st.replayLog.length);

  // Quota error
  const quotaStore = {
    setItem() { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; },
    getItem() { return null; }
  };
  const qRes = Storage.saveState(st, quotaStore);
  assert.equal(qRes.ok, false);
  assert.match(qRes.error, /quota/i);

  // Security error on load
  const secStore = {
    setItem() { throw new Error('blocked'); },
    getItem() { throw new Error('blocked'); }
  };
  assert.equal(Storage.loadState(secStore).status, 'unavailable');

  // Corrupt JSON & invalid schema
  const corruptStore = { getItem() { return '{not-json'; } };
  assert.equal(Storage.loadState(corruptStore).status, 'corrupt');
  assert.equal(Storage.validatePayload({ version: 1, cells: [], undoStack: [], redoStack: [] }).ok, false);
  assert.equal(Storage.validatePayload({
    version: 1,
    cells: new Array(256).fill('not-a-color'),
    undoStack: [],
    redoStack: []
  }).ok, false);

  // Replay log rebuild stops after last 'clear' stroke
  History.applyClearBoard(st);
  Storage.saveState(st, mockStore);
  const afterClear = Storage.loadState(mockStore);
  assert.equal(afterClear.status, 'ok');
  assert.equal(afterClear.state.replayLog.length, 0);
});

test('static hygiene: zero external deps/URLs, zero banned sinks, pure DOM grid (no canvas board), zero console.*', () => {
  const files = [
    'index.html',
    'styles.css',
    'js/constants.js',
    'js/history.js',
    'js/storage.js',
    'js/exporter.js',
    'js/app.js'
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(SRC_DIR, rel), 'utf8');
    const scrubbed = content.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '');
    assert.ok(!/https?:\/\//i.test(scrubbed), rel + ' has unexpected external URL');
    assert.ok(!/@import\b|@font-face\b/i.test(scrubbed), rel + ' has @import/@font-face');
    assert.ok(!/\b(React|Vue|Svelte|Konva|Fabric|PixiJS)\b/.test(scrubbed), rel + ' references banned library');
    assert.ok(!/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function)\b/.test(scrubbed), rel + ' has unsafe sink');
    assert.ok(!/\bjavascript:/i.test(scrubbed), rel + ' has javascript: URI');
    assert.ok(!/\bconsole\.(log|warn|error|info|debug)\s*\(/.test(scrubbed), rel + ' has console.*');
    assert.ok(!/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b/.test(scrubbed), rel + ' has network call');
  }

  const html = fs.readFileSync(path.join(SRC_DIR, 'index.html'), 'utf8');
  assert.ok(!/<canvas\b/i.test(html), 'Main editor must use pure DOM CSS Grid, not <canvas>');
  const css = fs.readFileSync(path.join(SRC_DIR, 'styles.css'), 'utf8');
  assert.ok(/grid-template-columns:\s*repeat\(16,\s*1fr\)/.test(css), 'CSS Grid must use repeat(16, 1fr)');
  assert.ok(/user-select:\s*none/.test(css), 'Grid must set user-select: none');

  // Event delegation check: never attach pointer listeners inside cell build loop
  const app = fs.readFileSync(path.join(SRC_DIR, 'js/app.js'), 'utf8');
  assert.ok(!/cell\.addEventListener/.test(app), 'Must delegate pointer listeners on parent grid, not cells');
});

test('Cutting-Mat Riso Atelier palette meets WCAG 2.1 AA contrast', () => {
  const desk = '#162925';
  const panel = '#1E3530';
  const sunken = '#101F1C';
  const borderUi = '#688A81';
  const ink = '#F4EFE3';
  const muted = '#B5C8C1';
  const coral = '#FF7A63';
  const ochre = '#F0BE45';

  const pairs = [
    ['ink on desk', ink, desk, 4.5],
    ['ink on panel', ink, panel, 4.5],
    ['ink on sunken', ink, sunken, 4.5],
    ['muted on desk', muted, desk, 4.5],
    ['muted on panel', muted, panel, 4.5],
    ['muted on sunken', muted, sunken, 4.5],
    ['sunken on coral btn', sunken, coral, 4.5],
    ['sunken on ochre active/stop', sunken, ochre, 4.5],
    ['ochre alert on sunken', ochre, sunken, 4.5],
    ['ochre coord on sunken', ochre, sunken, 4.5],
    ['border on desk', borderUi, desk, 3.0],
    ['border on panel', borderUi, panel, 3.0],
    ['border on sunken', borderUi, sunken, 3.0]
  ];
  for (const [label, fg, bg, min] of pairs) {
    const r = contrast(fg, bg);
    assert.ok(r >= min, label + ' contrast ' + r.toFixed(2) + ' < ' + min);
  }
});
