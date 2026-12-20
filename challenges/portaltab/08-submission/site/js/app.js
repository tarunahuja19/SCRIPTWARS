(function () {
  'use strict';

  const C = window.PortalTab.Constants;
  const Geometry = window.PortalTab.Geometry;
  const Protocol = window.PortalTab.Protocol;
  const Physics = window.PortalTab.Physics;
  const Renderer = window.PortalTab.Renderer;

  const canvas = document.getElementById('bench-canvas');
  const ctx = canvas.getContext('2d');

  const elWindowId = document.getElementById('hud-window-id');
  const elPeerDot = document.getElementById('hud-peer-dot');
  const elPeerStatus = document.getElementById('hud-peer-status');
  const elPortalSummary = document.getElementById('hud-portal-summary');
  const elBallState = document.getElementById('hud-ball-state');
  const elBtnReset = document.getElementById('btn-reset');
  const elBtnCal = document.getElementById('btn-calibration');
  const elBtnProtocol = document.getElementById('btn-protocol');
  const elPopCal = document.getElementById('popover-calibration');
  const elPopProtocol = document.getElementById('popover-protocol');
  const elBtnCloseCal = document.getElementById('btn-close-cal');
  const elBtnCloseProtocol = document.getElementById('btn-close-protocol');
  const elFileBanner = document.getElementById('file-banner');
  const elAnomalyBanner = document.getElementById('anomaly-banner');
  const elMinimap = document.getElementById('minimap-canvas');
  const elBoundsReadout = document.getElementById('cal-bounds-readout');
  const elPeerReadout = document.getElementById('cal-peer-readout');
  const elInputDx = document.getElementById('cal-dx');
  const elInputDy = document.getElementById('cal-dy');
  const elValDx = document.getElementById('cal-dx-val');
  const elValDy = document.getElementById('cal-dy-val');
  const elBtnCalZero = document.getElementById('btn-cal-zero');
  const elPacketList = document.getElementById('packet-log');
  const elLiveRegion = document.getElementById('sr-live');

  const motionQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const calOffset = { dx: 0, dy: 0 };
  const physics = Physics.createPhysicsState();

  let reducedMotion = Boolean(motionQuery && motionQuery.matches);
  let rafId = null;
  let lastFrameMs = performance.now();
  let dprQuery = null;
  let activeDpr = 1;
  let destroyed = false;
  let lastHudSignature = '';
  let lastCalSignature = '';

  const drag = {
    active: false,
    pointerId: null,
    mode: null, // 'flick' | 'sling'
    anchor: null,
    current: null,
    ballPos: null,
    samples: [],
    velocity: { vx: 0, vy: 0, speed: 0 }
  };

  function announce(text) {
    if (elLiveRegion) elLiveRegion.textContent = text;
  }

  function makeBounds() {
    return Geometry.getWindowBounds(protocol.selfId, calOffset, window, Date.now);
  }

  let currentBounds = Geometry.getWindowBounds('init', calOffset, window, Date.now);
  let currentPortals = { left: null, right: null, top: null, bottom: null };

  function buildStateSnapshot() {
    return {
      bounds: currentBounds,
      hasBall: physics.ownerState === 'owned' && Boolean(physics.ball),
      activeBallId:
        physics.ball
          ? physics.ball.id
          : physics.pendingRollback
            ? physics.pendingRollback.ball.id
            : null,
      epoch:
        physics.ball
          ? physics.ball.epoch
          : physics.pendingRollback
            ? physics.pendingRollback.ball.epoch
            : physics.maxSeenEpoch
    };
  }

  function recomputeGeometryAndPortals() {
    currentBounds = makeBounds();
    currentPortals = Geometry.detectPortals(currentBounds, protocol.peers, C.BALL_RADIUS);
    updateAnomalyBanner();
  }

  function updateAnomalyBanner() {
    if (!elAnomalyBanner) return;
    if (currentBounds.anomaly === 'wide-chrome') {
      elAnomalyBanner.hidden = false;
      elAnomalyBanner.textContent =
        'Docked sidebar/DevTools detected (outerWidth - innerWidth > 32px). Side-border compensation disabled; use Calibration dy/dx if edges look offset.';
    } else if (currentBounds.anomaly === 'rfp-zero') {
      elAnomalyBanner.hidden = false;
      elAnomalyBanner.textContent =
        'Browser privacy mode reports zero screen coordinates. Windows cannot auto-align; adjust Calibration dx/dy manually or test in a standard window.';
    } else {
      elAnomalyBanner.hidden = true;
      elAnomalyBanner.textContent = '';
    }
  }

  function resizeCanvas() {
    const rawDpr = window.devicePixelRatio || 1;
    activeDpr = Math.min(C.MAX_DPR, Math.max(1, rawDpr));
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    canvas.width = Math.round(width * activeDpr);
    canvas.height = Math.round(height * activeDpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(activeDpr, 0, 0, activeDpr, 0, 0);
    recomputeGeometryAndPortals();
    watchDprChanges();
  }

  function onDprChange() {
    resizeCanvas();
  }

  function watchDprChanges() {
    if (typeof window.matchMedia !== 'function') return;
    if (dprQuery) {
      if (typeof dprQuery.removeEventListener === 'function') {
        dprQuery.removeEventListener('change', onDprChange);
      } else if (typeof dprQuery.removeListener === 'function') {
        dprQuery.removeListener(onDprChange);
      }
    }
    dprQuery = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
    if (typeof dprQuery.addEventListener === 'function') {
      dprQuery.addEventListener('change', onDprChange);
    } else if (typeof dprQuery.addListener === 'function') {
      dprQuery.addListener(onDprChange);
    }
  }

  function onMotionChange(event) {
    reducedMotion = Boolean(event.matches);
  }

  function getConnectedEdgeList() {
    const list = [];
    for (let i = 0; i < C.EDGES.length; i += 1) {
      const edge = C.EDGES[i];
      if (currentPortals[edge]) list.push(edge.toUpperCase());
    }
    return list;
  }

  function updateHud() {
    const peerCount = protocol.peers.size;
    const edgeList = getConnectedEdgeList();
    const statusLabel =
      peerCount === 0 ? 'SOLO' : peerCount === 1 ? '1 PEER' : peerCount + ' PEERS';
    const portalText = edgeList.length > 0 ? edgeList.join(' + ') : 'SOLID WALLS';
    const ballText =
      physics.ownerState === 'owned' && physics.ball
        ? 'BALL HERE'
        : physics.ownerState === 'pending_handoff'
          ? 'TRANSIT'
          : peerCount > 0
            ? 'IN PEER'
            : 'NONE';

    const sig = statusLabel + '|' + portalText + '|' + ballText;
    if (sig !== lastHudSignature) {
      lastHudSignature = sig;
      elPeerStatus.textContent = statusLabel;
      elPortalSummary.textContent = portalText;
      elBallState.textContent = ballText;

      elPeerDot.classList.remove('is-ok', 'is-portal', 'is-warn');
      if (edgeList.length > 0) {
        elPeerDot.classList.add('is-portal');
      } else if (peerCount > 0) {
        elPeerDot.classList.add('is-ok');
      } else {
        elPeerDot.classList.add('is-warn');
      }
    }

    if (!elPopCal.hidden) {
      updateCalibrationPanel();
    }
  }

  function updateCalibrationPanel() {
    const b = currentBounds;
    const peerLines = [];
    protocol.peers.forEach(function (peer) {
      const pb = peer.bounds;
      const dy = Math.round(pb.y - b.y);
      const dx = Math.round(pb.x - b.x);
      peerLines.push(
        peer.shortId +
          '  (' +
          Math.round(pb.x) +
          ',' +
          Math.round(pb.y) +
          ')  ' +
          Math.round(pb.width) +
          'x' +
          Math.round(pb.height) +
          '  dx=' +
          (dx >= 0 ? '+' : '') +
          dx +
          ' dy=' +
          (dy >= 0 ? '+' : '') +
          dy
      );
    });
    const boundsLine =
      'YOU ' +
      protocol.shortId +
      '  (' +
      Math.round(b.x) +
      ',' +
      Math.round(b.y) +
      ')  ' +
      Math.round(b.width) +
      'x' +
      Math.round(b.height) +
      '  chromeY=' +
      b.chromeY +
      ' side=' +
      b.sideBorder +
      ' dpr=' +
      b.dpr.toFixed(2);
    const peerText = peerLines.length > 0 ? peerLines.join('\n') : 'No active peers detected yet.';
    const sig = boundsLine + '|' + peerText + '|' + (physics.ball ? Math.round(physics.ball.x) + ',' + Math.round(physics.ball.y) : 'none');

    if (sig !== lastCalSignature) {
      lastCalSignature = sig;
      elBoundsReadout.textContent = boundsLine;
      elPeerReadout.textContent = peerText;
    }

    const ballDesktop =
      physics.ownerState === 'owned' && physics.ball
        ? Geometry.localToDesktop(physics.ball.x, physics.ball.y, currentBounds)
        : null;
    Renderer.drawMinimap(elMinimap, currentBounds, protocol.peers, currentPortals, ballDesktop);
  }

  function renderPacketLog(entries) {
    if (elPopProtocol.hidden || !elPacketList) return;
    while (elPacketList.firstChild) {
      elPacketList.removeChild(elPacketList.firstChild);
    }
    if (!entries || entries.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'packet-empty';
      empty.textContent = 'No handoff or lifecycle packets yet.';
      elPacketList.appendChild(empty);
      return;
    }
    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i];
      const li = document.createElement('li');
      li.className = 'packet-row';

      const dir = document.createElement('span');
      dir.className = 'pkt-dir ' + (e.direction === 'TX' ? 'is-tx' : 'is-rx');
      dir.textContent = e.direction;

      const type = document.createElement('span');
      type.className = 'pkt-type';
      type.textContent = e.type;

      const detail = document.createElement('span');
      detail.className = 'pkt-detail';
      const parts = [];
      if (e.fromEdge && e.toEdge) parts.push(e.fromEdge + '->' + e.toEdge);
      if (e.screenX !== null && e.screenY !== null) parts.push(e.screenX + ',' + e.screenY);
      if (e.epoch !== null) parts.push('ep' + e.epoch);
      if (e.accepted !== null) parts.push(e.accepted ? 'ok' : 'rej');
      detail.textContent = parts.length > 0 ? parts.join(' ') : e.senderId;

      li.appendChild(dir);
      li.appendChild(type);
      li.appendChild(detail);
      elPacketList.appendChild(li);
    }
  }

  function togglePopover(target, button, other, otherBtn) {
    const opening = target.hidden;
    other.hidden = true;
    otherBtn.setAttribute('aria-expanded', 'false');
    target.hidden = !opening;
    button.setAttribute('aria-expanded', String(opening));
    if (opening) {
      if (target === elPopCal) {
        updateCalibrationPanel();
      } else if (target === elPopProtocol) {
        renderPacketLog(protocol.packetLog);
      }
    }
  }

  function closePopovers() {
    elPopCal.hidden = true;
    elBtnCal.setAttribute('aria-expanded', 'false');
    elPopProtocol.hidden = true;
    elBtnProtocol.setAttribute('aria-expanded', 'false');
  }

  function spawnLocalBall(customOptions) {
    recomputeGeometryAndPortals();
    const launch = Physics.computeDefaultLaunch(currentBounds);
    const opts = Object.assign(
      {
        id: Protocol.createWindowId(),
        x: currentBounds.width * 0.35,
        y: currentBounds.height * 0.5,
        vx: launch.vx,
        vy: launch.vy,
        radius: C.BALL_RADIUS,
        createdAt: Date.now()
      },
      customOptions || {}
    );
    const ball = Physics.spawnOwnedBall(physics, opts);
    protocol.send('BALL_CLAIM', {
      ballId: ball.id,
      ownerId: protocol.selfId,
      epoch: ball.epoch
    });
    protocol.send('STATE', buildStateSnapshot());
    announce('Ball spawned in window ' + protocol.shortId);
  }

  function handleReset() {
    recomputeGeometryAndPortals();
    const ballId = Protocol.createWindowId();
    const nextEpoch = physics.maxSeenEpoch + 1;
    const msg = {
      ballId,
      ownerId: protocol.selfId,
      epoch: nextEpoch
    };
    Physics.applyReset(physics, msg, protocol.selfId, currentBounds, Date.now());
    protocol.send('RESET', msg);
    protocol.send('STATE', buildStateSnapshot());
    announce('Reset ball to window ' + protocol.shortId);
  }

  const protocol = Protocol.createProtocolClient({
    getStateSnapshot: buildStateSnapshot,
    onPeerChange: function (peers) {
      recomputeGeometryAndPortals();
      if (peers.size === 0) {
        physics.transitGhost = null;
      }
      updateHud();
    },
    onPeerState: function (peer, msg) {
      recomputeGeometryAndPortals();
      if (msg.hasBall && msg.activeBallId) {
        const relinquished = Physics.resolveOwnershipClaim(
          physics,
          {
            ballId: msg.activeBallId,
            ownerId: msg.senderId,
            epoch: msg.epoch
          },
          protocol.selfId
        );
        if (relinquished) {
          protocol.send('STATE', buildStateSnapshot());
        }
      }
    },
    onPeerBye: function (peerId) {
      recomputeGeometryAndPortals();
      // If the peer vanished mid-handoff, roll back immediately instead of waiting for ACK timeout.
      if (
        physics.ownerState === 'pending_handoff' &&
        physics.pendingRollback &&
        physics.pendingRollback.targetId === peerId
      ) {
        physics.ball = Physics.buildRollbackBall(physics.pendingRollback, currentBounds);
        physics.pendingRollback = null;
        physics.ownerState = 'owned';
        protocol.send('BALL_CLAIM', {
          ballId: physics.ball.id,
          ownerId: protocol.selfId,
          epoch: physics.ball.epoch
        });
      }
      physics.transitGhost = null;
      updateHud();
    },
    onHandoff: function (msg, now) {
      recomputeGeometryAndPortals();
      const ball = Physics.receiveHandoff(physics, msg, currentBounds, now);
      protocol.send('BALL_CLAIM', {
        ballId: ball.id,
        ownerId: protocol.selfId,
        epoch: ball.epoch
      });
      protocol.send('STATE', buildStateSnapshot());
      updateHud();
      return true;
    },
    onHandoffAck: function (msg) {
      const cleared = Physics.acknowledgeHandoff(physics, msg);
      if (cleared) {
        protocol.send('STATE', buildStateSnapshot());
        updateHud();
      }
    },
    onTransit: function (msg) {
      physics.transitGhost = {
        ballId: msg.ballId,
        epoch: msg.epoch,
        screenX: msg.screenX,
        screenY: msg.screenY,
        radius: msg.radius,
        expiresAt: msg.expiresAt
      };
    },
    onBallClaim: function (msg) {
      const yielded = Physics.resolveOwnershipClaim(physics, msg, protocol.selfId);
      if (yielded) {
        protocol.send('STATE', buildStateSnapshot());
        updateHud();
      }
    },
    onReset: function (msg, now) {
      recomputeGeometryAndPortals();
      if (drag.active && drag.mode === 'flick') {
        drag.active = false;
        drag.pointerId = null;
        drag.mode = null;
        drag.samples = [];
      }
      Physics.applyReset(physics, msg, protocol.selfId, currentBounds, now);
      updateHud();
    },
    onPacket: function (_entry, log) {
      if (!elPopProtocol.hidden) {
        renderPacketLog(log);
      }
    }
  });

  function pointerToCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  }

  function onPointerDown(event) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    closePopovers();
    const pos = pointerToCanvas(event);
    const now = performance.now();

    const hitsBall =
      physics.ownerState === 'owned' &&
      physics.ball &&
      Math.hypot(pos.x - physics.ball.x, pos.y - physics.ball.y) <= physics.ball.radius + 16;

    drag.active = true;
    drag.pointerId = event.pointerId;
    drag.current = pos;
    drag.samples = [{ x: pos.x, y: pos.y, t: now }];
    drag.velocity = { vx: 0, vy: 0, speed: 0 };

    if (hitsBall) {
      drag.mode = 'flick';
      drag.anchor = { x: physics.ball.x, y: physics.ball.y };
      drag.ballPos = { x: physics.ball.x, y: physics.ball.y };
      physics.ball.vx = 0;
      physics.ball.vy = 0;
      physics.ball.trail.length = 0;
    } else {
      drag.mode = 'sling';
      drag.anchor = pos;
      drag.ballPos = null;
    }

    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (_err) {
        // Ignore synthetic event capture errors.
      }
    }
  }

  function onPointerMove(event) {
    if (!drag.active || event.pointerId !== drag.pointerId) return;
    const pos = pointerToCanvas(event);
    const now = performance.now();
    drag.current = pos;

    if (drag.mode === 'flick' && physics.ownerState === 'owned' && physics.ball) {
      physics.ball.x = Geometry.clamp(pos.x, physics.ball.radius, currentBounds.width - physics.ball.radius);
      physics.ball.y = Geometry.clamp(pos.y, physics.ball.radius, currentBounds.height - physics.ball.radius);
      drag.ballPos = { x: physics.ball.x, y: physics.ball.y };
      drag.samples.push({ x: pos.x, y: pos.y, t: now });
      if (drag.samples.length > C.FLICK_SAMPLE_COUNT) {
        drag.samples.shift();
      }
      drag.velocity = Physics.estimateFlickVelocity(drag.samples, now);
    } else if (drag.mode === 'sling') {
      drag.velocity = Physics.estimateSlingVelocity(drag.anchor, pos);
    }
  }

  function finishDrag(event) {
    if (!drag.active || (event && event.pointerId !== drag.pointerId)) return;
    const now = performance.now();

    if (drag.mode === 'flick' && physics.ownerState === 'owned' && physics.ball) {
      const est = Physics.estimateFlickVelocity(drag.samples, now);
      if (est.speed >= C.MIN_FLICK_SPEED) {
        physics.ball.vx = est.vx;
        physics.ball.vy = est.vy;
      } else {
        // Gentle tap launches along horizontal toward an active portal if one exists.
        const launch = Physics.computeDefaultLaunch(currentBounds);
        const dir = currentPortals.left && !currentPortals.right ? -1 : 1;
        physics.ball.vx = Math.abs(launch.vx) * dir;
        physics.ball.vy = launch.vy;
      }
    } else if (drag.mode === 'sling' && drag.anchor) {
      const est = Physics.estimateSlingVelocity(drag.anchor, drag.current);
      if (est.speed >= C.MIN_FLICK_SPEED) {
        const ballId = Protocol.createWindowId();
        const nextEpoch = physics.maxSeenEpoch + 1;
        const resetMsg = {
          ballId,
          ownerId: protocol.selfId,
          epoch: nextEpoch
        };
        if (protocol.peers.size > 0) {
          protocol.send('RESET', resetMsg);
        }
        spawnLocalBall({
          id: ballId,
          epoch: nextEpoch,
          x: Geometry.clamp(drag.anchor.x, C.BALL_RADIUS, currentBounds.width - C.BALL_RADIUS),
          y: Geometry.clamp(drag.anchor.y, C.BALL_RADIUS, currentBounds.height - C.BALL_RADIUS),
          vx: est.vx,
          vy: est.vy
        });
      }
    }

    if (event && typeof canvas.releasePointerCapture === 'function') {
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch (_err) {
        // Ignore release errors.
      }
    }

    drag.active = false;
    drag.pointerId = null;
    drag.mode = null;
    drag.anchor = null;
    drag.current = null;
    drag.ballPos = null;
    drag.samples = [];
    drag.velocity = { vx: 0, vy: 0, speed: 0 };
  }

  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') {
      closePopovers();
      return;
    }
    const target = event.target;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (event.key === ' ' && (!target || target.tagName !== 'BUTTON')) {
      event.preventDefault();
      handleReset();
      return;
    }
    if (physics.ownerState !== 'owned' || !physics.ball) return;
    const impulse = 220;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      physics.ball.vx += impulse;
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      physics.ball.vx -= impulse;
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      physics.ball.vy -= impulse;
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      physics.ball.vy += impulse;
    }
  }

  function onCalibrationChange() {
    calOffset.dx = Number(elInputDx.value) || 0;
    calOffset.dy = Number(elInputDy.value) || 0;
    elValDx.textContent = (calOffset.dx >= 0 ? '+' : '') + calOffset.dx + 'px';
    elValDy.textContent = (calOffset.dy >= 0 ? '+' : '') + calOffset.dy + 'px';
    recomputeGeometryAndPortals();
    protocol.send('STATE', buildStateSnapshot());
    updateHud();
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'visible') {
      recomputeGeometryAndPortals();
      protocol.send('STATE', buildStateSnapshot());
      updateHud();
    }
  }

  function onPageHide(event) {
    protocol.sendBye();
    if (event && event.persisted) {
      protocol.stopTimers();
    }
  }

  function onBeforeUnload() {
    protocol.close();
  }

  function onPageShow(event) {
    if (event && event.persisted) {
      protocol.open();
      recomputeGeometryAndPortals();
      protocol.send('HELLO', buildStateSnapshot());
      protocol.startTimers(timerCallbacks);
    }
  }

  function onBoundsPoll() {
    const next = makeBounds();
    const moved =
      Math.abs(next.x - currentBounds.x) > 0.5 ||
      Math.abs(next.y - currentBounds.y) > 0.5 ||
      Math.abs(next.width - currentBounds.width) > 0.5 ||
      Math.abs(next.height - currentBounds.height) > 0.5;
    if (moved) {
      currentBounds = next;
      currentPortals = Geometry.detectPortals(currentBounds, protocol.peers, C.BALL_RADIUS);
      updateAnomalyBanner();
      protocol.send('STATE', buildStateSnapshot());
      updateHud();
    }
  }

  const timerCallbacks = {
    onHeartbeat: function () {
      recomputeGeometryAndPortals();
      protocol.send('STATE', buildStateSnapshot());
      updateHud();
    },
    onBoundsPoll
  };

  function tick(frameMs) {
    if (destroyed) return;
    const rawDt = (frameMs - lastFrameMs) / 1000;
    lastFrameMs = frameMs;
    const nowWall = Date.now();

    // Update bounds every frame so window drags feel immediate.
    onBoundsPoll();

    const paused = drag.active && drag.mode === 'flick';
    const res = Physics.stepPhysics(physics, rawDt, currentBounds, currentPortals, {
      now: nowWall,
      paused,
      idFactory: Protocol.createWindowId
    });

    if (res.transitEvent) {
      protocol.send('BALL_TRANSIT', res.transitEvent);
    }
    if (res.handoffEvent) {
      protocol.send('HANDOFF', res.handoffEvent);
      protocol.send('STATE', buildStateSnapshot());
      updateHud();
    }
    if (res.rolledBackBall) {
      protocol.send('BALL_CLAIM', {
        ballId: res.rolledBackBall.id,
        ownerId: protocol.selfId,
        epoch: res.rolledBackBall.epoch
      });
      protocol.send('STATE', buildStateSnapshot());
      updateHud();
    }

    Renderer.drawScene(ctx, {
      bounds: currentBounds,
      physics,
      portals: currentPortals,
      now: nowWall,
      reducedMotion,
      peerCount: protocol.peers.size,
      drag
    });

    if (!elPopCal.hidden) {
      updateCalibrationPanel();
    }

    rafId = window.requestAnimationFrame(tick);
  }

  function init() {
    elWindowId.textContent = protocol.shortId;

    const opened = protocol.open();
    const status = protocol.getStatus();
    if (status.isFileOrigin || !opened) {
      elFileBanner.hidden = false;
      elFileBanner.textContent = status.isFileOrigin
        ? 'Opened over file:// — browsers isolate BroadcastChannel across file URLs. Serve this folder over http://localhost (e.g. npx serve or node server) for live 2-window sync.'
        : 'BroadcastChannel is unavailable in this browser context. Running in single-window mode.';
    }

    resizeCanvas();
    protocol.send('HELLO', buildStateSnapshot());
    protocol.startTimers(timerCallbacks);
    protocol.scheduleStartupElection(function (shouldSpawn) {
      if (shouldSpawn && physics.ownerState === 'absent') {
        spawnLocalBall();
      }
      updateHud();
    });

    elBtnReset.addEventListener('click', handleReset);
    elBtnCal.addEventListener('click', function () {
      togglePopover(elPopCal, elBtnCal, elPopProtocol, elBtnProtocol);
    });
    elBtnProtocol.addEventListener('click', function () {
      togglePopover(elPopProtocol, elBtnProtocol, elPopCal, elBtnCal);
    });
    elBtnCloseCal.addEventListener('click', closePopovers);
    elBtnCloseProtocol.addEventListener('click', closePopovers);
    elInputDx.addEventListener('input', onCalibrationChange);
    elInputDy.addEventListener('input', onCalibrationChange);
    elBtnCalZero.addEventListener('click', function () {
      elInputDx.value = '0';
      elInputDy.value = '0';
      onCalibrationChange();
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (motionQuery) {
      if (typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', onMotionChange);
      } else if (typeof motionQuery.addListener === 'function') {
        motionQuery.addListener(onMotionChange);
      }
    }

    updateHud();
    lastFrameMs = performance.now();
    rafId = window.requestAnimationFrame(tick);

    // Expose read-only diagnostic hook for automated testing without leaking internals.
    window.__PORTALTAB_DEBUG__ = Object.freeze({
      getState: function () {
        return {
          id: protocol.selfId,
          shortId: protocol.shortId,
          ownerState: physics.ownerState,
          ball: physics.ball
            ? {
                id: physics.ball.id,
                epoch: physics.ball.epoch,
                x: physics.ball.x,
                y: physics.ball.y,
                vx: physics.ball.vx,
                vy: physics.ball.vy,
                radius: physics.ball.radius
              }
            : null,
          hasTransitGhost: Boolean(physics.transitGhost),
          peerCount: protocol.peers.size,
          bounds: currentBounds,
          portals: currentPortals,
          packetCount: protocol.packetLog.length
        };
      }
    });
  }

  init();
})();
