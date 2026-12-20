(function (root, factory) {
  'use strict';
  const Constants =
    typeof module === 'object' && module.exports
      ? require('./constants.js')
      : root.PortalTab.Constants;
  const Geometry =
    typeof module === 'object' && module.exports
      ? require('./geometry.js')
      : root.PortalTab.Geometry;
  const api = factory(Constants, Geometry);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.PortalTab = root.PortalTab || {};
    root.PortalTab.Renderer = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Constants, Geometry) {
  'use strict';

  const P = Constants.PALETTE;
  const FONT_MONO = '"Cascadia Mono","SFMono-Regular",ui-monospace,Consolas,monospace';
  const FONT_UI = '"Segoe UI",system-ui,-apple-system,Helvetica,Arial,sans-serif';

  function positiveMod(value, mod) {
    return ((value % mod) + mod) % mod;
  }

  function formatSpeed(speed) {
    return Math.round(speed) + ' px/s';
  }

  function formatAngle(vx, vy) {
    const deg = Math.round((Math.atan2(vy, vx) * 180) / Math.PI);
    return (deg >= 0 ? '+' : '') + deg + ' deg';
  }

  /**
   * Draws the shared desktop-locked drafting grid and coordinate rulers so grid
   * lines align seamlessly across side-by-side or vertically stacked windows.
   */
  function drawGrid(ctx, bounds, portals) {
    const w = bounds.width;
    const h = bounds.height;
    ctx.fillStyle = P.paper;
    ctx.fillRect(0, 0, w, h);

    // Subtle minor grid (24px desktop-locked)
    const minor = Constants.GRID_MINOR_PX;
    const startMinorX = -positiveMod(bounds.x, minor);
    const startMinorY = -positiveMod(bounds.y, minor);

    ctx.beginPath();
    for (let x = startMinorX; x <= w; x += minor) {
      const px = Math.round(x) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    for (let y = startMinorY; y <= h; y += minor) {
      const py = Math.round(y) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.strokeStyle = P.gridMinor;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Major drafting grid (120px desktop-locked)
    const major = Constants.GRID_MAJOR_PX;
    const firstMajorX = Math.floor(bounds.x / major) * major;
    const firstMajorY = Math.floor(bounds.y / major) * major;

    ctx.beginPath();
    for (let dx = firstMajorX; dx <= bounds.x + w; dx += major) {
      const px = Math.round(dx - bounds.x) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    for (let dy = firstMajorY; dy <= bounds.y + h; dy += major) {
      const py = Math.round(dy - bounds.y) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.strokeStyle = P.gridMajor;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Registration crosshairs at major intersections + coordinate stamps
    ctx.fillStyle = P.inkSoft;
    ctx.font = '10px ' + FONT_MONO;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    for (let dx = firstMajorX; dx <= bounds.x + w; dx += major) {
      const lx = dx - bounds.x;
      if (lx < -8 || lx > w + 8) continue;
      for (let dy = firstMajorY; dy <= bounds.y + h; dy += major) {
        const ly = dy - bounds.y;
        if (ly < -8 || ly > h + 8) continue;
        ctx.beginPath();
        ctx.moveTo(Math.round(lx) - 3.5, Math.round(ly) + 0.5);
        ctx.lineTo(Math.round(lx) + 4.5, Math.round(ly) + 0.5);
        ctx.moveTo(Math.round(lx) + 0.5, Math.round(ly) - 3.5);
        ctx.lineTo(Math.round(lx) + 0.5, Math.round(ly) + 4.5);
        ctx.strokeStyle = P.gridMajor;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      if (dx % Constants.RULER_STEP_PX === 0 && lx > 16 && lx < w - 54) {
        ctx.fillText('X' + Math.round(dx), lx + 4, h - 14);
      }
    }

    ctx.textBaseline = 'middle';
    const yLabelX = portals && portals.left ? 34 : 8;
    for (let dy = firstMajorY; dy <= bounds.y + h; dy += major) {
      const ly = dy - bounds.y;
      if (dy % Constants.RULER_STEP_PX === 0 && ly > 106 && ly < h - 32) {
        ctx.fillText('Y' + Math.round(dy), yLabelX, ly - 8);
      }
    }
  }

  /**
   * Draws solid perimeter bezels and active machined portal apertures strictly
   * over each overlapping [start, end] segment with vernier ticks and glow.
   */
  function drawEdgesAndPortals(ctx, bounds, portals, now, reducedMotion) {
    const w = bounds.width;
    const h = bounds.height;
    const edges = Constants.EDGES;

    // Base solid frame lines
    ctx.strokeStyle = P.solidWall;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    const pulse = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(now * 0.004);

    for (let i = 0; i < edges.length; i += 1) {
      const edge = edges[i];
      const portal = portals ? portals[edge] : null;
      if (!portal) continue;

      const s = Geometry.clamp(portal.start, 0, edge === 'left' || edge === 'right' ? h : w);
      const e = Geometry.clamp(portal.end, 0, edge === 'left' || edge === 'right' ? h : w);
      if (e <= s) continue;

      const shortPeer = portal.peerId.replace(/-/g, '').slice(0, 4).toUpperCase();
      const span = e - s;
      const mid = (s + e) / 2;

      ctx.save();
      if (edge === 'right' || edge === 'left') {
        const isRight = edge === 'right';
        const ex = isRight ? w : 0;
        const inward = isRight ? -1 : 1;

        // Clear solid bezel inside the aperture opening
        ctx.fillStyle = P.paper;
        ctx.fillRect(isRight ? w - 3 : 0, s, 3, span);

        // Subtle optical teal wash inside the aperture
        const grad = ctx.createLinearGradient(ex, 0, ex + inward * 30, 0);
        grad.addColorStop(0, 'rgba(0, 134, 168, ' + (0.28 * pulse).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(0, 134, 168, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(isRight ? w - 30 : 0, s, 30, span);

        // Active glowing rail
        ctx.strokeStyle = P.portalGlow;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ex + inward * 2, s);
        ctx.lineTo(ex + inward * 2, e);
        ctx.stroke();

        // Vernier ticks strictly along [start, end]
        ctx.strokeStyle = P.portal;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let y = s; y <= e; y += 24) {
          const tickLen = Math.abs(y - mid) < 13 ? 11 : 6;
          ctx.moveTo(ex + inward * 4, y + 0.5);
          ctx.lineTo(ex + inward * (4 + tickLen), y + 0.5);
        }
        ctx.stroke();

        // Machined aperture end-caps
        ctx.fillStyle = P.portal;
        ctx.fillRect(isRight ? w - 12 : 0, s - 1, 12, 3);
        ctx.fillRect(isRight ? w - 12 : 0, e - 2, 12, 3);

        // Aperture label pill (vertical margin)
        if (span >= 80) {
          ctx.save();
          ctx.translate(ex + inward * 20, mid);
          ctx.rotate(isRight ? -Math.PI / 2 : Math.PI / 2);
          ctx.font = '600 10px ' + FONT_MONO;
          ctx.fillStyle = P.portal;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('PORTAL · ' + shortPeer, 0, 0);
          ctx.restore();
        }
      } else {
        const isBottom = edge === 'bottom';
        const ey = isBottom ? h : 0;
        const inward = isBottom ? -1 : 1;

        ctx.fillStyle = P.paper;
        ctx.fillRect(s, isBottom ? h - 3 : 0, span, 3);

        const grad = ctx.createLinearGradient(0, ey, 0, ey + inward * 30);
        grad.addColorStop(0, 'rgba(0, 134, 168, ' + (0.28 * pulse).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(0, 134, 168, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(s, isBottom ? h - 30 : 0, span, 30);

        ctx.strokeStyle = P.portalGlow;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(s, ey + inward * 2);
        ctx.lineTo(e, ey + inward * 2);
        ctx.stroke();

        ctx.strokeStyle = P.portal;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = s; x <= e; x += 24) {
          const tickLen = Math.abs(x - mid) < 13 ? 11 : 6;
          ctx.moveTo(x + 0.5, ey + inward * 4);
          ctx.lineTo(x + 0.5, ey + inward * (4 + tickLen));
        }
        ctx.stroke();

        ctx.fillStyle = P.portal;
        ctx.fillRect(s - 1, isBottom ? h - 12 : 0, 3, 12);
        ctx.fillRect(e - 2, isBottom ? h - 12 : 0, 3, 12);

        if (span >= 120) {
          ctx.font = '600 10px ' + FONT_MONO;
          ctx.fillStyle = P.portal;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('PORTAL · ' + shortPeer, mid, ey + inward * 20);
        }
      }
      ctx.restore();
    }
  }

  function drawRipples(ctx, bounds, ripples, now, reducedMotion) {
    if (reducedMotion || !ripples || ripples.length === 0) return;
    for (let i = 0; i < ripples.length; i += 1) {
      const rp = ripples[i];
      const age = (now - rp.at) / Constants.RIPPLE_DURATION_MS;
      if (age < 0 || age >= 1) continue;
      const alpha = (1 - age) * 0.45;
      const len = 18 + age * 46;

      let cx = 0;
      let cy = 0;
      if (rp.edge === 'left') {
        cx = 2;
        cy = rp.perp;
      } else if (rp.edge === 'right') {
        cx = bounds.width - 2;
        cy = rp.perp;
      } else if (rp.edge === 'top') {
        cx = rp.perp;
        cy = 2;
      } else {
        cx = rp.perp;
        cy = bounds.height - 2;
      }

      ctx.save();
      ctx.strokeStyle = 'rgba(23, 25, 28, ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, len * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawSphere(ctx, x, y, r, options) {
    const opts = options || {};
    const alpha = typeof opts.alpha === 'number' ? opts.alpha : 1;
    const isGhost = Boolean(opts.isGhost);

    ctx.save();
    ctx.globalAlpha = alpha;

    // Grounded contact shadow on drafting paper
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 6, r * 0.94, r * 0.88, 0, 0, Math.PI * 2);
    ctx.fillStyle = isGhost ? 'rgba(23, 25, 28, 0.08)' : 'rgba(23, 25, 28, 0.14)';
    ctx.fill();

    // Matte ceramic vermilion body (optical drafting look)
    const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.12, x, y, r);
    grad.addColorStop(0, P.sphereHighlight);
    grad.addColorStop(0.55, P.sphere);
    grad.addColorStop(1, P.sphereDark);

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp ink rim
    ctx.strokeStyle = isGhost ? P.portal : P.sphereDark;
    ctx.lineWidth = isGhost ? 1.5 : 1.25;
    ctx.stroke();

    // Subtle specular calibration highlight
    ctx.beginPath();
    ctx.arc(x - r * 0.34, y - r * 0.34, r * 0.19, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(250, 248, 243, 0.62)';
    ctx.fill();

    // Center hairline crosshair dot
    ctx.fillStyle = 'rgba(250, 248, 243, 0.45)';
    ctx.fillRect(x - 1, y - 1, 2, 2);

    ctx.restore();
  }

  function drawTrail(ctx, ball, reducedMotion) {
    if (reducedMotion || !ball.trail || ball.trail.length < 2) return;
    const len = ball.trail.length;
    for (let i = 0; i < len - 1; i += 1) {
      const pt = ball.trail[i];
      const t = (i + 1) / len;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1.5, ball.radius * 0.24 * t), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(184, 46, 34, ' + (0.28 * t * t).toFixed(3) + ')';
      ctx.fill();
    }
  }

  function drawLaunchOverlay(ctx, bounds, drag) {
    if (!drag || !drag.active) return;

    const anchor = drag.mode === 'sling' ? drag.anchor : drag.ballPos;
    if (!anchor) return;

    const vx = drag.velocity ? drag.velocity.vx : 0;
    const vy = drag.velocity ? drag.velocity.vy : 0;
    const speed = Math.hypot(vx, vy);

    ctx.save();
    if (drag.mode === 'sling' && drag.current) {
      // Pull-back cord
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = P.inkSoft;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(drag.current.x, drag.current.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Anchor crosshair ring
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, Constants.BALL_RADIUS + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (speed > 20) {
      const dirX = vx / speed;
      const dirY = vy / speed;
      const arrowLen = Math.min(180, Math.max(36, speed * 0.14));
      const tx = anchor.x + dirX * arrowLen;
      const ty = anchor.y + dirY * arrowLen;

      ctx.strokeStyle = P.portal;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Arrowhead
      const head = 8;
      const angle = Math.atan2(dirY, dirX);
      ctx.fillStyle = P.portal;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - head * Math.cos(angle - 0.42), ty - head * Math.sin(angle - 0.42));
      ctx.lineTo(tx - head * Math.cos(angle + 0.42), ty - head * Math.sin(angle + 0.42));
      ctx.closePath();
      ctx.fill();

      // Crisp vellum vector readout
      const label = formatSpeed(speed) + '  ' + formatAngle(vx, vy);
      ctx.font = '600 11px ' + FONT_MONO;
      const tw = ctx.measureText(label).width;
      const bx = Geometry.clamp(anchor.x + 16, 12, Math.max(12, bounds.width - tw - 28));
      const by = Geometry.clamp(anchor.y - 44, 58, Math.max(58, bounds.height - 32));

      ctx.fillStyle = P.vellum;
      ctx.fillRect(bx, by, tw + 14, 22);
      ctx.strokeStyle = P.ruleUi;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, tw + 13, 21);
      ctx.fillStyle = P.ink;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(label, bx + 7, by + 11.5);
    }

    ctx.restore();
  }

  function drawEmptyHint(ctx, bounds, peerCount, ownerState) {
    if (ownerState !== 'absent') return;
    const msg =
      peerCount > 0
        ? 'Ball is active in peer window — drag anywhere to sling or wait for return'
        : 'Click & drag anywhere to launch, or press Reset / Spawn Ball';
    ctx.save();
    ctx.font = '12px ' + FONT_UI;
    ctx.fillStyle = P.inkSoft;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, bounds.width / 2, bounds.height / 2);
    ctx.restore();
  }

  function drawScene(ctx, state) {
    const bounds = state.bounds;
    const phys = state.physics;
    const portals = state.portals;
    const now = state.now;
    const reducedMotion = Boolean(state.reducedMotion);

    drawGrid(ctx, bounds, portals);
    drawEdgesAndPortals(ctx, bounds, portals, now, reducedMotion);
    drawRipples(ctx, bounds, phys.ripples, now, reducedMotion);

    if (phys.ownerState === 'owned' && phys.ball) {
      drawTrail(ctx, phys.ball, reducedMotion);
      drawSphere(ctx, phys.ball.x, phys.ball.y, phys.ball.radius, { alpha: 1 });
    } else if (phys.transitGhost && now < phys.transitGhost.expiresAt) {
      const local = Geometry.desktopToLocal(
        phys.transitGhost.screenX,
        phys.transitGhost.screenY,
        bounds
      );
      drawSphere(ctx, local.x, local.y, phys.transitGhost.radius, {
        alpha: 0.92,
        isGhost: true
      });
    } else if (phys.ownerState === 'absent') {
      drawEmptyHint(ctx, bounds, state.peerCount || 0, phys.ownerState);
    }

    drawLaunchOverlay(ctx, bounds, state.drag);
  }

  /**
   * Renders the proportional multi-window desktop minimap inside the
   * Calibration popover so judges can inspect vertical offsets & portals live.
   */
  function drawMinimap(canvas, selfBounds, peersMap, portals, ballDesktop) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(Constants.MAX_DPR, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const cssW = canvas.clientWidth || 260;
    const cssH = canvas.clientHeight || 132;
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = P.paper;
    ctx.fillRect(0, 0, cssW, cssH);

    const rects = [{ label: 'YOU', bounds: selfBounds, isSelf: true }];
    if (peersMap && typeof peersMap.forEach === 'function') {
      peersMap.forEach(function (peer) {
        rects.push({ label: peer.shortId, bounds: peer.bounds, isSelf: false });
      });
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < rects.length; i += 1) {
      const b = rects[i].bounds;
      if (b.x < minX) minX = b.x;
      if (b.y < minY) minY = b.y;
      if (b.x + b.width > maxX) maxX = b.x + b.width;
      if (b.y + b.height > maxY) maxY = b.y + b.height;
    }

    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(120, maxY - minY);
    const pad = 16;
    const scale = Math.min((cssW - pad * 2) / spanX, (cssH - pad * 2) / spanY);
    const ox = (cssW - spanX * scale) / 2 - minX * scale;
    const oy = (cssH - spanY * scale) / 2 - minY * scale;

    for (let i = 0; i < rects.length; i += 1) {
      const item = rects[i];
      const rx = item.bounds.x * scale + ox;
      const ry = item.bounds.y * scale + oy;
      const rw = item.bounds.width * scale;
      const rh = item.bounds.height * scale;

      ctx.fillStyle = item.isSelf ? P.vellum : '#ECE7DC';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = item.isSelf ? P.ink : P.solidWall;
      ctx.lineWidth = item.isSelf ? 1.5 : 1;
      ctx.strokeRect(rx, ry, rw, rh);

      ctx.fillStyle = item.isSelf ? P.ink : P.inkMuted;
      ctx.font = '600 9px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, rx + rw / 2, ry + rh / 2);
    }

    // Highlight active portal apertures on self rect
    if (portals) {
      ctx.strokeStyle = P.portalGlow;
      ctx.lineWidth = 3;
      for (let i = 0; i < Constants.EDGES.length; i += 1) {
        const edge = Constants.EDGES[i];
        const p = portals[edge];
        if (!p) continue;
        ctx.beginPath();
        if (edge === 'right') {
          ctx.moveTo((selfBounds.x + selfBounds.width) * scale + ox, p.startDesktop * scale + oy);
          ctx.lineTo((selfBounds.x + selfBounds.width) * scale + ox, p.endDesktop * scale + oy);
        } else if (edge === 'left') {
          ctx.moveTo(selfBounds.x * scale + ox, p.startDesktop * scale + oy);
          ctx.lineTo(selfBounds.x * scale + ox, p.endDesktop * scale + oy);
        } else if (edge === 'bottom') {
          ctx.moveTo(p.startDesktop * scale + ox, (selfBounds.y + selfBounds.height) * scale + oy);
          ctx.lineTo(p.endDesktop * scale + ox, (selfBounds.y + selfBounds.height) * scale + oy);
        } else if (edge === 'top') {
          ctx.moveTo(p.startDesktop * scale + ox, selfBounds.y * scale + oy);
          ctx.lineTo(p.endDesktop * scale + ox, selfBounds.y * scale + oy);
        }
        ctx.stroke();
      }
    }

    if (ballDesktop) {
      ctx.beginPath();
      ctx.arc(ballDesktop.x * scale + ox, ballDesktop.y * scale + oy, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = P.sphere;
      ctx.fill();
    }

    ctx.restore();
  }

  return Object.freeze({
    positiveMod,
    formatSpeed,
    formatAngle,
    drawScene,
    drawMinimap
  });
});
