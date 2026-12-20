(function () {
  'use strict';

  const C = window.GateCraftConstants;
  const Symbols = window.GateCraftSymbols;
  const State = window.GateCraftState;
  const Sim = window.GateCraftSim;
  const Storage = window.GateCraftStorage;
  const Presets = window.GateCraftPresets;
  const Renderer = window.GateCraftRenderer;
  const Timing = window.GateCraftTiming;

  const els = {
    svg: document.getElementById('circuitSvg'),
    paletteBody: document.getElementById('paletteBody'),
    partsRail: document.getElementById('partsRail'),
    inspectorRail: document.getElementById('inspectorRail'),
    inspectorBody: document.getElementById('inspectorBody'),
    inspectorTag: document.getElementById('inspectorTag'),
    timingStrip: document.getElementById('timingStrip'),
    timingSvg: document.getElementById('timingSvg'),
    timingMeta: document.getElementById('timingMeta'),
    btnPlayPause: document.getElementById('btnPlayPause'),
    iconPlayPause: document.getElementById('iconPlayPause'),
    labelPlayPause: document.getElementById('labelPlayPause'),
    btnStep: document.getElementById('btnStep'),
    speedSlider: document.getElementById('speedSlider'),
    speedReadout: document.getElementById('speedReadout'),
    tickReadout: document.getElementById('tickReadout'),
    statusChip: document.getElementById('statusChip'),
    btnUndo: document.getElementById('btnUndo'),
    btnRedo: document.getElementById('btnRedo'),
    btnImport: document.getElementById('btnImport'),
    btnExport: document.getElementById('btnExport'),
    btnClear: document.getElementById('btnClear'),
    fileImport: document.getElementById('fileImport'),
    btnToggleParts: document.getElementById('btnToggleParts'),
    btnToggleTiming: document.getElementById('btnToggleTiming'),
    btnToggleInspector: document.getElementById('btnToggleInspector'),
    btnClearTiming: document.getElementById('btnClearTiming'),
    alertBanner: document.getElementById('alertBanner'),
    alertBannerText: document.getElementById('alertBannerText'),
    btnDismissAlert: document.getElementById('btnDismissAlert'),
    toastStack: document.getElementById('toastStack'),
    toastText: document.getElementById('toastText'),
    btnToastUndo: document.getElementById('btnToastUndo'),
    modeBadge: document.getElementById('modeBadge'),
  };

  let state = State.createEmptyState();
  let undoStack = [];
  let redoStack = [];
  let placingType = null;
  let isPlaying = false;
  let tickHz = C.DEFAULT_TICK_HZ;
  let playTimerId = null;
  let autosaveDebounceId = null;
  let toastTimerId = null;
  let storageFallbackMode = false;
  let storageFallbackMessage = '';
  let dragCtx = null;
  let inspectorRefs = null;
  let lastPointerSvgPt = null;

  const timing = Timing.createTimingDiagram(els.timingSvg, els.timingMeta);

  const renderer = Renderer.createRenderer(els.svg, {
    onGatePointerDown: handleGatePointerDown,
    onGateKeyDown: handleGateKeyDown,
    onWireClick: handleWireClick,
  });

  function showAlert(message, isError) {
    els.alertBannerText.textContent = message;
    els.alertBanner.classList.toggle('is-error', Boolean(isError));
    els.alertBanner.classList.remove('hidden');
  }

  function hideAlert() {
    els.alertBanner.classList.add('hidden');
  }

  function showToast(message, offerUndo) {
    if (toastTimerId !== null) {
      clearTimeout(toastTimerId);
    }
    els.toastText.textContent = message;
    els.btnToastUndo.classList.toggle('hidden', !offerUndo);
    els.toastStack.classList.remove('hidden');
    toastTimerId = setTimeout(function () {
      els.toastStack.classList.add('hidden');
      toastTimerId = null;
    }, 3600);
  }

  function updateModeBadge() {
    const modeActive = Boolean(placingType || state.pendingWireFrom);
    renderer.setModeActive(modeActive);
    if (placingType) {
      els.modeBadge.textContent = `Placing ${placingType} — click grid to place (Esc cancels)`;
      els.modeBadge.classList.remove('hidden');
    } else if (state.pendingWireFrom) {
      const g = state.gates.get(state.pendingWireFrom.gateId);
      const name = g ? (typeof g.label === 'string' && g.label.trim()) || g.id : state.pendingWireFrom.gateId;
      els.modeBadge.textContent = `Wiring from ${name} — click an input pin (Esc cancels)`;
      els.modeBadge.classList.remove('hidden');
    } else {
      els.modeBadge.classList.add('hidden');
    }
  }

  function clientToSvgPoint(clientX, clientY) {
    const ctm = els.svg.getScreenCTM();
    if (!ctm) return null;
    const inv = ctm.inverse();
    if (typeof DOMPoint === 'function') {
      const pt = new DOMPoint(clientX, clientY);
      return pt.matrixTransform(inv);
    }
    const pt = els.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    return pt.matrixTransform(inv);
  }

  function svgToGridCell(svgPt, type) {
    const def = C.GATE_DEFS[type];
    const gx = Math.floor(svgPt.x / C.CELL - (def ? def.w / 2 : 0) + 0.5);
    const gy = Math.floor(svgPt.y / C.CELL - (def ? def.h / 2 : 0) + 0.5);
    return State.clampGridPos(type, gx, gy);
  }

  function cancelActiveDrag() {
    if (!dragCtx) return;
    const pointerId = dragCtx.pointerId;
    dragCtx = null;
    try {
      if (els.svg.hasPointerCapture && els.svg.hasPointerCapture(pointerId)) {
        els.svg.releasePointerCapture(pointerId);
      }
    } catch (_err) {
      // Ignore release errors on lost pointer.
    }
  }

  function persistImmediate() {
    if (autosaveDebounceId !== null) {
      clearTimeout(autosaveDebounceId);
      autosaveDebounceId = null;
    }
    const res = Storage.saveToStorage(state);
    if (!res.ok) {
      const prevMessage = storageFallbackMessage;
      const wasFallback = storageFallbackMode;
      storageFallbackMode = true;
      storageFallbackMessage = res.error;
      if (!wasFallback || prevMessage !== res.error) {
        showAlert(res.error, false);
      }
    } else if (storageFallbackMode) {
      storageFallbackMode = false;
      storageFallbackMessage = '';
      hideAlert();
    }
  }

  function persistDebounced() {
    if (autosaveDebounceId !== null) return;
    autosaveDebounceId = setTimeout(function () {
      autosaveDebounceId = null;
      persistImmediate();
    }, 500);
  }

  function pushUndoSnapshot() {
    undoStack.push(State.snapshotState(state));
    if (undoStack.length > C.MAX_UNDO) {
      undoStack.shift();
    }
    redoStack = [];
    syncHistoryButtons();
  }

  function syncHistoryButtons() {
    els.btnUndo.disabled = undoStack.length === 0;
    els.btnRedo.disabled = redoStack.length === 0;
  }

  function performUndo() {
    if (undoStack.length === 0) return;
    cancelActiveDrag();
    redoStack.push(State.snapshotState(state));
    const snap = undoStack.pop();
    State.restoreSnapshot(state, snap);
    placingType = null;
    renderer.hideGhost();
    renderer.hideDraftWire();
    timing.reset();
    timing.recordTick(state);
    syncHistoryButtons();
    persistImmediate();
    refreshAll();
    showToast('Undid last change.', false);
  }

  function performRedo() {
    if (redoStack.length === 0) return;
    cancelActiveDrag();
    undoStack.push(State.snapshotState(state));
    const snap = redoStack.pop();
    State.restoreSnapshot(state, snap);
    placingType = null;
    renderer.hideGhost();
    renderer.hideDraftWire();
    timing.reset();
    timing.recordTick(state);
    syncHistoryButtons();
    persistImmediate();
    refreshAll();
    showToast('Redid change.', false);
  }

  function syncTransportUI() {
    els.tickReadout.textContent = String(state.tick).padStart(4, '0');
    els.speedReadout.textContent = `${tickHz} Hz`;
    els.btnPlayPause.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
    els.labelPlayPause.textContent = isPlaying ? 'Pause' : 'Play';
    els.iconPlayPause.setAttribute(
      'd',
      isPlaying
        ? 'M 2.5 2 L 5 2 L 5 10 L 2.5 10 Z M 7 2 L 9.5 2 L 9.5 10 L 7 10 Z'
        : 'M 2.5 1.5 L 10.5 6 L 2.5 10.5 Z'
    );

    const status = state.status || 'STABLE';
    els.statusChip.textContent = status;
    els.statusChip.classList.remove('status-stable', 'status-prop', 'status-osc');
    if (status === 'PROP') {
      els.statusChip.classList.add('status-prop');
    } else if (status === 'OSC') {
      els.statusChip.classList.add('status-osc');
    } else {
      els.statusChip.classList.add('status-stable');
    }
  }

  function syncPaletteUI() {
    const buttons = els.paletteBody.querySelectorAll('.palette-item');
    buttons.forEach((btn) => {
      const t = btn.getAttribute('data-type');
      btn.setAttribute('aria-pressed', t === placingType ? 'true' : 'false');
    });
  }

  function createDomEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function renderInspector() {
    const body = els.inspectorBody;
    while (body.firstChild) {
      body.removeChild(body.firstChild);
    }
    inspectorRefs = null;

    const gate = state.selectedGateId ? state.gates.get(state.selectedGateId) : null;
    if (!gate) {
      els.inspectorTag.textContent = 'BOARD';

      const statsCard = createDomEl('div', 'insp-card');
      statsCard.appendChild(createDomEl('div', 'insp-desc', 'Select any gate on the grid to edit its label, probe waveforms, or view its truth table.'));
      const grid = createDomEl('div', 'insp-grid');

      const boardVals = {};
      const items = [
        ['gates', 'Gates', String(state.gates.size)],
        ['wires', 'Wires', String(state.wires.size)],
        ['tick', 'Tick', String(state.tick)],
        ['status', 'State', state.status || 'STABLE'],
      ];
      items.forEach(([key, k, v]) => {
        const box = createDomEl('div', 'stat-box');
        box.appendChild(createDomEl('div', 'stat-k', k));
        const valEl = createDomEl('div', 'stat-v', v);
        box.appendChild(valEl);
        grid.appendChild(box);
        boardVals[key] = valEl;
      });
      statsCard.appendChild(grid);
      body.appendChild(statsCard);

      const storeCard = createDomEl('div', 'insp-card');
      const sBox = createDomEl('div', 'stat-box');
      sBox.appendChild(createDomEl('div', 'stat-k', 'Storage'));
      const storageEl = createDomEl('div', 'stat-v', storageFallbackMode ? 'Memory Only' : 'localStorage');
      sBox.appendChild(storageEl);
      storeCard.appendChild(sBox);
      body.appendChild(storeCard);

      inspectorRefs = { mode: 'board', boardVals, storageEl };

      const keysCard = createDomEl('div', 'insp-card');
      keysCard.appendChild(createDomEl('div', 'palette-group-title', 'Shortcuts'));
      const list = createDomEl('div', 'shortcut-list');
      [
        ['Play / Pause', 'Space'],
        ['Single-Step', 'S'],
        ['Delete Selected', 'Del'],
        ['Cancel Mode', 'Esc'],
        ['Undo / Redo', 'Ctrl+Z / Y'],
        ['Nudge Gate', 'Arrows'],
      ].forEach(([desc, key]) => {
        const row = createDomEl('div', 'shortcut-row');
        row.appendChild(createDomEl('span', '', desc));
        row.appendChild(createDomEl('span', 'mono', key));
        list.appendChild(row);
      });
      keysCard.appendChild(list);
      body.appendChild(keysCard);
      return;
    }

    const def = C.GATE_DEFS[gate.type];
    els.inspectorTag.textContent = gate.id;

    // Header Card
    const headCard = createDomEl('div', 'insp-card');
    const head = createDomEl('div', 'insp-head');
    head.appendChild(createDomEl('span', 'insp-id', gate.id));
    head.appendChild(createDomEl('span', 'insp-type', gate.type));
    headCard.appendChild(head);
    headCard.appendChild(createDomEl('p', 'insp-desc', def.description));

    const labelField = createDomEl('div', 'insp-field');
    const labelFor = createDomEl('label', '', 'Label');
    labelFor.setAttribute('for', 'inspLabelInput');
    const labelInput = document.createElement('input');
    labelInput.id = 'inspLabelInput';
    labelInput.type = 'text';
    labelInput.maxLength = C.MAX_LABEL_LEN;
    labelInput.className = 'insp-input';
    labelInput.value = gate.label;
    let cancelLabel = false;
    const commitLabel = function (rebuildInspector) {
      if (cancelLabel) {
        cancelLabel = false;
        labelInput.value = gate.label;
        return;
      }
      const next = labelInput.value.trim() || gate.id;
      labelInput.value = next;
      if (next !== gate.label) {
        pushUndoSnapshot();
        gate.label = next;
        persistImmediate();
        renderer.render(state);
        timing.render(state);
        if (rebuildInspector) {
          renderInspector();
        }
      }
    };
    labelInput.addEventListener('blur', function () {
      commitLabel(false);
    });
    labelInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        commitLabel(true);
        labelInput.blur();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        cancelLabel = true;
        labelInput.value = gate.label;
        labelInput.blur();
      }
    });
    labelField.appendChild(labelFor);
    labelField.appendChild(labelInput);
    headCard.appendChild(labelField);

    const grid = createDomEl('div', 'insp-grid');
    const posBox = createDomEl('div', 'stat-box');
    posBox.appendChild(createDomEl('div', 'stat-k', 'Grid'));
    const posVal = createDomEl('div', 'stat-v', `${gate.gx}, ${gate.gy}`);
    posBox.appendChild(posVal);
    const outBox = createDomEl('div', 'stat-box');
    outBox.appendChild(createDomEl('div', 'stat-k', gate.type === 'LED' ? 'Lamp' : 'Output'));
    const outVal = createDomEl(
      'div',
      gate.outputValue ? 'stat-v is-high' : 'stat-v',
      gate.outputValue ? '1 HIGH' : '0 LOW'
    );
    outBox.appendChild(outVal);
    grid.appendChild(posBox);
    grid.appendChild(outBox);
    headCard.appendChild(grid);
    body.appendChild(headCard);

    let toggleBtn = null;
    let clockPhaseEl = null;
    let ttRows = null;

    // Type-Specific Controls
    if (gate.type === 'INPUT') {
      const ctrlCard = createDomEl('div', 'insp-card');
      toggleBtn = createDomEl(
        'button',
        gate.state ? 'btn btn-block' : 'btn btn-primary btn-block',
        gate.state ? 'Set LOW (0)' : 'Set HIGH (1)'
      );
      toggleBtn.type = 'button';
      toggleBtn.addEventListener('click', function () {
        pushUndoSnapshot();
        Sim.toggleInputGate(state, gate.id);
        timing.recordTick(state);
        persistImmediate();
        refreshAll();
      });
      ctrlCard.appendChild(toggleBtn);
      body.appendChild(ctrlCard);
    } else if (gate.type === 'CLOCK') {
      const ctrlCard = createDomEl('div', 'insp-card');
      const field = createDomEl('div', 'insp-field');
      const lbl = createDomEl('label', '', 'Half-Period (ticks)');
      lbl.setAttribute('for', 'inspClockPeriod');
      const inp = document.createElement('input');
      inp.id = 'inspClockPeriod';
      inp.type = 'number';
      inp.min = String(C.MIN_HALF_PERIOD);
      inp.max = String(C.MAX_HALF_PERIOD);
      inp.step = '1';
      inp.className = 'insp-input';
      inp.value = String(gate.halfPeriodTicks || C.DEFAULT_HALF_PERIOD);
      inp.addEventListener('change', function () {
        const raw = inp.value.trim();
        const parsed = /^\d+$/.test(raw) ? Number(raw) : NaN;
        if (!Number.isInteger(parsed) || parsed < C.MIN_HALF_PERIOD || parsed > C.MAX_HALF_PERIOD) {
          inp.value = String(gate.halfPeriodTicks || C.DEFAULT_HALF_PERIOD);
          return;
        }
        if (parsed === gate.halfPeriodTicks) {
          inp.value = String(parsed);
          return;
        }
        pushUndoSnapshot();
        gate.halfPeriodTicks = parsed;
        gate.tickCounter = (gate.tickCounter || 0) % parsed;
        persistImmediate();
        refreshAll();
      });
      field.appendChild(lbl);
      field.appendChild(inp);
      ctrlCard.appendChild(field);
      clockPhaseEl = createDomEl(
        'div',
        'insp-desc mono',
        `Phase counter: ${(gate.tickCounter || 0) + 1} / ${gate.halfPeriodTicks || C.DEFAULT_HALF_PERIOD}`
      );
      ctrlCard.appendChild(clockPhaseEl);
      body.appendChild(ctrlCard);
    }

    // Truth Table (for combinational gates & LED)
    const tt = Symbols.TRUTH_TABLES[gate.type];
    if (tt) {
      const ttCard = createDomEl('div', 'insp-card');
      ttCard.appendChild(createDomEl('div', 'palette-group-title', 'Truth Table'));
      const curInputs = Sim.readGateInputs(state, gate);
      const table = createDomEl('table', 'truth-table');
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      tt.headers.forEach((h) => htr.appendChild(createDomEl('th', '', h)));
      thead.appendChild(htr);
      table.appendChild(thead);
      const tbody = document.createElement('tbody');
      ttRows = [];
      tt.rows.forEach((row) => {
        const tr = document.createElement('tr');
        const matches = curInputs.every((v, idx) => row[idx] === v);
        if (matches) tr.className = 'is-active';
        row.forEach((cell) => tr.appendChild(createDomEl('td', '', String(cell))));
        tbody.appendChild(tr);
        ttRows.push({ tr, row });
      });
      table.appendChild(tbody);
      ttCard.appendChild(table);
      body.appendChild(ttCard);
    }

    inspectorRefs = {
      mode: 'gate',
      gateId: gate.id,
      gateType: gate.type,
      posVal,
      outVal,
      toggleBtn,
      clockPhaseEl,
      ttRows,
    };

    // Probe + Delete Card
    const actCard = createDomEl('div', 'insp-card');
    const probeLabel = createDomEl('label', 'probe-toggle');
    const probeChk = document.createElement('input');
    probeChk.type = 'checkbox';
    probeChk.checked = state.probes.includes(gate.id);
    probeChk.addEventListener('change', function () {
      if (probeChk.checked) {
        if (!state.probes.includes(gate.id)) {
          if (state.probes.length >= C.MAX_PROBES) {
            state.probes.shift();
          }
          state.probes.push(gate.id);
        }
      } else {
        state.probes = state.probes.filter((id) => id !== gate.id);
      }
      timing.recordTick(state);
      timing.render(state);
    });
    probeLabel.appendChild(probeChk);
    probeLabel.appendChild(createDomEl('span', '', 'Probe in Timing Strip'));
    actCard.appendChild(probeLabel);

    const delBtn = createDomEl('button', 'btn btn-danger-ghost btn-block', 'Delete Gate');
    delBtn.type = 'button';
    delBtn.addEventListener('click', function () {
      removeGateWithToast(gate.id);
    });
    actCard.appendChild(delBtn);
    body.appendChild(actCard);
  }

  function updateInspectorLiveValues() {
    if (!inspectorRefs) {
      renderInspector();
      return;
    }
    const gate = state.selectedGateId ? state.gates.get(state.selectedGateId) : null;
    if (!gate) {
      if (inspectorRefs.mode !== 'board') {
        renderInspector();
        return;
      }
      inspectorRefs.boardVals.gates.textContent = String(state.gates.size);
      inspectorRefs.boardVals.wires.textContent = String(state.wires.size);
      inspectorRefs.boardVals.tick.textContent = String(state.tick);
      inspectorRefs.boardVals.status.textContent = state.status || 'STABLE';
      inspectorRefs.storageEl.textContent = storageFallbackMode ? 'Memory Only' : 'localStorage';
      return;
    }
    if (
      inspectorRefs.mode !== 'gate' ||
      inspectorRefs.gateId !== gate.id ||
      inspectorRefs.gateType !== gate.type
    ) {
      renderInspector();
      return;
    }
    inspectorRefs.posVal.textContent = `${gate.gx}, ${gate.gy}`;
    inspectorRefs.outVal.textContent = gate.outputValue ? '1 HIGH' : '0 LOW';
    inspectorRefs.outVal.className = gate.outputValue ? 'stat-v is-high' : 'stat-v';
    if (inspectorRefs.toggleBtn) {
      inspectorRefs.toggleBtn.className = gate.state ? 'btn btn-block' : 'btn btn-primary btn-block';
      inspectorRefs.toggleBtn.textContent = gate.state ? 'Set LOW (0)' : 'Set HIGH (1)';
    }
    if (inspectorRefs.clockPhaseEl) {
      inspectorRefs.clockPhaseEl.textContent = `Phase counter: ${(gate.tickCounter || 0) + 1} / ${gate.halfPeriodTicks || C.DEFAULT_HALF_PERIOD}`;
    }
    if (inspectorRefs.ttRows) {
      const curInputs = Sim.readGateInputs(state, gate);
      inspectorRefs.ttRows.forEach(({ tr, row }) => {
        const matches = curInputs.every((v, idx) => row[idx] === v);
        tr.className = matches ? 'is-active' : '';
      });
    }
  }

  function refreshAll() {
    renderer.render(state);
    syncTransportUI();
    syncPaletteUI();
    updateModeBadge();
    renderInspector();
    timing.render(state);
  }

  function runSingleStep(fromPlayback) {
    Sim.stepSimulation(state);
    timing.recordTick(state);
    if (fromPlayback) {
      persistDebounced();
      renderer.render(state);
      syncTransportUI();
      updateInspectorLiveValues();
      timing.render(state);
    } else {
      persistImmediate();
      refreshAll();
    }
  }

  function stopPlayback() {
    isPlaying = false;
    if (playTimerId !== null) {
      clearInterval(playTimerId);
      playTimerId = null;
    }
    persistImmediate();
    syncTransportUI();
  }

  function startPlayback() {
    if (playTimerId !== null) {
      clearInterval(playTimerId);
    }
    isPlaying = true;
    const intervalMs = Math.max(50, Math.round(1000 / tickHz));
    playTimerId = setInterval(function () {
      runSingleStep(true);
    }, intervalMs);
    syncTransportUI();
  }

  function togglePlayback() {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  }

  function removeGateWithToast(gateId) {
    if (!state.gates.has(gateId)) return;
    if (dragCtx && dragCtx.gateId === gateId) {
      cancelActiveDrag();
    }
    const hadPendingFromGate = Boolean(
      state.pendingWireFrom && state.pendingWireFrom.gateId === gateId
    );
    pushUndoSnapshot();
    const res = State.deleteGate(state, gateId);
    if (!res) return;
    if (hadPendingFromGate || !state.pendingWireFrom) {
      renderer.hideDraftWire();
    }
    persistImmediate();
    refreshAll();
    const count = res.deletedWireIds.length;
    showToast(
      `Deleted ${res.deletedGate.id} and ${count} wire${count === 1 ? '' : 's'}.`,
      true
    );
  }

  function handleWireClick(ev, wireId) {
    ev.stopPropagation();
    if (placingType || state.pendingWireFrom) return;
    if (!state.wires.has(wireId)) return;
    pushUndoSnapshot();
    State.deleteWire(state, wireId);
    persistImmediate();
    refreshAll();
    showToast(`Deleted wire ${wireId}.`, true);
  }

  function handlePinInteraction(gateId, pinKind, pinId, pointerPt) {
    if (placingType) {
      placingType = null;
      renderer.hideGhost();
    }
    if (pinKind === 'out') {
      if (pointerPt) {
        lastPointerSvgPt = { x: pointerPt.x, y: pointerPt.y };
      }
      if (state.pendingWireFrom && state.pendingWireFrom.pinId === pinId) {
        state.pendingWireFrom = null;
        renderer.hideDraftWire();
      } else {
        state.pendingWireFrom = { gateId, pinId };
        state.selectedGateId = gateId;
        const fromGate = state.gates.get(gateId);
        if (fromGate) {
          const fromPos = renderer.getPinWorldPos(fromGate, pinId);
          renderer.showDraftWire(fromPos, pointerPt ? lastPointerSvgPt : fromPos);
        }
      }
      refreshAll();
      return;
    }

    // Clicked an input pin
    if (!state.pendingWireFrom) {
      showToast('Start a wire from an output pin (right side of a gate).', false);
      return;
    }

    const from = state.pendingWireFrom;
    const check = State.canAddWire(state, from.gateId, from.pinId, gateId, pinId);
    if (!check.ok) {
      showToast(check.reason, false);
      return;
    }

    pushUndoSnapshot();
    const added = State.addWire(state, from.gateId, from.pinId, gateId, pinId);
    state.pendingWireFrom = null;
    renderer.hideDraftWire();
    if (added.ok) {
      persistImmediate();
      refreshAll();
      showToast(`Connected ${added.wire.id}.`, true);
    }
  }

  function handleGatePointerDown(ev, gateId) {
    if (ev.button !== 0) return;

    // Check if user clicked on a pin hit target
    const pinGroup = ev.target.closest ? ev.target.closest('.pin-group') : null;
    if (pinGroup) {
      ev.stopPropagation();
      const pinKind = pinGroup.getAttribute('data-pin-kind');
      const pinId = pinGroup.getAttribute('data-pin-id');
      handlePinInteraction(gateId, pinKind, pinId, clientToSvgPoint(ev.clientX, ev.clientY));
      return;
    }

    // If currently placing a gate, cancel placement and consume click without overlapping
    if (placingType) {
      ev.stopPropagation();
      placingType = null;
      renderer.hideGhost();
      syncPaletteUI();
      updateModeBadge();
      return;
    }

    // Ignore body drags while finishing a wire
    if (state.pendingWireFrom) {
      ev.stopPropagation();
      return;
    }

    ev.stopPropagation();
    const gate = state.gates.get(gateId);
    if (!gate) return;

    const svgPt = clientToSvgPoint(ev.clientX, ev.clientY);
    if (!svgPt) return;

    state.selectedGateId = gateId;
    renderInspector();
    renderer.render(state);

    dragCtx = {
      gateId,
      pointerId: ev.pointerId,
      startClientX: ev.clientX,
      startClientY: ev.clientY,
      offsetX: svgPt.x - gate.gx * C.CELL,
      offsetY: svgPt.y - gate.gy * C.CELL,
      origGx: gate.gx,
      origGy: gate.gy,
      moved: false,
      snapshotBeforeMove: State.snapshotState(state),
    };

    try {
      els.svg.setPointerCapture(ev.pointerId);
    } catch (_err) {
      // Capture may fail on synthetic test events; graceful no-op.
    }
  }

  function handleGateKeyDown(ev, gateId) {
    if (ev.target && ev.target.classList && ev.target.classList.contains('pin-hit')) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        ev.stopPropagation();
        const pg = ev.target.closest('.pin-group');
        if (pg) {
          handlePinInteraction(gateId, pg.getAttribute('data-pin-kind'), pg.getAttribute('data-pin-id'));
        }
      }
      return;
    }

    const gate = state.gates.get(gateId);
    if (!gate) return;

    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      state.selectedGateId = gateId;
      if (gate.type === 'INPUT') {
        pushUndoSnapshot();
        Sim.toggleInputGate(state, gateId);
        timing.recordTick(state);
        persistImmediate();
      }
      refreshAll();
    } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault();
      ev.stopPropagation();
      removeGateWithToast(gateId);
    }
  }

  function finishDrag(ev, cancelled) {
    if (!dragCtx) return;
    const ctx = dragCtx;
    dragCtx = null;
    try {
      if (els.svg.hasPointerCapture && els.svg.hasPointerCapture(ctx.pointerId)) {
        els.svg.releasePointerCapture(ctx.pointerId);
      }
    } catch (_err) {
      // Ignore release errors on lost pointer.
    }

    const gate = state.gates.get(ctx.gateId);
    if (!gate) return;

    if (cancelled) {
      State.moveGate(state, ctx.gateId, ctx.origGx, ctx.origGy);
      renderer.render(state);
      return;
    }

    if (ctx.moved) {
      if (gate.gx !== ctx.origGx || gate.gy !== ctx.origGy) {
        undoStack.push(ctx.snapshotBeforeMove);
        if (undoStack.length > C.MAX_UNDO) undoStack.shift();
        redoStack = [];
        syncHistoryButtons();
        persistImmediate();
        renderInspector();
      }
    } else if (gate.type === 'INPUT') {
      pushUndoSnapshot();
      Sim.toggleInputGate(state, gate.id);
      timing.recordTick(state);
      persistImmediate();
      refreshAll();
    }
  }

  els.svg.addEventListener('pointermove', function (ev) {
    const svgPt = clientToSvgPoint(ev.clientX, ev.clientY);
    if (!svgPt) return;
    lastPointerSvgPt = { x: svgPt.x, y: svgPt.y };

    if (dragCtx) {
      const dist = Math.hypot(ev.clientX - dragCtx.startClientX, ev.clientY - dragCtx.startClientY);
      if (dist >= C.DRAG_THRESHOLD_PX) {
        dragCtx.moved = true;
      }
      if (dragCtx.moved) {
        const gate = state.gates.get(dragCtx.gateId);
        if (gate) {
          const nextGx = Math.round((svgPt.x - dragCtx.offsetX) / C.CELL);
          const nextGy = Math.round((svgPt.y - dragCtx.offsetY) / C.CELL);
          if (State.moveGate(state, gate.id, nextGx, nextGy)) {
            renderer.render(state);
          }
        }
      }
      return;
    }

    if (placingType) {
      const cell = svgToGridCell(svgPt, placingType);
      renderer.showGhost(placingType, cell.gx, cell.gy);
      return;
    }

    if (state.pendingWireFrom) {
      const fromGate = state.gates.get(state.pendingWireFrom.gateId);
      if (fromGate) {
        const fromPos = renderer.getPinWorldPos(fromGate, state.pendingWireFrom.pinId);
        renderer.showDraftWire(fromPos, { x: svgPt.x, y: svgPt.y });
      }
    }
  });

  els.svg.addEventListener('pointerup', function (ev) {
    if (dragCtx) {
      finishDrag(ev, false);
    }
  });

  els.svg.addEventListener('pointercancel', function (ev) {
    if (dragCtx) {
      finishDrag(ev, true);
    }
  });

  els.svg.addEventListener('pointerleave', function () {
    if (placingType) {
      renderer.hideGhost();
    }
  });

  els.svg.addEventListener('pointerdown', function (ev) {
    if (ev.button !== 0) return;

    if (placingType) {
      const svgPt = clientToSvgPoint(ev.clientX, ev.clientY);
      if (!svgPt) return;
      const cell = svgToGridCell(svgPt, placingType);
      pushUndoSnapshot();
      const gate = State.createGate(state, placingType, cell.gx, cell.gy);
      state.selectedGateId = gate.id;
      const placedType = placingType;
      placingType = null;
      renderer.hideGhost();
      timing.recordTick(state);
      persistImmediate();
      refreshAll();
      showToast(`Placed ${placedType} (${gate.id}).`, true);
      return;
    }

    if (state.pendingWireFrom) {
      state.pendingWireFrom = null;
      renderer.hideDraftWire();
      refreshAll();
      return;
    }

    if (state.selectedGateId !== null) {
      state.selectedGateId = null;
      refreshAll();
    }
  });

  function buildPalette() {
    const frag = document.createDocumentFragment();
    C.PALETTE_GROUPS.forEach((group) => {
      const section = createDomEl('div', 'palette-section');
      section.appendChild(createDomEl('div', 'palette-group-title', group.label));
      const grid = createDomEl('div', 'palette-grid');

      group.types.forEach((type) => {
        const def = C.GATE_DEFS[type];
        const btn = createDomEl('button', 'palette-item');
        btn.type = 'button';
        btn.setAttribute('data-type', type);
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('title', `Place ${def.name}: ${def.description}`);

        const icoSpec = Symbols.getPaletteIconDescriptors(type);
        const ico = Renderer.svgEl('svg', {
          class: 'palette-icon',
          viewBox: icoSpec.viewBox,
          'aria-hidden': 'true',
        });
        icoSpec.elements.forEach((elDesc) => {
          ico.appendChild(Renderer.svgEl(elDesc.tag, elDesc.attrs));
        });
        btn.appendChild(ico);

        const lbl = createDomEl('div', 'palette-label');
        lbl.appendChild(createDomEl('span', 'palette-name', def.name));
        lbl.appendChild(createDomEl('span', 'palette-sub', `${def.w}×${def.h}`));
        btn.appendChild(lbl);

        btn.addEventListener('click', function () {
          cancelActiveDrag();
          const hadPending = Boolean(state.pendingWireFrom);
          state.pendingWireFrom = null;
          renderer.hideDraftWire();
          placingType = placingType === type ? null : type;
          if (!placingType) renderer.hideGhost();
          if (hadPending) renderer.render(state);
          syncPaletteUI();
          updateModeBadge();
        });

        grid.appendChild(btn);
      });

      section.appendChild(grid);
      frag.appendChild(section);
    });
    els.paletteBody.appendChild(frag);
  }

  function loadPresetCircuit(presetId) {
    const presetObj = Presets.getPreset(presetId);
    if (!presetObj) return;
    const imported = Storage.importCircuitIntoState(presetObj);
    if (!imported.ok) {
      showAlert(imported.error, true);
      return;
    }
    const keepGateSeq = state.nextGateSeq;
    const keepWireSeq = state.nextWireSeq;
    cancelActiveDrag();
    stopPlayback();
    pushUndoSnapshot();
    state = imported.state;
    state.nextGateSeq = Math.max(keepGateSeq, state.nextGateSeq);
    state.nextWireSeq = Math.max(keepWireSeq, state.nextWireSeq);
    placingType = null;
    renderer.hideGhost();
    renderer.hideDraftWire();
    timing.reset();
    timing.recordTick(state);
    persistImmediate();
    refreshAll();
    const meta = Presets.PRESET_LIST.find((p) => p.id === presetId);
    showToast(`Loaded ${meta ? meta.name : presetId} preset.`, true);
  }

  // Toolbar bindings
  els.btnPlayPause.addEventListener('click', togglePlayback);
  els.btnStep.addEventListener('click', function () {
    if (isPlaying) stopPlayback();
    runSingleStep(false);
  });

  els.speedSlider.addEventListener('input', function () {
    const val = parseInt(els.speedSlider.value, 10);
    if (Number.isInteger(val) && val >= C.MIN_TICK_HZ && val <= C.MAX_TICK_HZ) {
      tickHz = val;
      els.speedReadout.textContent = `${tickHz} Hz`;
      if (isPlaying) {
        startPlayback();
      }
    }
  });

  document.querySelectorAll('.btn-preset').forEach((btn) => {
    btn.addEventListener('click', function () {
      loadPresetCircuit(btn.getAttribute('data-preset'));
    });
  });

  els.btnUndo.addEventListener('click', performUndo);
  els.btnRedo.addEventListener('click', performRedo);

  els.btnExport.addEventListener('click', function () {
    try {
      const info = Storage.exportCircuitBlob(state);
      showToast(`Exported ${info.filename}.`, false);
    } catch (_err) {
      showAlert('Failed to export JSON file.', true);
    }
  });

  els.btnImport.addEventListener('click', function () {
    els.fileImport.value = '';
    els.fileImport.click();
  });

  els.fileImport.addEventListener('change', function () {
    const file = els.fileImport.files && els.fileImport.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showAlert('Import rejected: file exceeds 5 MB limit.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const imported = Storage.importCircuitIntoState(text);
      if (!imported.ok) {
        showAlert(`Import rejected: ${imported.error}`, true);
        return;
      }
      const keepGateSeq = state.nextGateSeq;
      const keepWireSeq = state.nextWireSeq;
      cancelActiveDrag();
      stopPlayback();
      pushUndoSnapshot();
      state = imported.state;
      state.nextGateSeq = Math.max(keepGateSeq, state.nextGateSeq);
      state.nextWireSeq = Math.max(keepWireSeq, state.nextWireSeq);
      placingType = null;
      renderer.hideGhost();
      renderer.hideDraftWire();
      timing.reset();
      timing.recordTick(state);
      if (!storageFallbackMode) {
        hideAlert();
      } else if (storageFallbackMessage) {
        showAlert(storageFallbackMessage, false);
      }
      persistImmediate();
      refreshAll();
      showToast(`Imported ${state.gates.size} gates and ${state.wires.size} wires.`, true);
    };
    reader.onerror = function () {
      showAlert('Could not read the selected file.', true);
    };
    reader.readAsText(file);
  });

  els.btnClear.addEventListener('click', function () {
    if (state.gates.size === 0 && state.wires.size === 0) return;
    cancelActiveDrag();
    stopPlayback();
    pushUndoSnapshot();
    const keepGateSeq = state.nextGateSeq;
    const keepWireSeq = state.nextWireSeq;
    state = State.createEmptyState();
    state.nextGateSeq = keepGateSeq;
    state.nextWireSeq = keepWireSeq;
    placingType = null;
    renderer.hideGhost();
    renderer.hideDraftWire();
    timing.reset();
    persistImmediate();
    refreshAll();
    showToast('Cleared board.', true);
  });

  els.btnToggleParts.addEventListener('click', function () {
    const collapsed = els.partsRail.classList.toggle('collapsed');
    els.btnToggleParts.setAttribute('aria-pressed', collapsed ? 'false' : 'true');
  });

  els.btnToggleInspector.addEventListener('click', function () {
    const collapsed = els.inspectorRail.classList.toggle('collapsed');
    els.btnToggleInspector.setAttribute('aria-pressed', collapsed ? 'false' : 'true');
  });

  els.btnToggleTiming.addEventListener('click', function () {
    const collapsed = els.timingStrip.classList.toggle('collapsed');
    els.btnToggleTiming.setAttribute('aria-pressed', collapsed ? 'false' : 'true');
    if (!collapsed) {
      timing.render(state);
    }
  });

  els.btnClearTiming.addEventListener('click', function () {
    timing.reset();
    timing.recordTick(state);
    timing.render(state);
  });

  els.btnDismissAlert.addEventListener('click', hideAlert);
  els.btnToastUndo.addEventListener('click', function () {
    els.toastStack.classList.add('hidden');
    performUndo();
  });

  // Global keyboard shortcuts
  window.addEventListener('keydown', function (ev) {
    const tag = ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : '';
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';
    const isButtonLike =
      tag === 'button' ||
      tag === 'a' ||
      (ev.target && ev.target.getAttribute && ev.target.getAttribute('role') === 'button');

    if (ev.key === 'Escape') {
      let acted = false;
      if (placingType) {
        placingType = null;
        renderer.hideGhost();
        acted = true;
      }
      if (state.pendingWireFrom) {
        state.pendingWireFrom = null;
        renderer.hideDraftWire();
        acted = true;
      }
      if (!acted && isTyping && ev.target && typeof ev.target.blur === 'function') {
        ev.target.blur();
        return;
      }
      if (!acted && state.selectedGateId !== null && !isTyping) {
        state.selectedGateId = null;
        acted = true;
      }
      if (acted) {
        ev.preventDefault();
        refreshAll();
      }
      return;
    }

    if (isTyping) return;

    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
      ev.preventDefault();
      if (ev.shiftKey) {
        performRedo();
      } else {
        performUndo();
      }
      return;
    }

    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
      ev.preventDefault();
      performRedo();
      return;
    }

    if (ev.key === ' ') {
      if (isButtonLike) return;
      ev.preventDefault();
      togglePlayback();
      return;
    }

    if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && (ev.key.toLowerCase() === 's' || ev.key === '.')) {
      ev.preventDefault();
      if (isPlaying) stopPlayback();
      runSingleStep(false);
      return;
    }

    if ((ev.key === 'Delete' || ev.key === 'Backspace') && state.selectedGateId) {
      ev.preventDefault();
      removeGateWithToast(state.selectedGateId);
      return;
    }

    if (state.selectedGateId && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
      const gate = state.gates.get(state.selectedGateId);
      if (!gate) return;
      ev.preventDefault();
      const dx = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0;
      const dy = ev.key === 'ArrowUp' ? -1 : ev.key === 'ArrowDown' ? 1 : 0;
      const prevGx = gate.gx;
      const prevGy = gate.gy;
      const snap = State.snapshotState(state);
      if (State.moveGate(state, gate.id, prevGx + dx, prevGy + dy)) {
        undoStack.push(snap);
        if (undoStack.length > C.MAX_UNDO) undoStack.shift();
        redoStack = [];
        syncHistoryButtons();
        persistImmediate();
        refreshAll();
      }
    }
  });

  // Boot sequence
  function init() {
    buildPalette();

    const loaded = Storage.loadFromStorage();
    if (loaded.ok) {
      state = loaded.state;
    } else {
      if (loaded.fallback) {
        storageFallbackMode = true;
        storageFallbackMessage = loaded.error;
        showAlert(loaded.error, false);
      } else if (loaded.corrupt) {
        showAlert(`${loaded.error} Loaded SR-Latch preset instead.`, false);
      }
      const preset = Storage.importCircuitIntoState(Presets.getPreset('sr-latch'));
      if (preset.ok) {
        state = preset.state;
      }
    }

    timing.recordTick(state);
    syncHistoryButtons();
    refreshAll();
  }

  init();
})();
