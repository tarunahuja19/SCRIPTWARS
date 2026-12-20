(function (root, factory) {
  const constants =
    typeof module === 'object' && module.exports
      ? require('./constants.js')
      : root.GateCraftConstants;
  const api = factory(constants);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.GateCraftPresets = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  /**
   * Three pre-settled steady-state demo circuits (all valid against schemaVersion 1).
   * - sr-latch: Classic cross-coupled 2xNOR SR-Latch (S=0, R=0, Q=0, Q̄=1)
   *   R feeds U1 (top NOR -> Q) and S feeds U2 (bottom NOR -> Q̄) so
   *   SET (S=1, R=0) drives Q=1 and RESET (S=0, R=1) drives Q=0.
   * - half-adder: A=1, B=0 -> SUM=1, CARRY=0
   * - ring-osc: 3xNOT feedback loop seeded {0, 1, 0} for immediate traveling wave
   */
  const PRESET_BUILDERS = Object.freeze({
    'sr-latch': function () {
      return {
        schemaVersion: C.SCHEMA_VERSION,
        meta: { nextGateSeq: 7, nextWireSeq: 7, tick: 0 },
        gates: [
          { id: 'SW1', type: 'INPUT', label: 'R', gx: 6, gy: 6, inputPinIds: [], outputPinId: 'SW1:out', state: 0, outputValue: 0 },
          { id: 'SW2', type: 'INPUT', label: 'S', gx: 6, gy: 15, inputPinIds: [], outputPinId: 'SW2:out', state: 0, outputValue: 0 },
          { id: 'U1', type: 'NOR', label: 'U1', gx: 17, gy: 6, inputPinIds: ['U1:in:0', 'U1:in:1'], outputPinId: 'U1:out', outputValue: 0 },
          { id: 'U2', type: 'NOR', label: 'U2', gx: 17, gy: 15, inputPinIds: ['U2:in:0', 'U2:in:1'], outputPinId: 'U2:out', outputValue: 1 },
          { id: 'LED1', type: 'LED', label: 'Q', gx: 30, gy: 6, inputPinIds: ['LED1:in:0'], outputPinId: null, outputValue: 0 },
          { id: 'LED2', type: 'LED', label: 'Q\u0304', gx: 30, gy: 15, inputPinIds: ['LED2:in:0'], outputPinId: null, outputValue: 1 },
        ],
        wires: [
          { id: 'W1', fromGateId: 'SW1', fromPinId: 'SW1:out', toGateId: 'U1', toPinId: 'U1:in:0', value: 0 },
          { id: 'W2', fromGateId: 'SW2', fromPinId: 'SW2:out', toGateId: 'U2', toPinId: 'U2:in:1', value: 0 },
          { id: 'W3', fromGateId: 'U2', fromPinId: 'U2:out', toGateId: 'U1', toPinId: 'U1:in:1', value: 1 },
          { id: 'W4', fromGateId: 'U1', fromPinId: 'U1:out', toGateId: 'U2', toPinId: 'U2:in:0', value: 0 },
          { id: 'W5', fromGateId: 'U1', fromPinId: 'U1:out', toGateId: 'LED1', toPinId: 'LED1:in:0', value: 0 },
          { id: 'W6', fromGateId: 'U2', fromPinId: 'U2:out', toGateId: 'LED2', toPinId: 'LED2:in:0', value: 1 },
        ],
      };
    },

    'half-adder': function () {
      return {
        schemaVersion: C.SCHEMA_VERSION,
        meta: { nextGateSeq: 7, nextWireSeq: 7, tick: 0 },
        gates: [
          { id: 'SW1', type: 'INPUT', label: 'A', gx: 6, gy: 7, inputPinIds: [], outputPinId: 'SW1:out', state: 1, outputValue: 1 },
          { id: 'SW2', type: 'INPUT', label: 'B', gx: 6, gy: 14, inputPinIds: [], outputPinId: 'SW2:out', state: 0, outputValue: 0 },
          { id: 'U1', type: 'XOR', label: 'XOR', gx: 17, gy: 7, inputPinIds: ['U1:in:0', 'U1:in:1'], outputPinId: 'U1:out', outputValue: 1 },
          { id: 'U2', type: 'AND', label: 'AND', gx: 17, gy: 14, inputPinIds: ['U2:in:0', 'U2:in:1'], outputPinId: 'U2:out', outputValue: 0 },
          { id: 'LED1', type: 'LED', label: 'SUM', gx: 30, gy: 7, inputPinIds: ['LED1:in:0'], outputPinId: null, outputValue: 1 },
          { id: 'LED2', type: 'LED', label: 'CARRY', gx: 30, gy: 14, inputPinIds: ['LED2:in:0'], outputPinId: null, outputValue: 0 },
        ],
        wires: [
          { id: 'W1', fromGateId: 'SW1', fromPinId: 'SW1:out', toGateId: 'U1', toPinId: 'U1:in:0', value: 1 },
          { id: 'W2', fromGateId: 'SW2', fromPinId: 'SW2:out', toGateId: 'U1', toPinId: 'U1:in:1', value: 0 },
          { id: 'W3', fromGateId: 'SW1', fromPinId: 'SW1:out', toGateId: 'U2', toPinId: 'U2:in:0', value: 1 },
          { id: 'W4', fromGateId: 'SW2', fromPinId: 'SW2:out', toGateId: 'U2', toPinId: 'U2:in:1', value: 0 },
          { id: 'W5', fromGateId: 'U1', fromPinId: 'U1:out', toGateId: 'LED1', toPinId: 'LED1:in:0', value: 1 },
          { id: 'W6', fromGateId: 'U2', fromPinId: 'U2:out', toGateId: 'LED2', toPinId: 'LED2:in:0', value: 0 },
        ],
      };
    },

    'ring-osc': function () {
      return {
        schemaVersion: C.SCHEMA_VERSION,
        meta: { nextGateSeq: 5, nextWireSeq: 5, tick: 0 },
        gates: [
          { id: 'U1', type: 'NOT', label: 'U1', gx: 8, gy: 11, inputPinIds: ['U1:in:0'], outputPinId: 'U1:out', outputValue: 0 },
          { id: 'U2', type: 'NOT', label: 'U2', gx: 17, gy: 11, inputPinIds: ['U2:in:0'], outputPinId: 'U2:out', outputValue: 1 },
          { id: 'U3', type: 'NOT', label: 'U3', gx: 26, gy: 11, inputPinIds: ['U3:in:0'], outputPinId: 'U3:out', outputValue: 0 },
          { id: 'LED1', type: 'LED', label: 'OUT', gx: 34, gy: 11, inputPinIds: ['LED1:in:0'], outputPinId: null, outputValue: 0 },
        ],
        wires: [
          { id: 'W1', fromGateId: 'U1', fromPinId: 'U1:out', toGateId: 'U2', toPinId: 'U2:in:0', value: 0 },
          { id: 'W2', fromGateId: 'U2', fromPinId: 'U2:out', toGateId: 'U3', toPinId: 'U3:in:0', value: 1 },
          { id: 'W3', fromGateId: 'U3', fromPinId: 'U3:out', toGateId: 'U1', toPinId: 'U1:in:0', value: 0 },
          { id: 'W4', fromGateId: 'U3', fromPinId: 'U3:out', toGateId: 'LED1', toPinId: 'LED1:in:0', value: 0 },
        ],
      };
    },
  });

  const PRESET_LIST = Object.freeze([
    Object.freeze({ id: 'sr-latch', name: 'SR-Latch', subtitle: '2×NOR feedback' }),
    Object.freeze({ id: 'half-adder', name: 'Half Adder', subtitle: 'XOR + AND' }),
    Object.freeze({ id: 'ring-osc', name: 'Ring Osc', subtitle: '3×NOT loop' }),
  ]);

  function getPreset(id) {
    const builder = Object.prototype.hasOwnProperty.call(PRESET_BUILDERS, id)
      ? PRESET_BUILDERS[id]
      : null;
    return builder ? builder() : null;
  }

  return Object.freeze({
    PRESET_LIST,
    getPreset,
  });
});
