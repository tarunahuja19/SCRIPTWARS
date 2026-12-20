(function (root, factory) {
  const constants =
    typeof module === 'object' && module.exports
      ? require('./constants.js')
      : root.GateCraftConstants;
  const api = factory(constants);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.GateCraftState = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const RESERVED_SET = new Set(C.RESERVED_IDS);

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isReservedId(id) {
    if (typeof id !== 'string') return true;
    const trimmed = id.trim();
    if (trimmed.length === 0 || trimmed !== id || id.length > 80) return true;
    if (/[\x00-\x1F\x7F]/.test(id)) return true;
    if (RESERVED_SET.has(id)) return true;
    return false;
  }

  function createEmptyState() {
    return {
      gates: new Map(),
      wires: new Map(),
      inputPinToWire: new Map(),
      outputPinToWires: new Map(),
      nextGateSeq: 1,
      nextWireSeq: 1,
      tick: 0,
      status: 'STABLE',
      recentStates: [],
      selectedGateId: null,
      pendingWireFrom: null,
      probes: [],
    };
  }

  function getPinIds(gateId, type) {
    const def = C.GATE_DEFS[type];
    const inputPinIds = def.inputs.map((_, idx) => `${gateId}:in:${idx}`);
    const outputPinId = def.output ? `${gateId}:out` : null;
    return { inputPinIds, outputPinId };
  }

  function collectUsedPinIds(state) {
    const used = new Set();
    for (const gate of state.gates.values()) {
      for (const pinId of gate.inputPinIds) {
        used.add(pinId);
      }
      if (gate.outputPinId !== null) {
        used.add(gate.outputPinId);
      }
    }
    return used;
  }

  function collectUsedNodeIds(state) {
    const used = new Set();
    for (const gateId of state.gates.keys()) {
      used.add(gateId);
    }
    for (const wireId of state.wires.keys()) {
      used.add(wireId);
    }
    return used;
  }

  function allocateGateId(state, type) {
    const def = C.GATE_DEFS[type];
    if (!def) {
      throw new Error(`Unknown gate type: ${String(type)}`);
    }
    const usedPins = collectUsedPinIds(state);
    const usedIds = collectUsedNodeIds(state);

    let seq = Number.isSafeInteger(state.nextGateSeq) && state.nextGateSeq >= 1
      ? state.nextGateSeq
      : 1;
    let wrapped = false;

    while (true) {
      const candidate = `${def.prefix}${seq}`;
      const nextSeq = seq < Number.MAX_SAFE_INTEGER ? seq + 1 : 1;
      if (nextSeq === 1) {
        if (wrapped) {
          throw new Error('Exhausted safe gate ID sequence.');
        }
        wrapped = true;
      }
      seq = nextSeq;
      if (isReservedId(candidate)) continue;
      if (state.gates.has(candidate) || usedIds.has(candidate) || usedPins.has(candidate)) {
        continue;
      }
      const { inputPinIds, outputPinId } = getPinIds(candidate, type);
      let pinConflict = false;
      for (const pinId of inputPinIds) {
        if (usedPins.has(pinId) || usedIds.has(pinId)) {
          pinConflict = true;
          break;
        }
      }
      if (outputPinId !== null && (usedPins.has(outputPinId) || usedIds.has(outputPinId))) {
        pinConflict = true;
      }
      if (!pinConflict) {
        state.nextGateSeq = seq;
        return candidate;
      }
    }
  }

  function allocateWireId(state) {
    const usedPins = collectUsedPinIds(state);
    let seq = Number.isSafeInteger(state.nextWireSeq) && state.nextWireSeq >= 1
      ? state.nextWireSeq
      : 1;
    let wrapped = false;

    while (true) {
      const candidate = `W${seq}`;
      const nextSeq = seq < Number.MAX_SAFE_INTEGER ? seq + 1 : 1;
      if (nextSeq === 1) {
        if (wrapped) {
          throw new Error('Exhausted safe wire ID sequence.');
        }
        wrapped = true;
      }
      seq = nextSeq;
      if (isReservedId(candidate)) continue;
      if (state.wires.has(candidate) || state.gates.has(candidate) || usedPins.has(candidate)) {
        continue;
      }
      state.nextWireSeq = seq;
      return candidate;
    }
  }

  function clampGridPos(type, gx, gy) {
    const def = C.GATE_DEFS[type];
    if (!def) {
      return { gx: 0, gy: 0 };
    }
    const maxX = C.GRID_COLS - def.w;
    const maxY = C.GRID_ROWS - def.h;
    const rx = Number.isFinite(gx) ? Math.round(gx) : 0;
    const ry = Number.isFinite(gy) ? Math.round(gy) : 0;
    return {
      gx: Math.max(0, Math.min(maxX, rx)),
      gy: Math.max(0, Math.min(maxY, ry)),
    };
  }

  function serializeOutputSignature(state) {
    if (state.gates.size === 0) return '';
    const keys = Array.from(state.gates.keys()).sort();
    return keys.map((id) => `${id}=${state.gates.get(id).outputValue ? 1 : 0}`).join('|');
  }

  function resetRecentStates(state) {
    state.recentStates = state.gates.size > 0 ? [serializeOutputSignature(state)] : [];
  }

  function rebuildIndexes(state) {
    state.inputPinToWire = new Map();
    state.outputPinToWires = new Map();
    for (const wire of state.wires.values()) {
      state.inputPinToWire.set(wire.toPinId, wire.id);
      let outSet = state.outputPinToWires.get(wire.fromPinId);
      if (!outSet) {
        outSet = new Set();
        state.outputPinToWires.set(wire.fromPinId, outSet);
      }
      outSet.add(wire.id);
    }
  }

  function createGate(state, type, gx, gy, opts) {
    if (!hasOwn(C.GATE_DEFS, type)) {
      throw new Error(`Unsupported gate type: ${String(type)}`);
    }
    const options = opts && typeof opts === 'object' ? opts : {};
    const id = options.id && !isReservedId(options.id) ? options.id : allocateGateId(state, type);
    const pos = clampGridPos(type, gx, gy);
    const { inputPinIds, outputPinId } = getPinIds(id, type);

    const gate = {
      id,
      type,
      label: typeof options.label === 'string' ? options.label : id,
      gx: pos.gx,
      gy: pos.gy,
      inputPinIds,
      outputPinId,
      outputValue: options.outputValue ? 1 : 0,
    };

    if (type === 'INPUT') {
      const s = options.state ? 1 : 0;
      gate.state = s;
      gate.outputValue = s;
    } else if (type === 'CLOCK') {
      const hp = Number.isInteger(options.halfPeriodTicks)
        ? Math.max(C.MIN_HALF_PERIOD, Math.min(C.MAX_HALF_PERIOD, options.halfPeriodTicks))
        : C.DEFAULT_HALF_PERIOD;
      const tc = Number.isInteger(options.tickCounter)
        ? Math.max(0, Math.min(hp - 1, options.tickCounter))
        : 0;
      gate.halfPeriodTicks = hp;
      gate.tickCounter = tc;
    }

    state.gates.set(id, gate);
    resetRecentStates(state);
    return gate;
  }

  function moveGate(state, gateId, gx, gy) {
    const gate = state.gates.get(gateId);
    if (!gate) return false;
    const pos = clampGridPos(gate.type, gx, gy);
    const changed = gate.gx !== pos.gx || gate.gy !== pos.gy;
    gate.gx = pos.gx;
    gate.gy = pos.gy;
    return changed;
  }

  function canAddWire(state, fromGateId, fromPinId, toGateId, toPinId) {
    const fromGate = state.gates.get(fromGateId);
    const toGate = state.gates.get(toGateId);
    if (!fromGate || !toGate) {
      return { ok: false, reason: 'Endpoint gate no longer exists.' };
    }
    if (fromGate.outputPinId === null || fromGate.outputPinId !== fromPinId) {
      return { ok: false, reason: 'Wire must start from an output pin.' };
    }
    if (!toGate.inputPinIds.includes(toPinId)) {
      return { ok: false, reason: 'Wire must end at an input pin.' };
    }
    if (state.inputPinToWire.has(toPinId)) {
      return { ok: false, reason: 'Input pin is already driven by a wire.' };
    }
    return { ok: true };
  }

  function addWire(state, fromGateId, fromPinId, toGateId, toPinId) {
    const check = canAddWire(state, fromGateId, fromPinId, toGateId, toPinId);
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
    const fromGate = state.gates.get(fromGateId);
    const id = allocateWireId(state);
    const wire = {
      id,
      fromGateId,
      fromPinId,
      toGateId,
      toPinId,
      value: fromGate.outputValue ? 1 : 0,
    };
    state.wires.set(id, wire);
    state.inputPinToWire.set(toPinId, id);
    let outSet = state.outputPinToWires.get(fromPinId);
    if (!outSet) {
      outSet = new Set();
      state.outputPinToWires.set(fromPinId, outSet);
    }
    outSet.add(id);
    resetRecentStates(state);
    return { ok: true, wire };
  }

  function deleteWire(state, wireId) {
    const wire = state.wires.get(wireId);
    if (!wire) return null;
    state.wires.delete(wireId);
    if (state.inputPinToWire.get(wire.toPinId) === wireId) {
      state.inputPinToWire.delete(wire.toPinId);
    }
    const outSet = state.outputPinToWires.get(wire.fromPinId);
    if (outSet) {
      outSet.delete(wireId);
      if (outSet.size === 0) {
        state.outputPinToWires.delete(wire.fromPinId);
      }
    }
    resetRecentStates(state);
    return wire;
  }

  /**
   * Cascading gate deletion: removes the gate and every connected wire
   * (incoming, outgoing, and self-loops deduplicated via Set) with zero
   * dangling entries left in any graph index.
   */
  function deleteGate(state, gateId) {
    const gate = state.gates.get(gateId);
    if (!gate) return null;

    const attachedWireIds = new Set();

    for (const inPinId of gate.inputPinIds) {
      const inWireId = state.inputPinToWire.get(inPinId);
      if (inWireId !== undefined) {
        attachedWireIds.add(inWireId);
      }
    }

    if (gate.outputPinId !== null) {
      const outSet = state.outputPinToWires.get(gate.outputPinId);
      if (outSet) {
        for (const outWireId of outSet) {
          attachedWireIds.add(outWireId);
        }
      }
    }

    // Defensive sweep catches any wire pointing to this gate even if an index drifted.
    for (const wire of state.wires.values()) {
      if (wire.fromGateId === gateId || wire.toGateId === gateId) {
        attachedWireIds.add(wire.id);
      }
    }

    for (const wireId of attachedWireIds) {
      const wire = state.wires.get(wireId);
      if (wire) {
        if (state.inputPinToWire.get(wire.toPinId) === wireId) {
          state.inputPinToWire.delete(wire.toPinId);
        }
        const upstreamSet = state.outputPinToWires.get(wire.fromPinId);
        if (upstreamSet) {
          upstreamSet.delete(wireId);
          if (upstreamSet.size === 0) {
            state.outputPinToWires.delete(wire.fromPinId);
          }
        }
        state.wires.delete(wireId);
      }
    }

    for (const inPinId of gate.inputPinIds) {
      state.inputPinToWire.delete(inPinId);
    }
    if (gate.outputPinId !== null) {
      state.outputPinToWires.delete(gate.outputPinId);
    }

    state.gates.delete(gateId);

    if (state.selectedGateId === gateId) {
      state.selectedGateId = null;
    }
    if (state.pendingWireFrom && state.pendingWireFrom.gateId === gateId) {
      state.pendingWireFrom = null;
    }
    if (Array.isArray(state.probes)) {
      state.probes = state.probes.filter((id) => id !== gateId);
    }

    resetRecentStates(state);

    return {
      deletedGate: gate,
      deletedWireIds: Array.from(attachedWireIds),
    };
  }

  function cloneGate(gate) {
    const copy = {
      id: gate.id,
      type: gate.type,
      label: gate.label,
      gx: gate.gx,
      gy: gate.gy,
      inputPinIds: gate.inputPinIds.slice(),
      outputPinId: gate.outputPinId,
      outputValue: gate.outputValue ? 1 : 0,
    };
    if (gate.type === 'INPUT') {
      copy.state = gate.state ? 1 : 0;
    } else if (gate.type === 'CLOCK') {
      copy.halfPeriodTicks = gate.halfPeriodTicks;
      copy.tickCounter = gate.tickCounter;
    }
    return copy;
  }

  function cloneWire(wire) {
    return {
      id: wire.id,
      fromGateId: wire.fromGateId,
      fromPinId: wire.fromPinId,
      toGateId: wire.toGateId,
      toPinId: wire.toPinId,
      value: wire.value ? 1 : 0,
    };
  }

  function serializeState(state) {
    return {
      schemaVersion: C.SCHEMA_VERSION,
      meta: {
        nextGateSeq: state.nextGateSeq,
        nextWireSeq: state.nextWireSeq,
        tick: state.tick,
      },
      gates: Array.from(state.gates.values()).map(cloneGate),
      wires: Array.from(state.wires.values()).map(cloneWire),
    };
  }

  function snapshotState(state) {
    return {
      gates: Array.from(state.gates.values()).map(cloneGate),
      wires: Array.from(state.wires.values()).map(cloneWire),
      tick: state.tick,
      probes: Array.isArray(state.probes) ? state.probes.slice() : [],
    };
  }

  /**
   * Restores a deep-cloned snapshot for Undo/Redo.
   * Intentionally NEVER decrements state.nextGateSeq or state.nextWireSeq
   * so IDs remain strictly monotonic across history navigation.
   */
  function restoreSnapshot(state, snapshot) {
    state.gates = new Map();
    state.wires = new Map();
    for (const g of snapshot.gates) {
      state.gates.set(g.id, cloneGate(g));
    }
    for (const w of snapshot.wires) {
      state.wires.set(w.id, cloneWire(w));
    }
    rebuildIndexes(state);
    state.tick = Number.isSafeInteger(snapshot.tick) && snapshot.tick >= 0 ? snapshot.tick : 0;
    state.pendingWireFrom = null;
    if (state.selectedGateId && !state.gates.has(state.selectedGateId)) {
      state.selectedGateId = null;
    }
    state.probes = Array.isArray(snapshot.probes)
      ? snapshot.probes.filter((id) => state.gates.has(id))
      : [];
    state.status = 'STABLE';
    resetRecentStates(state);
  }

  return Object.freeze({
    hasOwn,
    isReservedId,
    createEmptyState,
    getPinIds,
    collectUsedPinIds,
    allocateGateId,
    allocateWireId,
    clampGridPos,
    serializeOutputSignature,
    resetRecentStates,
    rebuildIndexes,
    createGate,
    moveGate,
    canAddWire,
    addWire,
    deleteWire,
    deleteGate,
    cloneGate,
    cloneWire,
    serializeState,
    snapshotState,
    restoreSnapshot,
  });
});
