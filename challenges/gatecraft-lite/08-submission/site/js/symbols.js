(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.GateCraftSymbols = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Pure ANSI/IEEE Std 91/91a SVG element descriptors for each gate type.
   * Coordinates match local gate footprints in constants.js (CELL = 24px).
   * Rendered strictly via document.createElementNS (zero innerHTML).
   */
  function getSymbolDescriptors(type) {
    switch (type) {
      case 'AND':
        return [
          { tag: 'path', attrs: { d: 'M 0 12 L 26 12 M 0 36 L 26 36', class: 'sym-lead' } },
          { tag: 'path', attrs: { d: 'M 62 24 L 96 24', class: 'sym-lead out-active' } },
          { tag: 'path', attrs: { d: 'M 26 9 L 47 9 A 15 15 0 0 1 47 39 L 26 39 Z', class: 'sym-body' } },
        ];
      case 'NAND':
        return [
          { tag: 'path', attrs: { d: 'M 0 12 L 24 12 M 0 36 L 24 36', class: 'sym-lead' } },
          { tag: 'path', attrs: { d: 'M 68 24 L 96 24', class: 'sym-lead out-active' } },
          { tag: 'path', attrs: { d: 'M 24 9 L 45 9 A 15 15 0 0 1 45 39 L 24 39 Z', class: 'sym-body' } },
          { tag: 'circle', attrs: { cx: '64', cy: '24', r: '4', class: 'sym-bubble' } },
        ];
      case 'OR':
        return [
          { tag: 'path', attrs: { d: 'M 0 12 L 26 12 M 0 36 L 26 36', class: 'sym-lead' } },
          { tag: 'path', attrs: { d: 'M 68 24 L 96 24', class: 'sym-lead out-active' } },
          { tag: 'path', attrs: { d: 'M 22 9 Q 32 24 22 39 L 38 39 Q 56 39 68 24 Q 56 9 38 9 Z', class: 'sym-body' } },
        ];
      case 'NOR':
        return [
          { tag: 'path', attrs: { d: 'M 0 12 L 25 12 M 0 36 L 25 36', class: 'sym-lead' } },
          { tag: 'path', attrs: { d: 'M 74 24 L 96 24', class: 'sym-lead out-active' } },
          { tag: 'path', attrs: { d: 'M 20 9 Q 30 24 20 39 L 36 39 Q 53 39 65 24 Q 53 9 36 9 Z', class: 'sym-body' } },
          { tag: 'circle', attrs: { cx: '69.5', cy: '24', r: '4', class: 'sym-bubble' } },
        ];
      case 'XOR':
        return [
          { tag: 'path', attrs: { d: 'M 0 12 L 22 12 M 0 36 L 22 36', class: 'sym-lead' } },
          { tag: 'path', attrs: { d: 'M 70 24 L 96 24', class: 'sym-lead out-active' } },
          { tag: 'path', attrs: { d: 'M 18 9 Q 28 24 18 39', class: 'sym-arc' } },
          { tag: 'path', attrs: { d: 'M 24 9 Q 34 24 24 39 L 40 39 Q 58 39 70 24 Q 58 9 40 9 Z', class: 'sym-body' } },
        ];
      case 'NOT':
        return [
          { tag: 'path', attrs: { d: 'M 0 24 L 21 24', class: 'sym-lead' } },
          { tag: 'path', attrs: { d: 'M 55 24 L 72 24', class: 'sym-lead out-active' } },
          { tag: 'path', attrs: { d: 'M 21 11 L 47 24 L 21 37 Z', class: 'sym-body' } },
          { tag: 'circle', attrs: { cx: '51.5', cy: '24', r: '4', class: 'sym-bubble' } },
        ];
      case 'INPUT':
        return [
          { tag: 'path', attrs: { d: 'M 54 24 L 72 24', class: 'sym-lead out-active' } },
          { tag: 'rect', attrs: { x: '10', y: '11', width: '44', height: '26', rx: '13', class: 'switch-rail' } },
        ];
      case 'CLOCK':
        return [
          { tag: 'path', attrs: { d: 'M 56 24 L 72 24', class: 'sym-lead out-active' } },
          { tag: 'rect', attrs: { x: '8', y: '10', width: '48', height: '28', rx: '8', class: 'clock-screen' } },
          { tag: 'path', attrs: { d: 'M 14 25 L 20 25 L 20 16 L 29 16 L 29 25 L 38 25 L 38 16 L 47 16 L 47 25', class: 'sym-wave' } },
        ];
      case 'LED':
        return [
          { tag: 'path', attrs: { d: 'M 0 24 L 11 24', class: 'sym-lead' } },
          { tag: 'circle', attrs: { cx: '28', cy: '24', r: '15.5', class: 'led-bezel' } },
          { tag: 'circle', attrs: { cx: '28', cy: '24', r: '11', class: 'led-lens' } },
          { tag: 'ellipse', attrs: { cx: '24.5', cy: '19.5', rx: '4.2', ry: '2.1', transform: 'rotate(-28 24.5 19.5)', class: 'led-glint' } },
        ];
      default:
        return [];
    }
  }

  /**
   * Compact 48x24 icon descriptors for the left parts rail.
   */
  function getPaletteIconDescriptors(type) {
    switch (type) {
      case 'AND':
        return {
          viewBox: '0 0 48 24',
          elements: [
            { tag: 'path', attrs: { d: 'M 2 7 L 13 7 M 2 17 L 13 17 M 33 12 L 46 12', class: 'ico-stroke' } },
            { tag: 'path', attrs: { d: 'M 13 4 L 24 4 A 8 8 0 0 1 24 20 L 13 20 Z', class: 'ico-body' } },
          ],
        };
      case 'NAND':
        return {
          viewBox: '0 0 48 24',
          elements: [
            { tag: 'path', attrs: { d: 'M 2 7 L 11 7 M 2 17 L 11 17 M 37 12 L 46 12', class: 'ico-stroke' } },
            { tag: 'path', attrs: { d: 'M 11 4 L 22 4 A 8 8 0 0 1 22 20 L 11 20 Z', class: 'ico-body' } },
            { tag: 'circle', attrs: { cx: '33.5', cy: '12', r: '2.8', class: 'ico-body' } },
          ],
        };
      case 'OR':
        return {
          viewBox: '0 0 48 24',
          elements: [
            { tag: 'path', attrs: { d: 'M 2 7 L 13 7 M 2 17 L 13 17 M 36 12 L 46 12', class: 'ico-stroke' } },
            { tag: 'path', attrs: { d: 'M 11 4 Q 17 12 11 20 L 20 20 Q 30 20 36 12 Q 30 4 20 4 Z', class: 'ico-body' } },
          ],
        };
      case 'NOR':
        return {
          viewBox: '0 0 48 24',
          elements: [
            { tag: 'path', attrs: { d: 'M 2 7 L 12 7 M 2 17 L 12 17 M 39 12 L 46 12', class: 'ico-stroke' } },
            { tag: 'path', attrs: { d: 'M 9 4 Q 15 12 9 20 L 18 20 Q 27 20 33 12 Q 27 4 18 4 Z', class: 'ico-body' } },
            { tag: 'circle', attrs: { cx: '36', cy: '12', r: '2.8', class: 'ico-body' } },
          ],
        };
      case 'XOR':
        return {
          viewBox: '0 0 48 24',
          elements: [
            { tag: 'path', attrs: { d: 'M 2 7 L 10 7 M 2 17 L 10 17 M 37 12 L 46 12', class: 'ico-stroke' } },
            { tag: 'path', attrs: { d: 'M 8 4 Q 14 12 8 20', class: 'ico-stroke' } },
            { tag: 'path', attrs: { d: 'M 12 4 Q 18 12 12 20 L 21 20 Q 31 20 37 12 Q 31 4 21 4 Z', class: 'ico-body' } },
          ],
        };
      case 'NOT':
        return {
          viewBox: '0 0 48 24',
          elements: [
            { tag: 'path', attrs: { d: 'M 2 12 L 13 12 M 35 12 L 46 12', class: 'ico-stroke' } },
            { tag: 'path', attrs: { d: 'M 13 5 L 29 12 L 13 19 Z', class: 'ico-body' } },
            { tag: 'circle', attrs: { cx: '32', cy: '12', r: '2.8', class: 'ico-body' } },
          ],
        };
      case 'INPUT':
        return {
          viewBox: '0 0 48 24',
          elements: [
            { tag: 'path', attrs: { d: 'M 33 12 L 46 12', class: 'ico-stroke' } },
            { tag: 'rect', attrs: { x: '6', y: '5', width: '27', height: '14', rx: '7', class: 'ico-body' } },
            { tag: 'circle', attrs: { cx: '25.5', cy: '12', r: '4.5', class: 'ico-accent' } },
          ],
        };
      case 'CLOCK':
        return {
          viewBox: '0 0 48 24',
          elements: [
            { tag: 'path', attrs: { d: 'M 35 12 L 46 12', class: 'ico-stroke' } },
            { tag: 'rect', attrs: { x: '5', y: '4', width: '30', height: '16', rx: '5', class: 'ico-body' } },
            { tag: 'path', attrs: { d: 'M 9 15 L 13 15 L 13 9 L 20 9 L 20 15 L 27 15 L 27 9 L 31 9', class: 'ico-accent-stroke' } },
          ],
        };
      case 'LED':
        return {
          viewBox: '0 0 48 24',
          elements: [
            { tag: 'path', attrs: { d: 'M 2 12 L 15 12', class: 'ico-stroke' } },
            { tag: 'circle', attrs: { cx: '24', cy: '12', r: '8', class: 'ico-body' } },
            { tag: 'circle', attrs: { cx: '24', cy: '12', r: '4.5', class: 'ico-accent' } },
          ],
        };
      default:
        return { viewBox: '0 0 48 24', elements: [] };
    }
  }

  const TRUTH_TABLES = Object.freeze({
    AND: Object.freeze({
      headers: Object.freeze(['A', 'B', 'Q']),
      rows: Object.freeze([
        Object.freeze([0, 0, 0]),
        Object.freeze([0, 1, 0]),
        Object.freeze([1, 0, 0]),
        Object.freeze([1, 1, 1]),
      ]),
    }),
    OR: Object.freeze({
      headers: Object.freeze(['A', 'B', 'Q']),
      rows: Object.freeze([
        Object.freeze([0, 0, 0]),
        Object.freeze([0, 1, 1]),
        Object.freeze([1, 0, 1]),
        Object.freeze([1, 1, 1]),
      ]),
    }),
    XOR: Object.freeze({
      headers: Object.freeze(['A', 'B', 'Q']),
      rows: Object.freeze([
        Object.freeze([0, 0, 0]),
        Object.freeze([0, 1, 1]),
        Object.freeze([1, 0, 1]),
        Object.freeze([1, 1, 0]),
      ]),
    }),
    NOR: Object.freeze({
      headers: Object.freeze(['A', 'B', 'Q']),
      rows: Object.freeze([
        Object.freeze([0, 0, 1]),
        Object.freeze([0, 1, 0]),
        Object.freeze([1, 0, 0]),
        Object.freeze([1, 1, 0]),
      ]),
    }),
    NAND: Object.freeze({
      headers: Object.freeze(['A', 'B', 'Q']),
      rows: Object.freeze([
        Object.freeze([0, 0, 1]),
        Object.freeze([0, 1, 1]),
        Object.freeze([1, 0, 1]),
        Object.freeze([1, 1, 0]),
      ]),
    }),
    NOT: Object.freeze({
      headers: Object.freeze(['A', 'Q']),
      rows: Object.freeze([
        Object.freeze([0, 1]),
        Object.freeze([1, 0]),
      ]),
    }),
    LED: Object.freeze({
      headers: Object.freeze(['IN', 'LAMP']),
      rows: Object.freeze([
        Object.freeze([0, 0]),
        Object.freeze([1, 1]),
      ]),
    }),
  });

  return Object.freeze({
    getSymbolDescriptors,
    getPaletteIconDescriptors,
    TRUTH_TABLES,
  });
});
