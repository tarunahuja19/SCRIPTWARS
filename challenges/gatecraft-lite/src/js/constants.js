(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.GateCraftConstants = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const GRID_COLS = 40;
  const GRID_ROWS = 24;
  const CELL = 24;
  const BOARD_WIDTH = GRID_COLS * CELL;
  const BOARD_HEIGHT = GRID_ROWS * CELL;

  const SCHEMA_VERSION = 1;
  const STORAGE_KEY = 'gatecraft.lite.v1.autosave';

  const MAX_UNDO = 50;
  const MAX_RECENT_STATES = 16;
  const MAX_SEQ = Number.MAX_SAFE_INTEGER;
  const MAX_LABEL_LEN = 120;
  const MIN_HALF_PERIOD = 1;
  const MAX_HALF_PERIOD = 64;
  const DEFAULT_HALF_PERIOD = 2;
  const MIN_TICK_HZ = 1;
  const MAX_TICK_HZ = 20;
  const DEFAULT_TICK_HZ = 2;
  const TIMING_HISTORY_LEN = 48;
  const MAX_PROBES = 6;
  const DRAG_THRESHOLD_PX = 4;

  const RESERVED_IDS = Object.freeze([
    '__proto__',
    'constructor',
    'prototype',
    'toString',
    'valueOf',
    'hasOwnProperty',
  ]);

  const GATE_DEFS = Object.freeze({
    AND: Object.freeze({
      type: 'AND',
      name: 'AND',
      category: 'logic',
      prefix: 'U',
      w: 4,
      h: 2,
      inputs: Object.freeze([
        Object.freeze({ x: 0, y: 12 }),
        Object.freeze({ x: 0, y: 36 }),
      ]),
      output: Object.freeze({ x: 96, y: 24 }),
      description: 'HIGH when both inputs are HIGH',
    }),
    OR: Object.freeze({
      type: 'OR',
      name: 'OR',
      category: 'logic',
      prefix: 'U',
      w: 4,
      h: 2,
      inputs: Object.freeze([
        Object.freeze({ x: 0, y: 12 }),
        Object.freeze({ x: 0, y: 36 }),
      ]),
      output: Object.freeze({ x: 96, y: 24 }),
      description: 'HIGH when either input is HIGH',
    }),
    XOR: Object.freeze({
      type: 'XOR',
      name: 'XOR',
      category: 'logic',
      prefix: 'U',
      w: 4,
      h: 2,
      inputs: Object.freeze([
        Object.freeze({ x: 0, y: 12 }),
        Object.freeze({ x: 0, y: 36 }),
      ]),
      output: Object.freeze({ x: 96, y: 24 }),
      description: 'HIGH when inputs differ',
    }),
    NOR: Object.freeze({
      type: 'NOR',
      name: 'NOR',
      category: 'logic',
      prefix: 'U',
      w: 4,
      h: 2,
      inputs: Object.freeze([
        Object.freeze({ x: 0, y: 12 }),
        Object.freeze({ x: 0, y: 36 }),
      ]),
      output: Object.freeze({ x: 96, y: 24 }),
      description: 'HIGH when both inputs are LOW',
    }),
    NAND: Object.freeze({
      type: 'NAND',
      name: 'NAND',
      category: 'logic',
      prefix: 'U',
      w: 4,
      h: 2,
      inputs: Object.freeze([
        Object.freeze({ x: 0, y: 12 }),
        Object.freeze({ x: 0, y: 36 }),
      ]),
      output: Object.freeze({ x: 96, y: 24 }),
      description: 'LOW only when both inputs are HIGH',
    }),
    NOT: Object.freeze({
      type: 'NOT',
      name: 'NOT',
      category: 'logic',
      prefix: 'U',
      w: 3,
      h: 2,
      inputs: Object.freeze([
        Object.freeze({ x: 0, y: 24 }),
      ]),
      output: Object.freeze({ x: 72, y: 24 }),
      description: 'Inverts input signal',
    }),
    INPUT: Object.freeze({
      type: 'INPUT',
      name: 'Toggle',
      category: 'io',
      prefix: 'SW',
      w: 3,
      h: 2,
      inputs: Object.freeze([]),
      output: Object.freeze({ x: 72, y: 24 }),
      description: 'Manual 0 / 1 toggle switch',
    }),
    CLOCK: Object.freeze({
      type: 'CLOCK',
      name: 'Clock',
      category: 'io',
      prefix: 'CLK',
      w: 3,
      h: 2,
      inputs: Object.freeze([]),
      output: Object.freeze({ x: 72, y: 24 }),
      description: 'Periodic square-wave pulse generator',
    }),
    LED: Object.freeze({
      type: 'LED',
      name: 'LED',
      category: 'io',
      prefix: 'LED',
      w: 2,
      h: 2,
      inputs: Object.freeze([
        Object.freeze({ x: 0, y: 24 }),
      ]),
      output: null,
      description: 'Digital output indicator lamp',
    }),
  });

  const PALETTE_GROUPS = Object.freeze([
    Object.freeze({ label: 'I/O & Timing', types: Object.freeze(['INPUT', 'CLOCK', 'LED']) }),
    Object.freeze({ label: 'Logic Gates', types: Object.freeze(['AND', 'OR', 'NOT', 'XOR', 'NOR', 'NAND']) }),
  ]);

  return Object.freeze({
    GRID_COLS,
    GRID_ROWS,
    CELL,
    BOARD_WIDTH,
    BOARD_HEIGHT,
    SCHEMA_VERSION,
    STORAGE_KEY,
    MAX_UNDO,
    MAX_RECENT_STATES,
    MAX_SEQ,
    MAX_LABEL_LEN,
    MIN_HALF_PERIOD,
    MAX_HALF_PERIOD,
    DEFAULT_HALF_PERIOD,
    MIN_TICK_HZ,
    MAX_TICK_HZ,
    DEFAULT_TICK_HZ,
    TIMING_HISTORY_LEN,
    MAX_PROBES,
    DRAG_THRESHOLD_PX,
    RESERVED_IDS,
    GATE_DEFS,
    PALETTE_GROUPS,
  });
});
