(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LogStreamApp = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function fmtInt(n) {
    var s = String(Math.max(0, Math.floor(n || 0)));
    if (s.length <= 3) return s;
    var out = '';
    var count = 0;
    for (var i = s.length - 1; i >= 0; i--) {
      if (count > 0 && count % 3 === 0) out = ',' + out;
      out = s[i] + out;
      count++;
    }
    return out;
  }

  function isFormControl(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
      return true;
    }
    if (el.isContentEditable === true) return true;
    if (typeof el.getAttribute === 'function') {
      var ce = el.getAttribute('contenteditable');
      if (ce === '' || ce === 'true' || ce === 'plaintext-only') return true;
    }
    return false;
  }

  function clamp(val, min, max) {
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function init(docOverride, winOverride, depsOverride) {
    var doc = docOverride || (typeof document !== 'undefined' ? document : null);
    var win = winOverride || (typeof window !== 'undefined' ? window : globalThis);
    if (!doc) return null;

    var deps = depsOverride || {};
    var StoreMod = deps.LogStore || win.LogStore;
    var VirtMod = deps.LogVirtualizerModule || win.LogVirtualizerModule;
    var GenMod = deps.LogGenerator || win.LogGenerator;
    var SparkMod = deps.SparklineRenderer || win.SparklineRenderer;

    if (!StoreMod || !VirtMod || !GenMod) {
      return null;
    }

    var el = {
      viewport: doc.getElementById('log-viewport'),
      spacer: doc.getElementById('log-spacer'),
      stage: doc.getElementById('log-stage'),
      layer: doc.getElementById('log-layer'),
      colHeader: doc.getElementById('log-col-header'),
      streamStatus: doc.getElementById('stream-status'),
      btnPause: doc.getElementById('btn-pause'),
      btnClear: doc.getElementById('btn-clear'),
      statTotal: doc.getElementById('stat-total'),
      statFiltered: doc.getElementById('stat-filtered'),
      statDom: doc.getElementById('stat-dom'),
      statMatches: doc.getElementById('stat-matches'),
      statMatchesSub: doc.getElementById('stat-matches-sub'),
      sparkCanvas: doc.getElementById('sparkline-canvas'),
      sparkSummary: doc.getElementById('sparkline-summary'),
      chipAll: doc.getElementById('chip-all'),
      chips: [
        doc.getElementById('chip-debug'),
        doc.getElementById('chip-info'),
        doc.getElementById('chip-warn'),
        doc.getElementById('chip-error')
      ],
      chipCounts: [
        doc.getElementById('count-debug'),
        doc.getElementById('count-info'),
        doc.getElementById('count-warn'),
        doc.getElementById('count-error')
      ],
      searchInput: doc.getElementById('search-input'),
      btnRegex: doc.getElementById('btn-regex'),
      btnSearchClear: doc.getElementById('btn-search-clear'),
      btnMatchPrev: doc.getElementById('btn-match-prev'),
      btnMatchNext: doc.getElementById('btn-match-next'),
      matchReadout: doc.getElementById('match-readout'),
      searchError: doc.getElementById('search-error'),
      btnJumpLatest: doc.getElementById('btn-jump-latest'),
      jumpLabel: doc.getElementById('jump-latest-label'),
      emptyState: doc.getElementById('empty-state'),
      inspectorText: doc.getElementById('inspector-text'),
      btnCopyRow: doc.getElementById('btn-copy-row'),
      ringStatus: doc.getElementById('ring-status'),
      zoomCapNotice: doc.getElementById('zoom-cap-notice'),
      srAnnounce: doc.getElementById('sr-announce')
    };

    if (!el.viewport || !el.spacer || !el.stage || !el.layer) {
      return null;
    }

    var store = new StoreMod.LogStore({
      capacity: StoreMod.DEFAULT_CAPACITY
    });

    var state = {
      isSticky: true,
      paused: false,
      unseenCount: 0,
      lastProgrammaticTop: null,
      selectedId: -1,
      isRegex: false,
      searchTimer: null,
      rafId: null,
      pendingRender: false,
      pendingScrollToBottom: false,
      pendingScrollToTop: null,
      sparkTimer: null,
      touchStartY: null,
      lastCopyTimer: null,
      destroyed: false
    };

    var sparkline = SparkMod && el.sparkCanvas ? SparkMod.create(el.sparkCanvas) : null;

    var virtualizer = new VirtMod.LogVirtualizer({
      document: doc,
      viewport: el.viewport,
      spacer: el.spacer,
      stage: el.stage,
      layer: el.layer,
      rowHeight: VirtMod.ROW_HEIGHT,
      overscan: VirtMod.OVERSCAN,
      maxCssHeight: VirtMod.MAX_CSS_HEIGHT,
      onRowClick: function (internalId) {
        selectRow(internalId);
      }
    });

    var reqAF = typeof win.requestAnimationFrame === 'function'
      ? function (cb) { return win.requestAnimationFrame(cb); }
      : function (cb) { return setTimeout(cb, 16); };

    var cancelAF = typeof win.cancelAnimationFrame === 'function'
      ? function (id) { win.cancelAnimationFrame(id); }
      : function (id) { clearTimeout(id); };

    function announce(msg) {
      if (el.srAnnounce) {
        el.srAnnounce.textContent = msg;
      }
    }

    function selectRow(internalId) {
      state.selectedId = internalId;
      var entry = store.getRowByInternalId(internalId);
      if (el.inspectorText) {
        if (entry) {
          el.inspectorText.textContent =
            '#' + entry.seq + ' ' + VirtMod.formatTimestamp(entry.ts) +
            ' [' + entry.levelName + '] ' + entry.service + ' — ' + entry.message;
        } else {
          el.inspectorText.textContent = 'Select a log row to inspect full payload (auto-scroll stays active).';
        }
      }
      if (state.lastCopyTimer !== null) {
        clearTimeout(state.lastCopyTimer);
        state.lastCopyTimer = null;
      }
      if (el.btnCopyRow) {
        el.btnCopyRow.textContent = 'Copy';
        el.btnCopyRow.disabled = !entry;
      }
      scheduleRender(false);
    }

    function updateJumpPill() {
      if (!el.btnJumpLatest) return;
      var shouldShow = !state.isSticky && store.filteredLen > 0;
      el.btnJumpLatest.hidden = !shouldShow;
      if (el.jumpLabel) {
        el.jumpLabel.textContent = state.unseenCount > 0
          ? 'Jump to Latest (+' + fmtInt(state.unseenCount) + ')'
          : 'Jump to Latest';
      }
    }

    function updateStreamChrome() {
      var modeLabel = state.paused ? 'PAUSED' : (state.isSticky ? 'LIVE' : 'DETACHED');
      var modeClass = state.paused ? 'is-paused' : (state.isSticky ? 'is-live' : 'is-detached');
      if (el.streamStatus) {
        el.streamStatus.textContent = modeLabel;
        el.streamStatus.className = 'status-badge ' + modeClass;
      }
      if (el.btnPause) {
        el.btnPause.textContent = state.paused ? 'Resume' : 'Pause';
        el.btnPause.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
        el.btnPause.setAttribute('aria-label', state.paused ? 'Resume live log stream' : 'Pause live log stream');
      }
      updateJumpPill();
    }

    function updateStats(renderResult) {
      if (el.statTotal) el.statTotal.textContent = fmtInt(store.totalSeen);
      if (el.statFiltered) el.statFiltered.textContent = fmtInt(store.filteredLen);
      if (el.statDom) {
        var active = renderResult ? renderResult.activeCount : virtualizer.activeCount;
        el.statDom.textContent = active + ' / ' + VirtMod.POOL_CAP;
      }

      var hasSearch = store.query.length > 0 && !store.searchError;
      if (el.statMatches) {
        el.statMatches.textContent = hasSearch ? fmtInt(store.matchLen) : '—';
      }
      if (el.statMatchesSub) {
        if (store.searchError) {
          el.statMatchesSub.textContent = 'INVALID';
        } else if (hasSearch) {
          el.statMatchesSub.textContent = store.matchCursor >= 0
            ? 'ROW ' + (store.matchCursor + 1) + ' / ' + fmtInt(store.matchLen)
            : 'ROWS';
        } else {
          el.statMatchesSub.textContent = 'ROWS (IDLE)';
        }
      }

      if (el.matchReadout) {
        if (store.searchError) {
          el.matchReadout.textContent = 'ERR';
        } else if (!hasSearch) {
          el.matchReadout.textContent = '0 / 0 rows';
        } else if (store.matchLen === 0) {
          el.matchReadout.textContent = '0 rows';
        } else if (store.matchCursor >= 0) {
          el.matchReadout.textContent = (store.matchCursor + 1) + ' / ' + fmtInt(store.matchLen) + ' rows';
        } else {
          el.matchReadout.textContent = fmtInt(store.matchLen) + ' rows';
        }
      }

      var navDisabled = !hasSearch || store.matchLen === 0;
      if (el.btnMatchPrev) el.btnMatchPrev.disabled = navDisabled;
      if (el.btnMatchNext) el.btnMatchNext.disabled = navDisabled;

      if (el.btnSearchClear) {
        el.btnSearchClear.hidden = store.query.length === 0 && !(el.searchInput && el.searchInput.value.length > 0);
      }

      if (el.searchError) {
        if (store.searchError) {
          el.searchError.textContent = store.searchError;
          el.searchError.hidden = false;
          if (el.searchInput) el.searchInput.setAttribute('aria-invalid', 'true');
        } else {
          el.searchError.textContent = '';
          el.searchError.hidden = true;
          if (el.searchInput) el.searchInput.removeAttribute('aria-invalid');
        }
      }

      if (el.chipAll) {
        var allOn = store.levelMask === StoreMod.ALL_LEVELS_MASK;
        el.chipAll.setAttribute('aria-pressed', allOn ? 'true' : 'false');
        el.chipAll.className = allOn ? 'chip chip-all is-on' : 'chip chip-all';
      }
      for (var i = 0; i < 4; i++) {
        var on = (store.levelMask & StoreMod.LEVEL_BITS[i]) !== 0;
        if (el.chips[i]) {
          el.chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
          el.chips[i].className = 'chip chip-' + StoreMod.LEVEL_NAMES[i].toLowerCase() + (on ? ' is-on' : '');
        }
        if (el.chipCounts[i]) {
          el.chipCounts[i].textContent = fmtInt(store.levelCounts[i]);
        }
      }

      if (el.emptyState) {
        if (store.totalSeen === 0) {
          el.emptyState.textContent = 'BUFFER EMPTY — WAITING FOR LOG STREAM';
          el.emptyState.hidden = false;
        } else if (store.filteredLen === 0) {
          el.emptyState.textContent = 'NO ROWS MATCH ACTIVE SEVERITY FILTER';
          el.emptyState.hidden = false;
        } else {
          el.emptyState.hidden = true;
        }
      }

      if (el.ringStatus) {
        var retained = store.getRetainedCount();
        var scaleNote = renderResult && renderResult.metrics.isScaled ? ' • SCALED SCROLL' : '';
        el.ringStatus.textContent =
          'RING ' + fmtInt(retained) + '/' + fmtInt(store.capacity) +
          ' • EVICTED ' + fmtInt(store.evicted) + scaleNote;
      }

      if (state.selectedId >= 0 && state.selectedId < store.evicted) {
        state.selectedId = -1;
        if (el.inspectorText) {
          el.inspectorText.textContent = 'Previously selected row was evicted from the ' + fmtInt(store.capacity) + '-row ring buffer.';
        }
        if (el.btnCopyRow) {
          el.btnCopyRow.textContent = 'Copy';
          el.btnCopyRow.disabled = true;
        }
      }

      if (el.zoomCapNotice) {
        var vh = el.viewport.offsetHeight || el.viewport.clientHeight || 0;
        var capped = vh >= VirtMod.MAX_VIEWPORT_HEIGHT - 2;
        el.zoomCapNotice.hidden = !capped;
      }
    }

    function updateSparkline(advanceClockMs) {
      var snap = store.getSparklineSnapshot(advanceClockMs);
      if (sparkline) {
        sparkline.render(snap);
      }
      if (el.sparkSummary) {
        el.sparkSummary.textContent = '60s  ERR ' + fmtInt(snap.errTotal) + '  WRN ' + fmtInt(snap.wrnTotal);
      }
    }

    function writeProgrammaticScroll(physTop) {
      var target = Math.max(0, physTop);
      state.lastProgrammaticTop = target;
      el.viewport.scrollTop = target;
    }

    function flushRender() {
      if (state.destroyed) return;
      state.rafId = null;
      state.pendingRender = false;

      var metrics = virtualizer.getMetrics(store.filteredLen);
      var prevPhys = el.viewport.scrollTop || 0;
      // Update spacer & stage height BEFORE writing scrollTop so Chromium never clamps
      // the new maxPhys against the stale shorter spacer height (false unstick bug).
      el.spacer.style.height = metrics.physHeight + 'px';
      el.stage.style.height = metrics.viewportHeight + 'px';

      var targetPhys = el.viewport.scrollTop || 0;

      if (state.pendingScrollToTop !== null) {
        targetPhys = clamp(state.pendingScrollToTop, 0, metrics.maxPhys);
        state.pendingScrollToTop = null;
        writeProgrammaticScroll(targetPhys);
      } else if (state.pendingScrollToBottom || state.isSticky) {
        targetPhys = metrics.maxPhys;
        state.pendingScrollToBottom = false;
        if (Math.abs((el.viewport.scrollTop || 0) - targetPhys) > 0.5) {
          writeProgrammaticScroll(targetPhys);
        }
      } else if (prevPhys > metrics.maxPhys) {
        targetPhys = metrics.maxPhys;
        writeProgrammaticScroll(targetPhys);
        state.isSticky = true;
        state.unseenCount = 0;
      }

      var result = virtualizer.render(store, {
        physScrollTop: targetPhys,
        selectedId: state.selectedId
      });

      if (el.colHeader) {
        el.colHeader.scrollLeft = el.viewport.scrollLeft || 0;
      }

      updateStats(result);
      updateStreamChrome();
    }

    function scheduleRender(scrollToBottom) {
      if (state.destroyed) return;
      if (scrollToBottom) state.pendingScrollToBottom = true;
      if (state.pendingRender) return;
      state.pendingRender = true;
      state.rafId = reqAF(flushRender);
    }

    function unstick() {
      if (!state.isSticky) return;
      state.isSticky = false;
      state.pendingScrollToBottom = false;
      state.lastProgrammaticTop = null;
      updateStreamChrome();
    }

    function jumpToLatest() {
      state.isSticky = true;
      state.unseenCount = 0;
      state.pendingScrollToBottom = true;
      flushRender();
      announce('Jumped to latest logs. Auto-scroll resumed.');
    }

    function setPaused(nextPaused) {
      state.paused = !!nextPaused;
      if (state.paused) {
        generator.pause();
        announce('Log stream paused.');
      } else {
        generator.resume();
        announce('Log stream resumed.');
      }
      updateStreamChrome();
    }

    function togglePause() {
      setPaused(!state.paused);
    }

    function applySearchNow() {
      if (state.searchTimer !== null) {
        clearTimeout(state.searchTimer);
        state.searchTimer = null;
      }
      var query = el.searchInput ? el.searchInput.value : '';
      var res = store.setSearch(query, state.isRegex);
      if (res.error) {
        announce(res.error);
      } else if (query.length > 0) {
        announce(res.matchCount + ' matching rows found.');
      }
      scheduleRender(false);
    }

    function scheduleSearch() {
      if (state.searchTimer !== null) clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(applySearchNow, 80);
    }

    function jumpToMatch(delta) {
      if (state.searchTimer !== null) {
        applySearchNow();
      }
      if (!store.matcher.active || store.matchLen === 0) return;

      var step = store.stepMatch(delta);
      if (step.filteredIndex < 0) return;

      unstick();
      var metrics = virtualizer.getMetrics(store.filteredLen);
      var centeredVirt = step.filteredIndex * VirtMod.ROW_HEIGHT -
        Math.max(0, (metrics.viewportHeight - VirtMod.ROW_HEIGHT) / 2);
      var targetVirt = clamp(centeredVirt, 0, metrics.maxVirt);
      var targetPhys = VirtMod.virtToPhysScrollTop(targetVirt, metrics);

      state.pendingScrollToTop = targetPhys;
      flushRender();
      announce('Match ' + (step.cursor + 1) + ' of ' + store.matchLen + ' rows.');
    }

    function clearBuffer() {
      store.clear();
      state.selectedId = -1;
      state.unseenCount = 0;
      state.isSticky = true;
      state.pendingScrollToTop = 0;
      if (el.inspectorText) {
        el.inspectorText.textContent = 'Select a log row to inspect full payload (auto-scroll stays active).';
      }
      if (el.btnCopyRow) el.btnCopyRow.disabled = true;
      updateSparkline();
      flushRender();
      announce('Log buffer cleared.');
    }

    // --- Event Listeners ---
    function onScroll() {
      if (el.colHeader) {
        el.colHeader.scrollLeft = el.viewport.scrollLeft || 0;
      }
      var currentTop = el.viewport.scrollTop || 0;
      var metrics = virtualizer.getMetrics(store.filteredLen);

      if (state.lastProgrammaticTop !== null) {
        if (currentTop < state.lastProgrammaticTop - 2) {
          // User scrolled upward faster than our programmatic tail write.
          state.isSticky = false;
          state.pendingScrollToBottom = false;
          state.lastProgrammaticTop = null;
          scheduleRender(false);
          return;
        }
        if (Math.abs(currentTop - state.lastProgrammaticTop) <= 2) {
          state.lastProgrammaticTop = null;
          scheduleRender(false);
          return;
        }
        state.lastProgrammaticTop = null;
      }

      if (metrics.maxPhys - currentTop <= 4) {
        if (!state.isSticky) {
          state.isSticky = true;
          state.unseenCount = 0;
        }
      } else if (state.isSticky) {
        state.isSticky = false;
      }

      scheduleRender(false);
    }

    function onWheel(e) {
      if (e && e.deltaY < 0) {
        unstick();
      }
    }

    function onTouchStart(e) {
      if (e && e.touches && e.touches.length > 0) {
        state.touchStartY = e.touches[0].clientY;
      }
    }

    function onTouchMove(e) {
      if (state.touchStartY === null || !e || !e.touches || e.touches.length === 0) return;
      // Finger moving down scrolls viewport content upward.
      if (e.touches[0].clientY > state.touchStartY + 4) {
        unstick();
      }
    }

    function onTouchEnd() {
      state.touchStartY = null;
    }

    function onPointerDown(e) {
      // Only treat pointerdown on the vertical scrollbar track/thumb as scroll intent.
      // Clicking inside a .log-row to inspect/copy MUST NOT pause auto-scroll.
      if (!e || e.target !== el.viewport) return;
      var clientW = el.viewport.clientWidth || 0;
      var offsetX = typeof e.offsetX === 'number' ? e.offsetX : 0;
      if (clientW > 0 && offsetX >= clientW) {
        unstick();
      }
    }

    function onKeyDown(e) {
      if (!e) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var target = e.target;
      var key = e.key;

      if (target === el.searchInput) {
        if (key === 'Enter') {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          jumpToMatch(e.shiftKey ? -1 : 1);
        } else if (key === 'Escape') {
          if (el.searchInput.value.length > 0) {
            el.searchInput.value = '';
            applySearchNow();
          } else if (typeof el.searchInput.blur === 'function') {
            el.searchInput.blur();
          }
        }
        return;
      }

      if (isFormControl(target)) {
        return;
      }

      var isViewportOrBody = !target || target === doc.body || target === doc.documentElement ||
        target === el.viewport || (typeof el.viewport.contains === 'function' && el.viewport.contains(target));

      if (key === '/') {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (el.searchInput && typeof el.searchInput.focus === 'function') {
          el.searchInput.focus();
          if (typeof el.searchInput.select === 'function') el.searchInput.select();
        }
      } else if (key === ' ' || key === 'Spacebar') {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        togglePause();
      } else if (key === 'Enter') {
        if (store.matcher.active && store.matchLen > 0) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          jumpToMatch(e.shiftKey ? -1 : 1);
        }
      } else if (isViewportOrBody && (key === 'ArrowUp' || key === 'PageUp' || key === 'Home')) {
        unstick();
      } else if (isViewportOrBody && key === 'End') {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        jumpToLatest();
      }
    }

    function onResize() {
      if (sparkline) sparkline.resize();
      updateSparkline();
      scheduleRender(false);
    }

    function onBtnRegex() {
      state.isRegex = !state.isRegex;
      if (el.btnRegex) {
        el.btnRegex.setAttribute('aria-pressed', state.isRegex ? 'true' : 'false');
        el.btnRegex.className = state.isRegex ? 'btn-toggle is-on' : 'btn-toggle';
      }
      applySearchNow();
    }

    function onBtnSearchClear() {
      if (el.searchInput) {
        el.searchInput.value = '';
        if (typeof el.searchInput.focus === 'function') el.searchInput.focus();
      }
      applySearchNow();
    }

    function onChipAll() {
      if (store.setLevelMask(StoreMod.ALL_LEVELS_MASK)) {
        if (!state.isSticky) state.unseenCount = 0;
        scheduleRender(false);
      }
    }

    function onCopyRow() {
      var entry = store.getRowByInternalId(state.selectedId);
      if (!entry || !el.btnCopyRow) return;
      var line = entry.seq + ' ' + VirtMod.formatTimestamp(entry.ts) + ' ' +
        entry.levelName + ' ' + entry.service + ' ' + entry.message;
      var nav = win.navigator;
      if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
        nav.clipboard.writeText(line).then(function () {
          if (state.destroyed) return;
          el.btnCopyRow.textContent = 'Copied';
          if (state.lastCopyTimer) clearTimeout(state.lastCopyTimer);
          state.lastCopyTimer = setTimeout(function () {
            if (state.destroyed) return;
            if (el.btnCopyRow) el.btnCopyRow.textContent = 'Copy';
          }, 1200);
        }, function () {
          if (state.destroyed) return;
          el.btnCopyRow.textContent = 'Copy Failed';
        });
      } else {
        el.btnCopyRow.textContent = 'Selected';
      }
    }

    var chipHandlers = [];
    for (var ci = 0; ci < 4; ci++) {
      chipHandlers[ci] = (function (lvl) {
        return function () {
          if (store.toggleLevel(lvl)) {
            if (!state.isSticky) state.unseenCount = 0;
            scheduleRender(false);
          }
        };
      })(ci);
    }

    function onBtnPause() { togglePause(); }
    function onBtnMatchPrev() { jumpToMatch(-1); }
    function onBtnMatchNext() { jumpToMatch(1); }
    function onSearchInput() {
      if (el.btnSearchClear) {
        el.btnSearchClear.hidden = !(el.searchInput && el.searchInput.value.length > 0);
      }
      scheduleSearch();
    }

    el.viewport.addEventListener('scroll', onScroll, { passive: true });
    el.viewport.addEventListener('wheel', onWheel, { passive: true });
    el.viewport.addEventListener('touchstart', onTouchStart, { passive: true });
    el.viewport.addEventListener('touchmove', onTouchMove, { passive: true });
    el.viewport.addEventListener('touchend', onTouchEnd, { passive: true });
    el.viewport.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.viewport.addEventListener('pointerdown', onPointerDown, { passive: true });
    doc.addEventListener('keydown', onKeyDown);
    if (typeof win.addEventListener === 'function') {
      win.addEventListener('resize', onResize);
    }

    if (el.btnPause) el.btnPause.addEventListener('click', onBtnPause);
    if (el.btnClear) el.btnClear.addEventListener('click', clearBuffer);
    if (el.btnJumpLatest) el.btnJumpLatest.addEventListener('click', jumpToLatest);
    if (el.chipAll) el.chipAll.addEventListener('click', onChipAll);
    for (var cj = 0; cj < 4; cj++) {
      if (el.chips[cj]) el.chips[cj].addEventListener('click', chipHandlers[cj]);
    }
    if (el.searchInput) el.searchInput.addEventListener('input', onSearchInput);
    if (el.btnRegex) el.btnRegex.addEventListener('click', onBtnRegex);
    if (el.btnSearchClear) el.btnSearchClear.addEventListener('click', onBtnSearchClear);
    if (el.btnMatchPrev) el.btnMatchPrev.addEventListener('click', onBtnMatchPrev);
    if (el.btnMatchNext) el.btnMatchNext.addEventListener('click', onBtnMatchNext);
    if (el.btnCopyRow) el.btnCopyRow.addEventListener('click', onCopyRow);

    // --- Stream Generator Hook ---
    var initialCount = typeof deps.initialCount === 'number' ? deps.initialCount : 50000;
    var ratePerSec = typeof deps.ratePerSec === 'number' ? deps.ratePerSec : 25;

    var generator = GenMod.create({
      initialCount: initialCount,
      ratePerSec: ratePerSec,
      seed: deps.seed,
      onInitial: function (entries) {
        store.appendBatch(entries, { isInitial: true });
        state.isSticky = true;
        state.unseenCount = 0;
        updateSparkline();
        flushRender();
      },
      onBatch: function (entries) {
        if (state.destroyed) return;
        var res = store.appendBatch(entries);
        if (!state.isSticky && res.addedFiltered > 0) {
          state.unseenCount += res.addedFiltered;
        }
        updateSparkline();
        scheduleRender(state.isSticky);
      }
    });

    generator.start();

    state.sparkTimer = setInterval(function () {
      if (state.destroyed || state.paused) return;
      updateSparkline(Date.now());
    }, 1000);

    function destroy() {
      state.destroyed = true;
      generator.stop();
      if (state.sparkTimer !== null) {
        clearInterval(state.sparkTimer);
        state.sparkTimer = null;
      }
      if (state.searchTimer !== null) {
        clearTimeout(state.searchTimer);
        state.searchTimer = null;
      }
      if (state.lastCopyTimer !== null) {
        clearTimeout(state.lastCopyTimer);
        state.lastCopyTimer = null;
      }
      if (state.rafId !== null) {
        cancelAF(state.rafId);
        state.rafId = null;
      }
      if (el.btnPause) el.btnPause.removeEventListener('click', onBtnPause);
      if (el.btnClear) el.btnClear.removeEventListener('click', clearBuffer);
      if (el.btnJumpLatest) el.btnJumpLatest.removeEventListener('click', jumpToLatest);
      if (el.chipAll) el.chipAll.removeEventListener('click', onChipAll);
      for (var ck = 0; ck < 4; ck++) {
        if (el.chips[ck]) el.chips[ck].removeEventListener('click', chipHandlers[ck]);
      }
      if (el.searchInput) el.searchInput.removeEventListener('input', onSearchInput);
      if (el.btnRegex) el.btnRegex.removeEventListener('click', onBtnRegex);
      if (el.btnSearchClear) el.btnSearchClear.removeEventListener('click', onBtnSearchClear);
      if (el.btnMatchPrev) el.btnMatchPrev.removeEventListener('click', onBtnMatchPrev);
      if (el.btnMatchNext) el.btnMatchNext.removeEventListener('click', onBtnMatchNext);
      if (el.btnCopyRow) el.btnCopyRow.removeEventListener('click', onCopyRow);
      el.viewport.removeEventListener('scroll', onScroll);
      el.viewport.removeEventListener('wheel', onWheel);
      el.viewport.removeEventListener('touchstart', onTouchStart);
      el.viewport.removeEventListener('touchmove', onTouchMove);
      el.viewport.removeEventListener('touchend', onTouchEnd);
      el.viewport.removeEventListener('touchcancel', onTouchEnd);
      el.viewport.removeEventListener('pointerdown', onPointerDown);
      doc.removeEventListener('keydown', onKeyDown);
      if (typeof win.removeEventListener === 'function') {
        win.removeEventListener('resize', onResize);
      }
      if (sparkline && typeof sparkline.destroy === 'function') {
        sparkline.destroy();
      }
      if (virtualizer && typeof virtualizer.destroy === 'function') {
        virtualizer.destroy();
      }
    }

    return {
      store: store,
      virtualizer: virtualizer,
      generator: generator,
      state: state,
      flushRender: flushRender,
      applySearchNow: applySearchNow,
      jumpToMatch: jumpToMatch,
      jumpToLatest: jumpToLatest,
      togglePause: togglePause,
      setPaused: setPaused,
      clearBuffer: clearBuffer,
      destroy: destroy
    };
  }

  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        if (!window.__logstreamInstance) {
          window.__logstreamInstance = init(document, window);
        }
      });
    } else if (!window.__logstreamInstance) {
      window.__logstreamInstance = init(document, window);
    }
  }

  return {
    init: init,
    fmtInt: fmtInt
  };
});
