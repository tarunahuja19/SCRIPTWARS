'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC_DIR = path.join(__dirname, '..', 'src');
const JS_DIR = path.join(SRC_DIR, 'js');

const C = require(path.join(JS_DIR, 'constants.js'));
const Symbols = require(path.join(JS_DIR, 'symbols.js'));
const State = require(path.join(JS_DIR, 'state.js'));
const Sim = require(path.join(JS_DIR, 'sim.js'));
const Storage = require(path.join(JS_DIR, 'storage.js'));
const Presets = require(path.join(JS_DIR, 'presets.js'));
const Renderer = require(path.join(JS_DIR, 'renderer.js'));
const Timing = require(path.join(JS_DIR, 'timing.js'));

function relLuminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(a, b) {
  const la = relLuminance(a);
  const lb = relLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

// ── 1. Constants, Footprints, Bounds, Symbols ─────────────────────────────
test('all 9 gate types have valid footprints, pin definitions, symbols, and bounds clamping', () => {
  const expected = ['AND', 'OR', 'XOR', 'NOR', 'NAND', 'NOT', 'INPUT', 'CLOCK', 'LED'];
  assert.deepEqual(Object.keys(C.GATE_DEFS).sort(), expected.sort());

  for (const type of expected) {
    const def = C.GATE_DEFS[type];
    const descs = Symbols.getSymbolDescriptors(type);
    const ico = Symbols.getPaletteIconDescriptors(type);
    assert.ok(descs.length > 0, `missing SVG descriptors for ${type}`);
    assert.ok(ico.elements.length > 0, `missing palette icon for ${type}`);

    // Bounds clamping respects w x h
    const maxPos = State.clampGridPos(type, 999, 999);
    assert.equal(maxPos.gx, C.GRID_COLS - def.w);
    assert.equal(maxPos.gy, C.GRID_ROWS - def.h);

    const minPos = State.clampGridPos(type, -50, -50);
    assert.equal(minPos.gx, 0);
    assert.equal(minPos.gy, 0);
  }
});

// ── 2. Gate Truth Tables ──────────────────────────────────────────────────
test('evaluateGate matches exact boolean truth tables including floating inputs', () => {
  const pairs = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  assert.deepEqual(pairs.map((p) => Sim.evaluateGate({ type: 'AND' }, p)), [0, 0, 0, 1]);
  assert.deepEqual(pairs.map((p) => Sim.evaluateGate({ type: 'OR' }, p)), [0, 1, 1, 1]);
  assert.deepEqual(pairs.map((p) => Sim.evaluateGate({ type: 'XOR' }, p)), [0, 1, 1, 0]);
  assert.deepEqual(pairs.map((p) => Sim.evaluateGate({ type: 'NAND' }, p)), [1, 1, 1, 0]);
  assert.deepEqual(pairs.map((p) => Sim.evaluateGate({ type: 'NOR' }, p)), [1, 0, 0, 0]);
  assert.deepEqual([0, 1].map((a) => Sim.evaluateGate({ type: 'NOT' }, [a])), [1, 0]);
  assert.deepEqual([0, 1].map((a) => Sim.evaluateGate({ type: 'LED' }, [a])), [0, 1]);
  assert.equal(Sim.evaluateGate({ type: 'INPUT', state: 1 }, []), 1);
  assert.equal(Sim.evaluateGate({ type: 'INPUT', state: 0 }, []), 0);
  // Floating / empty inputs default to 0
  assert.equal(Sim.evaluateGate({ type: 'AND' }, []), 0);
  assert.equal(Sim.evaluateGate({ type: 'NOR' }, []), 1);
  assert.equal(Sim.evaluateGate({ type: 'NOT' }, []), 1);
  assert.equal(Sim.evaluateGate({ type: 'LED' }, []), 0);
});

// ── 3. Presets Validation & Steady-State Verification ─────────────────────
test('all 3 presets pass strict schema validation and settle as documented', () => {
  // SR-Latch: R=0, S=0 -> Q=0, Qbar=1
  const srRaw = Presets.getPreset('sr-latch');
  assert.equal(Storage.validateCircuitJSON(srRaw).ok, true);
  const sr = Storage.importCircuitIntoState(srRaw).state;
  const r1 = Sim.stepSimulation(sr);
  assert.equal(r1.changedCount, 0);
  assert.equal(r1.status, 'STABLE');
  assert.equal(sr.gates.get('LED1').outputValue, 0);
  assert.equal(sr.gates.get('LED2').outputValue, 1);

  // Half Adder: A=1, B=0 -> SUM=1, CARRY=0
  const haRaw = Presets.getPreset('half-adder');
  assert.equal(Storage.validateCircuitJSON(haRaw).ok, true);
  const ha = Storage.importCircuitIntoState(haRaw).state;
  const h1 = Sim.stepSimulation(ha);
  assert.equal(h1.changedCount, 0);
  assert.equal(h1.status, 'STABLE');
  assert.equal(ha.gates.get('LED1').outputValue, 1);
  assert.equal(ha.gates.get('LED2').outputValue, 0);

  // Verify A=1, B=1 -> SUM=0, CARRY=1 after 2 ticks (1-hop wire update, gate tick, LED tick)
  Sim.setInputGateState(ha, 'SW2', 1);
  // 1-hop invariant: downstream XOR/AND NOT updated yet before tick!
  assert.equal(ha.gates.get('U1').outputValue, 1);
  assert.equal(ha.gates.get('U2').outputValue, 0);
  assert.equal(ha.wires.get('W2').value, 1);
  assert.equal(ha.wires.get('W4').value, 1);
  Sim.stepSimulation(ha);
  assert.equal(ha.gates.get('U1').outputValue, 0);
  assert.equal(ha.gates.get('U2').outputValue, 1);
  Sim.stepSimulation(ha);
  assert.equal(ha.gates.get('LED1').outputValue, 0);
  assert.equal(ha.gates.get('LED2').outputValue, 1);

  // Ring Oscillator: seeded {0, 1, 0}
  const roRaw = Presets.getPreset('ring-osc');
  assert.equal(Storage.validateCircuitJSON(roRaw).ok, true);
  const ro = Storage.importCircuitIntoState(roRaw).state;
  assert.equal(ro.gates.get('U1').outputValue, 0);
  assert.equal(ro.gates.get('U2').outputValue, 1);
  assert.equal(ro.gates.get('U3').outputValue, 0);
});

// ── 4. SR-Latch Full Stateful Cycle & Forbidden Release ───────────────────
test('double-buffered SR-Latch executes SET, HOLD, RESET, HOLD, FORBIDDEN, and OSC safely', () => {
  const sr = Storage.importCircuitIntoState(Presets.getPreset('sr-latch')).state;
  const q = () => sr.gates.get('U1').outputValue;
  const qbar = () => sr.gates.get('U2').outputValue;

  // Initial hold state
  assert.equal(q(), 0);
  assert.equal(qbar(), 1);

  // SET (S=1, R=0)
  Sim.setInputGateState(sr, 'SW2', 1);
  Sim.stepSimulation(sr); // U2 flips 1->0, U1 still saw old Qbar=1 so holds 0
  assert.equal(q(), 0);
  assert.equal(qbar(), 0);
  Sim.stepSimulation(sr); // U1 sees Qbar=0 & R=0 -> flips 0->1; LED2 flips 1->0
  assert.equal(q(), 1);
  assert.equal(qbar(), 0);
  Sim.stepSimulation(sr); // LED1 updates 0->1 (still PROP)
  assert.equal(sr.gates.get('LED1').outputValue, 1);
  assert.equal(sr.gates.get('LED2').outputValue, 0);
  const settledSet = Sim.stepSimulation(sr); // tick 4: fully settled
  assert.equal(settledSet.status, 'STABLE');

  // HOLD (S=0, R=0) retains Q=1, Qbar=0
  Sim.setInputGateState(sr, 'SW2', 0);
  Sim.stepSimulation(sr);
  Sim.stepSimulation(sr);
  assert.equal(q(), 1);
  assert.equal(qbar(), 0);

  // RESET (R=1, S=0)
  Sim.setInputGateState(sr, 'SW1', 1);
  Sim.stepSimulation(sr); // U1 flips 1->0
  assert.equal(q(), 0);
  assert.equal(qbar(), 0);
  Sim.stepSimulation(sr); // U2 flips 0->1
  assert.equal(q(), 0);
  assert.equal(qbar(), 1);

  // HOLD retains Q=0, Qbar=1
  Sim.setInputGateState(sr, 'SW1', 0);
  Sim.stepSimulation(sr);
  assert.equal(q(), 0);
  assert.equal(qbar(), 1);

  // FORBIDDEN (S=1, R=1) -> both 0
  Sim.setInputGateState(sr, 'SW1', 1);
  Sim.setInputGateState(sr, 'SW2', 1);
  Sim.stepSimulation(sr);
  Sim.stepSimulation(sr);
  assert.equal(q(), 0);
  assert.equal(qbar(), 0);

  // Release both simultaneously (S=0, R=0) -> synchronous oscillation with 0 overflow
  Sim.setInputGateState(sr, 'SW1', 0);
  Sim.setInputGateState(sr, 'SW2', 0);
  let sawOsc = false;
  for (let i = 0; i < 200; i += 1) {
    const res = Sim.stepSimulation(sr);
    if (res.status === 'OSC') sawOsc = true;
  }
  assert.equal(sawOsc, true);
  assert.equal(sr.tick > 200, true);
});

// ── 5. Ring Oscillator & Self-Loop NOT Gate ───────────────────────────────
test('3xNOT ring oscillator runs 60 ticks as traveling period-6 wave and detects OSC', () => {
  const ro = Storage.importCircuitIntoState(Presets.getPreset('ring-osc')).state;
  const statesSeen = [];
  let sawOsc = false;
  for (let i = 0; i < 60; i += 1) {
    const res = Sim.stepSimulation(ro);
    if (res.status === 'OSC') sawOsc = true;
    const triple = `${ro.gates.get('U1').outputValue}${ro.gates.get('U2').outputValue}${ro.gates.get('U3').outputValue}`;
    statesSeen.push(triple);
  }
  assert.equal(sawOsc, true);
  // Period-6 traveling wave sequence from {0,1,0}
  assert.deepEqual(statesSeen.slice(0, 6), ['110', '100', '101', '001', '011', '010']);
});

test('self-loop NOT gate oscillates 0 -> 1 -> 0 -> 1 with zero stack overflow', () => {
  const st = State.createEmptyState();
  const inv = State.createGate(st, 'NOT', 10, 10);
  const w = State.addWire(st, inv.id, inv.outputPinId, inv.id, inv.inputPinIds[0]);
  assert.equal(w.ok, true);

  const vals = [];
  let sawOsc = false;
  for (let i = 0; i < 10; i += 1) {
    const res = Sim.stepSimulation(st);
    vals.push(inv.outputValue);
    if (res.status === 'OSC') sawOsc = true;
  }
  assert.deepEqual(vals, [1, 0, 1, 0, 1, 0, 1, 0, 1, 0]);
  assert.equal(sawOsc, true);
});

// ── 6. Empty Board & CLOCK Half-Period Behavior ───────────────────────────
test('empty board stays STABLE and never reports false OSC', () => {
  const st = State.createEmptyState();
  const r1 = Sim.stepSimulation(st);
  const r2 = Sim.stepSimulation(st);
  assert.equal(r1.status, 'STABLE');
  assert.equal(r2.status, 'STABLE');
  assert.equal(r1.changedCount, 0);
});

test('CLOCK toggles strictly in Phase 2 Commit according to halfPeriodTicks', () => {
  for (const hp of [1, 2, 3, 4]) {
    const st = State.createEmptyState();
    const clk = State.createGate(st, 'CLOCK', 4, 4, { halfPeriodTicks: hp });
    const trace = [];
    for (let t = 0; t < hp * 4; t += 1) {
      Sim.stepSimulation(st);
      trace.push(clk.outputValue);
    }
    const expected = [];
    for (let block = 0; block < 4; block += 1) {
      for (let k = 0; k < hp; k += 1) {
        if (k < hp - 1) {
          expected.push(block % 2 === 0 ? 0 : 1);
        } else {
          expected.push(block % 2 === 0 ? 1 : 0);
        }
      }
    }
    assert.deepEqual(trace, expected, `mismatch for halfPeriodTicks=${hp}`);
  }
});

// ── 7. Fan-Out, Direction Checks & Multi-Drive Rejection ──────────────────
test('allows fan-out, blocks wrong wire directions and multi-driven input pins', () => {
  const st = State.createEmptyState();
  const sw1 = State.createGate(st, 'INPUT', 2, 4);
  const sw2 = State.createGate(st, 'INPUT', 2, 10);
  const a1 = State.createGate(st, 'AND', 10, 4);
  const a2 = State.createGate(st, 'AND', 10, 10);
  const led = State.createGate(st, 'LED', 20, 4);

  // Fan-out from sw1 to 3 inputs
  assert.equal(State.addWire(st, sw1.id, sw1.outputPinId, a1.id, a1.inputPinIds[0]).ok, true);
  assert.equal(State.addWire(st, sw1.id, sw1.outputPinId, a1.id, a1.inputPinIds[1]).ok, true);
  assert.equal(State.addWire(st, sw1.id, sw1.outputPinId, a2.id, a2.inputPinIds[0]).ok, true);
  assert.equal(st.outputPinToWires.get(sw1.outputPinId).size, 3);

  // Multi-drive blocked
  const dup = State.addWire(st, sw2.id, sw2.outputPinId, a1.id, a1.inputPinIds[0]);
  assert.equal(dup.ok, false);

  // Wrong directions blocked
  assert.equal(State.addWire(st, a1.id, a1.inputPinIds[0], sw2.id, sw2.outputPinId).ok, false);
  assert.equal(State.addWire(st, sw1.id, sw1.outputPinId, sw2.id, sw2.outputPinId).ok, false);
  assert.equal(State.addWire(st, a1.id, a1.inputPinIds[0], led.id, led.inputPinIds[0]).ok, false);
});

// ── 8. Cascading deleteGate (3 wires + self-loop) & Wire Deletion ─────────
test('deleteGate cleanly removes all 3 attached wires with zero dangling refs', () => {
  const st = State.createEmptyState();
  const sw = State.createGate(st, 'INPUT', 2, 6, { state: 1 });
  const inv = State.createGate(st, 'NOT', 10, 6);
  const l1 = State.createGate(st, 'LED', 20, 4);
  const l2 = State.createGate(st, 'LED', 20, 10);
  st.selectedGateId = inv.id;
  st.pendingWireFrom = { gateId: inv.id, pinId: inv.outputPinId };
  st.probes = [sw.id, inv.id, l1.id];

  const w1 = State.addWire(st, sw.id, sw.outputPinId, inv.id, inv.inputPinIds[0]).wire;
  const w2 = State.addWire(st, inv.id, inv.outputPinId, l1.id, l1.inputPinIds[0]).wire;
  const w3 = State.addWire(st, inv.id, inv.outputPinId, l2.id, l2.inputPinIds[0]).wire;

  const res = State.deleteGate(st, inv.id);
  assert.equal(res.deletedWireIds.length, 3);
  assert.deepEqual(new Set(res.deletedWireIds), new Set([w1.id, w2.id, w3.id]));

  assert.equal(st.gates.has(inv.id), false);
  assert.equal(st.wires.size, 0);
  assert.equal(st.inputPinToWire.size, 0);
  assert.equal(st.outputPinToWires.size, 0);
  assert.equal(st.selectedGateId, null);
  assert.equal(st.pendingWireFrom, null);
  assert.deepEqual(st.probes, [sw.id, l1.id]);

  // Deleting individual wire causes downstream LED to drop to 0 on next tick
  const wLed = State.addWire(st, sw.id, sw.outputPinId, l1.id, l1.inputPinIds[0]).wire;
  Sim.stepSimulation(st);
  assert.equal(l1.outputValue, 1);
  State.deleteWire(st, wLed.id);
  assert.equal(st.wires.size, 0);
  assert.equal(st.inputPinToWire.size, 0);
  assert.equal(st.outputPinToWires.size, 0);
  Sim.stepSimulation(st);
  assert.equal(l1.outputValue, 0);
});

test('deleteGate deduplicates self-loop wire cleanly', () => {
  const st = State.createEmptyState();
  const inv = State.createGate(st, 'NOT', 10, 10);
  State.addWire(st, inv.id, inv.outputPinId, inv.id, inv.inputPinIds[0]);
  const res = State.deleteGate(st, inv.id);
  assert.equal(res.deletedWireIds.length, 1);
  assert.equal(st.gates.size, 0);
  assert.equal(st.wires.size, 0);
  assert.equal(st.inputPinToWire.size, 0);
  assert.equal(st.outputPinToWires.size, 0);
});

// ── 9. Undo/Redo Snapshot Restoration & Monotonic Seq Counters ────────────
test('restoreSnapshot never decrements nextGateSeq or nextWireSeq', () => {
  const st = State.createEmptyState();
  const snap0 = State.snapshotState(st);
  const g1 = State.createGate(st, 'AND', 4, 4);
  const g2 = State.createGate(st, 'LED', 14, 4);
  const w1 = State.addWire(st, g1.id, g1.outputPinId, g2.id, g2.inputPinIds[0]).wire;
  const seqG = st.nextGateSeq;
  const seqW = st.nextWireSeq;

  State.restoreSnapshot(st, snap0);
  assert.equal(st.gates.size, 0);
  assert.equal(st.wires.size, 0);
  assert.equal(st.nextGateSeq, seqG);
  assert.equal(st.nextWireSeq, seqW);

  const g3 = State.createGate(st, 'OR', 4, 4);
  assert.notEqual(g3.id, g1.id);
  assert.notEqual(g3.id, g2.id);
  assert.ok(st.nextGateSeq > seqG);
  assert.ok(w1.id === 'W1');
});

// ── 10. Strict JSON Import, Collision Guard & Malformed Inputs ────────────
test('JSON import prevents ID collisions even with tampered meta sequence counters', () => {
  const circuit = {
    schemaVersion: 1,
    meta: { nextGateSeq: 1, nextWireSeq: 1, tick: 5 },
    gates: [
      { id: 'U99', type: 'INPUT', label: 'A', gx: 2, gy: 4, inputPinIds: [], outputPinId: 'U99:out', state: 1, outputValue: 1 },
      { id: 'LED10', type: 'LED', label: 'OUT', gx: 12, gy: 4, inputPinIds: ['LED10:in:0'], outputPinId: null, outputValue: 0 },
    ],
    wires: [
      { id: 'W42', fromGateId: 'U99', fromPinId: 'U99:out', toGateId: 'LED10', toPinId: 'LED10:in:0', value: 1 },
    ],
  };

  const imported = Storage.importCircuitIntoState(circuit);
  assert.equal(imported.ok, true);
  const st = imported.state;
  assert.ok(st.nextGateSeq >= 100);
  assert.ok(st.nextWireSeq >= 43);

  const gNew = State.createGate(st, 'AND', 20, 4);
  assert.equal(st.gates.has(gNew.id), true);
  assert.notEqual(gNew.id, 'U99');
  assert.equal(gNew.id, 'U100');

  const gLed = State.createGate(st, 'LED', 30, 4);
  const wNew = State.addWire(st, gNew.id, gNew.outputPinId, gLed.id, gLed.inputPinIds[0]);
  assert.equal(wNew.ok, true);
  assert.equal(wNew.wire.id, 'W43');
});

test('allocateGateId avoids colliding with custom imported pin IDs', () => {
  const circuit = {
    schemaVersion: 1,
    meta: { nextGateSeq: 1, nextWireSeq: 1, tick: 0 },
    gates: [
      { id: 'custom', type: 'INPUT', label: 'X', gx: 2, gy: 4, inputPinIds: [], outputPinId: 'U1:out', state: 0, outputValue: 0 },
    ],
    wires: [],
  };
  const st = Storage.importCircuitIntoState(circuit).state;
  // Force nextGateSeq back to 1 to prove the while-loop pin collision guard works directly
  st.nextGateSeq = 1;
  const g = State.createGate(st, 'AND', 10, 4);
  assert.equal(g.id, 'U2');
});

test('validateCircuitJSON strictly rejects malformed, out-of-bounds, reserved, and invalid inputs', () => {
  const xssCircuit = {
    schemaVersion: 1,
    gates: [
      { id: 'U1', type: 'INPUT', label: '<img src=x onerror=alert(1)>', gx: 0, gy: 0, inputPinIds: [], outputPinId: 'U1:out', state: 0, outputValue: 0 },
    ],
    wires: [],
  };
  const xssOk = Storage.validateCircuitJSON(xssCircuit);
  assert.equal(xssOk.ok, true);
  assert.equal(xssOk.circuit.gates[0].label, '<img src=x onerror=alert(1)>');

  // Boundary exact fit allowed: LED is 2x2 so gx=38, gy=22 passes; AND is 4x2 so gx=37 fails!
  assert.equal(Storage.validateCircuitJSON({
    schemaVersion: 1,
    gates: [{ id: 'L1', type: 'LED', gx: 38, gy: 22 }],
    wires: [],
  }).ok, true);
  assert.equal(Storage.validateCircuitJSON({
    schemaVersion: 1,
    gates: [{ id: 'A1', type: 'AND', gx: 37, gy: 0 }],
    wires: [],
  }).ok, false);

  const badCases = [
    '',
    '{bad json',
    'null',
    '[]',
    JSON.stringify({ schemaVersion: 2, gates: [], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: null, wires: [] }),
    '{"schemaVersion":1,"gates":[],"wires":[],"__proto__":{"polluted":true}}',
    '{"schemaVersion":1,"gates":[],"wires":[],"constructor":{}}',
    '{"schemaVersion":1,"gates":[],"wires":[],"prototype":{}}',
    '{"schemaVersion":1,"gates":[],"wires":[],"toString":"x"}',
    '{"schemaVersion":1,"gates":[],"wires":[],"valueOf":"x"}',
    '{"schemaVersion":1,"gates":[],"wires":[],"hasOwnProperty":"x"}',
    JSON.stringify({ schemaVersion: 1, meta: { nextGateSeq: -1 }, gates: [], wires: [] }),
    JSON.stringify({ schemaVersion: 1, meta: { nextGateSeq: Number.MAX_SAFE_INTEGER + 1 }, gates: [], wires: [] }),
    JSON.stringify({ schemaVersion: 1, meta: { nextGateSeq: 1e20 }, gates: [], wires: [] }),
    JSON.stringify({ schemaVersion: 1, meta: { nextWireSeq: -1 }, gates: [], wires: [] }),
    JSON.stringify({ schemaVersion: 1, meta: { nextWireSeq: 1e20 }, gates: [], wires: [] }),
    JSON.stringify({ schemaVersion: 1, meta: { tick: 1e20 }, gates: [], wires: [] }),
    JSON.stringify({ schemaVersion: 1, meta: { tick: 1.5 }, gates: [], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: '__proto__', type: 'AND', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'constructor', type: 'AND', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'prototype', type: 'AND', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'toString', type: 'AND', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'valueOf', type: 'AND', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'hasOwnProperty', type: 'AND', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U\x001', type: 'AND', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U\n1', type: 'AND', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U\x7f1', type: 'AND', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'UNKNOWN', gx: 0, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'AND', gx: -1, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'AND', gx: 1.5, gy: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'LED', gx: 0, gy: 0, outputPinId: 'U1:out' }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'AND', gx: 0, gy: 0, label: 123 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'AND', gx: 0, gy: 0, label: '' }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'AND', gx: 0, gy: 0, label: '   ' }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'INPUT', gx: 0, gy: 0, state: 1, outputValue: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'INPUT', gx: 0, gy: 0, state: 0, outputValue: 1 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'AND', gx: 0, gy: 0, inputPinIds: ['U1:in:0'] }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'CLOCK', gx: 0, gy: 0, halfPeriodTicks: 0 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'CLOCK', gx: 0, gy: 0, halfPeriodTicks: 65 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'CLOCK', gx: 0, gy: 0, halfPeriodTicks: 2.5 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'CLOCK', gx: 0, gy: 0, halfPeriodTicks: 2, tickCounter: 2 }], wires: [] }),
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'CLOCK', gx: 0, gy: 0, halfPeriodTicks: 2, tickCounter: 10 }], wires: [] }),
    // Duplicate gate ID
    JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U1', type: 'NOT', gx: 0, gy: 0 }, { id: 'U1', type: 'NOT', gx: 5, gy: 0 }], wires: [] }),
    // Duplicate pin ID across gates
    JSON.stringify({
      schemaVersion: 1,
      gates: [
        { id: 'A', type: 'INPUT', gx: 0, gy: 0, outputPinId: 'shared' },
        { id: 'B', type: 'LED', gx: 5, gy: 0, inputPinIds: ['shared'] },
      ],
      wires: [],
    }),
    // Dangling wire ref
    JSON.stringify({
      schemaVersion: 1,
      gates: [{ id: 'A', type: 'INPUT', gx: 0, gy: 0 }],
      wires: [{ id: 'W1', fromGateId: 'A', fromPinId: 'A:out', toGateId: 'MISSING', toPinId: 'MISSING:in:0' }],
    }),
    // Reversed wire direction
    JSON.stringify({
      schemaVersion: 1,
      gates: [
        { id: 'A', type: 'INPUT', gx: 0, gy: 0 },
        { id: 'B', type: 'LED', gx: 5, gy: 0 },
      ],
      wires: [{ id: 'W1', fromGateId: 'B', fromPinId: 'B:in:0', toGateId: 'A', toPinId: 'A:out' }],
    }),
    // Multi-driven input pin
    JSON.stringify({
      schemaVersion: 1,
      gates: [
        { id: 'A', type: 'INPUT', gx: 0, gy: 0 },
        { id: 'B', type: 'INPUT', gx: 0, gy: 4 },
        { id: 'L', type: 'LED', gx: 6, gy: 2 },
      ],
      wires: [
        { id: 'W1', fromGateId: 'A', fromPinId: 'A:out', toGateId: 'L', toPinId: 'L:in:0' },
        { id: 'W2', fromGateId: 'B', fromPinId: 'B:out', toGateId: 'L', toPinId: 'L:in:0' },
      ],
    }),
  ];

  for (const payload of badCases) {
    const res = Storage.validateCircuitJSON(payload);
    assert.equal(res.ok, false, `expected rejection for payload: ${payload.slice(0, 80)}`);
  }
});

// ── 11. localStorage Save/Load & Error Fallbacks ──────────────────────────
test('localStorage persistence handles normal round-trip, SecurityError, QuotaExceededError, and corruption', () => {
  const map = new Map();
  const mockStorage = {
    get length() { return map.size; },
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, v); },
  };

  const st = Storage.importCircuitIntoState(Presets.getPreset('half-adder')).state;
  assert.equal(Storage.saveToStorage(st, mockStorage).ok, true);
  const loaded = Storage.loadFromStorage(mockStorage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.gates.size, 6);
  assert.equal(loaded.state.wires.size, 6);

  // Corrupt JSON recovery
  map.set(C.STORAGE_KEY, '{corrupt');
  const corrupt = Storage.loadFromStorage(mockStorage);
  assert.equal(corrupt.ok, false);
  assert.equal(corrupt.corrupt, true);

  // QuotaExceededError
  const quotaStore = {
    length: 1,
    setItem: () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; },
    getItem: () => null,
  };
  const qRes = Storage.saveToStorage(st, quotaStore);
  assert.equal(qRes.ok, false);
  assert.equal(qRes.reason, 'quota');

  // NS_ERROR_DOM_QUOTA_REACHED
  const ffStore = {
    length: 1,
    setItem: () => { const e = new Error('full'); e.name = 'NS_ERROR_DOM_QUOTA_REACHED'; throw e; },
  };
  assert.equal(Storage.saveToStorage(st, ffStore).reason, 'quota');

  // Legacy code 22 with length > 0 vs length === 0
  assert.equal(Storage.isQuotaError({ code: 22 }, { length: 1 }), true);
  assert.equal(Storage.isQuotaError({ code: 1014 }, { length: 1 }), true);
  assert.equal(Storage.isQuotaError({ code: 22 }, { length: 0 }), false);

  // SecurityError
  const secStore = {
    length: 0,
    setItem: () => { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; },
    getItem: () => { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; },
  };
  assert.equal(Storage.saveToStorage(st, secStore).reason, 'security');
  assert.equal(Storage.loadFromStorage(secStore).fallback, true);

  // Unavailable (null)
  assert.equal(Storage.saveToStorage(st, null).reason, 'unavailable');
});

// ── 12. Wire Routing Geometry ─────────────────────────────────────────────
test('routeWire generates clean finite SVG paths for forward, SR-Latch, ring-osc, and self-loops', () => {
  for (const presetId of ['sr-latch', 'half-adder', 'ring-osc']) {
    const st = Storage.importCircuitIntoState(Presets.getPreset(presetId)).state;
    for (const wire of st.wires.values()) {
      const f = st.gates.get(wire.fromGateId);
      const t = st.gates.get(wire.toGateId);
      const res = Renderer.routeWire(
        Renderer.getPinWorldPos(f, wire.fromPinId),
        Renderer.getPinWorldPos(t, wire.toPinId),
        wire,
        st
      );
      assert.ok(res.d.startsWith('M '), `invalid path for ${presetId}:${wire.id}`);
      assert.equal(res.d.includes('NaN'), false);
      assert.equal(Number.isFinite(res.mid.x) && Number.isFinite(res.mid.y), true);
    }
  }

  const st = State.createEmptyState();
  const inv = State.createGate(st, 'NOT', 10, 10);
  const w = State.addWire(st, inv.id, inv.outputPinId, inv.id, inv.inputPinIds[0]).wire;
  const selfRes = Renderer.routeWire(
    Renderer.getPinWorldPos(inv, inv.outputPinId),
    Renderer.getPinWorldPos(inv, inv.inputPinIds[0]),
    w,
    st
  );
  assert.ok(selfRes.d.startsWith('M '));
  assert.equal(selfRes.d.includes('NaN'), false);

  // Self-loop at top edge (gy=0 and gy=1) routes below the gate body instead of slicing through it
  for (const gy of [0, 1]) {
    const edgeSt = State.createEmptyState();
    const g = State.createGate(edgeSt, 'NOT', 6, gy);
    const ew = State.addWire(edgeSt, g.id, g.outputPinId, g.id, g.inputPinIds[0]).wire;
    const edgeRes = Renderer.routeWire(
      Renderer.getPinWorldPos(g, g.outputPinId),
      Renderer.getPinWorldPos(g, g.inputPinIds[0]),
      ew,
      edgeSt
    );
    assert.ok(edgeRes.mid.y > (gy + C.GATE_DEFS.NOT.h) * C.CELL, `gy=${gy} self-loop must clear gate body`);
  }

  // Edge X clamping: gx=0 and gx=36/37 keep detours strictly outside gate plates & inside viewBox [-18..978]
  const edgeXSt = State.createEmptyState();
  const notLeft = State.createGate(edgeXSt, 'NOT', 0, 6);
  const wLeft = State.addWire(edgeXSt, notLeft.id, notLeft.outputPinId, notLeft.id, notLeft.inputPinIds[0]).wire;
  const rLeft = Renderer.routeWire(
    Renderer.getPinWorldPos(notLeft, notLeft.outputPinId),
    Renderer.getPinWorldPos(notLeft, notLeft.inputPinIds[0]),
    wLeft,
    edgeXSt
  );
  assert.ok(rLeft.d.includes('L -12 '), `expected left edge detour at x=-12, got ${rLeft.d}`);

  const notRight = State.createGate(edgeXSt, 'NOT', 37, 6);
  const wRight = State.addWire(edgeXSt, notRight.id, notRight.outputPinId, notRight.id, notRight.inputPinIds[0]).wire;
  const rRight = Renderer.routeWire(
    Renderer.getPinWorldPos(notRight, notRight.outputPinId),
    Renderer.getPinWorldPos(notRight, notRight.inputPinIds[0]),
    wRight,
    edgeXSt
  );
  assert.equal(rRight.turn.x, C.BOARD_WIDTH + 12);
  assert.ok(rRight.turn.x > C.BOARD_WIDTH, 'NOT right-edge detour must sit strictly outside gate plate');

  const andRight = State.createGate(edgeXSt, 'AND', 36, 12);
  const wAnd = State.addWire(edgeXSt, andRight.id, andRight.outputPinId, andRight.id, andRight.inputPinIds[0]).wire;
  const rAnd = Renderer.routeWire(
    Renderer.getPinWorldPos(andRight, andRight.outputPinId),
    Renderer.getPinWorldPos(andRight, andRight.inputPinIds[0]),
    wAnd,
    edgeXSt
  );
  assert.equal(rAnd.turn.x, C.BOARD_WIDTH + 12);
  assert.ok(rAnd.turn.x > C.BOARD_WIDTH, 'AND right-edge detour must sit strictly outside gate plate');

  // Backward cross-coupling between gx=37 and gx=0 also clears gate plates cleanly
  const fbSt = State.createEmptyState();
  const topR = State.createGate(fbSt, 'NOT', 37, 4);
  const botL = State.createGate(fbSt, 'NOT', 0, 12);
  const wTopBot = State.addWire(fbSt, topR.id, topR.outputPinId, botL.id, botL.inputPinIds[0]).wire;
  const rTopBot = Renderer.routeWire(
    Renderer.getPinWorldPos(topR, topR.outputPinId),
    Renderer.getPinWorldPos(botL, botL.inputPinIds[0]),
    wTopBot,
    fbSt
  );
  assert.equal(rTopBot.turn.x, C.BOARD_WIDTH + 12);
  assert.ok(rTopBot.d.includes('L -12 '), `expected left cross-wire detour at x=-12, got ${rTopBot.d}`);

  const wBotTop = State.addWire(fbSt, botL.id, botL.outputPinId, topR.id, topR.inputPinIds[0]).wire;
  const rBotTop = Renderer.routeWire(
    Renderer.getPinWorldPos(botL, botL.outputPinId),
    Renderer.getPinWorldPos(topR, topR.inputPinIds[0]),
    wBotTop,
    fbSt
  );
  assert.ok(rBotTop.turn.x <= C.BOARD_WIDTH + 6);
});

// ── 12b. Regression Guards: Max Seq / Tick Round-Trip, Renderer Cache, Timing Dedup
test('U999999999 / W999999999 / meta.tick=999999999 round-trip cleanly after edits and steps', () => {
  const payload = {
    schemaVersion: 1,
    meta: { nextGateSeq: 1, nextWireSeq: 1, tick: 999999999 },
    gates: [
      { id: 'U999999999', type: 'INPUT', label: 'MAX', gx: 2, gy: 2, inputPinIds: [], outputPinId: 'U999999999:out', state: 0, outputValue: 0 },
      { id: 'L1', type: 'LED', label: 'OUT', gx: 10, gy: 2, inputPinIds: ['L1:in:0'], outputPinId: null, outputValue: 0 },
    ],
    wires: [
      { id: 'W999999999', fromGateId: 'U999999999', fromPinId: 'U999999999:out', toGateId: 'L1', toPinId: 'L1:in:0', value: 0 },
    ],
  };
  const first = Storage.importCircuitIntoState(payload);
  assert.equal(first.ok, true);
  assert.equal(first.state.nextGateSeq, 1e9);
  assert.equal(first.state.nextWireSeq, 1e9);
  assert.equal(first.state.tick, 999999999);

  // Add gate, add wire, and step — autosave must stay valid & reloadable
  const st = first.state;
  const gNew = State.createGate(st, 'NOT', 16, 2);
  const lNew = State.createGate(st, 'LED', 24, 2);
  const wNew = State.addWire(st, gNew.id, gNew.outputPinId, lNew.id, lNew.inputPinIds[0]);
  assert.equal(wNew.ok, true);
  Sim.stepSimulation(st);

  assert.equal(gNew.id, 'U1000000000');
  assert.equal(wNew.wire.id, 'W1000000000');
  assert.equal(st.tick, 1000000000);

  const roundTrip = Storage.validateCircuitJSON(State.serializeState(st));
  assert.equal(roundTrip.ok, true, roundTrip.error);

  // Extreme Number.MAX_SAFE_INTEGER boundary wraps safely without non-safe integers or hangs
  const extreme = Storage.importCircuitIntoState({
    schemaVersion: 1,
    meta: {
      nextGateSeq: Number.MAX_SAFE_INTEGER,
      nextWireSeq: Number.MAX_SAFE_INTEGER,
      tick: Number.MAX_SAFE_INTEGER,
    },
    gates: [
      { id: `U${Number.MAX_SAFE_INTEGER}`, type: 'INPUT', label: 'TOP', gx: 2, gy: 2 },
      { id: 'L1', type: 'LED', label: 'OUT', gx: 10, gy: 2 },
    ],
    wires: [
      {
        id: `W${Number.MAX_SAFE_INTEGER}`,
        fromGateId: `U${Number.MAX_SAFE_INTEGER}`,
        fromPinId: `U${Number.MAX_SAFE_INTEGER}:out`,
        toGateId: 'L1',
        toPinId: 'L1:in:0',
      },
    ],
  });
  assert.equal(extreme.ok, true);
  const ex = extreme.state;
  const exG = State.createGate(ex, 'NOT', 16, 2);
  const exL = State.createGate(ex, 'LED', 24, 2);
  const exW = State.addWire(ex, exG.id, exG.outputPinId, exL.id, exL.inputPinIds[0]);
  assert.equal(exW.ok, true);
  assert.notEqual(exG.id, `U${Number.MAX_SAFE_INTEGER}`);
  assert.notEqual(exW.wire.id, `W${Number.MAX_SAFE_INTEGER}`);
  Sim.stepSimulation(ex);
  assert.equal(ex.tick, 0);
  const exRT = Storage.validateCircuitJSON(State.serializeState(ex));
  assert.equal(exRT.ok, true, exRT.error);
});

test('symbols apply .out-active strictly to gate output leads (not LED)', () => {
  for (const type of ['AND', 'NAND', 'OR', 'NOR', 'XOR', 'NOT', 'INPUT', 'CLOCK']) {
    const descs = Symbols.getSymbolDescriptors(type);
    const outLeads = descs.filter((d) => d.attrs.class === 'sym-lead out-active');
    assert.equal(outLeads.length, 1, `expected 1 out-active lead on ${type}`);
  }
  const ledDescs = Symbols.getSymbolDescriptors('LED');
  assert.equal(ledDescs.filter((d) => d.attrs.class.includes('out-active')).length, 0);
});

function createMockSvgDom() {
  function makeNode(tag) {
    const attrs = new Map();
    const classes = new Set();
    const children = [];
    const node = {
      tagName: tag,
      parentNode: null,
      textContent: '',
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        toggle: (c, force) => {
          const on = force === undefined ? !classes.has(c) : Boolean(force);
          if (on) classes.add(c);
          else classes.delete(c);
          return on;
        },
        contains: (c) => classes.has(c),
      },
      setAttribute: (k, v) => {
        attrs.set(k, String(v));
        if (k === 'class') {
          classes.clear();
          String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
        }
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      appendChild: (ch) => {
        if (ch.tagName === '#fragment') {
          ch.children.slice().forEach((sub) => node.appendChild(sub));
          ch.children.length = 0;
          return ch;
        }
        if (ch.parentNode) ch.parentNode.removeChild(ch);
        ch.parentNode = node;
        children.push(ch);
        return ch;
      },
      removeChild: (ch) => {
        const i = children.indexOf(ch);
        if (i !== -1) {
          children.splice(i, 1);
          ch.parentNode = null;
        }
        return ch;
      },
      addEventListener: (type, fn) => {
        node._listeners = node._listeners || new Map();
        node._listeners.set(type, fn);
      },
      _listeners: null,
      get firstChild() { return children[0] || null; },
      get children() { return children; },
    };
    return node;
  }
  return {
    createElementNS: (_ns, tag) => makeNode(tag),
    createDocumentFragment: () => makeNode('#fragment'),
    makeNode,
  };
}

test('renderer rebuilds gate SVG when reused ID changes type or pin IDs', () => {
  const prevDoc = global.document;
  const mockDoc = createMockSvgDom();
  global.document = mockDoc;
  try {
    const svgRoot = mockDoc.makeNode('svg');
    const r = Renderer.createRenderer(svgRoot, null);
    const gatesLayer = svgRoot.children.find((c) => c.getAttribute('id') === 'gatesLayer');

    // Load SR-Latch (U1 is NOR, 2 inputs, w=96)
    r.render(Storage.importCircuitIntoState(Presets.getPreset('sr-latch')).state);
    const u1Nor = gatesLayer.children.find((g) => g.getAttribute('data-gate-id') === 'U1');
    const norPins = u1Nor.children.filter((ch) => ch.getAttribute('data-pin-kind') === 'in');
    assert.equal(norPins.length, 2);
    assert.equal(u1Nor.children[0].getAttribute('width'), '94');

    // Switch to Ring Osc (U1 is now NOT, 1 input, w=72!)
    r.render(Storage.importCircuitIntoState(Presets.getPreset('ring-osc')).state);
    const u1Not = gatesLayer.children.find((g) => g.getAttribute('data-gate-id') === 'U1');
    const notPins = u1Not.children.filter((ch) => ch.getAttribute('data-pin-kind') === 'in');
    assert.notEqual(u1Not, u1Nor, 'U1 DOM element must be rebuilt when type changes');
    assert.equal(notPins.length, 1);
    assert.equal(u1Not.children[0].getAttribute('width'), '70');

    // Custom pin ID change on same ID & type also forces rebuild
    const customState = Storage.importCircuitIntoState({
      schemaVersion: 1,
      gates: [{ id: 'U1', type: 'NOT', gx: 4, gy: 0, inputPinIds: ['custom_in'], outputPinId: 'custom_out' }],
      wires: [],
    }).state;
    r.render(customState);
    const u1Custom = gatesLayer.children.find((g) => g.getAttribute('data-gate-id') === 'U1');
    assert.notEqual(u1Custom, u1Not, 'U1 DOM element must be rebuilt when pin IDs change');
    const customPin = u1Custom.children.find((ch) => ch.getAttribute('data-pin-kind') === 'in');
    assert.equal(customPin.getAttribute('data-pin-id'), 'custom_in');
    // gy=0 places refText below the plate instead of y=-5
    assert.equal(u1Custom.children[1].getAttribute('y'), '59');
  } finally {
    global.document = prevDoc;
  }
});

test('renderer shows junction dots only at fan-out branches, falls back empty aria-label, and handles wire Delete', () => {
  const prevDoc = global.document;
  const mockDoc = createMockSvgDom();
  global.document = mockDoc;
  try {
    const svgRoot = mockDoc.makeNode('svg');
    const deletedWires = [];
    const r = Renderer.createRenderer(svgRoot, {
      onGatePointerDown: () => {},
      onGateKeyDown: () => {},
      onWireClick: (_ev, wireId) => deletedWires.push(wireId),
    });
    const wiresLayer = svgRoot.children.find((c) => c.getAttribute('id') === 'wiresLayer');
    const gatesLayer = svgRoot.children.find((c) => c.getAttribute('id') === 'gatesLayer');

    // Half Adder: W1 & W3 share fan-out from SW1 -> 1 visible junction dot; W5 & W6 are unbranched -> hidden dots
    const ha = Storage.importCircuitIntoState(Presets.getPreset('half-adder')).state;
    // Also verify defensive label fallback if a whitespace label slips past storage
    ha.gates.get('LED1').label = '   ';
    r.render(ha);

    const w5 = wiresLayer.children.find((w) => w.getAttribute('data-wire-id') === 'W5');
    assert.equal(w5.children[2].classList.contains('hidden'), true, 'unbranched wire W5 must hide junction dot');
    const sw1Dots = ['W1', 'W3']
      .map((id) => wiresLayer.children.find((w) => w.getAttribute('data-wire-id') === id).children[2])
      .filter((dot) => !dot.classList.contains('hidden'));
    assert.equal(sw1Dots.length, 1, 'SW1 fan-out must show exactly 1 junction dot');
    assert.equal(sw1Dots[0].getAttribute('r'), '3');
    assert.equal(sw1Dots[0].getAttribute('cx'), '300');
    assert.equal(sw1Dots[0].getAttribute('cy'), '192');
    // Both sibling wires at (300,192) use crisp 90-degree tee corners (no Q offset gap under dot)
    const w1Line = wiresLayer.children.find((w) => w.getAttribute('data-wire-id') === 'W1').children[1].getAttribute('d');
    const w3Line = wiresLayer.children.find((w) => w.getAttribute('data-wire-id') === 'W3').children[1].getAttribute('d');
    assert.ok(w1Line.includes('L 300 192 ') && !w1Line.includes('Q 300 192'), `W1 must turn sharply at junction: ${w1Line}`);
    assert.ok(w3Line.includes('L 300 192 ') && !w3Line.includes('Q 300 192'), `W3 must turn sharply at junction: ${w3Line}`);

    const led1Group = gatesLayer.children.find((g) => g.getAttribute('data-gate-id') === 'LED1');
    const led1PinHit = led1Group.children.find((ch) => ch.getAttribute('data-pin-kind') === 'in').children[1];
    assert.equal(led1PinHit.getAttribute('aria-label'), 'Input pin 1 of LED1');

    // Focused .wire-hit Delete/Backspace calls onWireClick with preventDefault & stopPropagation
    let prevented = false;
    let stopped = false;
    const hitEl = w5.children[3];
    hitEl._listeners.get('keydown')({
      key: 'Delete',
      preventDefault: () => { prevented = true; },
      stopPropagation: () => { stopped = true; },
    });
    assert.equal(prevented, true);
    assert.equal(stopped, true);
    assert.deepEqual(deletedWires, ['W5']);
    hitEl._listeners.get('keydown')({
      key: 'Backspace',
      preventDefault: () => {},
      stopPropagation: () => {},
    });
    assert.deepEqual(deletedWires, ['W5', 'W5']);
  } finally {
    global.document = prevDoc;
  }
});

test('timing diagram deduplicates same-tick calls and colors LOW vs HIGH historical segments independently', () => {
  const prevDoc = global.document;
  const mockDoc = createMockSvgDom();
  global.document = mockDoc;
  try {
    const svgRoot = mockDoc.makeNode('svg');
    const metaEl = mockDoc.makeNode('span');
    const t = Timing.createTimingDiagram(svgRoot, metaEl);
    const st = State.createEmptyState();
    const sw = State.createGate(st, 'INPUT', 2, 2, { state: 0 });
    st.probes = [sw.id];

    t.recordTick(st);
    sw.state = 1;
    sw.outputValue = 1;
    t.recordTick(st); // same tick 0 -> overwrites rather than adding a duplicate slot
    t.render(st);

    const wave = svgRoot.children.find((c) => c.tagName === 'path');
    // Single sample renders horizontal full-width line (M 88 y L 950 y)
    assert.ok(wave.getAttribute('d').startsWith('M 88 '), `expected full-width single-tick wave, got ${wave.getAttribute('d')}`);
    assert.equal(wave.getAttribute('class'), 'timing-wave-high');

    // Advance across ticks 1 (LOW) and 2 (HIGH) -> emits both low & high segment paths
    st.tick = 1;
    sw.state = 0;
    sw.outputValue = 0;
    t.recordTick(st);
    st.tick = 2;
    sw.state = 1;
    sw.outputValue = 1;
    t.recordTick(st);
    t.render(st);

    const paths = svgRoot.children.filter((c) => c.tagName === 'path');
    assert.ok(paths.some((p) => p.getAttribute('class') === 'timing-wave-low'), 'missing LOW segment path');
    const highPath = paths.find((p) => p.getAttribute('class') === 'timing-wave-high');
    assert.ok(highPath, 'missing HIGH segment path');
    // Latest sample (tick 2, HIGH) must have a horizontal plateau ending flush at right edge x=950.0
    assert.ok(highPath.getAttribute('d').endsWith(' 950.0 ' + highPath.getAttribute('d').split(' ').pop()),
      `latest HIGH sample must reach x=950.0, got ${highPath.getAttribute('d')}`);
    assert.ok(/L 950\.0 [\d.]+$/.test(highPath.getAttribute('d')),
      `expected horizontal ending at 950.0, got ${highPath.getAttribute('d')}`);

    // Rolling 55-tick window caps cleanly at 48 slots with zero NaN and x strictly in [88..950]
    for (let tick = 3; tick <= 55; tick += 1) {
      st.tick = tick;
      sw.state = tick % 2;
      sw.outputValue = tick % 2;
      t.recordTick(st);
    }
    t.render(st);
    const paths55 = svgRoot.children.filter((c) => c.tagName === 'path');
    assert.equal(paths55.length, 2);
    for (const p of paths55) {
      const d = p.getAttribute('d');
      assert.equal(d.includes('NaN'), false);
      const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
      for (let k = 0; k < nums.length; k += 2) {
        assert.ok(nums[k] >= 87.9 && nums[k] <= 950.1, `x out of plot bounds: ${nums[k]}`);
      }
    }
    const lastHigh = paths55.find((p) => p.getAttribute('class') === 'timing-wave-high').getAttribute('d');
    assert.ok(/L 950\.0 [\d.]+$/.test(lastHigh), `tick 55 HIGH sample must span to 950.0, got ${lastHigh}`);
  } finally {
    global.document = prevDoc;
  }
});

// ── 13. Static Hygiene, Zero External Deps & Security Audit ───────────────
test('src/ contains zero external URLs, zero banned libs, zero XSS sinks, zero file:// traps', () => {
  const files = [
    path.join(SRC_DIR, 'index.html'),
    path.join(SRC_DIR, 'styles.css'),
    ...fs.readdirSync(JS_DIR).filter((f) => f.endsWith('.js')).map((f) => path.join(JS_DIR, f)),
  ];

  const bannedPatterns = [
    { re: /https?:\/\//i, label: 'external HTTP/HTTPS URL' },
    { re: /\b(fabric|konva|reactflow|react-flow|cytoscape|jointjs)\b/i, label: 'banned graph library' },
    { re: /type\s*=\s*["']module["']/i, label: 'ES module script (file:// trap)' },
    { re: /crypto\.randomUUID/i, label: 'crypto.randomUUID (file:// trap)' },
    { re: /\bfetch\s*\(/, label: 'fetch() call' },
    { re: /\.innerHTML\b|\.outerHTML\b|insertAdjacentHTML|document\.write/i, label: 'HTML injection sink' },
    { re: /\beval\s*\(|new\s+Function\s*\(/, label: 'dynamic code eval' },
    { re: /set(?:Timeout|Interval)\s*\(\s*['"`]/, label: 'string timer eval' },
    { re: /javascript:/i, label: 'javascript: URL' },
  ];

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    // Strip w3 SVG namespace string if ever present
    const scrubbed = content.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '');
    for (const rule of bannedPatterns) {
      assert.equal(rule.re.test(scrubbed), false, `${rule.label} found in ${path.basename(file)}`);
    }
  }

  const html = fs.readFileSync(path.join(SRC_DIR, 'index.html'), 'utf8');
  assert.equal(/\son[a-z]+\s*=/i.test(html), false, 'inline event handler found in index.html');

  // Verify dead symbols removed cleanly
  const stateSrc = fs.readFileSync(path.join(JS_DIR, 'state.js'), 'utf8');
  const rendererSrc = fs.readFileSync(path.join(JS_DIR, 'renderer.js'), 'utf8');
  assert.equal(stateSrc.includes('selectedWireId'), false, 'unused selectedWireId still in state.js');
  assert.equal(rendererSrc.includes('ledRing'), false, 'unused ledRing still in renderer.js');
  assert.equal(rendererSrc.includes('outLeadActive'), false, 'unused outLeadActive still in renderer.js');
});

// ── 14. Minimalist Slate PCB Lab WCAG Contrast Verification ───────────────
test('Minimalist Slate PCB Lab palette meets WCAG 1.4.1 / 1.4.11 contrast ratios', () => {
  const css = fs.readFileSync(path.join(SRC_DIR, 'styles.css'), 'utf8');
  assert.ok(css.includes('--border-ui: #5E7087;'));
  assert.ok(css.includes('fill: #94A2B3;'));
  assert.ok(css.includes('fill: #394859;'));
  assert.ok(css.includes('fill: var(--text-primary);'));

  assert.ok(contrastRatio('#E8EEF5', '#101920') >= 14.0);
  assert.ok(contrastRatio('#E8EEF5', '#394859') >= 7.0);   // .switch-val LOW
  assert.ok(contrastRatio('#090C10', '#4CE0FF') >= 10.0);  // .switch-val HIGH
  assert.ok(contrastRatio('#4CE0FF', '#394859') >= 5.0);   // HIGH vs LOW switch puck
  assert.ok(contrastRatio('#5C6D81', '#0B1117') >= 3.0);   // LOW puck stroke vs rail
  assert.ok(contrastRatio('#94A2B3', '#101920') >= 6.0);   // .ruler-label
  assert.ok(contrastRatio('#94A2B3', '#121820') >= 4.5);
  assert.ok(contrastRatio('#4CE0FF', '#101920') >= 10.0);
  assert.ok(contrastRatio('#5C6D81', '#101920') >= 3.0);
  assert.ok(contrastRatio('#5C6D81', '#121820') >= 3.0);
  assert.ok(contrastRatio('#4CE0FF', '#5C6D81') >= 3.0);
  assert.ok(contrastRatio('#5E7087', '#1A222D') >= 3.0);   // --border-ui on --bg-control
  assert.ok(contrastRatio('#5E7087', '#121820') >= 3.0);   // --border-ui on --bg-panel
  assert.ok(contrastRatio('#F5A524', '#090C10') >= 9.0);
  assert.ok(contrastRatio('#FF6B6B', '#121820') >= 5.0);

  const html = fs.readFileSync(path.join(SRC_DIR, 'index.html'), 'utf8');
  assert.ok(html.includes('viewBox="-18 0 996 576"'), 'circuitSvg viewBox must leave margin for gx=0/36..37 edge detours');
});

// ── 15. End-to-End app.js Controller Integration Tests (Node vm + DOM mock) ─
test('app.js handles draft cleanup, dragCtx cancellation, fallback reason updates, keyboard guards, and monotonic seqs', () => {
  const vm = require('node:vm');
  const byId = new Map();
  const makeListeners = () => new Map();
  const fire = (node, type, ev = {}) => {
    const e = Object.assign({
      type,
      target: node,
      button: 0,
      key: '',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      clientX: 0,
      clientY: 0,
      pointerId: 1,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; },
    }, ev);
    let cur = node;
    while (cur && !e.propagationStopped) {
      const fns = cur._listeners.get(type);
      if (fns) {
        for (const fn of fns) fn(e);
      }
      cur = e.bubbles === false ? null : cur.parentNode;
    }
    return e;
  };
  const makeEl = (tag, id) => {
    const attrs = new Map();
    const classes = new Set();
    const children = [];
    let curId = id || '';
    const node = {
      tagName: String(tag).toUpperCase(),
      parentNode: null,
      textContent: '',
      value: '',
      checked: false,
      disabled: false,
      maxLength: 0,
      type: '',
      min: '',
      max: '',
      step: '',
      className: '',
      files: [],
      _listeners: makeListeners(),
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        toggle: (c, force) => {
          const on = force === undefined ? !classes.has(c) : Boolean(force);
          if (on) classes.add(c);
          else classes.delete(c);
          return on;
        },
        contains: (c) => classes.has(c),
      },
      setAttribute: (k, v) => {
        const s = String(v);
        attrs.set(k, s);
        if (k === 'id') { node.id = s; byId.set(s, node); }
        if (k === 'class') {
          node.className = s;
          classes.clear();
          s.split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
        }
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      appendChild: (ch) => {
        if (ch.tagName === '#FRAGMENT') {
          ch.children.slice().forEach((sub) => node.appendChild(sub));
          ch.children.length = 0;
          return ch;
        }
        if (ch.parentNode) ch.parentNode.removeChild(ch);
        ch.parentNode = node;
        children.push(ch);
        return ch;
      },
      removeChild: (ch) => {
        const i = children.indexOf(ch);
        if (i !== -1) { children.splice(i, 1); ch.parentNode = null; }
        return ch;
      },
      addEventListener: (type, fn) => {
        if (!node._listeners.has(type)) node._listeners.set(type, []);
        node._listeners.get(type).push(fn);
      },
      blur: () => { fire(node, 'blur', { bubbles: false }); },
      click: () => { fire(node, 'click', { bubbles: true }); },
      closest: (sel) => {
        let cur = node;
        while (cur) {
          if (sel.startsWith('.') && cur.classList && cur.classList.contains(sel.slice(1))) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      querySelector: (sel) => findAll(node, sel)[0] || null,
      querySelectorAll: (sel) => findAll(node, sel),
      getScreenCTM: () => ({ inverse: () => ({}) }),
      hasPointerCapture: () => false,
      setPointerCapture: () => {},
      releasePointerCapture: () => {},
      get firstChild() { return children[0] || null; },
      get children() { return children; },
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(classes).join(' '),
      set: (v) => {
        classes.clear();
        String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
      },
      enumerable: true,
      configurable: true,
    });
    Object.defineProperty(node, 'id', {
      get: () => curId,
      set: (v) => {
        curId = String(v || '');
        if (curId) byId.set(curId, node);
      },
      enumerable: true,
      configurable: true,
    });
    if (id) byId.set(id, node);
    return node;
  };
  const matches = (el, sel) => {
    const parts = sel.match(/(\.[-\w]+|\[[^\]]+\])/g) || [];
    return parts.every((p) => {
      if (p.startsWith('.')) return el.classList && el.classList.contains(p.slice(1));
      const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(p);
      if (!m) return false;
      const val = el.getAttribute(m[1]);
      return m[2] === undefined ? val !== null : val === m[2];
    });
  };
  const findAll = (root, sel) => {
    const out = [];
    const walk = (n) => {
      for (const ch of n.children || []) {
        if (matches(ch, sel)) out.push(ch);
        walk(ch);
      }
    };
    walk(root);
    return out;
  };

  const docRoot = makeEl('html', 'docRoot');
  const requiredIds = [
    'circuitSvg', 'paletteBody', 'partsRail', 'inspectorRail', 'inspectorBody',
    'inspectorTag', 'timingStrip', 'timingSvg', 'timingMeta', 'btnPlayPause',
    'iconPlayPause', 'labelPlayPause', 'btnStep', 'speedSlider', 'speedReadout',
    'tickReadout', 'statusChip', 'btnUndo', 'btnRedo', 'btnImport', 'btnExport',
    'btnClear', 'fileImport', 'btnToggleParts', 'btnToggleTiming',
    'btnToggleInspector', 'btnClearTiming', 'alertBanner', 'alertBannerText',
    'btnDismissAlert', 'toastStack', 'toastText', 'btnToastUndo', 'modeBadge',
  ];
  for (const id of requiredIds) docRoot.appendChild(makeEl('div', id));
  byId.get('alertBanner').classList.add('hidden');
  byId.get('modeBadge').classList.add('hidden');
  byId.get('toastStack').classList.add('hidden');
  byId.get('timingStrip').classList.add('collapsed');
  const presetBtns = ['sr-latch', 'half-adder', 'ring-osc'].map((p) => {
    const b = makeEl('button', `preset-${p}`);
    b.classList.add('btn-preset');
    b.setAttribute('data-preset', p);
    docRoot.appendChild(b);
    return b;
  });

  let storageMode = 'ok';
  const memStore = new Map();
  const mockLocalStorage = {
    get length() { return memStore.size; },
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => {
      if (storageMode === 'quota') { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
      if (storageMode === 'security') { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; }
      memStore.set(k, v);
    },
  };

  class MockDOMPoint {
    constructor(x, y) { this.x = x; this.y = y; }
    matrixTransform() { return { x: this.x, y: this.y }; }
  }

  let lastFileContent = '';
  class MockFileReader {
    readAsText() {
      this.result = lastFileContent;
      if (this.onload) this.onload();
    }
  }

  const winListeners = makeListeners();
  const winObj = {
    addEventListener: (t, fn) => {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    _listeners: winListeners,
  };
  const docObj = {
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag),
    createDocumentFragment: () => makeEl('#fragment'),
    querySelectorAll: (sel) => (sel === '.btn-preset' ? presetBtns : findAll(docRoot, sel)),
    body: docRoot,
  };

  const sandbox = {
    window: winObj,
    document: docObj,
    localStorage: mockLocalStorage,
    DOMPoint: MockDOMPoint,
    FileReader: MockFileReader,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    console,
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const script of [
    'constants.js', 'symbols.js', 'state.js', 'sim.js',
    'storage.js', 'presets.js', 'renderer.js', 'timing.js', 'app.js',
  ]) {
    const src = fs.readFileSync(path.join(JS_DIR, script), 'utf8');
    vm.runInContext(src, ctx, { filename: script });
    if (script !== 'app.js') {
      const k = {
        'constants.js': 'GateCraftConstants',
        'symbols.js': 'GateCraftSymbols',
        'state.js': 'GateCraftState',
        'sim.js': 'GateCraftSim',
        'storage.js': 'GateCraftStorage',
        'presets.js': 'GateCraftPresets',
        'renderer.js': 'GateCraftRenderer',
        'timing.js': 'GateCraftTiming',
      }[script];
      winObj[k] = sandbox[k];
    }
  }

  const svg = byId.get('circuitSvg');
  const fireWinKey = (ev) => fire(winObj, 'keydown', ev);
  const importText = (text) => {
    lastFileContent = text;
    byId.get('fileImport').files = [{ size: text.length }];
    fire(byId.get('fileImport'), 'change');
  };

  // 1. Ctrl+S / Alt+S / Meta+S ignored; plain 's' steps
  assert.equal(byId.get('tickReadout').textContent, '0000');
  fireWinKey({ key: 's', ctrlKey: true });
  fireWinKey({ key: 's', altKey: true });
  fireWinKey({ key: 's', metaKey: true });
  assert.equal(byId.get('tickReadout').textContent, '0000');
  fireWinKey({ key: 's' });
  assert.equal(byId.get('tickReadout').textContent, '0001');

  // 2. Deleting gate that owns pendingWireFrom hides .wire-draft (both Delete key & Inspector button)
  const u1Out = findAll(svg, '[data-gate-id="U1"]')[0];
  const u1OutPin = findAll(u1Out, '[data-pin-kind="out"]')[0];
  const u1OutHit = findAll(u1OutPin, '.pin-hit')[0];
  fire(u1OutHit, 'pointerdown', { button: 0, clientX: 500, clientY: 168 });
  fire(svg, 'pointermove', { clientX: 600, clientY: 220 });
  assert.equal(findAll(svg, '.wire-draft')[0].classList.contains('hidden'), false);
  fire(u1Out, 'keydown', { key: 'Delete' });
  assert.equal(findAll(svg, '.wire-draft')[0].classList.contains('hidden'), true, 'wire-draft must hide on gate Delete');
  assert.equal(byId.get('modeBadge').classList.contains('hidden'), true);
  byId.get('btnUndo').click();

  const u1b = findAll(svg, '[data-gate-id="U1"]')[0];
  const u1bPin = findAll(findAll(u1b, '[data-pin-kind="out"]')[0], '.pin-hit')[0];
  fire(u1bPin, 'pointerdown', { button: 0, clientX: 500, clientY: 168 });
  fire(svg, 'pointermove', { clientX: 620, clientY: 240 });
  const delBtn = findAll(byId.get('inspectorBody'), '.btn-danger-ghost')[0];
  delBtn.click();
  assert.equal(findAll(svg, '.wire-draft')[0].classList.contains('hidden'), true, 'wire-draft must hide on Inspector delete');
  byId.get('btnUndo').click();

  // 3. Palette click clears amber .is-pending pin
  const u1c = findAll(svg, '[data-gate-id="U1"]')[0];
  const u1cPin = findAll(findAll(u1c, '[data-pin-kind="out"]')[0], '.pin-hit')[0];
  fire(u1cPin, 'pointerdown', { button: 0, clientX: 500, clientY: 168 });
  assert.equal(findAll(svg, '.pin-visual.is-pending').length, 1);
  const notPal = findAll(byId.get('paletteBody'), '.palette-item[data-type="NOT"]')[0];
  notPal.click();
  assert.equal(findAll(svg, '.pin-visual.is-pending').length, 0);

  // 4. Clicking existing gate body while placingType is active cancels placement without overlapping gate
  const gateCountBefore = findAll(svg, '.gate').length;
  fire(findAll(svg, '[data-gate-id="SW1"]')[0], 'pointerdown', { button: 0, clientX: 160, clientY: 160 });
  assert.equal(findAll(svg, '.gate').length, gateCountBefore);
  assert.equal(byId.get('modeBadge').classList.contains('hidden'), true);

  // 5. Escape inside inspLabelInput reverts without pushing Undo
  fire(findAll(svg, '[data-gate-id="SW1"]')[0], 'pointerdown', { button: 0, clientX: 160, clientY: 160 });
  fire(svg, 'pointerup', { clientX: 160, clientY: 160 });
  const lblInput = byId.get('inspLabelInput');
  assert.equal(lblInput.value, 'R');
  lblInput.value = 'CHANGED';
  fire(lblInput, 'keydown', { key: 'Escape' });
  assert.equal(lblInput.value, 'R');
  assert.equal(findAll(svg, '[data-gate-id="SW1"]')[0].children[1].textContent, 'R');

  // 6. Stale dragCtx cancelled on Ctrl+Z mid-drag
  const sw1Before = findAll(svg, '[data-gate-id="SW1"]')[0].getAttribute('transform');
  fire(findAll(svg, '[data-gate-id="SW1"]')[0], 'pointerdown', { button: 0, pointerId: 7, clientX: 160, clientY: 160 });
  fire(svg, 'pointermove', { pointerId: 7, clientX: 300, clientY: 160 });
  assert.notEqual(findAll(svg, '[data-gate-id="SW1"]')[0].getAttribute('transform'), sw1Before);
  fireWinKey({ key: 'z', ctrlKey: true });
  const sw1AfterUndo = findAll(svg, '[data-gate-id="SW1"]')[0].getAttribute('transform');
  fire(svg, 'pointermove', { pointerId: 7, clientX: 400, clientY: 160 });
  fire(svg, 'pointerup', { pointerId: 7, clientX: 400, clientY: 160 });
  assert.equal(findAll(svg, '[data-gate-id="SW1"]')[0].getAttribute('transform'), sw1AfterUndo, 'post-Undo move must not drag stale dragCtx');

  // 7. Partial storage failure: quota -> invalid JSON -> security + valid JSON updates amber banner text
  storageMode = 'quota';
  fireWinKey({ key: 's' });
  assert.equal(byId.get('alertBanner').classList.contains('hidden'), false);
  assert.ok(byId.get('alertBannerText').textContent.includes('quota'));
  storageMode = 'security';
  importText('{bad');
  assert.equal(byId.get('alertBanner').classList.contains('is-error'), true);
  importText(JSON.stringify({ schemaVersion: 1, gates: [{ id: 'U999999999', type: 'INPUT', gx: 2, gy: 2 }], wires: [] }));
  assert.equal(byId.get('alertBanner').classList.contains('hidden'), false);
  assert.equal(byId.get('alertBanner').classList.contains('is-error'), false);
  assert.ok(byId.get('alertBannerText').textContent.includes('blocked'), `expected updated security msg, got ${byId.get('alertBannerText').textContent}`);
  storageMode = 'ok';

  // 8. Monotonic IDs across import (U999999999) -> preset load -> Undo -> place new gate (U1000000000)
  byId.get('preset-sr-latch').click();
  byId.get('btnUndo').click();
  findAll(byId.get('paletteBody'), '.palette-item[data-type="NOT"]')[0].click();
  fire(svg, 'pointerdown', { button: 0, clientX: 400, clientY: 300 });
  assert.equal(findAll(svg, '.gate[data-gate-id="U1000000000"]').length, 1,
    'expected monotonic U1000000000 after preset + Undo; got ' + findAll(svg, '.gate').map((g) => g.getAttribute('data-gate-id')).join(','));

  // 9. inspClockPeriod rejects "2.5" and resets DOM value to integer
  findAll(byId.get('paletteBody'), '.palette-item[data-type="CLOCK"]')[0].click();
  fire(svg, 'pointerdown', { button: 0, clientX: 600, clientY: 300 });
  const clkInp = byId.get('inspClockPeriod');
  clkInp.value = '2.5';
  fire(clkInp, 'change');
  assert.equal(byId.get('inspClockPeriod').value, '2');

  // 10. MAX_SAFE_INTEGER import + place gate + wire + step produces valid reloadable autosave
  importText(JSON.stringify({
    schemaVersion: 1,
    meta: { nextGateSeq: Number.MAX_SAFE_INTEGER, nextWireSeq: Number.MAX_SAFE_INTEGER, tick: Number.MAX_SAFE_INTEGER },
    gates: [
      { id: `U${Number.MAX_SAFE_INTEGER}`, type: 'INPUT', gx: 2, gy: 2 },
      { id: 'L1', type: 'LED', gx: 10, gy: 2 },
    ],
    wires: [
      { id: `W${Number.MAX_SAFE_INTEGER}`, fromGateId: `U${Number.MAX_SAFE_INTEGER}`, fromPinId: `U${Number.MAX_SAFE_INTEGER}:out`, toGateId: 'L1', toPinId: 'L1:in:0' },
    ],
  }));
  assert.equal(byId.get('alertBanner').classList.contains('hidden'), true);
  findAll(byId.get('paletteBody'), '.palette-item[data-type="NOT"]')[0].click();
  fire(svg, 'pointerdown', { button: 0, clientX: 500, clientY: 250 });
  fireWinKey({ key: 's' });
  assert.equal(byId.get('tickReadout').textContent, '0000');
  const saved = memStore.get(C.STORAGE_KEY);
  assert.equal(Storage.validateCircuitJSON(saved).ok, true);

  // 11. Keyboard Enter/Space switches pendingWireFrom & Backspace on focused .wire-hit preserves selected gate
  byId.get('preset-sr-latch').click();
  const u1k = findAll(findAll(svg, '[data-gate-id="U1"]')[0], '[data-pin-kind="out"]')[0];
  const u2k = findAll(findAll(svg, '[data-gate-id="U2"]')[0], '[data-pin-kind="out"]')[0];
  fire(findAll(u1k, '.pin-hit')[0], 'keydown', { key: 'Enter' });
  assert.equal(findAll(svg, '.pin-visual.is-pending').length, 1);
  fire(findAll(u2k, '.pin-hit')[0], 'keydown', { key: ' ' });
  assert.equal(findAll(svg, '.pin-visual.is-pending').length, 1);
  assert.ok(findAll(svg, '.wire-draft')[0].getAttribute('d').startsWith('M 504 384'));
  fireWinKey({ key: 'Escape' });
  assert.equal(findAll(svg, '.wire-draft')[0].classList.contains('hidden'), true);

  // Select SW1, press Backspace on focused W5 .wire-hit
  fire(findAll(svg, '[data-gate-id="SW1"]')[0], 'pointerdown', { button: 0, clientX: 160, clientY: 160 });
  fire(svg, 'pointerup', { clientX: 160, clientY: 160 });
  assert.equal(byId.get('inspectorTag').textContent, 'SW1');
  const w5Hit = findAll(findAll(svg, '[data-wire-id="W5"]')[0], '.wire-hit')[0];
  fire(w5Hit, 'keydown', { key: 'Backspace' });
  assert.equal(findAll(svg, '.gate[data-gate-id="SW1"]').length, 1);
  assert.equal(findAll(svg, '.wire-group[data-wire-id="W5"]').length, 0);

  // 12. Valid JSON import resets error banner & still respects storageFallbackMode on quota->ok recovery
  storageMode = 'quota';
  importText(JSON.stringify({ schemaVersion: 1, gates: [{ id: 'SW1', type: 'INPUT', gx: 2, gy: 2 }], wires: [] }));
  assert.equal(byId.get('alertBanner').classList.contains('hidden'), false);
  storageMode = 'ok';
  importText(JSON.stringify({ schemaVersion: 1, gates: [{ id: 'SW1', type: 'INPUT', gx: 2, gy: 2 }], wires: [] }));
  assert.equal(byId.get('alertBanner').classList.contains('hidden'), true);
});
