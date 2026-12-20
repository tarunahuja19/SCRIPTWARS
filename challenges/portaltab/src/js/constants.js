(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.PortalTab = root.PortalTab || {};
    root.PortalTab.Constants = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PALETTE = Object.freeze({
    paper: '#F4F1EA',
    vellum: '#FAF8F3',
    gridMinor: '#E6E1D6',
    gridMajor: '#D6CFC0',
    ruleUi: '#7A7467',
    solidWall: '#6B6558',
    ink: '#17191C',
    inkMuted: '#51565E',
    inkSoft: '#606469',
    portal: '#006E8C',
    portalGlow: '#0086A8',
    sphere: '#B82E22',
    sphereHighlight: '#DE5A4C',
    sphereDark: '#861E15',
    ok: '#1F6E4A',
    warn: '#8F5800',
    bad: '#A62121'
  });

  return Object.freeze({
    CHANNEL_NAME: 'portaltab-sync',
    PROTOCOL_VERSION: 1,

    HEARTBEAT_MS: 300,
    PEER_TIMEOUT_MS: 1750,
    BOUNDS_POLL_MS: 100,
    ACK_TIMEOUT_MS: 500,
    STARTUP_ELECT_MS: 200,
    DEDUP_TTL_MS: 10000,
    DEDUP_MAX: 256,
    TRANSIT_TTL_MS: 180,
    INSPECTOR_MAX_ENTRIES: 18,

    BALL_RADIUS: 20,
    FIXED_DT: 1 / 120,
    MAX_FRAME_DT: 0.05,
    MAX_FIXED_STEPS: 8,
    MAX_SPEED: 1800,
    DEFAULT_LAUNCH_SPEED: 540,
    MIN_FLICK_SPEED: 140,
    RESTITUTION: 0.985,
    DRAG_PER_SEC: 0.03,
    SUBSTEP_RADIUS_FACTOR: 0.4,
    FLICK_SAMPLE_COUNT: 6,
    FLICK_WINDOW_MS: 120,
    SLING_SCALE: 4.5,

    PORTAL_GAP_MIN: -40,
    PORTAL_GAP_MAX: 48,
    SIDE_BORDER_MAX: 16,
    WIDE_CHROME_THRESHOLD: 32,

    GRID_MINOR_PX: 24,
    GRID_MAJOR_PX: 120,
    RULER_STEP_PX: 240,
    TRAIL_LENGTH: 10,
    RIPPLE_DURATION_MS: 280,
    MAX_DPR: 2,

    EDGES: Object.freeze(['left', 'right', 'top', 'bottom']),
    OPPOSITE_EDGE: Object.freeze({
      left: 'right',
      right: 'left',
      top: 'bottom',
      bottom: 'top'
    }),

    PALETTE
  });
});
