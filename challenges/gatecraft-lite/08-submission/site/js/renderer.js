(function (root, factory) {
  const constants =
    typeof module === 'object' && module.exports
      ? require('./constants.js')
      : root.GateCraftConstants;
  const symbols =
    typeof module === 'object' && module.exports
      ? require('./symbols.js')
      : root.GateCraftSymbols;
  const api = factory(constants, symbols);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.GateCraftRenderer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Symbols) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs, text) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const key of Object.keys(attrs)) {
        el.setAttribute(key, String(attrs[key]));
      }
    }
    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }
    return el;
  }

  function getPinWorldPos(gate, pinId) {
    const def = C.GATE_DEFS[gate.type];
    const baseX = gate.gx * C.CELL;
    const baseY = gate.gy * C.CELL;
    if (gate.outputPinId !== null && pinId === gate.outputPinId && def.output) {
      return { x: baseX + def.output.x, y: baseY + def.output.y };
    }
    const idx = gate.inputPinIds.indexOf(pinId);
    if (idx !== -1 && def.inputs[idx]) {
      return { x: baseX + def.inputs[idx].x, y: baseY + def.inputs[idx].y };
    }
    return { x: baseX, y: baseY };
  }

  /**
   * Builds a clean orthogonal Manhattan path with rounded corners.
   * Feedback wires (toX <= fromX + 12) automatically detour outside gate bodies
   * so SR-Latch cross-coupling, Ring Oscillators, and self-loops stay readable.
   */
  function buildOrthogonalPath(pts, radius, sharpFirstCorner) {
    if (pts.length < 2) return '';
    const clean = [pts[0]];
    for (let i = 1; i < pts.length; i += 1) {
      const prev = clean[clean.length - 1];
      if (Math.abs(pts[i].x - prev.x) > 0.5 || Math.abs(pts[i].y - prev.y) > 0.5) {
        clean.push(pts[i]);
      }
    }
    if (clean.length < 2) return '';

    const rMax = radius || 5;
    let d = `M ${clean[0].x} ${clean[0].y}`;
    for (let i = 1; i < clean.length - 1; i += 1) {
      if (sharpFirstCorner && i === 1) {
        d += ` L ${clean[i].x} ${clean[i].y}`;
        continue;
      }
      const p0 = clean[i - 1];
      const p1 = clean[i];
      const p2 = clean[i + 1];
      const dx1 = p1.x - p0.x;
      const dy1 = p1.y - p0.y;
      const dx2 = p2.x - p1.x;
      const dy2 = p2.y - p1.y;
      const len1 = Math.hypot(dx1, dy1);
      const len2 = Math.hypot(dx2, dy2);
      const r = Math.min(rMax, len1 * 0.45, len2 * 0.45);
      if (r < 1) {
        d += ` L ${p1.x} ${p1.y}`;
        continue;
      }
      const ax = p1.x - (dx1 / len1) * r;
      const ay = p1.y - (dy1 / len1) * r;
      const bx = p1.x + (dx2 / len2) * r;
      const by = p1.y + (dy2 / len2) * r;
      d += ` L ${ax} ${ay} Q ${p1.x} ${p1.y} ${bx} ${by}`;
    }
    const last = clean[clean.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
  }

  function getGateLabel(gate) {
    return (typeof gate.label === 'string' && gate.label.trim()) || gate.id;
  }

  function routeWire(fromPos, toPos, wire, state) {
    const x1 = fromPos.x;
    const y1 = fromPos.y;
    const x2 = toPos.x;
    const y2 = toPos.y;

    const fromGate = state ? state.gates.get(wire.fromGateId) : null;
    const toGate = state ? state.gates.get(wire.toGateId) : null;
    const isSelfLoop = wire && wire.fromGateId === wire.toGateId;
    const minEdgeX = -12;
    const maxEdgeX = C.BOARD_WIDTH + 12;

    if (isSelfLoop && fromGate) {
      const def = C.GATE_DEFS[fromGate.type];
      const topClear = fromGate.gy * C.CELL - 32;
      const loopY =
        topClear >= 14
          ? topClear
          : Math.min(C.BOARD_HEIGHT - 16, (fromGate.gy + def.h) * C.CELL + 24);
      const rightX = Math.min(maxEdgeX, x1 + 22);
      const leftX = Math.max(minEdgeX, x2 - 22);
      const pts = [
        { x: x1, y: y1 },
        { x: rightX, y: y1 },
        { x: rightX, y: loopY },
        { x: leftX, y: loopY },
        { x: leftX, y: y2 },
        { x: x2, y: y2 },
      ];
      return {
        d: buildOrthogonalPath(pts, 6, false),
        pts,
        radius: 6,
        mid: { x: (leftX + rightX) / 2, y: loopY },
        turn: { x: rightX, y: y1 },
        stubEndX: rightX,
      };
    }

    // Forward trace
    if (x2 > x1 + 18) {
      if (Math.abs(y2 - y1) < 2) {
        const pts = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
        return {
          d: `M ${x1} ${y1} L ${x2} ${y2}`,
          pts,
          radius: 0,
          mid: { x: (x1 + x2) / 2, y: y1 },
          turn: null,
          stubEndX: x2,
        };
      }
      // Spread parallel vertical transitions deterministically so diagonal buses don't collide.
      let laneShift = 0;
      if (wire && typeof wire.toPinId === 'string') {
        const pinIdx = wire.toPinId.endsWith(':1') ? 1 : 0;
        laneShift = pinIdx === 0 ? -12 : 12;
      }
      const midX = Math.max(x1 + 14, Math.min(x2 - 14, Math.round((x1 + x2) / 2 + laneShift)));
      const pts = [
        { x: x1, y: y1 },
        { x: midX, y: y1 },
        { x: midX, y: y2 },
        { x: x2, y: y2 },
      ];
      return {
        d: buildOrthogonalPath(pts, 5, false),
        pts,
        radius: 5,
        mid: { x: midX, y: (y1 + y2) / 2 },
        turn: { x: midX, y: y1 },
        stubEndX: midX,
      };
    }

    // Backward feedback trace (SR-Latch cross-coupling, Ring Oscillator, etc.)
    let rightX = Math.min(maxEdgeX, x1 + 26);
    let leftX = Math.max(minEdgeX, x2 - 26);
    let busY;

    if (Math.abs(y2 - y1) >= 96) {
      // Generous open horizontal channel between vertically separated rows (SR-Latch).
      const avgY = (y1 + y2) / 2;
      if (y1 > y2) {
        // Bottom-to-top cross wire
        busY = avgY - 12;
        rightX = Math.min(maxEdgeX - 6, x1 + 24);
        leftX = Math.max(minEdgeX + 6, x2 - 24);
      } else {
        // Top-to-bottom cross wire
        busY = avgY + 12;
        rightX = Math.min(maxEdgeX, x1 + 40);
        leftX = Math.max(minEdgeX, x2 - 40);
      }
    } else if (fromGate && toGate) {
      // Same-row feedback loop (Ring Oscillator): loop cleanly overhead.
      const minTop = Math.min(fromGate.gy, toGate.gy) * C.CELL;
      busY = minTop >= 92 ? minTop - 64 : Math.min(C.BOARD_HEIGHT - 24, Math.max(y1, y2) + 64);
    } else {
      busY = Math.max(24, Math.min(y1, y2) - 48);
    }

    const pts = [
      { x: x1, y: y1 },
      { x: rightX, y: y1 },
      { x: rightX, y: busY },
      { x: leftX, y: busY },
      { x: leftX, y: y2 },
      { x: x2, y: y2 },
    ];
    return {
      d: buildOrthogonalPath(pts, 6, false),
      pts,
      radius: 6,
      mid: { x: (leftX + rightX) / 2, y: busY },
      turn: { x: rightX, y: y1 },
      stubEndX: rightX,
    };
  }

  function createRenderer(svgRoot, handlers) {
    const layers = {
      grid: svgEl('g', { id: 'gridLayer', class: 'grid-layer' }),
      wireShadows: svgEl('g', { id: 'wireShadowsLayer', class: 'wire-shadows-layer' }),
      wires: svgEl('g', { id: 'wiresLayer', class: 'wires-layer' }),
      draft: svgEl('g', { id: 'draftLayer', class: 'draft-layer' }),
      gates: svgEl('g', { id: 'gatesLayer', class: 'gates-layer' }),
      overlay: svgEl('g', { id: 'overlayLayer', class: 'overlay-layer' }),
    };

    while (svgRoot.firstChild) {
      svgRoot.removeChild(svgRoot.firstChild);
    }
    svgRoot.appendChild(layers.grid);
    svgRoot.appendChild(layers.wireShadows);
    svgRoot.appendChild(layers.wires);
    svgRoot.appendChild(layers.draft);
    svgRoot.appendChild(layers.gates);
    svgRoot.appendChild(layers.overlay);

    const draftPath = svgEl('path', { class: 'wire-draft hidden' });
    layers.draft.appendChild(draftPath);

    const ghostRect = svgEl('rect', { class: 'ghost-plate hidden', rx: '10' });
    layers.overlay.appendChild(ghostRect);

    const wireNodes = new Map();
    const gateNodes = new Map();

    function buildGrid() {
      const frag = document.createDocumentFragment();
      // Minimalist matte PCB perfboard dot-matrix (replaces harsh cross-grid lines)
      for (let gx = 0; gx <= C.GRID_COLS; gx += 1) {
        const x = gx * C.CELL;
        const isMajorX = gx % 4 === 0;
        if (isMajorX && gx > 0 && gx < C.GRID_COLS) {
          frag.appendChild(svgEl('text', {
            x: x,
            y: 12,
            class: 'ruler-label ruler-top',
          }, String(gx)));
        }
        for (let gy = 0; gy <= C.GRID_ROWS; gy += 1) {
          const y = gy * C.CELL;
          const isMajor = isMajorX && gy % 4 === 0;
          frag.appendChild(svgEl('circle', {
            cx: x,
            cy: y,
            r: isMajor ? '1.6' : '0.85',
            class: isMajor ? 'grid-dot-major' : 'grid-dot-minor',
          }));
        }
      }
      for (let gy = 4; gy < C.GRID_ROWS; gy += 4) {
        frag.appendChild(svgEl('text', {
          x: -9,
          y: gy * C.CELL + 3,
          class: 'ruler-label ruler-left',
        }, String(gy)));
      }
      layers.grid.appendChild(frag);
    }

    function buildGateElement(gate) {
      const def = C.GATE_DEFS[gate.type];
      const w = def.w * C.CELL;
      const h = def.h * C.CELL;

      const g = svgEl('g', {
        class: 'gate',
        'data-gate-id': gate.id,
        transform: `translate(${gate.gx * C.CELL}, ${gate.gy * C.CELL})`,
        tabindex: '0',
        role: 'group',
      });

      const plate = svgEl('rect', {
        x: '1',
        y: '1',
        width: String(w - 2),
        height: String(h - 2),
        rx: '10',
        class: 'gate-plate',
      });
      g.appendChild(plate);

      const initialLabel = getGateLabel(gate);
      const refText = svgEl('text', {
        x: '5',
        y: '-5',
        class: 'gate-ref',
      }, initialLabel);
      g.appendChild(refText);

      const descriptors = Symbols.getSymbolDescriptors(gate.type);
      for (const desc of descriptors) {
        g.appendChild(svgEl(desc.tag, desc.attrs));
      }

      const dynamic = {
        refText,
        switchPuck: null,
        switchText: null,
        clockFill: null,
        ledText: null,
        outPipText: null,
        pinVisuals: new Map(),
        pinHits: new Map(),
        lastLabel: initialLabel,
      };

      if (gate.type === 'INPUT') {
        const puck = svgEl('circle', {
          cx: '23',
          cy: '24',
          r: '9.5',
          class: 'switch-puck',
        });
        const txt = svgEl('text', {
          x: '23',
          y: '24',
          class: 'switch-val',
        }, '0');
        g.appendChild(puck);
        g.appendChild(txt);
        dynamic.switchPuck = puck;
        dynamic.switchText = txt;
      } else if (gate.type === 'CLOCK') {
        const track = svgEl('rect', {
          x: '13',
          y: '31',
          width: '38',
          height: '4',
          rx: '2',
          class: 'clock-track',
        });
        const fill = svgEl('rect', {
          x: '13',
          y: '31',
          width: '0',
          height: '4',
          rx: '2',
          class: 'clock-fill',
        });
        g.appendChild(track);
        g.appendChild(fill);
        dynamic.clockFill = fill;
      } else if (gate.type === 'LED') {
        const halo = svgEl('circle', {
          cx: '28',
          cy: '24',
          r: '20',
          class: 'led-ring',
        });
        const txt = svgEl('text', {
          x: '28',
          y: '24',
          class: 'led-val',
        }, '0');
        g.appendChild(halo);
        g.appendChild(txt);
        dynamic.ledText = txt;
      } else {
        // Tiny rounded 0/1 output badge on logic gates
        const pipBg = svgEl('rect', {
          x: String(w - 19),
          y: String(h - 14),
          width: '14',
          height: '11',
          rx: '4',
          class: 'out-pip-bg',
        });
        const pipTxt = svgEl('text', {
          x: String(w - 12),
          y: String(h - 8.5),
          class: 'out-pip-txt',
        }, '0');
        g.appendChild(pipBg);
        g.appendChild(pipTxt);
        dynamic.outPipText = pipTxt;
      }

      // Input pins (visual r=4 + transparent r=11 click overlay)
      def.inputs.forEach((pt, idx) => {
        const pinId = gate.inputPinIds[idx];
        const pg = svgEl('g', {
          class: 'pin-group',
          'data-pin-kind': 'in',
          'data-gate-id': gate.id,
          'data-pin-id': pinId,
        });
        const vis = svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: '4',
          class: 'pin-visual',
        });
        const hit = svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: '11',
          class: 'pin-hit',
          role: 'button',
          tabindex: '0',
          'aria-label': `Input pin ${idx + 1} of ${initialLabel}`,
        });
        pg.appendChild(vis);
        pg.appendChild(hit);
        g.appendChild(pg);
        dynamic.pinVisuals.set(pinId, vis);
        dynamic.pinHits.set(pinId, { el: hit, kind: 'in', idx });
      });

      // Output pin (visual r=4 + transparent r=11 click overlay)
      if (def.output && gate.outputPinId !== null) {
        const pinId = gate.outputPinId;
        const pg = svgEl('g', {
          class: 'pin-group',
          'data-pin-kind': 'out',
          'data-gate-id': gate.id,
          'data-pin-id': pinId,
        });
        const vis = svgEl('circle', {
          cx: def.output.x,
          cy: def.output.y,
          r: '4',
          class: 'pin-visual',
        });
        const hit = svgEl('circle', {
          cx: def.output.x,
          cy: def.output.y,
          r: '11',
          class: 'pin-hit',
          role: 'button',
          tabindex: '0',
          'aria-label': `Output pin of ${initialLabel}`,
        });
        pg.appendChild(vis);
        pg.appendChild(hit);
        g.appendChild(pg);
        dynamic.pinVisuals.set(pinId, vis);
        dynamic.pinHits.set(pinId, { el: hit, kind: 'out', idx: 0 });
      }

      if (handlers) {
        g.addEventListener('pointerdown', (ev) => handlers.onGatePointerDown(ev, gate.id));
        g.addEventListener('keydown', (ev) => handlers.onGateKeyDown(ev, gate.id));
      }

      return { group: g, dynamic };
    }

    function buildWireElement(wire) {
      const g = svgEl('g', {
        class: 'wire-group',
        'data-wire-id': wire.id,
      });
      const shadow = svgEl('path', { class: 'wire-shadow', transform: 'translate(0, 2.5)' });
      const halo = svgEl('path', { class: 'wire-halo' });
      const line = svgEl('path', { class: 'wire-line' });
      const dot = svgEl('circle', { r: '3', class: 'wire-mid-dot hidden' });
      const hit = svgEl('path', {
        class: 'wire-hit',
        role: 'button',
        tabindex: '0',
        'aria-label': `Click to delete wire ${wire.id}`,
      });
      const spec = svgEl('path', { class: 'wire-spec' });
      const title = svgEl('title', null, `${wire.id}: ${wire.fromGateId} → ${wire.toGateId} (click to delete)`);
      hit.appendChild(title);

      g.appendChild(halo);
      g.appendChild(line);
      g.appendChild(dot);
      g.appendChild(hit);
      g.appendChild(spec);

      if (handlers) {
        hit.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
        });
        hit.addEventListener('click', (ev) => handlers.onWireClick(ev, wire.id));
        hit.addEventListener('keydown', (ev) => {
          if (
            ev.key === 'Enter' ||
            ev.key === ' ' ||
            ev.key === 'Delete' ||
            ev.key === 'Backspace'
          ) {
            ev.preventDefault();
            ev.stopPropagation();
            handlers.onWireClick(ev, wire.id);
          }
        });
      }

      return { group: g, shadow, halo, line, spec, dot, hit, title };
    }

    function getGateSignature(gate) {
      const outPart = gate.outputPinId === null ? '' : gate.outputPinId;
      return `${gate.type}\0${gate.inputPinIds.join('\0')}\0${outPart}`;
    }

    function syncGate(entry, gate, state) {
      const def = C.GATE_DEFS[gate.type];
      const isHigh = Boolean(gate.outputValue);
      const isSelected = state.selectedGateId === gate.id;
      const g = entry.group;
      const d = entry.dynamic;

      g.setAttribute('transform', `translate(${gate.gx * C.CELL}, ${gate.gy * C.CELL})`);
      g.classList.toggle('is-high', isHigh);
      g.classList.toggle('is-selected', isSelected);

      const displayLabel = getGateLabel(gate);
      if (d.refText.textContent !== displayLabel) {
        d.refText.textContent = displayLabel;
      }
      d.refText.setAttribute('y', gate.gy === 0 ? String(def.h * C.CELL + 11) : '-5');

      if (d.lastLabel !== displayLabel) {
        d.lastLabel = displayLabel;
        for (const pinHit of d.pinHits.values()) {
          pinHit.el.setAttribute(
            'aria-label',
            pinHit.kind === 'in'
              ? `Input pin ${pinHit.idx + 1} of ${displayLabel}`
              : `Output pin of ${displayLabel}`
          );
        }
      }

      g.setAttribute(
        'aria-label',
        `${gate.type} gate ${displayLabel} (${gate.id}), output ${isHigh ? 1 : 0}`
      );

      if (d.switchPuck && d.switchText) {
        const tx = isHigh ? 18 : 0;
        d.switchPuck.setAttribute('transform', `translate(${tx}, 0)`);
        d.switchText.setAttribute('x', String(isHigh ? 41 : 23));
        d.switchText.textContent = isHigh ? '1' : '0';
      }

      if (d.clockFill) {
        const hp = Math.max(1, gate.halfPeriodTicks || C.DEFAULT_HALF_PERIOD);
        const tc = gate.tickCounter || 0;
        const pct = Math.min(1, (tc + 1) / hp);
        d.clockFill.setAttribute('width', String(Math.round(38 * pct)));
      }

      if (d.ledText) {
        d.ledText.textContent = isHigh ? '1' : '0';
      }

      if (d.outPipText) {
        d.outPipText.textContent = isHigh ? '1' : '0';
      }

      for (const pinId of gate.inputPinIds) {
        const vis = d.pinVisuals.get(pinId);
        if (!vis) continue;
        const wireId = state.inputPinToWire.get(pinId);
        const wire = wireId !== undefined ? state.wires.get(wireId) : null;
        const pinHigh = Boolean(wire && wire.value);
        vis.classList.toggle('is-high', pinHigh);
        vis.classList.remove('is-pending');
      }

      if (gate.outputPinId !== null) {
        const vis = d.pinVisuals.get(gate.outputPinId);
        if (vis) {
          const isPending = Boolean(
            state.pendingWireFrom && state.pendingWireFrom.pinId === gate.outputPinId
          );
          vis.classList.toggle('is-high', isHigh);
          vis.classList.toggle('is-pending', isPending);
        }
      }
    }

    function syncWire(entry, wire, state, routeInfo, showJunctionDot) {
      const fromGate = state.gates.get(wire.fromGateId);
      const toGate = state.gates.get(wire.toGateId);
      if (!fromGate || !toGate || !routeInfo) return;

      const routed = routeInfo.routed;
      const isHigh = Boolean(wire.value);
      const fromLabel = getGateLabel(fromGate);
      const toLabel = getGateLabel(toGate);

      entry.shadow.setAttribute('d', routed.d);
      entry.halo.setAttribute('d', routed.d);
      entry.line.setAttribute('d', routed.d);
      entry.spec.setAttribute('d', routed.d);
      entry.hit.setAttribute('d', routed.d);
      entry.group.classList.toggle('is-high', isHigh);
      if (showJunctionDot && routed.turn) {
        entry.dot.setAttribute('cx', String(routed.turn.x));
        entry.dot.setAttribute('cy', String(routed.turn.y));
        entry.dot.classList.remove('hidden');
      } else {
        entry.dot.classList.add('hidden');
      }
      const label = `Wire ${wire.id} from ${fromLabel} to ${toLabel}, state ${isHigh ? 'HIGH (1)' : 'LOW (0)'}. Click to delete.`;
      entry.hit.setAttribute('aria-label', label);
      entry.title.textContent = `${wire.id}: ${fromLabel} → ${toLabel} [${isHigh ? 1 : 0}] (click to delete)`;
    }

    function render(state) {
      // Remove stale wires
      for (const [wireId, entry] of wireNodes) {
        if (!state.wires.has(wireId)) {
          if (entry.group.parentNode) {
            entry.group.parentNode.removeChild(entry.group);
          }
          if (entry.shadow.parentNode) {
            entry.shadow.parentNode.removeChild(entry.shadow);
          }
          wireNodes.delete(wireId);
        }
      }
      // Remove stale gates
      for (const [gateId, entry] of gateNodes) {
        if (!state.gates.has(gateId)) {
          if (entry.group.parentNode) {
            entry.group.parentNode.removeChild(entry.group);
          }
          gateNodes.delete(gateId);
        }
      }

      // Add/update gates (rebuild DOM if gate type or pin IDs changed for a reused ID)
      for (const gate of state.gates.values()) {
        const sig = getGateSignature(gate);
        let entry = gateNodes.get(gate.id);
        if (!entry || entry.signature !== sig) {
          if (entry && entry.group.parentNode) {
            entry.group.parentNode.removeChild(entry.group);
          }
          entry = buildGateElement(gate);
          entry.signature = sig;
          layers.gates.appendChild(entry.group);
          gateNodes.set(gate.id, entry);
        }
        syncGate(entry, gate, state);
      }

      // Precompute routes so junction dots render strictly at fan-out >= 2 branch points
      const wireRoutes = new Map();
      for (const wire of state.wires.values()) {
        const fromGate = state.gates.get(wire.fromGateId);
        const toGate = state.gates.get(wire.toGateId);
        if (!fromGate || !toGate) continue;
        const fromPos = getPinWorldPos(fromGate, wire.fromPinId);
        const toPos = getPinWorldPos(toGate, wire.toPinId);
        wireRoutes.set(wire.id, {
          fromPos,
          toPos,
          routed: routeWire(fromPos, toPos, wire, state),
        });
      }

      const activeJunctions = new Set();
      for (const wire of state.wires.values()) {
        const info = wireRoutes.get(wire.id);
        if (!info || !info.routed.turn) continue;
        const outSet = state.outputPinToWires.get(wire.fromPinId);
        if (!outSet || outSet.size < 2 || info.routed.turn.x <= info.fromPos.x + 4) continue;
        const tx = info.routed.turn.x;
        const ty = info.routed.turn.y;
        let sharedWithSibling = false;
        for (const otherId of outSet) {
          if (otherId === wire.id) continue;
          const otherInfo = wireRoutes.get(otherId);
          if (otherInfo && otherInfo.routed.stubEndX >= tx - 0.5) {
            sharedWithSibling = true;
            break;
          }
        }
        if (sharedWithSibling) {
          activeJunctions.add(`${wire.fromPinId}:${tx},${ty}`);
        }
      }

      const drawnJunctions = new Set();

      // Add/update wires
      for (const wire of state.wires.values()) {
        let entry = wireNodes.get(wire.id);
        if (!entry) {
          entry = buildWireElement(wire);
          layers.wireShadows.appendChild(entry.shadow);
          layers.wires.appendChild(entry.group);
          wireNodes.set(wire.id, entry);
        }
        const info = wireRoutes.get(wire.id);
        let showJunctionDot = false;
        if (info && info.routed.turn) {
          const jKey = `${wire.fromPinId}:${info.routed.turn.x},${info.routed.turn.y}`;
          if (activeJunctions.has(jKey)) {
            if (info.routed.pts && info.routed.radius > 0) {
              info.routed.d = buildOrthogonalPath(info.routed.pts, info.routed.radius, true);
            }
            if (!drawnJunctions.has(jKey)) {
              drawnJunctions.add(jKey);
              showJunctionDot = true;
            }
          }
        }
        syncWire(entry, wire, state, info, showJunctionDot);
      }
    }

    function showDraftWire(fromPos, toPos) {
      if (!fromPos || !toPos) {
        draftPath.classList.add('hidden');
        return;
      }
      const midX = (fromPos.x + toPos.x) / 2;
      const d = `M ${fromPos.x} ${fromPos.y} C ${midX} ${fromPos.y}, ${midX} ${toPos.y}, ${toPos.x} ${toPos.y}`;
      draftPath.setAttribute('d', d);
      draftPath.classList.remove('hidden');
    }

    function hideDraftWire() {
      draftPath.classList.add('hidden');
    }

    function showGhost(type, gx, gy) {
      const def = C.GATE_DEFS[type];
      if (!def) {
        ghostRect.classList.add('hidden');
        return;
      }
      ghostRect.setAttribute('x', String(gx * C.CELL));
      ghostRect.setAttribute('y', String(gy * C.CELL));
      ghostRect.setAttribute('width', String(def.w * C.CELL));
      ghostRect.setAttribute('height', String(def.h * C.CELL));
      ghostRect.classList.remove('hidden');
    }

    function hideGhost() {
      ghostRect.classList.add('hidden');
    }

    function setModeActive(active) {
      svgRoot.classList.toggle('is-mode-active', Boolean(active));
    }

    buildGrid();

    return {
      render,
      showDraftWire,
      hideDraftWire,
      showGhost,
      hideGhost,
      setModeActive,
      getPinWorldPos,
    };
  }

  return Object.freeze({
    svgEl,
    getPinWorldPos,
    routeWire,
    createRenderer,
  });
});
