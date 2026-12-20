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
  root.GateCraftSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, State) {
  'use strict';

  /**
   * Pure gate evaluation for Phase 1 of the double-buffered tick engine.
   * Intentional documented deviation from the SS-04 pseudo-snippet:
   * takes the full `gate` object and an optional `nextClockTicks` Map so
   * CLOCK gates compute their next tickCounter without mutating state during Phase 1.
   */
  function evaluateGate(gate, inputs, nextClockTicks) {
    const a = inputs && inputs[0] ? 1 : 0;
    const b = inputs && inputs[1] ? 1 : 0;

    switch (gate.type) {
      case 'INPUT':
        return gate.state ? 1 : 0;
      case 'CLOCK': {
        const halfPeriod =
          Number.isInteger(gate.halfPeriodTicks) && gate.halfPeriodTicks >= C.MIN_HALF_PERIOD
            ? gate.halfPeriodTicks
            : C.DEFAULT_HALF_PERIOD;
        const currentCount =
          Number.isInteger(gate.tickCounter) && gate.tickCounter >= 0 ? gate.tickCounter : 0;
        const nextCount = currentCount + 1;
        if (nextCount >= halfPeriod) {
          if (nextClockTicks) nextClockTicks.set(gate.id, 0);
          return gate.outputValue ? 0 : 1;
        }
        if (nextClockTicks) nextClockTicks.set(gate.id, nextCount);
        return gate.outputValue ? 1 : 0;
      }
      case 'LED':
        return a;
      case 'AND':
        return a & b;
      case 'OR':
        return a | b;
      case 'XOR':
        return a ^ b;
      case 'NAND':
        return a & b ? 0 : 1;
      case 'NOR':
        return a | b ? 0 : 1;
      case 'NOT':
        return a ? 0 : 1;
      default:
        return 0;
    }
  }

  /**
   * Phase 2 helper: writes a gate's new output value and updates all outgoing
   * wires attached to its output pin. Returns whether any value changed.
   */
  function propagateFromGate(gateId, outputVal, state) {
    const gate = state.gates.get(gateId);
    if (!gate) return 0;

    const normalized = outputVal ? 1 : 0;
    let changes = 0;

    if (gate.outputValue !== normalized) {
      gate.outputValue = normalized;
      changes += 1;
    }

    if (gate.outputPinId !== null) {
      const outWires = state.outputPinToWires.get(gate.outputPinId);
      if (outWires) {
        for (const wireId of outWires) {
          const wire = state.wires.get(wireId);
          if (wire && wire.value !== normalized) {
            wire.value = normalized;
            changes += 1;
          }
        }
      }
    }

    return changes;
  }

  /**
   * Double-buffered discrete tick evaluation loop.
   *
   * Intentional documented deviation from SS-04 snippet:
   * - `state.wires` is keyed by `wireId` (with `state.inputPinToWire` mapping
   *   `toPinId -> wireId`) instead of `wires.get(pinId)` directly.
   * - Iterates `state.gates.values()` and passes `(gate, inputs, nextClockTicks)`.
   *
   * Phase 1 reads ONLY previous-tick wire values into `nextStates` & `nextClockTicks`.
   * Phase 2 commits every gate output and outgoing wire simultaneously.
   */
  function stepSimulation(state) {
    const nextStates = new Map();
    const nextClockTicks = new Map();

    // Phase 1: Read previous tick snapshot only (zero mutations to gates or wires).
    for (const gate of state.gates.values()) {
      const inputs = gate.inputPinIds.map((pinId) => {
        const wireId = state.inputPinToWire.get(pinId);
        if (wireId === undefined) return 0;
        const wire = state.wires.get(wireId);
        return wire && wire.value ? 1 : 0;
      });
      nextStates.set(gate.id, evaluateGate(gate, inputs, nextClockTicks));
    }

    // Phase 2: Commit next tick simultaneously.
    let changedCount = 0;
    for (const [gateId, outputVal] of nextStates) {
      changedCount += propagateFromGate(gateId, outputVal, state);
    }
    for (const [gateId, tickCounter] of nextClockTicks) {
      const gate = state.gates.get(gateId);
      if (gate && gate.type === 'CLOCK') {
        gate.tickCounter = tickCounter;
      }
    }

    state.tick =
      Number.isSafeInteger(state.tick) && state.tick >= 0 && state.tick < Number.MAX_SAFE_INTEGER
        ? state.tick + 1
        : 0;

    const sig = State.serializeOutputSignature(state);
    if (!Array.isArray(state.recentStates)) {
      state.recentStates = [];
    }

    let status = 'STABLE';
    if (state.gates.size === 0 || changedCount === 0) {
      status = 'STABLE';
    } else if (state.recentStates.includes(sig)) {
      status = 'OSC';
    } else {
      status = 'PROP';
    }

    if (state.gates.size > 0 && state.recentStates[state.recentStates.length - 1] !== sig) {
      state.recentStates.push(sig);
      if (state.recentStates.length > C.MAX_RECENT_STATES) {
        state.recentStates.shift();
      }
    }

    state.status = status;

    return {
      tick: state.tick,
      changedCount,
      status,
    };
  }

  /**
   * Synchronous 1-hop update for manual Toggle Input switches.
   * Updates only the switch's own outputValue and its directly attached
   * outgoing wires (zero recursion; downstream gates evaluate on next tick).
   */
  function setInputGateState(state, gateId, value) {
    const gate = state.gates.get(gateId);
    if (!gate || gate.type !== 'INPUT') {
      return { ok: false, changedWireIds: [] };
    }
    const nextVal = value ? 1 : 0;
    gate.state = nextVal;
    gate.outputValue = nextVal;

    const changedWireIds = [];
    if (gate.outputPinId !== null) {
      const outWires = state.outputPinToWires.get(gate.outputPinId);
      if (outWires) {
        for (const wireId of outWires) {
          const wire = state.wires.get(wireId);
          if (wire) {
            wire.value = nextVal;
            changedWireIds.push(wireId);
          }
        }
      }
    }

    State.resetRecentStates(state);
    return { ok: true, value: nextVal, changedWireIds };
  }

  function toggleInputGate(state, gateId) {
    const gate = state.gates.get(gateId);
    if (!gate || gate.type !== 'INPUT') {
      return { ok: false, changedWireIds: [] };
    }
    return setInputGateState(state, gateId, gate.state ? 0 : 1);
  }

  function readGateInputs(state, gate) {
    return gate.inputPinIds.map((pinId) => {
      const wireId = state.inputPinToWire.get(pinId);
      if (wireId === undefined) return 0;
      const wire = state.wires.get(wireId);
      return wire && wire.value ? 1 : 0;
    });
  }

  return Object.freeze({
    evaluateGate,
    propagateFromGate,
    stepSimulation,
    setInputGateState,
    toggleInputGate,
    readGateInputs,
  });
});
