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
    // Sunlit Stadium Pitch & Frosted Cloud-White HUD
    paper: '#3E8E4C',
    pitchDark: '#357E42',
    pitchLine: 'rgba(255, 253, 246, 0.56)',
    vellum: '#FAFDF9',
    gridMinor: 'rgba(255, 253, 246, 0.08)',
    gridMajor: 'rgba(255, 253, 246, 0.22)',
    ruleUi: '#4C6E58',
    solidWall: 'rgba(255, 253, 246, 0.78)',
    ink: '#182B20',
    inkMuted: '#3D5A47',
    inkSoft: '#46614F',
    portal: '#1B5E38',
    portalGlow: '#FFFDF5',
    sphere: '#F5B82E',
    sphereHighlight: '#FFD060',
    sphereDark: '#E0A31B',
    goldInk: '#1A281D',
    ok: '#1D6E42',
    warn: '#8A5300',
    bad: '#A22929'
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
    RIPPLE_DURATION_MS: 520,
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
