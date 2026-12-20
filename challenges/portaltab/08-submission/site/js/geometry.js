(function (root, factory) {
  'use strict';
  const Constants =
    typeof module === 'object' && module.exports
      ? require('./constants.js')
      : root.PortalTab.Constants;
  const api = factory(Constants);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.PortalTab = root.PortalTab || {};
    root.PortalTab.Geometry = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Constants) {
  'use strict';

  function finiteOr(value, fallback) {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  }

  function normalizeOffset(calOffset) {
    if (!calOffset || typeof calOffset !== 'object') {
      return { dx: 0, dy: 0 };
    }
    return {
      dx: finiteOr(calOffset.dx, 0),
      dy: finiteOr(calOffset.dy, 0)
    };
  }

  function compareIds(a, b) {
    const sa = String(a);
    const sb = String(b);
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    return 0;
  }

  function clamp(value, min, max) {
    if (max < min) return min;
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  /**
   * Computes desktop-space bounds for the viewport without clamping negative
   * multi-monitor coordinates. Prefers non-RFP-zeroed Gecko mozInnerScreenX/Y
   * when available; otherwise adjusts vertical chrome offset using bounded
   * symmetric DWM side borders and flags wide-chrome (e.g. docked DevTools).
   */
  function getWindowBounds(id, calOffset, win, nowFn) {
    const target = win || (typeof window !== 'undefined' ? window : globalThis);
    const { dx, dy } = normalizeOffset(calOffset);
    const now = typeof nowFn === 'function' ? nowFn() : Date.now();

    const rawScreenX = finiteOr(target.screenX, finiteOr(target.screenLeft, 0));
    const rawScreenY = finiteOr(target.screenY, finiteOr(target.screenTop, 0));
    const width = Math.max(1, finiteOr(target.innerWidth, 1));
    const height = Math.max(1, finiteOr(target.innerHeight, 1));
    const outerWidth = Math.max(width, finiteOr(target.outerWidth, width));
    const outerHeight = Math.max(height, finiteOr(target.outerHeight, height));
    const dpr = Math.max(1, finiteOr(target.devicePixelRatio, 1));

    const widthDiff = outerWidth - width;
    const rawSide = widthDiff / 2;
    const sideBorder = rawSide > 0 && rawSide <= Constants.SIDE_BORDER_MAX ? rawSide : 0;
    const chromeY = Math.max(0, outerHeight - height - sideBorder);

    let x = rawScreenX;
    let y = rawScreenY + chromeY;
    let anomaly = null;
    let source = 'screen-chrome';

    const hasMoz =
      typeof target.mozInnerScreenX === 'number' &&
      typeof target.mozInnerScreenY === 'number' &&
      Number.isFinite(target.mozInnerScreenX) &&
      Number.isFinite(target.mozInnerScreenY);

    if (hasMoz) {
      const mozX = target.mozInnerScreenX;
      const mozY = target.mozInnerScreenY;
      const isRfpZero = mozX === 0 && mozY === 0 && outerWidth === width;
      if (isRfpZero) {
        anomaly = 'rfp-zero';
      } else {
        x = mozX;
        y = mozY;
        source = 'moz-inner';
      }
    }

    if (anomaly === null && widthDiff > Constants.WIDE_CHROME_THRESHOLD) {
      anomaly = 'wide-chrome';
    }

    return {
      id: String(id),
      x: x + dx,
      y: y + dy,
      width,
      height,
      outerWidth,
      outerHeight,
      dpr,
      chromeY: Math.round(chromeY),
      sideBorder: Math.round(sideBorder),
      source,
      anomaly,
      timestamp: now
    };
  }

  function localToDesktop(x, y, bounds) {
    return {
      x: bounds.x + x,
      y: bounds.y + y
    };
  }

  function desktopToLocal(screenX, screenY, bounds) {
    return {
      x: screenX - bounds.x,
      y: screenY - bounds.y
    };
  }

  function computeEdgeCandidate(self, peer, edge, minOverlap, gapMin, gapMax) {
    let gap;
    let startDesktop;
    let endDesktop;
    let start;
    let end;

    if (edge === 'right') {
      gap = peer.x - (self.x + self.width);
      startDesktop = Math.max(self.y, peer.y);
      endDesktop = Math.min(self.y + self.height, peer.y + peer.height);
      start = startDesktop - self.y;
      end = endDesktop - self.y;
    } else if (edge === 'left') {
      gap = self.x - (peer.x + peer.width);
      startDesktop = Math.max(self.y, peer.y);
      endDesktop = Math.min(self.y + self.height, peer.y + peer.height);
      start = startDesktop - self.y;
      end = endDesktop - self.y;
    } else if (edge === 'bottom') {
      gap = peer.y - (self.y + self.height);
      startDesktop = Math.max(self.x, peer.x);
      endDesktop = Math.min(self.x + self.width, peer.x + peer.width);
      start = startDesktop - self.x;
      end = endDesktop - self.x;
    } else if (edge === 'top') {
      gap = self.y - (peer.y + peer.height);
      startDesktop = Math.max(self.x, peer.x);
      endDesktop = Math.min(self.x + self.width, peer.x + peer.width);
      start = startDesktop - self.x;
      end = endDesktop - self.x;
    } else {
      return null;
    }

    const overlap = endDesktop - startDesktop;
    if (gap < gapMin || gap > gapMax || overlap < minOverlap) {
      return null;
    }

    return {
      edge,
      oppositeEdge: Constants.OPPOSITE_EDGE[edge],
      peerId: String(peer.id),
      gap,
      overlap,
      start,
      end,
      startDesktop,
      endDesktop,
      peerBounds: {
        id: String(peer.id),
        x: peer.x,
        y: peer.y,
        width: peer.width,
        height: peer.height
      }
    };
  }

  function isBetterCandidate(candidate, current) {
    if (!current) return true;
    const absGapDiff = Math.abs(candidate.gap) - Math.abs(current.gap);
    if (absGapDiff !== 0) return absGapDiff < 0;
    const overlapDiff = current.overlap - candidate.overlap;
    if (overlapDiff !== 0) return overlapDiff < 0;
    return compareIds(candidate.peerId, current.peerId) < 0;
  }

  /**
   * Detects active portal links across all four edges (left, right, top, bottom)
   * supporting 2-window side-by-side setups, vertical stacks, and 3+ window meshes.
   * Deterministic tie-break: |gap| asc -> overlap desc -> peerId asc.
   */
  function detectPortals(self, peers, radius, opts) {
    const portals = { left: null, right: null, top: null, bottom: null };
    if (!self || !peers) return portals;

    const r = finiteOr(radius, Constants.BALL_RADIUS);
    const minOverlap = 2 * r;
    const gapMin = opts && Number.isFinite(opts.gapMin) ? opts.gapMin : Constants.PORTAL_GAP_MIN;
    const gapMax = opts && Number.isFinite(opts.gapMax) ? opts.gapMax : Constants.PORTAL_GAP_MAX;

    const list = Array.isArray(peers)
      ? peers
      : peers instanceof Map
        ? Array.from(peers.values())
        : Object.values(peers);

    for (let i = 0; i < list.length; i += 1) {
      const entry = list[i];
      const peer = entry && entry.bounds ? entry.bounds : entry;
      if (!peer || !peer.id || String(peer.id) === String(self.id)) continue;
      if (
        !Number.isFinite(peer.x) ||
        !Number.isFinite(peer.y) ||
        !Number.isFinite(peer.width) ||
        !Number.isFinite(peer.height) ||
        peer.width <= 0 ||
        peer.height <= 0
      ) {
        continue;
      }

      for (let e = 0; e < Constants.EDGES.length; e += 1) {
        const edge = Constants.EDGES[e];
        const candidate = computeEdgeCandidate(self, peer, edge, minOverlap, gapMin, gapMax);
        if (candidate && isBetterCandidate(candidate, portals[edge])) {
          portals[edge] = candidate;
        }
      }
    }

    return portals;
  }

  /**
   * Adjusts an incoming HANDOFF payload from shared desktop coordinates into
   * the receiving window's local viewport space so vertical (left/right) and
   * horizontal (top/bottom) trajectories stay physically aligned across bezels.
   */
  function mapHandoffToLocal(payload, targetBounds, entryEdge, radius) {
    const r = finiteOr(radius, finiteOr(payload.radius, Constants.BALL_RADIUS));
    const localDesktop = desktopToLocal(payload.screenX, payload.screenY, targetBounds);

    let x = localDesktop.x;
    let y = localDesktop.y;

    if (entryEdge === 'left') {
      x = 0;
      y = clamp(localDesktop.y, r, targetBounds.height - r);
    } else if (entryEdge === 'right') {
      x = targetBounds.width;
      y = clamp(localDesktop.y, r, targetBounds.height - r);
    } else if (entryEdge === 'top') {
      x = clamp(localDesktop.x, r, targetBounds.width - r);
      y = 0;
    } else if (entryEdge === 'bottom') {
      x = clamp(localDesktop.x, r, targetBounds.width - r);
      y = targetBounds.height;
    }

    return { x, y };
  }

  function hasRimClearance(portal, perpCoord, radius) {
    if (!portal) return false;
    return perpCoord >= portal.start + radius && perpCoord <= portal.end - radius;
  }

  function getConnectedPortalCount(portals) {
    if (!portals) return 0;
    let count = 0;
    for (let i = 0; i < Constants.EDGES.length; i += 1) {
      if (portals[Constants.EDGES[i]]) count += 1;
    }
    return count;
  }

  return Object.freeze({
    compareIds,
    clamp,
    getWindowBounds,
    localToDesktop,
    desktopToLocal,
    detectPortals,
    mapHandoffToLocal,
    hasRimClearance,
    getConnectedPortalCount
  });
});
