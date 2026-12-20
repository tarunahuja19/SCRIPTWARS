(function (root, factory) {
  const constants =
    typeof module === 'object' && module.exports
      ? require('./constants.js')
      : root.GateCraftConstants;
  const stateMod =
    typeof module === 'object' && module.exports
      ? require('./state.js')
      : root.GateCraftState;
  const api = factory(constants, stateMod);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.GateCraftStorage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, State) {
  'use strict';

  const hasOwn = State.hasOwn;

  function isPlainObject(val) {
    if (val === null || typeof val !== 'object' || Array.isArray(val)) return false;
    const proto = Object.getPrototypeOf(val);
    return proto === Object.prototype || proto === null;
  }

  function hasReservedOwnKey(obj) {
    return C.RESERVED_IDS.some((key) => hasOwn(obj, key));
  }

  function isSafeBit(val) {
    return val === 0 || val === 1;
  }

  function isSafeSeqInt(val) {
    return typeof val === 'number' && Number.isSafeInteger(val) && val >= 0;
  }

  function extractTrailingNumber(id) {
    if (typeof id !== 'string') return -1;
    const match = /(\d+)$/.exec(id);
    if (!match) return -1;
    const n = Number(match[1]);
    if (Number.isSafeInteger(n) && n >= 0 && n < Number.MAX_SAFE_INTEGER) {
      return n;
    }
    return -1;
  }

  function isQuotaError(err, storageObj) {
    if (!err) return false;
    const name = err.name;
    const code = err.code;
    const nameMatch =
      name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
    const legacyCodeMatch =
      (code === 22 || code === 1014) &&
      storageObj &&
      typeof storageObj.length === 'number' &&
      storageObj.length !== 0;
    return nameMatch || Boolean(legacyCodeMatch);
  }

  /**
   * Strict JSON schema validator for GateCraft (Lite) circuits.
   * Rejects malformed, out-of-bounds, reserved-ID, duplicate-ID, wrong-direction,
   * dangling, or multi-driven circuits instead of silently clamping them.
   */
  function validateCircuitJSON(raw) {
    let data = raw;
    if (typeof raw === 'string') {
      if (raw.trim().length === 0) {
        return { ok: false, error: 'JSON file is empty.' };
      }
      try {
        data = JSON.parse(raw);
      } catch (_err) {
        return { ok: false, error: 'Invalid JSON syntax.' };
      }
    }

    if (!isPlainObject(data)) {
      return { ok: false, error: 'Circuit root must be a JSON object.' };
    }
    if (hasReservedOwnKey(data)) {
      return { ok: false, error: 'Circuit contains reserved object keys.' };
    }
    if (data.schemaVersion !== C.SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Unsupported schemaVersion (expected ${C.SCHEMA_VERSION}).`,
      };
    }
    if (!Array.isArray(data.gates) || !Array.isArray(data.wires)) {
      return { ok: false, error: 'Circuit must include "gates" and "wires" arrays.' };
    }

    let metaNextGateSeq = 1;
    let metaNextWireSeq = 1;
    let metaTick = 0;

    if (data.meta !== undefined) {
      if (!isPlainObject(data.meta) || hasReservedOwnKey(data.meta)) {
        return { ok: false, error: 'Circuit "meta" must be a plain object.' };
      }
      if (data.meta.nextGateSeq !== undefined) {
        if (!isSafeSeqInt(data.meta.nextGateSeq)) {
          return { ok: false, error: 'meta.nextGateSeq must be a non-negative safe integer.' };
        }
        metaNextGateSeq = Math.max(1, data.meta.nextGateSeq);
      }
      if (data.meta.nextWireSeq !== undefined) {
        if (!isSafeSeqInt(data.meta.nextWireSeq)) {
          return { ok: false, error: 'meta.nextWireSeq must be a non-negative safe integer.' };
        }
        metaNextWireSeq = Math.max(1, data.meta.nextWireSeq);
      }
      if (data.meta.tick !== undefined) {
        if (!isSafeSeqInt(data.meta.tick)) {
          return { ok: false, error: 'meta.tick must be a non-negative safe integer.' };
        }
        metaTick = data.meta.tick === 0 ? 0 : data.meta.tick;
      }
    }

    const gateMap = new Map();
    const usedIds = new Set();
    const usedPinIds = new Set();
    const normalizedGates = [];
    let maxGateSuffix = 0;
    let maxWireSuffix = 0;

    for (let i = 0; i < data.gates.length; i += 1) {
      const g = data.gates[i];
      if (!isPlainObject(g) || hasReservedOwnKey(g)) {
        return { ok: false, error: `Gate at index ${i} must be a valid object.` };
      }
      if (State.isReservedId(g.id)) {
        return { ok: false, error: `Gate at index ${i} has an invalid or reserved ID.` };
      }
      if (usedIds.has(g.id) || usedPinIds.has(g.id)) {
        return { ok: false, error: `Duplicate ID detected: "${g.id}".` };
      }
      if (typeof g.type !== 'string' || !hasOwn(C.GATE_DEFS, g.type)) {
        return { ok: false, error: `Gate "${g.id}" has unsupported type "${String(g.type)}".` };
      }

      const def = C.GATE_DEFS[g.type];
      const maxX = C.GRID_COLS - def.w;
      const maxY = C.GRID_ROWS - def.h;

      if (
        typeof g.gx !== 'number' ||
        !Number.isInteger(g.gx) ||
        g.gx < 0 ||
        g.gx > maxX
      ) {
        return {
          ok: false,
          error: `Gate "${g.id}" gx (${String(g.gx)}) is out of bounds [0..${maxX}].`,
        };
      }
      if (
        typeof g.gy !== 'number' ||
        !Number.isInteger(g.gy) ||
        g.gy < 0 ||
        g.gy > maxY
      ) {
        return {
          ok: false,
          error: `Gate "${g.id}" gy (${String(g.gy)}) is out of bounds [0..${maxY}].`,
        };
      }

      if (g.label !== undefined) {
        if (
          typeof g.label !== 'string' ||
          g.label.trim().length === 0 ||
          g.label.length > C.MAX_LABEL_LEN
        ) {
          return {
            ok: false,
            error: `Gate "${g.id}" label must be a non-empty string up to ${C.MAX_LABEL_LEN} chars.`,
          };
        }
      }

      if (g.outputValue !== undefined && !isSafeBit(g.outputValue)) {
        return { ok: false, error: `Gate "${g.id}" outputValue must be 0 or 1.` };
      }

      const defaultPins = State.getPinIds(g.id, g.type);
      let inputPinIds = defaultPins.inputPinIds;
      if (g.inputPinIds !== undefined) {
        if (!Array.isArray(g.inputPinIds) || g.inputPinIds.length !== def.inputs.length) {
          return {
            ok: false,
            error: `Gate "${g.id}" must declare exactly ${def.inputs.length} inputPinIds.`,
          };
        }
        inputPinIds = g.inputPinIds.slice();
      }

      let outputPinId = defaultPins.outputPinId;
      if (def.output === null) {
        if (g.outputPinId !== undefined && g.outputPinId !== null) {
          return { ok: false, error: `LED gate "${g.id}" must have outputPinId: null.` };
        }
        outputPinId = null;
      } else if (g.outputPinId !== undefined) {
        if (State.isReservedId(g.outputPinId)) {
          return { ok: false, error: `Gate "${g.id}" has an invalid or reserved outputPinId.` };
        }
        outputPinId = g.outputPinId;
      }

      usedIds.add(g.id);

      for (let p = 0; p < inputPinIds.length; p += 1) {
        const pinId = inputPinIds[p];
        if (State.isReservedId(pinId)) {
          return { ok: false, error: `Gate "${g.id}" has an invalid or reserved input pin ID.` };
        }
        if (usedPinIds.has(pinId) || usedIds.has(pinId)) {
          return { ok: false, error: `Duplicate or colliding pin ID: "${pinId}".` };
        }
        usedPinIds.add(pinId);
        const pinSuffix = extractTrailingNumber(pinId);
        if (pinSuffix > maxGateSuffix) maxGateSuffix = pinSuffix;
      }

      if (outputPinId !== null) {
        if (usedPinIds.has(outputPinId) || usedIds.has(outputPinId)) {
          return { ok: false, error: `Duplicate or colliding pin ID: "${outputPinId}".` };
        }
        usedPinIds.add(outputPinId);
        const outSuffix = extractTrailingNumber(outputPinId);
        if (outSuffix > maxGateSuffix) maxGateSuffix = outSuffix;
      }

      const gateObj = {
        id: g.id,
        type: g.type,
        label: g.label !== undefined ? g.label : g.id,
        gx: g.gx,
        gy: g.gy,
        inputPinIds,
        outputPinId,
        outputValue: g.outputValue !== undefined ? g.outputValue : 0,
      };

      if (g.type === 'INPUT') {
        if (g.state !== undefined && !isSafeBit(g.state) && typeof g.state !== 'boolean') {
          return { ok: false, error: `INPUT gate "${g.id}" state must be 0, 1, or boolean.` };
        }
        if (g.state !== undefined && g.outputValue !== undefined) {
          const stateBit = g.state ? 1 : 0;
          if (stateBit !== g.outputValue) {
            return {
              ok: false,
              error: `INPUT gate "${g.id}" state (${stateBit}) does not match outputValue (${g.outputValue}).`,
            };
          }
        }
        const s = g.state !== undefined ? (g.state ? 1 : 0) : gateObj.outputValue;
        gateObj.state = s;
        gateObj.outputValue = s;
      } else if (g.type === 'CLOCK') {
        const hp = g.halfPeriodTicks !== undefined ? g.halfPeriodTicks : C.DEFAULT_HALF_PERIOD;
        if (
          typeof hp !== 'number' ||
          !Number.isInteger(hp) ||
          hp < C.MIN_HALF_PERIOD ||
          hp > C.MAX_HALF_PERIOD
        ) {
          return {
            ok: false,
            error: `CLOCK gate "${g.id}" halfPeriodTicks must be an integer in [${C.MIN_HALF_PERIOD}..${C.MAX_HALF_PERIOD}].`,
          };
        }
        const tc = g.tickCounter !== undefined ? g.tickCounter : 0;
        if (typeof tc !== 'number' || !Number.isInteger(tc) || tc < 0 || tc >= hp) {
          return {
            ok: false,
            error: `CLOCK gate "${g.id}" tickCounter must be an integer in [0..${hp - 1}].`,
          };
        }
        gateObj.halfPeriodTicks = hp;
        gateObj.tickCounter = tc;
      }

      const suffix = extractTrailingNumber(g.id);
      if (suffix > maxGateSuffix) maxGateSuffix = suffix;

      gateMap.set(gateObj.id, gateObj);
      normalizedGates.push(gateObj);
    }

    const usedInputPins = new Set();
    const normalizedWires = [];

    for (let i = 0; i < data.wires.length; i += 1) {
      const w = data.wires[i];
      if (!isPlainObject(w) || hasReservedOwnKey(w)) {
        return { ok: false, error: `Wire at index ${i} must be a valid object.` };
      }
      if (State.isReservedId(w.id)) {
        return { ok: false, error: `Wire at index ${i} has an invalid or reserved ID.` };
      }
      if (usedIds.has(w.id) || usedPinIds.has(w.id)) {
        return { ok: false, error: `Duplicate or colliding wire ID: "${w.id}".` };
      }
      if (typeof w.fromGateId !== 'string' || !gateMap.has(w.fromGateId)) {
        return { ok: false, error: `Wire "${w.id}" references missing fromGateId.` };
      }
      if (typeof w.toGateId !== 'string' || !gateMap.has(w.toGateId)) {
        return { ok: false, error: `Wire "${w.id}" references missing toGateId.` };
      }

      const fromGate = gateMap.get(w.fromGateId);
      const toGate = gateMap.get(w.toGateId);

      if (fromGate.outputPinId === null || w.fromPinId !== fromGate.outputPinId) {
        return {
          ok: false,
          error: `Wire "${w.id}" fromPinId does not match output pin of "${fromGate.id}".`,
        };
      }
      if (typeof w.toPinId !== 'string' || !toGate.inputPinIds.includes(w.toPinId)) {
        return {
          ok: false,
          error: `Wire "${w.id}" toPinId does not match an input pin of "${toGate.id}".`,
        };
      }
      if (usedInputPins.has(w.toPinId)) {
        return {
          ok: false,
          error: `Multiple wires drive input pin "${w.toPinId}".`,
        };
      }
      if (w.value !== undefined && !isSafeBit(w.value)) {
        return { ok: false, error: `Wire "${w.id}" value must be 0 or 1.` };
      }

      usedIds.add(w.id);
      usedInputPins.add(w.toPinId);

      const suffix = extractTrailingNumber(w.id);
      if (suffix > maxWireSuffix) maxWireSuffix = suffix;

      normalizedWires.push({
        id: w.id,
        fromGateId: w.fromGateId,
        fromPinId: w.fromPinId,
        toGateId: w.toGateId,
        toPinId: w.toPinId,
        value: w.value !== undefined ? w.value : fromGate.outputValue,
      });
    }

    return {
      ok: true,
      circuit: {
        schemaVersion: C.SCHEMA_VERSION,
        meta: {
          nextGateSeq: Math.max(metaNextGateSeq, maxGateSuffix + 1),
          nextWireSeq: Math.max(metaNextWireSeq, maxWireSuffix + 1),
          tick: metaTick,
        },
        gates: normalizedGates,
        wires: normalizedWires,
      },
    };
  }

  function importCircuitIntoState(raw) {
    const result = validateCircuitJSON(raw);
    if (!result.ok) {
      return result;
    }

    const { circuit } = result;
    const nextState = State.createEmptyState();
    nextState.nextGateSeq = circuit.meta.nextGateSeq;
    nextState.nextWireSeq = circuit.meta.nextWireSeq;
    nextState.tick = circuit.meta.tick;

    for (const g of circuit.gates) {
      nextState.gates.set(g.id, State.cloneGate(g));
    }
    for (const w of circuit.wires) {
      nextState.wires.set(w.id, State.cloneWire(w));
    }

    State.rebuildIndexes(nextState);
    State.resetRecentStates(nextState);

    return { ok: true, state: nextState };
  }

  function getDefaultStorage() {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage;
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  function saveToStorage(state, storageOverride) {
    const storage = storageOverride !== undefined ? storageOverride : getDefaultStorage();
    if (!storage) {
      return {
        ok: false,
        fallback: true,
        reason: 'unavailable',
        error: 'localStorage is unavailable; running in memory-only mode.',
      };
    }

    try {
      const payload = JSON.stringify(State.serializeState(state));
      storage.setItem(C.STORAGE_KEY, payload);
      return { ok: true, fallback: false };
    } catch (err) {
      if (isQuotaError(err, storage)) {
        return {
          ok: false,
          fallback: true,
          reason: 'quota',
          error: 'localStorage quota exceeded; changes stay in memory until exported.',
        };
      }
      return {
        ok: false,
        fallback: true,
        reason: 'security',
        error: 'localStorage blocked by browser policy; running in memory-only mode.',
      };
    }
  }

  function loadFromStorage(storageOverride) {
    const storage = storageOverride !== undefined ? storageOverride : getDefaultStorage();
    if (!storage) {
      return {
        ok: false,
        empty: false,
        fallback: true,
        error: 'localStorage is unavailable; running in memory-only mode.',
      };
    }

    let raw = null;
    try {
      raw = storage.getItem(C.STORAGE_KEY);
    } catch (_err) {
      return {
        ok: false,
        empty: false,
        fallback: true,
        error: 'localStorage blocked by browser policy; running in memory-only mode.',
      };
    }

    if (raw === null || raw === '') {
      return { ok: false, empty: true, fallback: false };
    }

    const parsed = importCircuitIntoState(raw);
    if (!parsed.ok) {
      return {
        ok: false,
        empty: false,
        corrupt: true,
        fallback: false,
        error: `Saved board could not be loaded: ${parsed.error}`,
      };
    }

    return { ok: true, state: parsed.state, fallback: false };
  }

  function exportCircuitBlob(state) {
    const json = JSON.stringify(State.serializeState(state), null, 2);
    const filename = `gatecraft-circuit-t${state.tick}.json`;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    return { filename, bytes: blob.size };
  }

  return Object.freeze({
    isQuotaError,
    validateCircuitJSON,
    importCircuitIntoState,
    saveToStorage,
    loadFromStorage,
    exportCircuitBlob,
  });
});
