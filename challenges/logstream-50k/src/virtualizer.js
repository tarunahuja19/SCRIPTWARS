(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LogVirtualizerModule = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var POOL_CAP = 60;
  var ROW_HEIGHT = 28;
  var OVERSCAN = 5;
  var MAX_CSS_HEIGHT = 15000000;
  var MAX_VIEWPORT_HEIGHT = 59 * ROW_HEIGHT; // 1652px guarantees <= 60 visible rows at any scrollTop % 28.

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function pad3(n) {
    if (n < 10) return '00' + n;
    if (n < 100) return '0' + n;
    return String(n);
  }

  function formatTimestamp(ms) {
    var d = new Date(ms);
    if (isNaN(d.getTime())) return '--:--:--.---';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()) + '.' + pad3(d.getMilliseconds());
  }

  function getVisibleRange(scrollTop, viewportHeight, rowHeight, totalCount, overscan) {
    var rh = rowHeight > 0 ? rowHeight : ROW_HEIGHT;
    var total = totalCount > 0 ? Math.floor(totalCount) : 0;
    var os = typeof overscan === 'number' && overscan >= 0 ? Math.floor(overscan) : OVERSCAN;
    if (total === 0) {
      return { start: 0, end: 0, count: 0, firstVisible: 0, lastVisible: 0 };
    }

    var vh = Math.max(0, viewportHeight);
    var maxVirt = Math.max(0, total * rh - vh);
    var clampedTop = Math.max(0, Math.min(maxVirt, scrollTop || 0));

    var firstVisible = Math.floor(clampedTop / rh);
    var lastVisible = Math.min(total, Math.ceil((clampedTop + vh) / rh));
    if (lastVisible < firstVisible) lastVisible = firstVisible;

    var visibleCount = lastVisible - firstVisible;
    var start = Math.max(0, firstVisible - os);
    var end = Math.min(total, lastVisible + os);

    // Guarantee hard <= POOL_CAP while preserving every visible row when vh <= MAX_VIEWPORT_HEIGHT.
    if (end - start > POOL_CAP) {
      if (visibleCount >= POOL_CAP) {
        start = Math.min(firstVisible, total - POOL_CAP);
        end = Math.min(total, start + POOL_CAP);
      } else {
        var extra = POOL_CAP - visibleCount;
        var padBefore = Math.min(os, Math.floor(extra / 2), firstVisible);
        var padAfter = Math.min(os, extra - padBefore, total - lastVisible);
        if (padBefore + padAfter < extra) {
          padBefore = Math.min(os, extra - padAfter, firstVisible);
        }
        start = firstVisible - padBefore;
        end = lastVisible + padAfter;
      }
    }

    return {
      start: start,
      end: end,
      count: end - start,
      firstVisible: firstVisible,
      lastVisible: lastVisible
    };
  }

  function computeScrollMetrics(totalCount, viewportHeight, rowHeight, maxCssHeight) {
    var total = totalCount > 0 ? Math.floor(totalCount) : 0;
    var rh = rowHeight > 0 ? rowHeight : ROW_HEIGHT;
    var vh = Math.max(0, viewportHeight || 0);
    var maxH = typeof maxCssHeight === 'number' && maxCssHeight > 0 ? maxCssHeight : MAX_CSS_HEIGHT;
    var rawHeight = total * rh;
    var physHeight = Math.min(rawHeight, maxH);
    var maxVirt = Math.max(0, rawHeight - vh);
    var maxPhys = Math.max(0, physHeight - vh);
    var isScaled = rawHeight > maxH;
    var ratio = maxPhys > 0 ? maxVirt / maxPhys : 1;
    return {
      totalCount: total,
      rowHeight: rh,
      viewportHeight: vh,
      rawHeight: rawHeight,
      physHeight: physHeight,
      maxVirt: maxVirt,
      maxPhys: maxPhys,
      isScaled: isScaled,
      ratio: ratio
    };
  }

  function physToVirtScrollTop(physScrollTop, metrics) {
    if (!metrics || metrics.maxPhys <= 0) return 0;
    var p = Math.max(0, Math.min(metrics.maxPhys, physScrollTop || 0));
    if (!metrics.isScaled) return p;
    if (p >= metrics.maxPhys) return metrics.maxVirt;
    return (p / metrics.maxPhys) * metrics.maxVirt;
  }

  function virtToPhysScrollTop(virtScrollTop, metrics) {
    if (!metrics || metrics.maxVirt <= 0) return 0;
    var v = Math.max(0, Math.min(metrics.maxVirt, virtScrollTop || 0));
    if (!metrics.isScaled) return v;
    if (v >= metrics.maxVirt) return metrics.maxPhys;
    return (v / metrics.maxVirt) * metrics.maxPhys;
  }

  function createHighlightFragment(doc, text, matcher, isActiveRow, activeState) {
    var frag = doc.createDocumentFragment();
    if (!text) return frag;
    if (!matcher || !matcher.active) {
      frag.appendChild(doc.createTextNode(text));
      return frag;
    }
    var ranges = matcher.findRanges(text);
    if (!ranges || ranges.length === 0) {
      frag.appendChild(doc.createTextNode(text));
      return frag;
    }

    var cursor = 0;
    var markCount = 0;
    for (var i = 0; i < ranges.length; i++) {
      var rStart = ranges[i][0];
      var rEnd = ranges[i][1];
      if (rStart < cursor || rEnd <= rStart) continue;
      if (rStart > cursor) {
        frag.appendChild(doc.createTextNode(text.slice(cursor, rStart)));
      }
      var mark = doc.createElement('mark');
      var useActive = isActiveRow && markCount === 0 && (!activeState || !activeState.used);
      if (useActive && activeState) activeState.used = true;
      mark.className = useActive ? 'match-mark is-active' : 'match-mark';
      mark.textContent = text.slice(rStart, rEnd);
      frag.appendChild(mark);
      markCount++;
      cursor = rEnd;
    }
    if (cursor < text.length) {
      frag.appendChild(doc.createTextNode(text.slice(cursor)));
    }
    return frag;
  }

  function LogVirtualizer(options) {
    this.doc = options.document || document;
    this.viewport = options.viewport;
    this.spacer = options.spacer;
    this.stage = options.stage;
    this.layer = options.layer;
    this.rowHeight = options.rowHeight || ROW_HEIGHT;
    this.overscan = typeof options.overscan === 'number' ? options.overscan : OVERSCAN;
    this.maxCssHeight = options.maxCssHeight || MAX_CSS_HEIGHT;
    this.onRowClick = typeof options.onRowClick === 'function' ? options.onRowClick : null;

    this.pool = new Array(POOL_CAP);
    this._rowClickHandlers = new Array(POOL_CAP);
    this.slotSeq = new Int32Array(POOL_CAP); // Stores monotonic store internalId (not display seq).
    this.slotQueryVer = new Int32Array(POOL_CAP);
    this.slotFlags = new Int32Array(POOL_CAP);
    this.slotHasMarks = new Uint8Array(POOL_CAP);
    this.slotFilteredIdx = new Int32Array(POOL_CAP);
    this.slotSeq.fill(-1);
    this.slotFilteredIdx.fill(-1);

    this.activeCount = 0;
    this.lastMetrics = computeScrollMetrics(0, 0, this.rowHeight, this.maxCssHeight);
    this.lastRange = { start: 0, end: 0, count: 0, firstVisible: 0, lastVisible: 0 };

    this._initPool();
  }

  LogVirtualizer.prototype._initPool = function () {
    var doc = this.doc;
    var frag = doc.createDocumentFragment();
    var self = this;

    for (var i = 0; i < POOL_CAP; i++) {
      var row = doc.createElement('div');
      row.className = 'log-row';
      row.setAttribute('role', 'row');
      row.setAttribute('data-slot', String(i));
      row.style.display = 'none';

      var seqEl = doc.createElement('span');
      seqEl.className = 'col-seq';
      seqEl.setAttribute('role', 'gridcell');

      var tsEl = doc.createElement('span');
      tsEl.className = 'col-ts';
      tsEl.setAttribute('role', 'gridcell');

      var lvlEl = doc.createElement('span');
      lvlEl.className = 'col-lvl';
      lvlEl.setAttribute('role', 'gridcell');
      var glyphEl = doc.createElement('span');
      glyphEl.className = 'lvl-glyph';
      glyphEl.setAttribute('aria-hidden', 'true');
      var tagEl = doc.createElement('span');
      tagEl.className = 'lvl-tag';
      lvlEl.appendChild(glyphEl);
      lvlEl.appendChild(tagEl);

      var svcEl = doc.createElement('span');
      svcEl.className = 'col-svc';
      svcEl.setAttribute('role', 'gridcell');

      var msgEl = doc.createElement('span');
      msgEl.className = 'col-msg';
      msgEl.setAttribute('role', 'gridcell');

      row.appendChild(seqEl);
      row.appendChild(tsEl);
      row.appendChild(lvlEl);
      row.appendChild(svcEl);
      row.appendChild(msgEl);

      var clickHandler = (function (slotIdx) {
        return function () {
          if (!self.onRowClick) return;
          var internalId = self.slotSeq[slotIdx];
          if (internalId >= 0) {
            self.onRowClick(internalId);
          }
        };
      })(i);
      this._rowClickHandlers[i] = clickHandler;
      row.addEventListener('click', clickHandler);

      frag.appendChild(row);
      this.pool[i] = {
        row: row,
        seq: seqEl,
        ts: tsEl,
        lvl: lvlEl,
        glyph: glyphEl,
        tag: tagEl,
        svc: svcEl,
        msg: msgEl
      };
    }

    this.layer.appendChild(frag);
  };

  LogVirtualizer.prototype.getMetrics = function (totalCount) {
    var vh = this.viewport.clientHeight || 0;
    return computeScrollMetrics(totalCount, vh, this.rowHeight, this.maxCssHeight);
  };

  LogVirtualizer.prototype.render = function (store, state) {
    var opts = state || {};
    var totalCount = store.filteredLen;
    var metrics = this.getMetrics(totalCount);
    this.lastMetrics = metrics;

    this.spacer.style.height = metrics.physHeight + 'px';
    this.stage.style.height = metrics.viewportHeight + 'px';

    var physTop = typeof opts.physScrollTop === 'number' ? opts.physScrollTop : (this.viewport.scrollTop || 0);
    var virtTop = physToVirtScrollTop(physTop, metrics);
    var range = getVisibleRange(virtTop, metrics.viewportHeight, this.rowHeight, totalCount, this.overscan);
    this.lastRange = range;

    var offsetY = Math.round(range.start * this.rowHeight - virtTop);
    this.layer.style.transform = 'translate3d(0, ' + offsetY + 'px, 0)';

    var activeMatchId = store.activeMatchId;
    var selectedId = typeof opts.selectedId === 'number' ? opts.selectedId : -1;
    var matcher = store.matcher;
    var qVer = store.queryVersion;
    var matcherActive = matcher && matcher.active;

    this.viewport.setAttribute('aria-rowcount', String(totalCount));
    var renderCount = Math.min(POOL_CAP, range.count);
    this.activeCount = renderCount;

    for (var i = 0; i < POOL_CAP; i++) {
      var slot = this.pool[i];
      if (i >= renderCount) {
        if (this.slotSeq[i] !== -1) {
          slot.row.style.display = 'none';
          slot.row.removeAttribute('data-level');
          slot.row.removeAttribute('data-seq');
          slot.row.removeAttribute('data-index');
          slot.row.removeAttribute('aria-rowindex');
          slot.row.className = 'log-row';
          if (this.slotHasMarks[i]) {
            slot.msg.textContent = '';
            slot.svc.textContent = '';
            this.slotHasMarks[i] = 0;
          }
          this.slotSeq[i] = -1;
          this.slotFilteredIdx[i] = -1;
          this.slotFlags[i] = 0;
        }
        continue;
      }

      var filteredIdx = range.start + i;
      var entry = store.getRowAtFilteredIndex(filteredIdx);
      if (!entry) continue;

      var isMatch = matcherActive && store.isMatchId(entry.internalId);
      var isActiveMatch = isMatch && entry.internalId === activeMatchId;
      var isSelected = entry.internalId === selectedId;
      var flags = (isMatch ? 1 : 0) | (isActiveMatch ? 2 : 0) | (isSelected ? 4 : 0);

      if (this.slotFilteredIdx[i] !== filteredIdx) {
        slot.row.setAttribute('data-index', String(filteredIdx));
        slot.row.setAttribute('aria-rowindex', String(filteredIdx + 1));
        this.slotFilteredIdx[i] = filteredIdx;
      }

      if (
        this.slotSeq[i] === entry.internalId &&
        this.slotQueryVer[i] === qVer &&
        this.slotFlags[i] === flags
      ) {
        continue;
      }

      slot.row.style.display = '';
      slot.row.setAttribute('data-level', entry.levelName);
      slot.row.setAttribute('data-seq', String(entry.seq));

      var cls = 'log-row';
      if (isActiveMatch) cls += ' is-active-match';
      else if (isMatch) cls += ' is-match';
      if (isSelected) cls += ' is-selected';
      slot.row.className = cls;

      slot.seq.textContent = String(entry.seq);
      slot.ts.textContent = formatTimestamp(entry.ts);
      slot.glyph.textContent = entry.levelGlyph;
      slot.tag.textContent = entry.levelTag;

      if (matcherActive && isMatch) {
        var activeState = { used: false };
        slot.svc.textContent = '';
        slot.svc.appendChild(createHighlightFragment(this.doc, entry.service, matcher, isActiveMatch, activeState));
        slot.msg.textContent = '';
        slot.msg.appendChild(createHighlightFragment(this.doc, entry.message, matcher, isActiveMatch, activeState));
        this.slotHasMarks[i] = 1;
      } else {
        slot.svc.textContent = entry.service;
        slot.msg.textContent = entry.message;
        this.slotHasMarks[i] = 0;
      }

      slot.row.setAttribute('title', entry.levelName + ' ' + entry.service + ' — ' + entry.message);

      this.slotSeq[i] = entry.internalId;
      this.slotQueryVer[i] = qVer;
      this.slotFlags[i] = flags;
    }

    return {
      metrics: metrics,
      range: range,
      activeCount: renderCount,
      poolCap: POOL_CAP,
      virtScrollTop: virtTop
    };
  };

  LogVirtualizer.prototype.destroy = function () {
    for (var i = 0; i < POOL_CAP; i++) {
      var slot = this.pool[i];
      var handler = this._rowClickHandlers[i];
      if (slot && slot.row && handler && typeof slot.row.removeEventListener === 'function') {
        slot.row.removeEventListener('click', handler);
      }
      this._rowClickHandlers[i] = null;
    }
    this.onRowClick = null;
  };

  return {
    LogVirtualizer: LogVirtualizer,
    getVisibleRange: getVisibleRange,
    computeScrollMetrics: computeScrollMetrics,
    physToVirtScrollTop: physToVirtScrollTop,
    virtToPhysScrollTop: virtToPhysScrollTop,
    createHighlightFragment: createHighlightFragment,
    formatTimestamp: formatTimestamp,
    POOL_CAP: POOL_CAP,
    ROW_HEIGHT: ROW_HEIGHT,
    OVERSCAN: OVERSCAN,
    MAX_CSS_HEIGHT: MAX_CSS_HEIGHT,
    MAX_VIEWPORT_HEIGHT: MAX_VIEWPORT_HEIGHT
  };
});
