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
  const FONT_UI = '"Arial Rounded MT Bold",ui-rounded,"Century Gothic","Segoe UI",system-ui,sans-serif';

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

  function seededRand(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  /**
   * Draws a sunlit desktop-locked football pitch playground with alternating
   * mowed grass stripes, crisp chalk lines, corner arcs, and penalty box markings
   * aligned across side-by-side browser windows.
   */
  function drawGrid(ctx, bounds, portals) {
    const w = bounds.width;
    const h = bounds.height;
    const stripeW = 96;

    // 1. Alternating mowed grass turf stripes locked to desktop X coordinate
    const firstStripe = Math.floor(bounds.x / stripeW) * stripeW;
    for (let dx = firstStripe; dx <= bounds.x + w + stripeW; dx += stripeW) {
      const stripeIdx = Math.floor(dx / stripeW);
      const isDark = positiveMod(stripeIdx, 2) === 1;
      ctx.fillStyle = isDark ? P.pitchDark : P.paper;
      ctx.fillRect(Math.floor(dx - bounds.x), 0, stripeW + 1, h);
    }

    // 2. Soft warm sunlight wash across upper center of the playground
    const sunGrad = ctx.createRadialGradient(w * 0.45, h * 0.25, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    sunGrad.addColorStop(0, 'rgba(255, 248, 210, 0.14)');
    sunGrad.addColorStop(0.65, 'rgba(255, 248, 210, 0)');
    sunGrad.addColorStop(1, 'rgba(18, 48, 26, 0.16)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    // 3. Subtle grass blade speckles locked to desktop coords for cozy texture
    const grainStep = 60;
    const gx0 = Math.floor(bounds.x / grainStep) * grainStep;
    const gy0 = Math.floor(bounds.y / grainStep) * grainStep;
    ctx.fillStyle = 'rgba(255, 255, 240, 0.08)';
    for (let gx = gx0; gx <= bounds.x + w; gx += grainStep) {
      for (let gy = gy0; gy <= bounds.y + h; gy += grainStep) {
        const jx = (seededRand(gx * 0.13 + gy * 0.07) - 0.5) * 28;
        const jy = (seededRand(gx * 0.09 + gy * 0.17) - 0.5) * 28;
        ctx.fillRect(gx - bounds.x + jx, gy - bounds.y + jy, 2, 5);
      }
    }

    // 4. Outer field chalk border & goal-box markings on non-portal ends
    const pad = 16;
    const hasLeft = Boolean(portals && portals.left);
    const hasRight = Boolean(portals && portals.right);
    const hasTop = Boolean(portals && portals.top);
    const hasBottom = Boolean(portals && portals.bottom);
    const midY = h / 2;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 253, 246, 0.42)';
    ctx.lineWidth = 2.5;

    // Subtle field touchline segments (avoid solid chalk bar inside portal edges)
    ctx.beginPath();
    if (!hasTop) {
      ctx.moveTo(hasLeft ? 0 : pad, pad);
      ctx.lineTo(hasRight ? w : w - pad, pad);
    }
    if (!hasBottom) {
      ctx.moveTo(hasLeft ? 0 : pad, h - pad);
      ctx.lineTo(hasRight ? w : w - pad, h - pad);
    }
    if (!hasLeft) {
      ctx.moveTo(pad, hasTop ? 0 : pad);
      ctx.lineTo(pad, hasBottom ? h : h - pad);
    }
    if (!hasRight) {
      ctx.moveTo(w - pad, hasTop ? 0 : pad);
      ctx.lineTo(w - pad, hasBottom ? h : h - pad);
    }
    ctx.stroke();

    // Subtle corner quarter-arcs on outer corners only
    const cornerR = 26;
    if (!hasLeft && !hasTop) {
      ctx.beginPath();
      ctx.arc(pad, pad, cornerR, 0, Math.PI / 2);
      ctx.stroke();
    }
    if (!hasRight && !hasTop) {
      ctx.beginPath();
      ctx.arc(w - pad, pad, cornerR, Math.PI / 2, Math.PI);
      ctx.stroke();
    }
    if (!hasLeft && !hasBottom) {
      ctx.beginPath();
      ctx.arc(pad, h - pad, cornerR, -Math.PI / 2, 0);
      ctx.stroke();
    }
    if (!hasRight && !hasBottom) {
      ctx.beginPath();
      ctx.arc(w - pad, h - pad, cornerR, Math.PI, Math.PI * 1.5);
      ctx.stroke();
    }

    // Subtle penalty box + goal mouth on opposite side of active portal (or both in solo!)
    const boxW = Math.min(138, Math.max(72, w * 0.19));
    const boxH = Math.min(280, Math.max(150, h * 0.44));
    const goalW = Math.min(48, boxW * 0.36);
    const goalH = boxH * 0.48;
    const penSpot = boxW * 0.68;

    ctx.strokeStyle = 'rgba(255, 253, 246, 0.34)';
    ctx.lineWidth = 2;
    if (!hasLeft && w > 240 && h > 220) {
      ctx.strokeRect(pad, midY - boxH / 2, boxW, boxH);
      ctx.strokeRect(pad, midY - goalH / 2, goalW, goalH);
      ctx.beginPath();
      ctx.arc(pad + penSpot, midY, boxH * 0.19, -Math.PI * 0.32, Math.PI * 0.32);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 253, 246, 0.48)';
      ctx.beginPath();
      ctx.arc(pad + penSpot, midY, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!hasRight && w > 240 && h > 220) {
      ctx.strokeRect(w - pad - boxW, midY - boxH / 2, boxW, boxH);
      ctx.strokeRect(w - pad - goalW, midY - goalH / 2, goalW, goalH);
      ctx.beginPath();
      ctx.arc(w - pad - penSpot, midY, boxH * 0.19, Math.PI * 0.68, Math.PI * 1.32);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 253, 246, 0.48)';
      ctx.beginPath();
      ctx.arc(w - pad - penSpot, midY, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center line + circle when playing solo on a single window
    if (!hasLeft && !hasRight && w > 260 && h > 220) {
      ctx.beginPath();
      ctx.moveTo(w / 2, pad);
      ctx.lineTo(w / 2, h - pad);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, midY, Math.min(82, Math.min(w, h) * 0.18), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 253, 246, 0.56)';
      ctx.beginPath();
      ctx.arc(w / 2, midY, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Whisper-soft desktop coordinate marks for bezel calibration
    const major = Constants.GRID_MAJOR_PX;
    const firstMajorX = Math.floor(bounds.x / major) * major;
    const firstMajorY = Math.floor(bounds.y / major) * major;
    ctx.fillStyle = 'rgba(255, 253, 246, 0.34)';
    ctx.font = '600 9.5px ' + FONT_MONO;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    for (let dx = firstMajorX; dx <= bounds.x + w; dx += major) {
      const lx = dx - bounds.x;
      if (dx % Constants.RULER_STEP_PX === 0 && lx > 20 && lx < w - 58) {
        ctx.fillText('X' + Math.round(dx), lx + 2, h - 13);
      }
    }
    ctx.textBaseline = 'middle';
    const yLabelX = hasLeft && !hasRight ? w - 48 : 22;
    for (let dy = firstMajorY; dy <= bounds.y + h; dy += major) {
      const ly = dy - bounds.y;
      if (dy % Constants.RULER_STEP_PX === 0 && ly > 106 && ly < h - 32) {
        ctx.fillText('Y' + Math.round(dy), yLabelX, ly);
      }
    }
  }

  /**
   * Draws an authentic stadium halfway-line portal seam with matching left/right
   * center-circle arcs, soft sunlit white glow, corner marker ticks, and a clean
   * horizontal chalk badge — replacing the harsh blue neon vertical bar!
   */
  function drawEdgesAndPortals(ctx, bounds, portals, now, reducedMotion, ball) {
    const w = bounds.width;
    const h = bounds.height;
    const edges = Constants.EDGES;

    const pulse = reducedMotion ? 1 : 0.86 + 0.14 * Math.sin(now * 0.0038);

    // Subtle crisp dark outer framing edge
    ctx.strokeStyle = 'rgba(24, 43, 32, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    for (let i = 0; i < edges.length; i += 1) {
      const edge = edges[i];
      const portal = portals ? portals[edge] : null;
      if (!portal) continue;

      const s = Geometry.clamp(portal.start, 0, edge === 'left' || edge === 'right' ? h : w);
      const e = Geometry.clamp(portal.end, 0, edge === 'left' || edge === 'right' ? h : w);
      if (e <= s) continue;

      const span = e - s;
      const mid = (s + e) / 2;
      const shortPeer = portal.peerId.replace(/-/g, '').slice(0, 4).toUpperCase();
      const arcR = Math.min(82, Math.max(38, span * 0.16));

      // Boost warmth slightly when football approaches the open seam!
      let proximity = 0;
      if (ball) {
        const dist =
          edge === 'right'
            ? w - ball.x
            : edge === 'left'
              ? ball.x
              : edge === 'bottom'
                ? h - ball.y
                : ball.y;
        proximity = Math.max(0, 1 - dist / 140);
      }

      ctx.save();
      if (edge === 'right' || edge === 'left') {
        const isRight = edge === 'right';
        const ex = isRight ? w : 0;
        const inward = isRight ? -1 : 1;

        // Soft warm sunlit white sheen tapering gently onto the grass
        const glowW = 24 + proximity * 22;
        const grad = ctx.createLinearGradient(ex, 0, ex + inward * glowW, 0);
        grad.addColorStop(0, 'rgba(255, 250, 224, ' + ((0.22 + proximity * 0.2) * pulse).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(255, 250, 224, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(isRight ? w - glowW : 0, s, glowW, span);

        // Clean painted white halfway line + soft dashed animated flow dots
        ctx.strokeStyle = 'rgba(255, 253, 246, 0.92)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ex + inward * 2, s);
        ctx.lineTo(ex + inward * 2, e);
        ctx.stroke();

        if (!reducedMotion) {
          ctx.strokeStyle = 'rgba(245, 184, 46, ' + (0.45 + proximity * 0.4).toFixed(3) + ')';
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 14]);
          ctx.lineDashOffset = -(now * 0.04) * (isRight ? 1 : -1);
          ctx.beginPath();
          ctx.moveTo(ex + inward * 8, s + 8);
          ctx.lineTo(ex + inward * 8, e - 8);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Half of the Stadium Center Circle right on the portal seam!
        // Side-by-side windows combine both semicircles into 1 complete circle.
        ctx.strokeStyle = 'rgba(255, 253, 246, 0.62)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (isRight) {
          ctx.arc(ex, mid, arcR, Math.PI * 0.5, Math.PI * 1.5);
        } else {
          ctx.arc(ex, mid, arcR, -Math.PI * 0.5, Math.PI * 0.5);
        }
        ctx.stroke();

        // Center kickoff half-spot
        ctx.fillStyle = '#FFFDF6';
        ctx.beginPath();
        ctx.arc(ex, mid, 5.5, 0, Math.PI * 2);
        ctx.fill();

        // Crisp golden-chalk gate markers at [start, end]
        ctx.fillStyle = '#F5B82E';
        ctx.fillRect(isRight ? w - 12 : 0, s, 12, 4);
        ctx.fillRect(isRight ? w - 12 : 0, Math.max(s, e - 4), 12, 4);

        // Clean tiny horizontal chalk capsule tucked neatly near bottom of span
        if (span >= 140) {
          const pillW = 78;
          const pillH = 20;
          const px = isRight ? w - pillW - 14 : 14;
          const py = Geometry.clamp(e - 42, 70, h - 62);
          ctx.fillStyle = 'rgba(24, 43, 32, 0.68)';
          drawRoundedRect(ctx, px, py, pillW, pillH, 10);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 253, 246, 0.55)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#FFFDF6';
          ctx.font = '700 9.5px ' + FONT_MONO;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('LINK · ' + shortPeer, px + pillW / 2, py + pillH / 2 + 0.5);
        }
      } else {
        const isBottom = edge === 'bottom';
        const ey = isBottom ? h : 0;
        const inward = isBottom ? -1 : 1;

        const glowH = 24 + proximity * 22;
        const grad = ctx.createLinearGradient(0, ey, 0, ey + inward * glowH);
        grad.addColorStop(0, 'rgba(255, 250, 224, ' + ((0.22 + proximity * 0.2) * pulse).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(255, 250, 224, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(s, isBottom ? h - glowH : 0, span, glowH);

        ctx.strokeStyle = 'rgba(255, 253, 246, 0.92)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(s, ey + inward * 2);
        ctx.lineTo(e, ey + inward * 2);
        ctx.stroke();

        if (!reducedMotion) {
          ctx.strokeStyle = 'rgba(245, 184, 46, ' + (0.45 + proximity * 0.4).toFixed(3) + ')';
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 14]);
          ctx.lineDashOffset = -(now * 0.04) * (isBottom ? 1 : -1);
          ctx.beginPath();
          ctx.moveTo(s + 8, ey + inward * 8);
          ctx.lineTo(e - 8, ey + inward * 8);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.strokeStyle = 'rgba(255, 253, 246, 0.62)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (isBottom) {
          ctx.arc(mid, ey, arcR, Math.PI, Math.PI * 2);
        } else {
          ctx.arc(mid, ey, arcR, 0, Math.PI);
        }
        ctx.stroke();

        ctx.fillStyle = '#F5B82E';
        ctx.fillRect(s, isBottom ? h - 12 : 0, 4, 12);
        ctx.fillRect(Math.max(s, e - 4), isBottom ? h - 12 : 0, 4, 12);

        if (span >= 140) {
          const pillW = 78;
          const pillH = 20;
          const px = mid - pillW / 2;
          const py = isBottom ? h - pillH - 14 : 58;
          ctx.fillStyle = 'rgba(24, 43, 32, 0.68)';
          drawRoundedRect(ctx, px, py, pillW, pillH, 10);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 253, 246, 0.55)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#FFFDF6';
          ctx.font = '700 9.5px ' + FONT_MONO;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('LINK · ' + shortPeer, px + pillW / 2, py + pillH / 2 + 0.5);
        }
      }
      ctx.restore();
    }
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /**
   * Lively edge-impact stadium animations: double chalk/gold shockwave rings,
   * edge flash bar, puffing white chalk dust, and flying green turf blades!
   */
  function drawRipples(ctx, bounds, ripples, now, reducedMotion) {
    if (reducedMotion || !ripples || ripples.length === 0) return;
    for (let i = 0; i < ripples.length; i += 1) {
      const rp = ripples[i];
      const age = (now - rp.at) / Constants.RIPPLE_DURATION_MS;
      if (age < 0 || age >= 1) continue;
      const easeOut = 1 - Math.pow(1 - age, 3);
      const fade = 1 - age;

      let cx = 0;
      let cy = 0;
      let nx = 0;
      let ny = 0;
      let tx = 0;
      let ty = 0;
      if (rp.edge === 'left') {
        cx = 6; cy = rp.perp; nx = 1; ny = 0; tx = 0; ty = 1;
      } else if (rp.edge === 'right') {
        cx = bounds.width - 6; cy = rp.perp; nx = -1; ny = 0; tx = 0; ty = 1;
      } else if (rp.edge === 'top') {
        cx = rp.perp; cy = 6; nx = 0; ny = 1; tx = 1; ty = 0;
      } else {
        cx = rp.perp; cy = bounds.height - 6; nx = 0; ny = -1; tx = 1; ty = 0;
      }

      ctx.save();

      // 1. Bright chalk-gold edge flash bar along the impact segment
      if (age < 0.45) {
        const flashAlpha = (1 - age / 0.45) * 0.72;
        const barHalf = 22 + easeOut * 34;
        ctx.strokeStyle = 'rgba(255, 224, 120, ' + flashAlpha.toFixed(3) + ')';
        ctx.lineWidth = 6 * (1 - age / 0.45) + 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - tx * barHalf, cy - ty * barHalf);
        ctx.lineTo(cx + tx * barHalf, cy + ty * barHalf);
        ctx.stroke();
      }

      // 2. Double expanding shockwave rings (white chalk + warm trophy gold)
      ctx.strokeStyle = 'rgba(255, 253, 246, ' + (fade * 0.78).toFixed(3) + ')';
      ctx.lineWidth = 3 * fade + 1;
      ctx.beginPath();
      ctx.arc(cx, cy, 10 + easeOut * 44, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245, 184, 46, ' + (fade * 0.65).toFixed(3) + ')';
      ctx.lineWidth = 2 * fade + 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 6 + easeOut * 28, 0, Math.PI * 2);
      ctx.stroke();

      // 3. Spray of white chalk puffs + green fluttering grass blades
      const seedBase = Math.round(rp.perp * 3) + (rp.at % 997);
      for (let p = 0; p < 12; p += 1) {
        const r1 = seededRand(seedBase + p * 17.3);
        const r2 = seededRand(seedBase + p * 41.7);
        const spread = (r1 - 0.5) * 1.9;
        const speed = 42 + r2 * 68;
        const dx = (nx * Math.cos(spread) + tx * Math.sin(spread)) * speed * easeOut;
        const dy = (ny * Math.cos(spread) + ty * Math.sin(spread)) * speed * easeOut + age * age * 18;
        const px = cx + dx;
        const py = cy + dy;

        if (p % 2 === 0) {
          // Chalk dust puff
          ctx.fillStyle = 'rgba(255, 253, 246, ' + (fade * 0.85).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(px, py, 2.2 + (1 - fade) * 3.5 * r2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Tiny flying turf grass blade / gold sparkle
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(spread * 2 + age * 5 * (r1 > 0.5 ? 1 : -1));
          ctx.fillStyle =
            p === 1 || p === 7
              ? 'rgba(245, 184, 46, ' + fade.toFixed(3) + ')'
              : 'rgba(130, 214, 128, ' + fade.toFixed(3) + ')';
          ctx.fillRect(-3.5, -1.5, 7, 3);
          ctx.restore();
        }
      }

      ctx.restore();
    }
  }

  function computeWallSquash(ball, bounds, ripples, now, reducedMotion) {
    if (reducedMotion || !ripples || ripples.length === 0) return { sx: 1, sy: 1 };
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const rp = ripples[i];
      const age = (now - rp.at) / 180;
      if (age < 0 || age >= 1) continue;
      const bounce = Math.sin(age * Math.PI) * (1 - age);
      const amount = 0.22 * bounce;
      if ((rp.edge === 'left' && ball.x < ball.radius * 3.2) || (rp.edge === 'right' && ball.x > bounds.width - ball.radius * 3.2)) {
        return { sx: 1 - amount, sy: 1 + amount * 0.85 };
      }
      if ((rp.edge === 'top' && ball.y < ball.radius * 3.2) || (rp.edge === 'bottom' && ball.y > bounds.height - ball.radius * 3.2)) {
        return { sx: 1 + amount * 0.85, sy: 1 - amount };
      }
    }
    return { sx: 1, sy: 1 };
  }

  /**
   * Classic spinning white-and-charcoal soccer football whose panel angle derives
   * deterministically from desktop coordinates so rotation aligns seamlessly
   * across BOTH browser windows during a portal crossover!
   */
  function drawFootball(ctx, x, y, r, options) {
    const opts = options || {};
    const alpha = typeof opts.alpha === 'number' ? opts.alpha : 1;
    const isGhost = Boolean(opts.isGhost);
    const spin = typeof opts.spin === 'number' ? opts.spin : 0;
    const sx = typeof opts.sx === 'number' ? opts.sx : 1;
    const sy = typeof opts.sy === 'number' ? opts.sy : 1;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Grounded elliptical shadow on the stadium grass
    ctx.beginPath();
    ctx.ellipse(x + 3, y + r * 0.34, r * 0.96, r * 0.68, 0, 0, Math.PI * 2);
    ctx.fillStyle = isGhost ? 'rgba(15, 38, 22, 0.14)' : 'rgba(15, 38, 22, 0.28)';
    ctx.fill();

    ctx.translate(x, y);
    ctx.scale(sx, sy);

    // Clip leather panels to the ball circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    // Soft creamy white leather shading
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.08, 0, 0, r);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.68, '#F2F0E8');
    grad.addColorStop(1, '#CBD0CB');
    ctx.fillStyle = grad;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // Rotating classic football pentagons + stitching seams
    ctx.rotate(spin);

    const centerR = r * 0.42;
    ctx.strokeStyle = 'rgba(30, 36, 40, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.fillStyle = '#20262B';

    // Center pentagon
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const vx = Math.cos(a) * centerR;
      const vy = Math.sin(a) * centerR;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 5 radiating seam lines + outer dark pentagon patches around rim
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const innerX = Math.cos(a) * centerR;
      const innerY = Math.sin(a) * centerR;
      const midX = Math.cos(a) * (r * 0.79);
      const midY = Math.sin(a) * (r * 0.79);

      ctx.beginPath();
      ctx.moveTo(innerX, innerY);
      ctx.lineTo(midX, midY);
      ctx.stroke();

      // Outer clipped patch
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (r * 0.99), Math.sin(a) * (r * 0.99), r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#20262B';
      ctx.fill();
    }

    ctx.restore();

    // Crisp rim outline + sunlit highlight sheen
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = isGhost ? '#F5B82E' : '#1E2428';
    ctx.lineWidth = isGhost ? 2 : 1.75;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.35, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.fill();

    ctx.restore();
  }

  function drawTrail(ctx, ball, reducedMotion) {
    if (reducedMotion || !ball.trail || ball.trail.length < 2) return;
    const len = ball.trail.length;
    for (let i = 0; i < len - 1; i += 1) {
      const pt = ball.trail[i];
      const t = (i + 1) / len;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(2, ball.radius * 0.34 * t), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 253, 240, ' + (0.28 * t * t).toFixed(3) + ')';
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
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(255, 253, 246, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(drag.current.x, drag.current.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#FFFDF6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, Constants.BALL_RADIUS + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (speed > 20) {
      const dirX = vx / speed;
      const dirY = vy / speed;
      const arrowLen = Math.min(180, Math.max(36, speed * 0.14));
      const tx = anchor.x + dirX * arrowLen;
      const ty = anchor.y + dirY * arrowLen;

      ctx.strokeStyle = '#F5B82E';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      const head = 10;
      const angle = Math.atan2(dirY, dirX);
      ctx.fillStyle = '#F5B82E';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - head * Math.cos(angle - 0.45), ty - head * Math.sin(angle - 0.45));
      ctx.lineTo(tx - head * Math.cos(angle + 0.45), ty - head * Math.sin(angle + 0.45));
      ctx.closePath();
      ctx.fill();

      const label = formatSpeed(speed) + '  ' + formatAngle(vx, vy);
      ctx.font = '700 11px ' + FONT_MONO;
      const tw = ctx.measureText(label).width;
      const bx = Geometry.clamp(anchor.x + 16, 12, Math.max(12, bounds.width - tw - 28));
      const by = Geometry.clamp(anchor.y - 44, 62, Math.max(62, bounds.height - 32));

      ctx.fillStyle = '#FAFDF9';
      drawRoundedRect(ctx, bx, by, tw + 16, 24, 12);
      ctx.fill();
      ctx.strokeStyle = '#4C6E58';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#182B20';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(label, bx + 8, by + 12.5);
    }

    ctx.restore();
  }

  /**
   * When the football is active inside a peer window (peerCount > 0), keep the
   * grass completely clean — NO "Ball is active in peer window" text shown!
   */
  function drawEmptyHint(ctx, bounds, peerCount, ownerState) {
    if (ownerState !== 'absent' || peerCount > 0) return;
    const msg = 'Drag anywhere to kick off, or press Reset / Spawn Ball';
    ctx.save();
    ctx.font = '700 13px ' + FONT_UI;
    ctx.fillStyle = 'rgba(255, 253, 246, 0.88)';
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
    drawEdgesAndPortals(ctx, bounds, portals, now, reducedMotion, phys.ball);
    drawRipples(ctx, bounds, phys.ripples, now, reducedMotion);

    if (phys.ownerState === 'owned' && phys.ball) {
      drawTrail(ctx, phys.ball, reducedMotion);
      const desktopPt = Geometry.localToDesktop(phys.ball.x, phys.ball.y, bounds);
      const spin = desktopPt.x * 0.032 + desktopPt.y * 0.016;
      const sq = computeWallSquash(phys.ball, bounds, phys.ripples, now, reducedMotion);
      drawFootball(ctx, phys.ball.x, phys.ball.y, phys.ball.radius, {
        alpha: 1,
        spin,
        sx: sq.sx,
        sy: sq.sy
      });
    } else if (phys.transitGhost && now < phys.transitGhost.expiresAt) {
      const local = Geometry.desktopToLocal(
        phys.transitGhost.screenX,
        phys.transitGhost.screenY,
        bounds
      );
      const spin = phys.transitGhost.screenX * 0.032 + phys.transitGhost.screenY * 0.016;
      drawFootball(ctx, local.x, local.y, phys.transitGhost.radius, {
        alpha: 0.94,
        isGhost: true,
        spin
      });
    } else if (phys.ownerState === 'absent') {
      drawEmptyHint(ctx, bounds, state.peerCount || 0, phys.ownerState);
    }

    drawLaunchOverlay(ctx, bounds, state.drag);
  }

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
    ctx.fillStyle = '#EAF3EC';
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

      ctx.fillStyle = item.isSelf ? '#3E8E4C' : '#589B63';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = item.isSelf ? '#182B20' : '#FAFDF9';
      ctx.lineWidth = item.isSelf ? 1.5 : 1;
      ctx.strokeRect(rx, ry, rw, rh);

      ctx.fillStyle = '#FAFDF9';
      ctx.font = '700 9px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, rx + rw / 2, ry + rh / 2);
    }

    if (portals) {
      ctx.strokeStyle = '#FFFDF6';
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
      ctx.arc(ballDesktop.x * scale + ox, ballDesktop.y * scale + oy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#182B20';
      ctx.lineWidth = 1;
      ctx.stroke();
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
