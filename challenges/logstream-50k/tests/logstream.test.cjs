'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

const LogGenerator = require(path.join(SRC, 'generator.js'));
const StoreMod = require(path.join(SRC, 'store.js'));
const VirtMod = require(path.join(SRC, 'virtualizer.js'));
const SparkMod = require(path.join(SRC, 'sparkline.js'));
const AppMod = require(path.join(SRC, 'app.js'));

// --- Minimal DOM Fake for VM / Unit Integration Tests ---
class FakeClassList {
  constructor(el) {
    this.el = el;
  }
  _set() {
    return new Set((this.el.className || '').split(/\s+/).filter(Boolean));
  }
  _write(set) {
    this.el.className = Array.from(set).join(' ');
  }
  add(...names) {
    const s = this._set();
    for (const n of names) s.add(n);
    this._write(s);
  }
  remove(...names) {
    const s = this._set();
    for (const n of names) s.delete(n);
    this._write(s);
  }
  contains(name) {
    return this._set().has(name);
  }
}

class FakeNode {
  constructor(nodeType, tagName) {
    this.nodeType = nodeType;
    this.tagName = tagName ? tagName.toUpperCase() : '';
    this.parentNode = null;
    this.childNodes = [];
    this.attributes = new Map();
    this.listeners = new Map();
    this.style = {};
    this.className = '';
    this.classList = new FakeClassList(this);
    this._text = '';
    this.hidden = false;
    this.disabled = false;
    this.value = '';
    this.scrollTop = 0;
    this.scrollLeft = 0;
    this.clientHeight = 600;
    this.clientWidth = 960;
    this.id = '';
    this.isContentEditable = false;
  }

  get textContent() {
    if (this.nodeType === 3) return this._text;
    return this.childNodes.map((c) => c.textContent).join('');
  }

  set textContent(val) {
    const str = String(val == null ? '' : val);
    if (this.nodeType === 3) {
      this._text = str;
      return;
    }
    this.childNodes = [];
    if (str.length > 0) {
      const txt = new FakeNode(3, '');
      txt._text = str;
      txt.parentNode = this;
      this.childNodes.push(txt);
    }
  }

  appendChild(child) {
    if (!child) return child;
    if (child.nodeType === 11) {
      const copy = child.childNodes.slice();
      child.childNodes = [];
      for (const c of copy) this.appendChild(c);
      return child;
    }
    if (child.parentNode) {
      const idx = child.parentNode.childNodes.indexOf(child);
      if (idx !== -1) child.parentNode.childNodes.splice(idx, 1);
    }
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  setAttribute(name, value) {
    const str = String(value);
    this.attributes.set(name, str);
    if (name === 'id') this.id = str;
    if (name === 'class') this.className = str;
    if (name === 'hidden') this.hidden = true;
    if (name === 'disabled') this.disabled = true;
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === 'hidden') this.hidden = false;
    if (name === 'disabled') this.disabled = false;
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }

  removeEventListener(type, fn) {
    const arr = this.listeners.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx !== -1) arr.splice(idx, 1);
  }

  dispatchEvent(evt) {
    const e = Object.assign({
      target: this,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() {}
    }, evt);
    const arr = (this.listeners.get(e.type) || []).slice();
    for (const fn of arr) fn(e);
    return e;
  }

  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }

  blur() {
    if (this.ownerDocument) this.ownerDocument.activeElement = null;
  }

  select() {}

  getContext() {
    return {
      setTransform() {},
      fillRect() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      setLineDash() {},
      fillText() {}
    };
  }

  getBoundingClientRect() {
    return { width: 320, height: 40, top: 0, left: 0 };
  }

  querySelectorAll(selector) {
    const results = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 1) {
          if (matchesSimpleSelector(child, selector)) results.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return results;
  }

  contains(target) {
    let cur = target;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }
}

function matchesSimpleSelector(el, sel) {
  if (sel.startsWith('.')) {
    return el.classList.contains(sel.slice(1));
  }
  return el.tagName.toLowerCase() === sel.toLowerCase();
}

function createFakeDocument() {
  const byId = new Map();
  const body = new FakeNode(1, 'body');
  const doc = {
    body,
    readyState: 'complete',
    activeElement: null,
    _listeners: new Map(),
    createElement(tag) {
      const n = new FakeNode(1, tag);
      n.ownerDocument = doc;
      return n;
    },
    createTextNode(text) {
      const n = new FakeNode(3, '');
      n._text = String(text);
      n.ownerDocument = doc;
      return n;
    },
    createDocumentFragment() {
      const n = new FakeNode(11, '#fragment');
      n.ownerDocument = doc;
      return n;
    },
    getElementById(id) {
      return byId.get(id) || null;
    },
    querySelectorAll(selector) {
      return body.querySelectorAll(selector);
    },
    addEventListener(type, fn) {
      if (!doc._listeners.has(type)) doc._listeners.set(type, []);
      doc._listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = doc._listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx !== -1) arr.splice(idx, 1);
    },
    dispatchEvent(evt) {
      const e = Object.assign({
        target: body,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; }
      }, evt);
      const arr = (doc._listeners.get(e.type) || []).slice();
      for (const fn of arr) fn(e);
      return e;
    },
    register(tag, id, parent) {
      const el = doc.createElement(tag);
      el.setAttribute('id', id);
      byId.set(id, el);
      (parent || body).appendChild(el);
      return el;
    }
  };

  // Build matching DOM elements from src/index.html contract.
  doc.register('span', 'stream-status');
  doc.register('button', 'btn-pause');
  doc.register('button', 'btn-clear');
  doc.register('span', 'stat-total');
  doc.register('span', 'stat-filtered');
  doc.register('span', 'stat-dom');
  doc.register('span', 'stat-matches');
  doc.register('span', 'stat-matches-sub');
  doc.register('canvas', 'sparkline-canvas');
  doc.register('span', 'sparkline-summary');
  doc.register('button', 'chip-all');
  doc.register('button', 'chip-debug');
  doc.register('button', 'chip-info');
  doc.register('button', 'chip-warn');
  doc.register('button', 'chip-error');
  doc.register('span', 'count-debug');
  doc.register('span', 'count-info');
  doc.register('span', 'count-warn');
  doc.register('span', 'count-error');
  doc.register('input', 'search-input');
  doc.register('button', 'btn-regex');
  const clearBtn = doc.register('button', 'btn-search-clear');
  clearBtn.hidden = true;
  doc.register('button', 'btn-match-prev');
  doc.register('button', 'btn-match-next');
  doc.register('span', 'match-readout');
  const errEl = doc.register('div', 'search-error');
  errEl.hidden = true;
  doc.register('div', 'log-col-header');
  const viewport = doc.register('div', 'log-viewport');
  viewport.clientHeight = 600;
  viewport.clientWidth = 960;
  const spacer = doc.register('div', 'log-spacer', viewport);
  const stage = doc.register('div', 'log-stage', spacer);
  doc.register('div', 'log-layer', stage);
  const empty = doc.register('div', 'empty-state');
  empty.hidden = true;
  const jumpBtn = doc.register('button', 'btn-jump-latest');
  jumpBtn.hidden = true;
  doc.register('span', 'jump-latest-label', jumpBtn);
  doc.register('span', 'inspector-text');
  doc.register('button', 'btn-copy-row');
  doc.register('span', 'ring-status');
  const zoomBadge = doc.register('span', 'zoom-cap-notice');
  zoomBadge.hidden = true;
  doc.register('div', 'sr-announce');

  return doc;
}

function createFakeWindow() {
  let rafSeq = 1;
  const rafQueue = new Map();
  const listeners = new Map();
  const win = {
    devicePixelRatio: 2,
    __xss: 0,
    navigator: { clipboard: { writeText: async () => {} } },
    requestAnimationFrame(cb) {
      const id = rafSeq++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue.delete(id);
    },
    flushRAF() {
      const entries = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of entries) cb();
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx !== -1) arr.splice(idx, 1);
    },
    dispatchEvent(evt) {
      const arr = (listeners.get(evt.type) || []).slice();
      for (const fn of arr) fn(evt);
    }
  };
  return win;
}

function loadAppInVm(doc, win) {
  const sandbox = Object.assign(win, {
    document: doc,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    Uint8Array,
    Uint32Array,
    Int32Array,
    Float64Array,
    RegExp,
    Array,
    Object,
    String,
    Number,
    parseInt,
    isNaN,
    performance
  });
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const file of ['generator.js', 'store.js', 'virtualizer.js', 'sparkline.js', 'app.js']) {
    const code = fs.readFileSync(path.join(SRC, file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  }
  return sandbox;
}

// --- WCAG Contrast Helpers ---
function hexToLuminance(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean;
  const vals = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * vals[0] + 0.7152 * vals[1] + 0.0722 * vals[2];
}

function contrastRatio(fgHex, bgHex) {
  const l1 = hexToLuminance(fgHex);
  const l2 = hexToLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseCssTokens(css) {
  const tokens = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m;
  while ((m = re.exec(css)) !== null) {
    tokens[m[1]] = m[2].trim();
  }
  return tokens;
}

function resolveColor(val, tokens) {
  if (!val) return null;
  const trimmed = val.trim();
  if (trimmed.startsWith('var(')) {
    const inner = trimmed.slice(4, -1).split(',')[0].trim();
    return tokens[inner] || null;
  }
  if (/^#[0-9a-f]{3,6}$/i.test(trimmed)) return trimmed;
  return null;
}

function parseCssRules(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const stripped = noComments.replace(/@media[^{]+\{([\s\S]*?\})\s*\}/g, '');
  const rules = [];
  const re = /([^{}]+)\{([^{}]+)\}/g;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    const selector = m[1].trim();
    if (selector === ':root') continue;
    const decls = {};
    for (const part of m[2].split(';')) {
      const idx = part.indexOf(':');
      if (idx === -1) continue;
      decls[part.slice(0, idx).trim().toLowerCase()] = part.slice(idx + 1).trim();
    }
    rules.push({ selector, decls });
  }
  return rules;
}

// =====================================================================
// AC-01: 50,000 initial load speed & correctness + 25/s live streaming
// =====================================================================
test('AC-01: loads 50,000 initial logs quickly and sustains 25/s streaming batches', () => {
  const store = new StoreMod.LogStore({ capacity: 200000 });
  let initialEntries = null;
  const batched = [];
  let fakeTime = 1700000000000;

  const gen = LogGenerator.create({
    initialCount: 50000,
    ratePerSec: 25,
    seed: 42,
    now: () => fakeTime,
    onInitial: (entries) => {
      initialEntries = entries;
      store.appendBatch(entries, { isInitial: true });
    },
    onBatch: (batch) => {
      batched.push(batch.length);
      store.appendBatch(batch);
    }
  });

  const t0 = performance.now();
  gen.start();
  const elapsedMs = performance.now() - t0;

  assert.equal(initialEntries.length, 50000);
  assert.equal(store.totalSeen, 50000);
  assert.equal(store.filteredLen, 50000);
  assert.ok(elapsedMs < 1500, `Expected 50k load < 1500ms, got ${elapsedMs.toFixed(1)}ms`);

  // Ensure all 4 severity levels exist and sum exactly to 50,000.
  const sum = store.levelCounts[0] + store.levelCounts[1] + store.levelCounts[2] + store.levelCounts[3];
  assert.equal(sum, 50000);
  assert.ok(store.levelCounts[0] > 0 && store.levelCounts[1] > 0 && store.levelCounts[2] > 0 && store.levelCounts[3] > 0);

  // Confirm benign XSS entries are present in stream.
  let foundImg = false;
  let foundScript = false;
  for (let i = 0; i < initialEntries.length; i++) {
    if (initialEntries[i].message.includes('<img src=x onerror=')) foundImg = true;
    if (initialEntries[i].message.includes('<script>window.__xss=1</script>')) foundScript = true;
  }
  assert.ok(foundImg && foundScript, 'Expected benign XSS payloads in generated stream');

  // Verify pause / emit / resume controls.
  gen.pause();
  assert.equal(gen.isPaused(), true);
  gen.resume();
  assert.equal(gen.isPaused(), false);
  const live = gen.emitNow(25);
  assert.equal(live.length, 25);
  assert.equal(store.totalSeen, 50025);
  assert.equal(batched[0], 25);
  gen.stop();
});

// =====================================================================
// AC-02: Hard <= 60 .log-row cap across ALL scrollTop % 28 & 25% zoom
// =====================================================================
test('AC-02: getVisibleRange enforces <= 60 rows across all scrollTop % 28 and vh <= 1652 (25% zoom)', () => {
  const rowH = VirtMod.ROW_HEIGHT;
  assert.equal(rowH, 28);
  assert.equal(VirtMod.POOL_CAP, 60);
  assert.equal(VirtMod.MAX_VIEWPORT_HEIGHT, 59 * 28);

  const heights = [28, 300, 600, 900, 1400, 1651, 1652];
  for (const vh of heights) {
    for (let mod = 0; mod < rowH; mod++) {
      const scrollTop = 28 * 400 + mod;
      const range = VirtMod.getVisibleRange(scrollTop, vh, rowH, 50000, 5);
      assert.ok(range.count <= 60, `vh=${vh} mod=${mod} exceeded cap: ${range.count}`);
      assert.ok(range.start <= range.firstVisible, 'start must cover firstVisible');
      assert.ok(range.end >= range.lastVisible, 'end must cover lastVisible');
    }
  }

  // Edge case: caller passes vh > 1652 (e.g. un-capped 2400px); pool cap still holds <= 60.
  const extreme = VirtMod.getVisibleRange(5000, 2400, rowH, 50000, 5);
  assert.ok(extreme.count <= 60, `extreme vh exceeded cap: ${extreme.count}`);

  // Edge case: empty list.
  const empty = VirtMod.getVisibleRange(0, 600, rowH, 0, 5);
  assert.deepEqual(empty, { start: 0, end: 0, count: 0, firstVisible: 0, lastVisible: 0 });

  // Edge case: small list (< 60 rows).
  const small = VirtMod.getVisibleRange(0, 600, rowH, 8, 5);
  assert.equal(small.start, 0);
  assert.equal(small.end, 8);
  assert.equal(small.count, 8);

  // CSS contract enforces max-height: calc(59 * var(--row-h)), min-width: 742px across header/spacer/row, and header right scrollbar gutter.
  const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
  assert.match(css, /\.log-viewport\s*\{[^}]*max-height\s*:\s*calc\(59\s*\*\s*var\(--row-h\)\)/);
  assert.doesNotMatch(css, /\.log-viewport\s*\{[^}]*scroll-behavior\s*:\s*smooth/);
  assert.match(css, /\.log-row\s*\{[^}]*contain\s*:\s*strict/);
  assert.match(css, /\.log-layer\s*\{[^}]*will-change\s*:\s*transform/);
  assert.match(css, /\.col-header\s*\{[^}]*border-right\s*:\s*10px\s+solid\s+var\(--bg-surface\)/);
  assert.match(css, /\.col-header-inner\s*\{[^}]*min-width\s*:\s*742px/);
  assert.match(css, /\.log-spacer\s*\{[^}]*min-width\s*:\s*742px/);
  assert.match(css, /\.log-row\s*\{[^}]*min-width\s*:\s*742px/);
  assert.match(css, /\.chip\.is-on:hover\s*\{/);
  assert.match(css, /\.btn-toggle\.is-on:hover\s*\{/);
  assert.match(css, /\.btn-mini:hover:not\(:disabled\)\s*\{/);

  // Ensure LogVirtualizer.prototype.destroy is defined exactly once and not overwritten on hot paths.
  const virtSrc = fs.readFileSync(path.join(SRC, 'virtualizer.js'), 'utf8');
  const destroyDefs = virtSrc.match(/LogVirtualizer\.prototype\.destroy\s*=/g) || [];
  assert.equal(destroyDefs.length, 1, `Expected 1 prototype.destroy definition, found ${destroyDefs.length}`);
  const origDestroy = VirtMod.LogVirtualizer.prototype.destroy;
  VirtMod.getVisibleRange(140, 600, rowH, 50000, 5);
  VirtMod.computeScrollMetrics(50000, 600, rowH, 15000000);
  assert.equal(VirtMod.LogVirtualizer.prototype.destroy, origDestroy, 'Hot helpers must not mutate prototype.destroy');
});

// =====================================================================
// AC-03: Scaled scrollHeight ratio-mapping (1M rows, rawH=28M, max=15M)
// =====================================================================
test('AC-03: scaled scrollHeight maps 1,000,000 rows without drift at start, middle, and end', () => {
  const total = 1000000;
  const vh = 700;
  const m = VirtMod.computeScrollMetrics(total, vh, 28, 15000000);
  assert.equal(m.rawHeight, 28000000);
  assert.equal(m.physHeight, 15000000);
  assert.equal(m.isScaled, true);
  assert.equal(m.maxVirt, 27999300);
  assert.equal(m.maxPhys, 14999300);

  // Start.
  assert.equal(VirtMod.physToVirtScrollTop(0, m), 0);
  assert.equal(VirtMod.virtToPhysScrollTop(0, m), 0);
  const startRange = VirtMod.getVisibleRange(0, vh, 28, total, 5);
  assert.equal(startRange.start, 0);

  // Middle round-trip.
  const midVirtTarget = 500000 * 28;
  const midPhys = VirtMod.virtToPhysScrollTop(midVirtTarget, m);
  const midVirtBack = VirtMod.physToVirtScrollTop(midPhys, m);
  assert.ok(Math.abs(midVirtBack - midVirtTarget) < 0.01, `Mid drift too high: ${midVirtBack - midVirtTarget}`);
  const midRange = VirtMod.getVisibleRange(midVirtBack, vh, 28, total, 5);
  assert.ok(midRange.firstVisible <= 500000 && midRange.lastVisible > 500000);

  // End exactness (zero bottom drift).
  const endVirt = VirtMod.physToVirtScrollTop(m.maxPhys, m);
  assert.equal(endVirt, m.maxVirt);
  assert.equal(m.rawHeight - endVirt, vh);
  const endRange = VirtMod.getVisibleRange(endVirt, vh, 28, total, 5);
  assert.equal(endRange.end, total);
  assert.ok(endRange.count <= 60);

  // Out-of-bounds clamping.
  assert.equal(VirtMod.physToVirtScrollTop(-50, m), 0);
  assert.equal(VirtMod.physToVirtScrollTop(m.maxPhys + 500, m), m.maxVirt);
});

// =====================================================================
// AC-04..AC-10: Ring eviction, compaction & binary-search Next/Prev Match
// =====================================================================
test('AC-05/AC-07/AC-10: ring-buffer eviction, lazy compaction, and O(log N) binary search under filters', () => {
  const cap = 500;
  const compactAt = 64;
  const store = new StoreMod.LogStore({ capacity: cap, compactThreshold: compactAt });
  const batch = [];
  for (let i = 0; i < 1200; i++) {
    const level = i % 10 === 0 ? 'ERROR' : (i % 5 === 0 ? 'WARN' : 'INFO');
    batch.push({
      seq: i + 1,
      ts: 1700000000000 + i * 100,
      level,
      service: i % 2 === 0 ? 'pay-worker' : 'order-api',
      message: i % 40 === 0 ? `needle-token id=${i}` : `normal row ${i}`
    });
  }

  store.setSearch('needle-token', false);
  // Filter to ERROR only while appending past capacity + multiple compactions.
  store.setLevelMask(StoreMod.LEVEL_BITS[StoreMod.LEVEL_ERROR]);
  store.appendBatch(batch.slice(0, 600));
  store.appendBatch(batch.slice(600));

  assert.equal(store.totalSeen, 1200);
  assert.equal(store.evicted, 700);
  assert.equal(store.getRetainedCount(), 500);
  assert.ok(store.filteredHead < compactAt, 'filteredHead should compact lazily');
  assert.ok(store.matchHead < compactAt, 'matchHead should compact lazily');

  // Every retained ERROR row has i in [700..1199] and i % 10 === 0 -> 50 rows.
  assert.equal(store.filteredLen, 50);
  assert.equal(store.levelCounts[StoreMod.LEVEL_ERROR], 50);

  // Every retained needle-token + ERROR row has i in [700..1199] and i % 40 === 0.
  const expectedMatchIds = [];
  for (let i = 700; i < 1200; i++) {
    if (i % 40 === 0) expectedMatchIds.push(i);
  }
  assert.equal(store.matchLen, expectedMatchIds.length);

  for (let step = 0; step < expectedMatchIds.length; step++) {
    const res = store.stepMatch(1);
    assert.equal(res.matchId, expectedMatchIds[step]);
    const row = store.getRowAtFilteredIndex(res.filteredIndex);
    assert.equal(row.internalId, res.matchId);
    assert.equal(row.levelName, 'ERROR');
  }

  // Wrap-around Prev.
  const prevRes = store.stepMatch(-1);
  assert.equal(prevRes.matchId, expectedMatchIds[expectedMatchIds.length - 2]);

  // Changing level filter keeps binary search accurate.
  store.setLevelMask(StoreMod.ALL_LEVELS_MASK);
  assert.equal(store.filteredLen, 500);
  const idx = store.getMatchFilteredIndex(0);
  assert.equal(store.getRowAtFilteredIndex(idx).internalId, expectedMatchIds[0]);

  // Check active match eviction snapping when matchCursor >= 0 and oldest match is evicted.
  store.setLevelMask(StoreMod.LEVEL_BITS[StoreMod.LEVEL_ERROR]);
  store.matchCursor = -1;
  store.activeMatchId = -1;
  store.stepMatch(1); // select matchCursor = 0 (oldest retained = 720)
  const oldestId = store.activeMatchId;
  assert.equal(oldestId, expectedMatchIds[0]);
  const extra = [];
  for (let i = 1200; i < 1260; i++) {
    extra.push({ seq: i + 1, ts: 1700000000000 + i * 100, level: 'ERROR', service: 'pay-worker', message: `needle-token id=${i}` });
  }
  store.appendBatch(extra);
  assert.ok(store.activeMatchId >= store.evicted, 'activeMatchId must advance past evicted ring region');
  assert.equal(store.activeMatchId, expectedMatchIds[1]);
  assert.equal(store.matchCursor, 0);

  // Check default capacity contract is 200,000 & compaction threshold 16,384.
  assert.equal(StoreMod.DEFAULT_CAPACITY, 200000);
  assert.equal(StoreMod.COMPACT_THRESHOLD, 16384);
});

// =====================================================================
// AC-09: Regex valid/invalid/ReDoS static rejection/length/line/50ms guard
// =====================================================================
test('AC-09: safe regex accepts valid patterns and blocks invalid, oversized, ReDoS, and slow scans', () => {
  // Valid patterns (including common real log queries).
  for (const ok of [
    'order-[0-9]{4}',
    'HTTP 5\\d\\d',
    '(timeout|refused)',
    'auth|jwt',
    '\\d+-\\d+-\\d+',
    'err.*pool',
    'status=5\\d{2}.*timeout=\\d+ms',
    '[a-z]+-[a-z]+-[a-z]+',
    '(?<=err )\\w+',
    'retries?=\\d+',
    'https?://',
    '\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}',
    'err.*pool.*timeout',
    '(\\x61|b)+$',
    'a+b+$'
  ]) {
    const c = StoreMod.compileSearch(ok, true);
    assert.equal(c.error, null, `Expected valid regex to pass: ${ok}`);
    assert.equal(c.active, true);
  }

  // Invalid syntax.
  const badSyntax = StoreMod.compileSearch('[unclosed(', true);
  assert.equal(badSyntax.active, false);
  assert.match(badSyntax.error, /Invalid regex/i);

  // Oversized > 120 chars.
  const tooLong = StoreMod.compileSearch('a'.repeat(121), true);
  assert.equal(tooLong.active, false);
  assert.match(tooLong.error, /120/);

  // ReDoS static checks (including named backrefs, decoded escapes, mixed classes, optional chains, adjacent repeats, and dot/class gaps).
  const redosPatterns = [
    '(a+)+$',
    '([a-z]+)*',
    '(a|aa)+',
    '(a?b|b)+$',
    '(?:a?b|b)+$',
    '(a{0,1}b|b)+$',
    '((a|aa))+$',
    '(?:(?:a|aa))+$',
    '((a?b|b))+$',
    '(a?b?)+$',
    '((a|b)?)+$',
    '(.?)+$',
    '(\\w?)+$',
    '([a-z]?)+$',
    '(a?b|bc)+$',
    '.*.*.*=',
    '[\\s\\S]*.*[\\s\\S]*',
    'a+a+a+$',
    '(a)\\1+',
    '(?<g>a)\\k<g>+',
    '\\k<foo>',
    'a{500}',
    '\\x61{500}',
    '\\u0061{500}',
    '(?<g>a?b|b)+$',
    '(\\x61|a)+$',
    '(\\u0061|a)+$',
    '(\\0|\\x00)+$',
    '(\\u{61}|a)+$',
    '(\\cA|\\x01)+$',
    '(\\u0041|a)+$',
    'a+[a-z]+a+[a-z]+a+$',
    '\\S+\\w+\\S+\\w+\\S+$',
    '\\D+\\w+\\D+\\w+\\D+$',
    'a+[^b]+a+[^b]+a+$',
    'a?'.repeat(25) + 'a{25}',
    'a{0,1}'.repeat(10) + 'a{10}',
    '(?:a)?'.repeat(25) + 'a{25}',
    'a+a{1}a+$',
    'a+b?a+$',
    'a+a{0,1}a+$',
    '.*.*z$',
    '\\w+\\w+$',
    '\\W+\\W+$',
    '\\D+\\D+$',
    '\\S+\\S+$',
    'a+a+$',
    '[a-z]+[a-z]+$',
    'a{2,256}a{2,256}$',
    '(.*a.*){1}(.*a.*){1}z$',
    '(a+)(a+)(a+)$',
    '(?:a+)(?:a+)(?:a+)$',
    '(a+){0,1}a+a+$',
    '(\\x61)+a+$',
    'a+(?:a|b)a+$',
    '([\\x61-\\x7a])+\\w+$',
    '(a){1,2}(a){1,2}(a){1,2}$',
    'a+.a+$',
    'a+(?:.|b)a+$',
    'a+\\wa+$',
    'a+((?:a|b))a+$',
    'a+(((?:a|b)))a+$',
    'a+[ab]{2}a+$',
    'a+(?:[ab]{2})a+$',
    'a+([\\x61\\x62])a+$',
    'a+((?:\\x61|\\x62))a+$',
    'a+(a((?:a|b)))a+$',
    'a+(?:a|b){2}a+$',
    'a+((?:a|b)?)a+$',
    'a+(?:a|b+)a+$',
    'a?b?a?b?a?b?a?b?a?b?a?b?a?b?a?b?a?b?a?b?a{20}$',
    'a?b?c?a?b?c?a?b?c?a?b?c?a?b?c?a?b?c?a?b?c?a?b?c?a{8}$',
    'a?x?y?a?x?y?a?x?y?a?x?y?a?x?y?a?x?y?a?x?y?a{7}$',
    '(a?)(b?)(a?)(b?)(a?)(b?)(a?)(b?)(a?)(b?)(a?)(b?)a{6}$',
    '.*a.*z$',
    '.*aa.*z$',
    '.*(ab).*z$',
    '.*ab?.*z$',
    '.*\\w.*z$',
    'a{257,}'
  ];
  for (const pat of redosPatterns) {
    const c = StoreMod.compileSearch(pat, true);
    assert.equal(c.active, false, `Expected ReDoS pattern rejected: ${pat}`);
    assert.ok(c.error, `Expected error message for: ${pat}`);
  }

  // Non-overlapping / escaped patterns must remain allowed.
  for (const safe of [
    '(a?b|c)+$',
    '(a\\?b|b)+$',
    '(timeout|refused)+$',
    'a+(?:ac|b)a+$',
    'a+((?:ac|b))a+$',
    'a+[^a]a+$',
    'a+\\Wa+$',
    'a+(?:a|b)x+a+$',
    'a+((?:a|b))c+a+$',
    'a?b?c?d?'
  ]) {
    const c = StoreMod.compileSearch(safe, true);
    assert.equal(c.active, true, `Expected safe pattern allowed: ${safe} (got ${c.error})`);
  }

  // Zero-length match consistency: matchSeqs/testLine require a non-empty highlightable match.
  const zeroLen = StoreMod.compileSearch('a*', true);
  assert.equal(zeroLen.error, null);
  assert.deepEqual(zeroLen.findRanges('bbb'), []);
  assert.equal(zeroLen.testLine('bbb'), false);
  assert.equal(zeroLen.testLine('bbba'), true);
  assert.deepEqual(zeroLen.findRanges('bbba'), [[3, 4]]);
  const zeroLook = StoreMod.compileSearch('(?=foo)', true);
  assert.equal(zeroLook.testLine('foo'), false);
  assert.deepEqual(zeroLook.findRanges('foo'), []);

  // appendBatch counts only non-null entries, handles trailing null on isInitial, and checks regex budget via scanned++.
  let batchTick = 0;
  const appendStore = new StoreMod.LogStore({
    regexTimeBudgetMs: 50,
    now: () => {
      batchTick += 60;
      return batchTick;
    }
  });
  const initRes = appendStore.appendBatch([
    { seq: 1, ts: 1700000000000, level: 'INFO', service: 'api', message: 'boot' },
    null,
    undefined
  ], { isInitial: true });
  assert.equal(initRes.added, 1);
  assert.equal(appendStore.totalSeen, 1);

  appendStore.setSearch('match', true);
  batchTick = 0;
  appendStore.setLevelMask(StoreMod.LEVEL_BITS[StoreMod.LEVEL_ERROR]);
  appendStore.appendBatch([
    { seq: 2, ts: 1700000001000, level: 'INFO', service: 'api', message: 'skip me' },
    { seq: 3, ts: 1700000001000, level: 'ERROR', service: 'api', message: 'match me' }
  ]);
  assert.match(appendStore.searchError || '', /50ms/);
  assert.equal(appendStore.matcher.active, false);

  // Per-line cap (2000 chars): text past char 2000 must not be matched.
  const capTest = StoreMod.compileSearch('TAIL_MARKER', false);
  assert.equal(capTest.testLine('x'.repeat(2100) + 'TAIL_MARKER'), false);
  assert.equal(capTest.testLine('x'.repeat(100) + 'TAIL_MARKER'), true);

  // 50ms wall-clock abort guard using deterministic clock jump.
  let tick = 0;
  const budgetStore = new StoreMod.LogStore({
    regexTimeBudgetMs: 50,
    now: () => {
      tick += 20;
      return tick;
    }
  });
  const rows = [];
  for (let i = 0; i < 100; i++) {
    rows.push({ seq: i + 1, ts: 1700000000000, level: 'INFO', service: 'api', message: `line ${i}` });
  }
  budgetStore.appendBatch(rows);
  const res = budgetStore.setSearch('line', true);
  assert.match(res.error, /50ms/);
  assert.equal(res.matchCount, 0);
  assert.equal(budgetStore.matcher.active, false);

  // compileSearch respects injected timeBudgetMs/now options in findRanges too.
  let rangeTick = 0;
  const ranged = StoreMod.compileSearch('a', true, {
    timeBudgetMs: 10,
    now: () => {
      rangeTick += 8;
      return rangeTick;
    }
  });
  const limitedRanges = ranged.findRanges('aaaaaaaaaa');
  assert.ok(limitedRanges.length < 10, `Expected findRanges time budget abort, got ${limitedRanges.length}`);

  // Sparkline 60-bin ring.
  let clk = 1700000060000;
  const sparkStore = new StoreMod.LogStore({ wallClock: () => clk });
  sparkStore.appendBatch([
    { seq: 1, ts: clk, level: 'ERROR', service: 'a', message: 'e1' },
    { seq: 2, ts: clk, level: 'ERROR', service: 'a', message: 'e2' },
    { seq: 3, ts: clk, level: 'WARN', service: 'a', message: 'w1' }
  ]);
  let snap = sparkStore.getSparklineSnapshot(clk);
  assert.equal(snap.errTotal, 2);
  assert.equal(snap.wrnTotal, 1);
  assert.equal(snap.err[59], 2);
  clk += 5000;
  snap = sparkStore.getSparklineSnapshot(clk);
  assert.equal(snap.err[54], 2);
  assert.equal(snap.err[59], 0);
  const mockCanvas = new FakeNode(1, 'canvas');
  let rectCalls = 0;
  let ariaWrites = 0;
  let drawCalls = 0;
  const origSetAttr = mockCanvas.setAttribute.bind(mockCanvas);
  mockCanvas.setAttribute = (k, v) => {
    if (k === 'aria-label') ariaWrites++;
    return origSetAttr(k, v);
  };
  let mockRectW = 320;
  mockCanvas.getBoundingClientRect = () => {
    rectCalls++;
    return { width: mockRectW, height: 40, top: 0, left: 0 };
  };
  mockCanvas.getContext = () => ({
    setTransform() {},
    fillRect() { drawCalls++; },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    setLineDash() {},
    fillText() {}
  });
  const sparkRenderer = SparkMod.create(mockCanvas);
  assert.equal(rectCalls, 1, 'Canvas dimensions should be measured once on create');
  sparkRenderer.render(snap);
  assert.match(mockCanvas.getAttribute('aria-label'), /2 errors, 1 warning\b/);
  assert.equal(rectCalls, 1, 'render() should reuse cached canvas dimensions');
  const drawsAfterFirst = drawCalls;
  const ariaAfterFirst = ariaWrites;
  sparkRenderer.render(snap);
  assert.equal(drawCalls, drawsAfterFirst, 'Unchanged snapshot must skip redundant canvas redraw');
  assert.equal(ariaWrites, ariaAfterFirst, 'Unchanged snapshot must skip redundant aria-label write');
  sparkRenderer.resize();
  assert.equal(rectCalls, 2, 'Explicit resize() should re-measure canvas');
  sparkRenderer.render(snap);
  assert.equal(drawCalls, drawsAfterFirst, 'Same-size resize with unchanged snapshot skips redraw');
  mockRectW = 400;
  sparkRenderer.resize();
  sparkRenderer.render(snap);
  assert.ok(drawCalls > drawsAfterFirst, 'Snapshot must redraw after canvas dimension change');
  sparkRenderer.destroy();

  // ResizeObserver redraws immediately while paused (never leaves canvas blank).
  let roCb = null;
  const prevWin = globalThis.window;
  globalThis.window = {
    devicePixelRatio: 1,
    ResizeObserver: class {
      constructor(cb) { roCb = cb; }
      observe() {}
      disconnect() { roCb = null; }
    }
  };
  try {
    const drawsBeforeRo = drawCalls;
    const roSpark = SparkMod.create(mockCanvas);
    roSpark.render(snap);
    const afterInitialRo = drawCalls;
    assert.ok(afterInitialRo > drawsBeforeRo);
    mockRectW = 512;
    roCb();
    assert.ok(drawCalls > afterInitialRo, 'ResizeObserver resize must immediately repaint last snapshot');
    roSpark.destroy();
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

// =====================================================================
// AC-04/AC-06/AC-08/AC-10: Full VM app.js DOM integration test
// =====================================================================
test('AC-04/06/08/10: app.js VM integration — pool cap, sticky scroll, row click, shortcuts, XSS, highlights', async () => {
  const doc = createFakeDocument();
  const win = createFakeWindow();
  const sandbox = loadAppInVm(doc, win);
  const app = win.__logstreamInstance;
  assert.ok(app, 'Expected window.__logstreamInstance created');

  try {
    // Wait: generator ran synchronously for initial 50k.
    assert.equal(app.store.totalSeen, 50000);
    assert.equal(doc.querySelectorAll('.log-row').length, 60);
    assert.equal(doc.getElementById('stat-total').textContent, '50,000');
    assert.equal(doc.getElementById('stat-filtered').textContent, '50,000');
    assert.match(doc.getElementById('stat-dom').textContent, /\/ 60$/);
    assert.equal(app.state.isSticky, true);
    assert.equal(win.__xss, 0);

    // Zero <img> or <script> elements created from XSS payloads in stream!
    assert.equal(doc.querySelectorAll('img').length, 0);
    assert.equal(doc.querySelectorAll('script').length, 0);
    assert.equal(doc.querySelectorAll('svg').length, 0);

    // Clicking a .log-row MUST NOT unstick auto-scroll.
    const rows = doc.querySelectorAll('.log-row');
    const visibleRow = rows.find((r) => r.style.display !== 'none');
    assert.ok(visibleRow, 'Expected at least one visible row');
    doc.getElementById('log-viewport').dispatchEvent({
      type: 'pointerdown',
      target: visibleRow,
      offsetX: 120
    });
    visibleRow.dispatchEvent({ type: 'click' });
    win.flushRAF();
    assert.equal(app.state.isSticky, true, 'Row click must NOT pause auto-scroll');
    assert.match(doc.getElementById('inspector-text').textContent, /^#/);

    // Scrollbar pointerdown (target === viewport && offsetX >= clientWidth) MUST unstick.
    const vp = doc.getElementById('log-viewport');
    vp.dispatchEvent({ type: 'pointerdown', target: vp, offsetX: vp.clientWidth + 2 });
    assert.equal(app.state.isSticky, false, 'Scrollbar drag must unstick auto-scroll');
    assert.equal(doc.getElementById('btn-jump-latest').hidden, false);

    // Incoming batch while unstuck increments (+N) unseen counter.
    app.generator.emitNow(10);
    win.flushRAF();
    assert.equal(app.state.unseenCount, 10);
    assert.equal(doc.getElementById('jump-latest-label').textContent, 'Jump to Latest (+10)');

    // Jump to Latest re-pins and resets unseenCount.
    doc.getElementById('btn-jump-latest').dispatchEvent({ type: 'click' });
    assert.equal(app.state.isSticky, true);
    assert.equal(app.state.unseenCount, 0);
    assert.equal(doc.getElementById('btn-jump-latest').hidden, true);

    // Wheel up unsticks immediately.
    vp.dispatchEvent({ type: 'wheel', deltaY: -120 });
    assert.equal(app.state.isSticky, false);

    // Key 'End' re-pins; 'ArrowUp' unsticks.
    doc.dispatchEvent({ type: 'keydown', key: 'End', target: doc.body });
    assert.equal(app.state.isSticky, true);
    doc.dispatchEvent({ type: 'keydown', key: 'ArrowUp', target: doc.body });
    assert.equal(app.state.isSticky, false);

    // Programmatic tail write tolerance vs upward scroll.
    vp.scrollTop = Math.max(0, vp.scrollTop - 200);
    app.jumpToLatest();
    const progTop = app.state.lastProgrammaticTop;
    assert.ok(progTop !== null && progTop > 0);
    vp.scrollTop = progTop - 1;
    vp.dispatchEvent({ type: 'scroll' });
    win.flushRAF();
    assert.equal(app.state.isSticky, true, '±2px jitter must not unstick');
    app.state.lastProgrammaticTop = progTop;
    vp.scrollTop = progTop - 10;
    vp.dispatchEvent({ type: 'scroll' });
    win.flushRAF();
    assert.equal(app.state.isSticky, false, 'Scroll > 2px below programmatic target must unstick');

    // Scoped shortcuts: modifiers ignored, unrelated element ignores nav keys, Space/End/ArrowUp work on body/viewport.
    const searchInput = doc.getElementById('search-input');
    const unrelated = doc.createElement('div');
    doc.body.appendChild(unrelated);
    app.jumpToLatest();
    doc.dispatchEvent({ type: 'keydown', key: '/', ctrlKey: true, target: doc.body });
    assert.notEqual(doc.activeElement, searchInput, 'Ctrl+/ must not hijack browser shortcut');
    doc.dispatchEvent({ type: 'keydown', key: ' ', ctrlKey: true, target: doc.body });
    assert.equal(app.state.paused, false, 'Ctrl+Space must not pause stream');
    doc.dispatchEvent({ type: 'keydown', key: 'Home', altKey: true, target: doc.body });
    assert.equal(app.state.isSticky, true, 'Alt+Home must not unstick');
    doc.dispatchEvent({ type: 'keydown', key: 'ArrowUp', target: unrelated });
    assert.equal(app.state.isSticky, true, 'ArrowUp on unrelated non-viewport UI must not unstick');
    doc.dispatchEvent({ type: 'keydown', key: 'ArrowUp', target: vp });
    assert.equal(app.state.isSticky, false, 'ArrowUp on #log-viewport must unstick');
    doc.dispatchEvent({ type: 'keydown', key: 'End', target: unrelated });
    assert.equal(app.state.isSticky, false, 'End on unrelated UI must not re-pin');
    doc.dispatchEvent({ type: 'keydown', key: 'End', target: vp });
    assert.equal(app.state.isSticky, true, 'End on #log-viewport must re-pin');
    doc.dispatchEvent({ type: 'keydown', key: 'ArrowUp', target: visibleRow });
    assert.equal(app.state.isSticky, false, 'ArrowUp on row child inside #log-viewport must unstick');
    doc.dispatchEvent({ type: 'keydown', key: 'End', target: visibleRow });
    assert.equal(app.state.isSticky, true, 'End on row child inside #log-viewport must re-pin');
    const ceEl = doc.createElement('div');
    ceEl.setAttribute('contenteditable', 'plaintext-only');
    doc.body.appendChild(ceEl);
    doc.dispatchEvent({ type: 'keydown', key: ' ', target: ceEl });
    assert.equal(app.state.paused, false, 'Space inside contenteditable=plaintext-only must not pause stream');
    doc.dispatchEvent({ type: 'keydown', key: ' ', target: searchInput });
    assert.equal(app.state.paused, false);
    doc.dispatchEvent({ type: 'keydown', key: ' ', target: doc.body });
    assert.equal(app.state.paused, true);
    assert.equal(doc.getElementById('btn-pause').textContent, 'Resume');
    doc.dispatchEvent({ type: 'keydown', key: ' ', target: doc.body });
    assert.equal(app.state.paused, false);

    // '/' focuses search input, and typing toggles btn-search-clear immediately before debounce fires.
    doc.dispatchEvent({ type: 'keydown', key: '/', target: doc.body });
    assert.equal(doc.activeElement, searchInput);
    searchInput.value = 'abc';
    searchInput.dispatchEvent({ type: 'input' });
    assert.equal(doc.getElementById('btn-search-clear').hidden, false, 'btn-search-clear must unhide immediately on input');
    searchInput.value = '';
    searchInput.dispatchEvent({ type: 'input' });
    assert.equal(doc.getElementById('btn-search-clear').hidden, true, 'btn-search-clear must hide immediately when cleared');

    // touchend/touchcancel reset touchStartY.
    vp.dispatchEvent({ type: 'touchstart', touches: [{ clientY: 100 }] });
    assert.equal(app.state.touchStartY, 100);
    vp.dispatchEvent({ type: 'touchend' });
    assert.equal(app.state.touchStartY, null);
    vp.dispatchEvent({ type: 'touchstart', touches: [{ clientY: 120 }] });
    vp.dispatchEvent({ type: 'touchcancel' });
    assert.equal(app.state.touchStartY, null);

    // role="gridcell" used for all grid cells (zero role="cell").
    const gridCells = rows.flatMap((r) => r.childNodes.filter((c) => c.getAttribute('role') === 'gridcell'));
    const legacyCells = rows.flatMap((r) => r.childNodes.filter((c) => c.getAttribute('role') === 'cell'));
    assert.equal(gridCells.length, 60 * 5);
    assert.equal(legacyCells.length, 0);

    // XSS payload search + literal text rendering + <mark> highlight & recycle cleanup!
    searchInput.value = '<img src=x';
    app.applySearchNow();
    win.flushRAF();
    assert.ok(app.store.matchLen > 0, 'Expected XSS payloads matched');
    assert.equal(doc.querySelectorAll('img').length, 0);
    assert.equal(doc.querySelectorAll('script').length, 0);

    // Next Match via Enter in searchInput jumps viewport and creates active <mark>.
    doc.dispatchEvent({ type: 'keydown', key: 'Enter', target: searchInput });
    win.flushRAF();
    assert.equal(app.store.matchCursor, 0);
    const activeMarks = doc.querySelectorAll('.is-active');
    assert.ok(activeMarks.length >= 1, 'Expected active match mark after Next Match');
    const firstMarkRow = doc.querySelectorAll('mark');
    assert.ok(firstMarkRow.length >= 1, 'Expected <mark> highlight nodes');
    assert.ok(doc.querySelectorAll('.log-row').length === 60);

    // Shift+Enter steps backward (wraps cleanly).
    doc.dispatchEvent({ type: 'keydown', key: 'Enter', shiftKey: true, target: searchInput });
    win.flushRAF();
    assert.equal(app.store.matchCursor, app.store.matchLen - 1);

    // Dual service+message active match highlight: ONLY ONE .is-active mark per active row!
    searchInput.value = 'order';
    app.applySearchNow();
    win.flushRAF();
    let dualCursor = -1;
    for (let c = 0; c < app.store.matchLen; c++) {
      const idx = app.store.getMatchFilteredIndex(c);
      const row = app.store.getRowAtFilteredIndex(idx);
      if (row.service.toLowerCase().includes('order') && row.message.toLowerCase().includes('order')) {
        dualCursor = c;
        break;
      }
    }
    assert.ok(dualCursor >= 0, 'Expected at least one row matching "order" in both service and message');
    app.store.matchCursor = dualCursor - 1;
    app.jumpToMatch(1);
    win.flushRAF();
    assert.equal(doc.querySelectorAll('.is-active').length, 1, 'Expected exactly 1 active <mark> even when both service and message match');
    assert.equal(vp.getAttribute('aria-rowcount'), String(app.store.filteredLen));
    const activeRow = doc.querySelectorAll('.is-active-match')[0];
    assert.ok(activeRow, 'Expected .is-active-match row');
    assert.equal(activeRow.getAttribute('aria-rowindex'), String(Number(activeRow.getAttribute('data-index')) + 1));

    // Evicting selectedId clears selection and disables Copy button.
    app.state.selectedId = 0;
    doc.getElementById('btn-copy-row').disabled = false;
    const prevEvicted = app.store.evicted;
    app.store.evicted = Math.max(prevEvicted, 1);
    app.flushRender();
    assert.equal(app.state.selectedId, -1);
    assert.equal(doc.getElementById('btn-copy-row').disabled, true);
    app.store.evicted = prevEvicted;

    // Clearing search MUST remove ALL <mark> nodes from recycled pool.
    searchInput.value = '';
    app.applySearchNow();
    win.flushRAF();
    assert.equal(doc.querySelectorAll('mark').length, 0, 'All <mark> nodes must be cleaned on empty query');

    // Invalid regex shows role="alert" banner.
    doc.getElementById('btn-regex').dispatchEvent({ type: 'click' });
    searchInput.value = '(a+)+';
    app.applySearchNow();
    win.flushRAF();
    assert.equal(doc.getElementById('search-error').hidden, false);
    assert.match(doc.getElementById('search-error').textContent, /ReDoS/i);

    // Zoom cap notice activates via offsetHeight even when clientHeight loses 10px to horizontal scrollbar.
    vp.offsetHeight = 1652;
    vp.clientHeight = 1642;
    for (let mod = 0; mod < 28; mod++) {
      vp.scrollTop = 28 * 100 + mod;
      app.flushRender();
      const allRows = doc.querySelectorAll('.log-row');
      const visibleCount = allRows.filter((r) => r.style.display !== 'none').length;
      assert.equal(allRows.length, 60);
      assert.ok(visibleCount <= 60, `mod=${mod} rendered ${visibleCount} active rows`);
    }
    assert.equal(doc.getElementById('zoom-cap-notice').hidden, false);
    assert.equal(sandbox.window.__xss, 0);
    delete vp.offsetHeight;
    vp.clientHeight = 1652;

    // Verify Chromium spacer-clamping regression: viewport clamps scrollTop to spacer.style.height - clientHeight.
    const spacer = doc.getElementById('log-spacer');
    let rawScrollTop = vp.scrollTop;
    Object.defineProperty(vp, 'scrollTop', {
      configurable: true,
      get() { return rawScrollTop; },
      set(v) {
        const spacerH = parseFloat(spacer.style.height) || 0;
        const maxAllowed = Math.max(0, spacerH - vp.clientHeight);
        rawScrollTop = Math.max(0, Math.min(maxAllowed, v));
      }
    });
    app.jumpToLatest();
    assert.equal(app.state.isSticky, true);
    app.generator.emitNow(25);
    win.flushRAF();
    assert.equal(rawScrollTop, app.store.filteredLen * 28 - vp.clientHeight, 'scrollTop must reach new maxPhys without spacer clamping');
    vp.dispatchEvent({ type: 'scroll' });
    win.flushRAF();
    assert.equal(app.state.isSticky, true, 'Appending live batch must stay sticky under real spacer clamping');
    delete vp.scrollTop;
    vp.scrollTop = rawScrollTop;

    // Level filtering hides rows properly, resets unseenCount while detached, and re-pins if clamped to bottom.
    vp.dispatchEvent({ type: 'wheel', deltaY: -120 });
    app.generator.emitNow(5);
    win.flushRAF();
    assert.equal(app.state.isSticky, false);
    assert.equal(app.state.unseenCount, 5);
    doc.getElementById('chip-debug').dispatchEvent({ type: 'click' });
    doc.getElementById('chip-info').dispatchEvent({ type: 'click' });
    doc.getElementById('chip-warn').dispatchEvent({ type: 'click' });
    win.flushRAF();
    assert.equal(app.store.filteredLen, app.store.levelCounts[StoreMod.LEVEL_ERROR]);
    assert.equal(app.state.unseenCount, 0);
    doc.getElementById('chip-all').dispatchEvent({ type: 'click' });
    win.flushRAF();
    assert.equal(app.store.filteredLen, app.store.getRetainedCount());

    // Detached filter-shrink clamps scrollTop synchronously and re-pins to LIVE on frame 1
    // (simulating real Chromium auto-clamping scrollTop inside spacer.style.height shrink).
    const origHeightDesc = Object.getOwnPropertyDescriptor(spacer.style, 'height');
    let clampedTop = vp.scrollTop;
    let spacerHVal = parseFloat(spacer.style.height) || 0;
    Object.defineProperty(spacer.style, 'height', {
      configurable: true,
      get() { return spacerHVal + 'px'; },
      set(v) {
        spacerHVal = parseFloat(v) || 0;
        const maxAllowed = Math.max(0, spacerHVal - vp.clientHeight);
        if (clampedTop > maxAllowed) clampedTop = maxAllowed;
      }
    });
    Object.defineProperty(vp, 'scrollTop', {
      configurable: true,
      get() { return clampedTop; },
      set(v) {
        const maxAllowed = Math.max(0, spacerHVal - vp.clientHeight);
        clampedTop = Math.max(0, Math.min(maxAllowed, v));
      }
    });
    app.jumpToLatest();
    clampedTop = Math.max(0, spacerHVal - vp.clientHeight - 50000);
    vp.dispatchEvent({ type: 'wheel', deltaY: -120 });
    assert.equal(app.state.isSticky, false);
    doc.getElementById('chip-debug').dispatchEvent({ type: 'click' });
    doc.getElementById('chip-info').dispatchEvent({ type: 'click' });
    doc.getElementById('chip-warn').dispatchEvent({ type: 'click' });
    win.flushRAF();
    assert.equal(app.state.isSticky, true, 'Filter shrink auto-clamp must re-pin on frame 1');
    assert.equal(app.state.unseenCount, 0);
    assert.equal(doc.getElementById('stream-status').textContent, 'LIVE');
    doc.getElementById('chip-all').dispatchEvent({ type: 'click' });
    win.flushRAF();
    if (origHeightDesc) Object.defineProperty(spacer.style, 'height', origHeightDesc);
    else { delete spacer.style.height; spacer.style.height = spacerHVal + 'px'; }
    delete vp.scrollTop;
    vp.scrollTop = clampedTop;

    // onCopyRow ignores late clipboard resolution after destroy().
    let resolveCopy;
    win.navigator = { clipboard: { writeText: () => new Promise((r) => { resolveCopy = r; }) } };
    app.state.selectedId = app.store.totalSeen - 1;
    const copyBtn = doc.getElementById('btn-copy-row');
    copyBtn.textContent = 'Copy';
    copyBtn.disabled = false;
    copyBtn.dispatchEvent({ type: 'click' });
    app.destroy();
    if (resolveCopy) resolveCopy();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(copyBtn.textContent, 'Copy', 'Late clipboard resolve after destroy must not mutate DOM');
    // Confirm virtualizer.destroy() removed all 60 slot click listeners.
    for (const r of doc.querySelectorAll('.log-row')) {
      assert.equal((r.listeners.get('click') || []).length, 0);
    }
  } finally {
    app.destroy();
  }
});

// =====================================================================
// AC-11: Static hygiene & anti-AI-slop audit
// =====================================================================
test('AC-11: zero CDNs/external URLs, zero unsafe sinks, zero console.*, zero gradients/glass/shadows', () => {
  const srcFiles = fs.readdirSync(SRC).filter((f) => /\.(html|css|js|md)$/i.test(f));
  const forbiddenJs = [
    /\binnerHTML\b/,
    /\bouterHTML\b/,
    /\binsertAdjacentHTML\b/,
    /\bdocument\.write\b/,
    /\beval\s*\(/,
    /\bnew\s+Function\b/,
    /\bnew\s+Worker\b/,
    /\bfetch\s*\(/,
    /\bXMLHttpRequest\b/,
    /\bWebSocket\b/,
    /\blocalStorage\b/,
    /\bsessionStorage\b/,
    /\bDOMParser\b/,
    /\bcreateContextualFragment\b/,
    /javascript:/i,
    /\bconsole\.(log|warn|error|info|debug|trace)\b/,
    /set(?:Timeout|Interval)\s*\(\s*['"`]/
  ];
  const externalUrlRe = /https?:\/\/|fonts\.googleapis|unpkg\.com|cdn\.jsdelivr/i;

  for (const file of srcFiles) {
    const content = fs.readFileSync(path.join(SRC, file), 'utf8');
    // Ignore inline SVG xmlns URI.
    const scrubbed = content.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '');
    assert.doesNotMatch(scrubbed, externalUrlRe, `External URL found in ${file}`);

    if (file.endsWith('.js')) {
      for (const re of forbiddenJs) {
        assert.doesNotMatch(content, re, `Forbidden JS pattern ${re} found in ${file}`);
      }
    }
    if (file.endsWith('.html')) {
      assert.doesNotMatch(content, /\bon(?:click|input|change|load|error|keydown)=/i, `Inline event handler in ${file}`);
    }
    if (file.endsWith('.css')) {
      assert.doesNotMatch(content, /linear-gradient|radial-gradient|conic-gradient/i, 'Gradients disallowed');
      assert.doesNotMatch(content, /backdrop-filter/i, 'Glassmorphism disallowed');
      assert.doesNotMatch(content, /box-shadow/i, 'Drop shadows disallowed');
      assert.doesNotMatch(content, /text-shadow/i, 'Text shadows disallowed');
      assert.doesNotMatch(content, /@import\b/i, '@import disallowed');
      assert.doesNotMatch(content, /\burl\s*\(/i, 'CSS url() disallowed');
    }
  }
});

// =====================================================================
// AC-12: Full WCAG 2.1 contrast check across EVERY selector pair in styles.css
// =====================================================================
test('AC-12: every rendered selector color pair in styles.css meets WCAG AA contrast', () => {
  const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
  const tokens = parseCssTokens(css);
  const rules = parseCssRules(css);

  const surfaceBgs = [
    tokens['--bg-chassis'],
    tokens['--bg-surface'],
    tokens['--bg-tape'],
    tokens['--bg-hover'],
    tokens['--bg-active'],
    tokens['--bg-err-row'],
    tokens['--bg-warn-row']
  ];

  let checkedTextPairs = 0;
  let checkedBorderPairs = 0;

  for (const rule of rules) {
    const fg = resolveColor(rule.decls.color, tokens);
    const bg = resolveColor(rule.decls.background, tokens);
    const borderColor = resolveColor(rule.decls['border-color'], tokens) ||
      (rule.decls.border ? resolveColor(rule.decls.border.split(/\s+/).pop(), tokens) : null);

    if (fg) {
      if (bg && bg !== 'transparent') {
        const cr = contrastRatio(fg, bg);
        assert.ok(cr >= 4.5, `Selector "${rule.selector}" (${fg} on ${bg}) contrast ${cr.toFixed(2)} < 4.5`);
        checkedTextPairs++;
      } else {
        // Text inherits surface; verify across all chassis/row surfaces.
        for (const sBg of surfaceBgs) {
          const cr = contrastRatio(fg, sBg);
          assert.ok(cr >= 4.5, `Selector "${rule.selector}" (${fg} on ${sBg}) contrast ${cr.toFixed(2)} < 4.5`);
          checkedTextPairs++;
        }
      }
    }

    // Check interactive/semantic borders >= 3.0:1 (skip decorative --border-subtle).
    if (borderColor && borderColor !== tokens['--border-subtle'] && borderColor !== 'transparent') {
      const checkBg = bg && bg !== 'transparent' ? bg : tokens['--bg-surface'];
      // Ignore solid accent buttons whose border equals background.
      if (borderColor !== checkBg) {
        const cr = contrastRatio(borderColor, checkBg);
        assert.ok(cr >= 3.0, `Border on "${rule.selector}" (${borderColor} on ${checkBg}) contrast ${cr.toFixed(2)} < 3.0`);
        checkedBorderPairs++;
      }
    }
  }

  // Verify compound state pairs not directly paired within a single CSS block.
  const compoundPairs = [
    ['.chip-debug.is-on', tokens['--sev-dbg'], tokens['--bg-active'], 4.5],
    ['.chip-info.is-on', tokens['--sev-inf'], tokens['--bg-active'], 4.5],
    ['.chip-warn.is-on', tokens['--sev-wrn'], tokens['--bg-active'], 4.5],
    ['.chip-error.is-on', tokens['--sev-err'], tokens['--bg-active'], 4.5],
    ['.log-row[data-level="ERROR"] .col-lvl', tokens['--sev-err'], tokens['--bg-err-row'], 4.5],
    ['.log-row[data-level="WARN"] .col-lvl', tokens['--sev-wrn'], tokens['--bg-warn-row'], 4.5],
    ['.log-row.is-active-match .col-lvl (err)', tokens['--sev-err'], tokens['--bg-active'], 4.5],
    ['.btn-primary:hover', tokens['--btn-primary-fg'], tokens['--mark-bg'], 4.5],
    ['.jump-latest:hover', tokens['--btn-primary-fg'], tokens['--mark-bg'], 4.5],
    ['.chip-count on active', tokens['--ink-secondary'], tokens['--bg-active'], 4.5],
    ['.status-badge.is-detached', tokens['--sev-err'], tokens['--bg-tape'], 4.5],
    ['.zoom-cap-badge', tokens['--accent'], tokens['--bg-warn-row'], 4.5],
    ['border-ui on active', tokens['--border-ui'], tokens['--bg-active'], 3.0],
    ['border-ui on hover', tokens['--border-ui'], tokens['--bg-hover'], 3.0]
  ];
  for (const [label, fg, bg, minRatio] of compoundPairs) {
    const cr = contrastRatio(fg, bg);
    assert.ok(cr >= minRatio, `Compound "${label}" (${fg} on ${bg}) contrast ${cr.toFixed(2)} < ${minRatio}`);
    if (minRatio >= 4.5) checkedTextPairs++;
    else checkedBorderPairs++;
  }

  assert.ok(checkedTextPairs >= 50, `Expected comprehensive text pair checks, got ${checkedTextPairs}`);
  assert.ok(checkedBorderPairs >= 10, `Expected interactive border checks, got ${checkedBorderPairs}`);
});

test('AC-12b: src/README.md exists and answers Q01/Q02 referencing actual code symbols', () => {
  const readme = fs.readFileSync(path.join(SRC, 'README.md'), 'utf8');
  for (const sym of [
    'getVisibleRange',
    'POOL_CAP',
    'MAX_VIEWPORT_HEIGHT',
    'lastProgrammaticTop',
    'binarySearchUint32',
    'getMatchFilteredIndex',
    'filteredSeqs',
    'LogGenerator',
    'QUESTION 01',
    'QUESTION 02'
  ]) {
    assert.ok(readme.includes(sym), `README.md missing required reference: ${sym}`);
  }
});
