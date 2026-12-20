(function () {
  'use strict';

  const C = window.PixelReplay.Constants;
  const History = window.PixelReplay.History;
  const Storage = window.PixelReplay.Storage;
  const Exporter = window.PixelReplay.Exporter;

  const gridEl = document.getElementById('pixel-grid');
  const paletteEl = document.getElementById('palette-grid');
  const pickerEl = document.getElementById('color-picker');
  const hexReadoutEl = document.getElementById('active-hex');
  const activeSwatchEl = document.getElementById('active-swatch');
  const toolBtns = {
    brush: document.getElementById('tool-brush'),
    eraser: document.getElementById('tool-eraser'),
    fill: document.getElementById('tool-fill')
  };
  const btnUndo = document.getElementById('btn-undo');
  const btnRedo = document.getElementById('btn-redo');
  const btnClear = document.getElementById('btn-clear');
  const btnReplay = document.getElementById('btn-replay');
  const btnStopReplay = document.getElementById('btn-stop-replay');
  const btnExport = document.getElementById('btn-export');
  const speedBtns = Array.from(document.querySelectorAll('.speed-btn'));
  const statPixels = document.getElementById('stat-pixels');
  const statUndo = document.getElementById('stat-undo');
  const statRedo = document.getElementById('stat-redo');
  const statReplay = document.getElementById('stat-replay');
  const coordReadout = document.getElementById('coord-readout');
  const progressBar = document.getElementById('replay-progress-bar');
  const statusBanner = document.getElementById('status-banner');
  const toastEl = document.getElementById('toast-live');

  const cellNodes = [];
  const swatchNodes = new Map();

  let state = History.createState();
  let activeTool = 'brush';
  let activeColor = C.DEFAULT_COLOR;
  let pointerIdActive = null;
  let toastTimer = null;
  let storageFallbackMsg = null;

  const replay = {
    active: false,
    speed: 1,
    timerId: null,
    runId: 0,
    cursor: 0,
    snapshot: []
  };

  function showToast(msg) {
    toastEl.textContent = msg;
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.textContent = '';
      toastTimer = null;
    }, 2400);
  }

  function showBanner(msg) {
    if (!msg) {
      statusBanner.hidden = true;
      statusBanner.textContent = '';
      return;
    }
    statusBanner.hidden = false;
    statusBanner.textContent = msg;
  }

  function persist() {
    const res = Storage.saveState(state);
    if (!res.ok) {
      if (storageFallbackMsg !== res.error) {
        storageFallbackMsg = res.error;
        showBanner(res.error);
      }
    } else if (storageFallbackMsg !== null) {
      storageFallbackMsg = null;
      showBanner('');
    }
  }

  function buildGrid() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < C.CELL_COUNT; i += 1) {
      const r = Math.floor(i / C.GRID_SIZE);
      const c = i % C.GRID_SIZE;
      const cell = document.createElement('div');
      cell.className = 'pixel-cell';
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('data-index', String(i));
      cell.setAttribute('data-row', String(r));
      cell.setAttribute('data-col', String(c));
      cell.setAttribute('aria-label', 'Cell ' + (c + 1) + ', ' + (r + 1));
      cellNodes.push(cell);
      frag.appendChild(cell);
    }
    gridEl.appendChild(frag);
  }

  function buildPalette() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < C.PALETTE.length; i += 1) {
      const hex = C.PALETTE[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.style.backgroundColor = hex;
      btn.setAttribute('data-color', hex);
      btn.setAttribute('aria-label', 'Color ' + hex);
      btn.setAttribute('aria-pressed', hex === activeColor ? 'true' : 'false');
      swatchNodes.set(hex, btn);
      frag.appendChild(btn);
    }
    paletteEl.appendChild(frag);
  }

  function paintCellDom(index, color) {
    const node = cellNodes[index];
    if (!node) return;
    if (color) {
      node.style.backgroundColor = color;
      node.classList.add('is-painted');
    } else {
      node.style.backgroundColor = '';
      node.classList.remove('is-painted');
    }
  }

  function renderAllCells(cellsArray) {
    for (let i = 0; i < C.CELL_COUNT; i += 1) {
      paintCellDom(i, cellsArray[i]);
    }
  }

  function updateControls() {
    const locked = replay.active;
    Object.keys(toolBtns).forEach(function (name) {
      const btn = toolBtns[name];
      btn.setAttribute('aria-pressed', name === activeTool ? 'true' : 'false');
      btn.disabled = locked;
    });
    pickerEl.disabled = locked;
    swatchNodes.forEach(function (btn) {
      btn.disabled = locked;
    });
    btnUndo.disabled = locked || state.undoStack.length === 0;
    btnRedo.disabled = locked || state.redoStack.length === 0;
    btnReplay.disabled = locked || state.replayLog.length === 0;
    btnReplay.hidden = locked;
    btnStopReplay.hidden = !locked;
    btnExport.disabled = locked;
    // Clear Board and Speed controls intentionally remain enabled during Replay (Q02).
    btnClear.disabled = false;

    gridEl.classList.toggle('is-replaying', locked);
    gridEl.setAttribute('aria-busy', locked ? 'true' : 'false');

    for (let i = 0; i < speedBtns.length; i += 1) {
      const sp = Number(speedBtns[i].getAttribute('data-speed'));
      speedBtns[i].setAttribute('aria-pressed', sp === replay.speed ? 'true' : 'false');
    }

    statPixels.textContent = String(History.countFilledCells(state.cells));
    statUndo.textContent = String(state.undoStack.length);
    statRedo.textContent = String(state.redoStack.length);
    statReplay.textContent = String(state.replayLog.length);
  }

  function setColor(hex) {
    const norm = History.normalizeColor(hex);
    if (!norm) return;
    activeColor = norm;
    pickerEl.value = norm.toLowerCase();
    hexReadoutEl.textContent = norm;
    activeSwatchEl.style.backgroundColor = norm;
    swatchNodes.forEach(function (btn, key) {
      btn.setAttribute('aria-pressed', key === norm ? 'true' : 'false');
    });
    if (activeTool === 'eraser') {
      setTool('brush');
    }
  }

  function setTool(tool) {
    if (replay.active || !toolBtns[tool]) return;
    activeTool = tool;
    updateControls();
  }

  function cellIndexFromEvent(event) {
    const hit =
      typeof document.elementFromPoint === 'function'
        ? document.elementFromPoint(event.clientX, event.clientY)
        : event.target;
    const cell = hit && typeof hit.closest === 'function' ? hit.closest('.pixel-cell') : null;
    if (cell && gridEl.contains(cell)) {
      const idx = Number(cell.getAttribute('data-index'));
      return Number.isInteger(idx) ? idx : -1;
    }
    return -1;
  }

  function updateCoordReadout(idx) {
    if (idx < 0 || idx >= C.CELL_COUNT) {
      coordReadout.textContent = 'X --  Y --';
      return;
    }
    const r = Math.floor(idx / C.GRID_SIZE) + 1;
    const c = (idx % C.GRID_SIZE) + 1;
    coordReadout.textContent = 'X ' + String(c).padStart(2, '0') + '  Y ' + String(r).padStart(2, '0');
  }

  function onGridPointerDown(event) {
    if (replay.active) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    const idx = cellIndexFromEvent(event);
    if (idx < 0) return;

    event.preventDefault();
    updateCoordReadout(idx);

    if (activeTool === 'fill') {
      const changes = History.computeFloodFillChanges(state.cells, idx, activeColor);
      if (changes.length > 0) {
        History.recordAction(state, {
          tool: 'fill',
          color: activeColor,
          changes
        });
        for (let i = 0; i < changes.length; i += 1) {
          paintCellDom(changes[i].index, changes[i].after);
        }
        persist();
        updateControls();
        showToast('Filled ' + changes.length + ' pixels.');
      }
      return;
    }

    pointerIdActive = event.pointerId;
    if (typeof gridEl.setPointerCapture === 'function') {
      try {
        gridEl.setPointerCapture(event.pointerId);
      } catch (_err) {
        // Ignore synthetic event capture errors.
      }
    }

    History.beginStroke(state, activeTool, activeColor);
    const entry = History.applyStrokeCell(state, idx);
    if (entry) paintCellDom(entry.index, entry.after);
  }

  function onGridPointerMove(event) {
    const idx = cellIndexFromEvent(event);
    updateCoordReadout(idx);
    if (replay.active || pointerIdActive === null || event.pointerId !== pointerIdActive) return;
    if (idx < 0) return;

    const entry = History.applyStrokeCell(state, idx);
    if (entry) paintCellDom(entry.index, entry.after);
  }

  function finishPointerStroke(event) {
    if (pointerIdActive === null) return;
    if (event && event.pointerId !== undefined && event.pointerId !== pointerIdActive) return;

    const pid = pointerIdActive;
    pointerIdActive = null;

    if (typeof gridEl.releasePointerCapture === 'function') {
      try {
        gridEl.releasePointerCapture(pid);
      } catch (_err) {
        // Ignore already-released capture.
      }
    }

    const committed = History.commitStroke(state);
    if (committed) {
      persist();
      updateControls();
    }
  }

  function stopReplay(restoreBoard) {
    if (replay.timerId !== null) {
      window.clearTimeout(replay.timerId);
      replay.timerId = null;
    }
    replay.runId += 1;
    const wasActive = replay.active;
    replay.active = false;
    replay.cursor = 0;
    replay.snapshot = [];
    progressBar.style.width = '0%';
    if (wasActive && restoreBoard) {
      renderAllCells(state.cells);
    }
    updateControls();
  }

  function scheduleNextReplayStep(runId) {
    if (!replay.active || runId !== replay.runId) return;
    const delay = C.REPLAY_SPEEDS[replay.speed] || C.REPLAY_SPEEDS[1];
    replay.timerId = window.setTimeout(function () {
      replay.timerId = null;
      if (!replay.active || runId !== replay.runId) return;

      if (replay.cursor >= replay.snapshot.length) {
        stopReplay(true);
        showToast('Replay complete.');
        return;
      }

      const step = replay.snapshot[replay.cursor++];
      paintCellDom(step.index, step.color);
      const pct = Math.round((replay.cursor / replay.snapshot.length) * 100);
      progressBar.style.width = pct + '%';

      scheduleNextReplayStep(runId);
    }, delay);
  }

  function startReplay() {
    if (replay.active || state.replayLog.length === 0) return;
    finishPointerStroke();
    replay.active = true;
    replay.runId += 1;
    replay.cursor = 0;
    replay.snapshot = state.replayLog.slice();
    progressBar.style.width = '0%';

    // Start from blank archival sheet without mutating state.cells or undoStack.
    renderAllCells(History.createEmptyCells());
    updateControls();
    scheduleNextReplayStep(replay.runId);
  }

  function setReplaySpeed(nextSpeed) {
    if (!C.REPLAY_SPEEDS[nextSpeed]) return;
    replay.speed = nextSpeed;
    // Live speed swap during active playback: cancel pending timer and reschedule immediately.
    if (replay.active) {
      if (replay.timerId !== null) {
        window.clearTimeout(replay.timerId);
        replay.timerId = null;
      }
      scheduleNextReplayStep(replay.runId);
      showToast('Replay speed set to ' + nextSpeed + 'x.');
    }
    updateControls();
  }

  function handleUndo() {
    if (replay.active) return;
    const popped = History.undo(state);
    if (!popped) return;
    renderAllCells(state.cells);
    persist();
    updateControls();
    showToast('Undid stroke (' + popped.changes.length + ' px).');
  }

  function handleRedo() {
    if (replay.active) return;
    const reapplied = History.redo(state);
    if (!reapplied) return;
    renderAllCells(state.cells);
    persist();
    updateControls();
    showToast('Redid stroke (' + reapplied.changes.length + ' px).');
  }

  function handleClear() {
    // Clearing mid-replay cancels playback immediately and cleanly before committing Clear.
    const wasReplaying = replay.active;
    if (wasReplaying) {
      stopReplay(false);
    }
    const cleared = History.applyClearBoard(state);
    renderAllCells(state.cells);
    if (cleared) {
      persist();
      showToast(wasReplaying ? 'Replay stopped and board cleared.' : 'Board cleared.');
    } else if (wasReplaying) {
      showToast('Replay stopped.');
    }
    updateControls();
  }

  function handleExportPng() {
    if (replay.active) return;
    Exporter.exportPng(state.cells, C.EXPORT_SCALE)
      .then(function () {
        showToast('Exported crisp 256x256 PNG.');
      })
      .catch(function () {
        showToast('PNG export failed in this browser.');
      });
  }

  function onKeyDown(event) {
    const target = event.target;
    const inInput =
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const k = event.key.toLowerCase();
      if (k === 'z' && !event.shiftKey) {
        event.preventDefault();
        handleUndo();
        return;
      }
      if (k === 'y' || (k === 'z' && event.shiftKey)) {
        event.preventDefault();
        handleRedo();
        return;
      }
      return;
    }

    if (inInput || event.ctrlKey || event.metaKey || event.altKey) return;
    const k = event.key.toLowerCase();
    if (k === 'b') {
      setTool('brush');
    } else if (k === 'e') {
      setTool('eraser');
    } else if (k === 'g') {
      setTool('fill');
    } else if (k === ' ' && (!target || target.tagName !== 'BUTTON')) {
      event.preventDefault();
      if (replay.active) stopReplay(true);
      else startReplay();
    }
  }

  function init() {
    buildGrid();
    buildPalette();

    const loaded = Storage.loadState();
    if (loaded.status === 'ok' && loaded.state) {
      state = loaded.state;
    } else {
      if (loaded.status === 'corrupt' || loaded.status === 'unavailable') {
        showBanner(loaded.error);
        if (loaded.status === 'unavailable') storageFallbackMsg = loaded.error;
      }
      if (loaded.status === 'empty') {
        History.loadSampleArtwork(state);
        persist();
      }
    }

    renderAllCells(state.cells);
    setColor(activeColor);
    updateControls();

    // Event delegation: ONLY 1 set of pointer listeners on the parent grid (never 256!)
    gridEl.addEventListener('pointerdown', onGridPointerDown);
    gridEl.addEventListener('pointermove', onGridPointerMove);
    gridEl.addEventListener('pointerup', finishPointerStroke);
    gridEl.addEventListener('pointercancel', finishPointerStroke);
    gridEl.addEventListener('pointerleave', function () {
      if (pointerIdActive === null) updateCoordReadout(-1);
    });
    // Safety net when mouse button is released completely outside the grid
    window.addEventListener('pointerup', finishPointerStroke);
    window.addEventListener('pointercancel', finishPointerStroke);
    window.addEventListener('blur', function () {
      finishPointerStroke();
    });

    paletteEl.addEventListener('click', function (event) {
      if (replay.active) return;
      const btn = event.target.closest('.swatch-btn');
      if (!btn) return;
      setColor(btn.getAttribute('data-color'));
    });

    pickerEl.addEventListener('input', function () {
      if (replay.active) return;
      setColor(pickerEl.value);
    });

    toolBtns.brush.addEventListener('click', function () { setTool('brush'); });
    toolBtns.eraser.addEventListener('click', function () { setTool('eraser'); });
    toolBtns.fill.addEventListener('click', function () { setTool('fill'); });
    btnUndo.addEventListener('click', handleUndo);
    btnRedo.addEventListener('click', handleRedo);
    btnClear.addEventListener('click', handleClear);
    btnReplay.addEventListener('click', startReplay);
    btnStopReplay.addEventListener('click', function () { stopReplay(true); });
    btnExport.addEventListener('click', handleExportPng);

    for (let i = 0; i < speedBtns.length; i += 1) {
      speedBtns[i].addEventListener('click', function () {
        setReplaySpeed(Number(this.getAttribute('data-speed')));
      });
    }

    window.addEventListener('keydown', onKeyDown);

    window.__PIXELREPLAY_DEBUG__ = Object.freeze({
      getState: function () {
        return {
          filled: History.countFilledCells(state.cells),
          undoDepth: state.undoStack.length,
          redoDepth: state.redoStack.length,
          replayLogLen: state.replayLog.length,
          isReplaying: replay.active,
          replaySpeed: replay.speed,
          replayCursor: replay.cursor
        };
      }
    });
  }

  init();
})();
