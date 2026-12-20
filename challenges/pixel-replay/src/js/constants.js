(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.PixelReplay = root.PixelReplay || {};
    root.PixelReplay.Constants = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const GRID_SIZE = 16;
  const CELL_COUNT = GRID_SIZE * GRID_SIZE;

  // Curated 16-color ceramic / risograph printmaking palette
  const PALETTE = Object.freeze([
    '#1B1D1F', // Carbon Ink
    '#4A525A', // Graphite Slate
    '#9CA6AD', // Warm Ash
    '#F4EFE3', // Archival Cream
    '#C83E2B', // Vermilion Red
    '#FF7A63', // Riso Coral
    '#E8913A', // Terracotta Ochre
    '#F0BE45', // Marigold Yellow
    '#1E5647', // Pine Press
    '#3E9C7B', // Verdigris
    '#A4D4AE', // Sage Wash
    '#1F4D8F', // Cobalt Plate
    '#4F86D9', // Cerulean
    '#8AB8F0', // Sky Tint
    '#7D3B62', // Plum Ink
    '#D47FA6'  // Rose Print
  ]);

  // Replay step delay (ms per atomic cell action)
  const REPLAY_SPEEDS = Object.freeze({
    1: 96,
    2: 48,
    4: 24
  });

  // Compact 16x16 "Riso Tulip" starter artwork (shown ONLY when localStorage is empty)
  const SAMPLE_ART_ROWS = Object.freeze([
    '................',
    '.....R...R......',
    '....RPR.RPR.....',
    '....RPPPPRR.....',
    '....RPPOPPR.....',
    '.....RPPPR......',
    '......RRR.......',
    '.......G........',
    '...GG..G..GG....',
    '..GVVG.G.GVVG...',
    '...GGGGGGGGG....',
    '.......G........',
    '....CCCCCCC.....',
    '.....CCCCC......',
    '.....CWWWC......',
    '......CCC.......'
  ]);

  const SAMPLE_KEY = Object.freeze({
    '.': null,
    'R': '#C83E2B',
    'P': '#FF7A63',
    'O': '#F0BE45',
    'G': '#1E5647',
    'V': '#3E9C7B',
    'C': '#1F4D8F',
    'W': '#8AB8F0'
  });

  function buildSampleStrokes() {
    const strokes = [];
    const groups = [
      { id: 1, tool: 'brush', color: '#1F4D8F', chars: ['C', 'W'] },
      { id: 2, tool: 'brush', color: '#1E5647', chars: ['G', 'V'] },
      { id: 3, tool: 'brush', color: '#C83E2B', chars: ['R', 'P', 'O'] }
    ];
    for (let g = 0; g < groups.length; g += 1) {
      const grp = groups[g];
      const changes = [];
      for (let r = 0; r < GRID_SIZE; r += 1) {
        const row = SAMPLE_ART_ROWS[r];
        for (let c = 0; c < GRID_SIZE; c += 1) {
          const ch = row[c];
          if (grp.chars.includes(ch)) {
            changes.push({
              index: r * GRID_SIZE + c,
              before: null,
              after: SAMPLE_KEY[ch]
            });
          }
        }
      }
      strokes.push({
        id: grp.id,
        tool: grp.tool,
        color: grp.color,
        changes
      });
    }
    return strokes;
  }

  return Object.freeze({
    GRID_SIZE,
    CELL_COUNT,
    STORAGE_KEY: 'pixelreplay.v1.state',
    SCHEMA_VERSION: 1,
    MAX_HISTORY_STROKES: 200,
    EXPORT_SCALE: 16,
    PALETTE,
    REPLAY_SPEEDS,
    DEFAULT_COLOR: '#C83E2B',
    buildSampleStrokes
  });
});
