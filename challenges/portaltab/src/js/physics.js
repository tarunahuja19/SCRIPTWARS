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
    root.PortalTab.Physics = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Constants, Geometry) {
  'use strict';

  function createPhysicsState() {
    return {
      ownerState: 'absent', // 'absent' | 'owned' | 'pending_handoff'
      ball: null,
      pendingRollback: null,
      transitGhost: null,
      accumulator: 0,
      maxSeenEpoch: 0,
      ripples: [],
      handoffCounter: 0
    };
  }

  function clampSpeed(vx, vy, maxSpeed) {
    const cap = Number.isFinite(maxSpeed) ? maxSpeed : Constants.MAX_SPEED;
    const speed = Math.hypot(vx, vy);
    if (speed <= cap || speed === 0) return { vx, vy, speed };
    const scale = cap / speed;
    return { vx: vx * scale, vy: vy * scale, speed: cap };
  }

  function createBall(options) {
    const opts = options || {};
    const radius = Number.isFinite(opts.radius) ? opts.radius : Constants.BALL_RADIUS;
    const v = clampSpeed(opts.vx || 0, opts.vy || 0, Constants.MAX_SPEED);
    return {
      id: String(opts.id || 'ball-1'),
      epoch: Number.isFinite(opts.epoch) ? opts.epoch : 1,
      x: Number.isFinite(opts.x) ? opts.x : 120,
      y: Number.isFinite(opts.y) ? opts.y : 120,
      vx: v.vx,
      vy: v.vy,
      radius,
      entryGraceEdge: opts.entryGraceEdge || null,
      trail: [],
      createdAt: Number.isFinite(opts.createdAt) ? opts.createdAt : 0
    };
  }

  function spawnOwnedBall(state, options) {
    const nextEpoch = Math.max(
      state.maxSeenEpoch + 1,
      options && Number.isFinite(options.epoch) ? options.epoch : 1
    );
    state.maxSeenEpoch = Math.max(state.maxSeenEpoch, nextEpoch);
    state.pendingRollback = null;
    state.transitGhost = null;
    state.accumulator = 0;
    state.ball = createBall(Object.assign({}, options, { epoch: nextEpoch }));
    state.ownerState = 'owned';
    return state.ball;
  }

  function pushRipple(state, edge, perp, at) {
    state.ripples.push({ edge, perp, at });
    if (state.ripples.length > 8) {
      state.ripples.shift();
    }
  }

  function pruneRipples(state, now) {
    const cutoff = now - Constants.RIPPLE_DURATION_MS;
    while (state.ripples.length > 0 && state.ripples[0].at < cutoff) {
      state.ripples.shift();
    }
  }

  function clearExpiredTransit(state, now) {
    if (state.transitGhost && now >= state.transitGhost.expiresAt) {
      state.transitGhost = null;
    }
  }

  function pushTrail(ball) {
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > Constants.TRAIL_LENGTH) {
      ball.trail.shift();
    }
  }

  function isExitingEdge(ball, edge) {
    if (edge === 'right') return ball.vx > 0;
    if (edge === 'left') return ball.vx < 0;
    if (edge === 'bottom') return ball.vy > 0;
    if (edge === 'top') return ball.vy < 0;
    return false;
  }

  function getEdgePerp(ball, edge) {
    return edge === 'left' || edge === 'right' ? ball.y : ball.x;
  }

  function updateEntryGrace(ball, bounds) {
    if (!ball.entryGraceEdge) return;
    const edge = ball.entryGraceEdge;
    if (edge === 'left' && ball.x >= ball.radius) {
      ball.entryGraceEdge = null;
    } else if (edge === 'right' && ball.x <= bounds.width - ball.radius) {
      ball.entryGraceEdge = null;
    } else if (edge === 'top' && ball.y >= ball.radius) {
      ball.entryGraceEdge = null;
    } else if (edge === 'bottom' && ball.y <= bounds.height - ball.radius) {
      ball.entryGraceEdge = null;
    }
  }

  function isCenterPastEdge(ball, bounds, edge) {
    if (edge === 'right') return ball.x >= bounds.width;
    if (edge === 'left') return ball.x <= 0;
    if (edge === 'bottom') return ball.y >= bounds.height;
    if (edge === 'top') return ball.y <= 0;
    return false;
  }

  function isRimPastEdge(ball, bounds, edge) {
    if (edge === 'right') return ball.x + ball.radius >= bounds.width;
    if (edge === 'left') return ball.x - ball.radius <= 0;
    if (edge === 'bottom') return ball.y + ball.radius >= bounds.height;
    if (edge === 'top') return ball.y - ball.radius <= 0;
    return false;
  }

  function beginHandoff(state, ball, portal, bounds, now, idFactory) {
    const nextEpoch = Math.max(state.maxSeenEpoch, ball.epoch) + 1;
    state.maxSeenEpoch = nextEpoch;
    state.handoffCounter += 1;

    const handoffId =
      typeof idFactory === 'function'
        ? idFactory()
        : ball.id + ':' + nextEpoch + ':' + state.handoffCounter;

    const desktop = Geometry.localToDesktop(ball.x, ball.y, bounds);
    const snapshot = {
      id: ball.id,
      epoch: nextEpoch,
      x: ball.x,
      y: ball.y,
      vx: ball.vx,
      vy: ball.vy,
      radius: ball.radius,
      createdAt: ball.createdAt
    };

    // Atomic same-frame ownership lock: once transitioned to 'pending_handoff',
    // no subsequent substep or frame can emit a duplicate HANDOFF for this crossing.
    state.ownerState = 'pending_handoff';
    state.ball = null;
    state.pendingRollback = {
      handoffId,
      targetId: portal.peerId,
      edge: portal.edge,
      oppositeEdge: portal.oppositeEdge,
      ball: snapshot,
      sentAt: now
    };

    return {
      handoffId,
      targetId: portal.peerId,
      ballId: snapshot.id,
      epoch: nextEpoch,
      fromEdge: portal.edge,
      toEdge: portal.oppositeEdge,
      screenX: desktop.x,
      screenY: desktop.y,
      vx: snapshot.vx,
      vy: snapshot.vy,
      radius: snapshot.radius
    };
  }

  /**
   * Axis-generic rollback reflection used when ACK_TIMEOUT_MS elapses without
   * HANDOFF_ACK or any peer STATE/BALL_CLAIM taking ownership of (ballId, epoch).
   */
  function buildRollbackBall(pending, bounds) {
    const b = pending.ball;
    const r = b.radius;
    let x = Geometry.clamp(b.x, r, bounds.width - r);
    let y = Geometry.clamp(b.y, r, bounds.height - r);
    let vx = b.vx;
    let vy = b.vy;

    if (pending.edge === 'right') {
      x = Math.max(r, bounds.width - r);
      vx = -Math.abs(vx) * Constants.RESTITUTION;
    } else if (pending.edge === 'left') {
      x = Math.min(bounds.width - r, r);
      vx = Math.abs(vx) * Constants.RESTITUTION;
    } else if (pending.edge === 'bottom') {
      y = Math.max(r, bounds.height - r);
      vy = -Math.abs(vy) * Constants.RESTITUTION;
    } else if (pending.edge === 'top') {
      y = Math.min(bounds.height - r, r);
      vy = Math.abs(vy) * Constants.RESTITUTION;
    }

    return createBall({
      id: b.id,
      epoch: b.epoch,
      x,
      y,
      vx,
      vy,
      radius: r,
      entryGraceEdge: null,
      createdAt: b.createdAt
    });
  }

  function checkRollback(state, bounds, now) {
    if (state.ownerState !== 'pending_handoff' || !state.pendingRollback) {
      return null;
    }
    if (now - state.pendingRollback.sentAt < Constants.ACK_TIMEOUT_MS) {
      return null;
    }
    const pending = state.pendingRollback;
    state.pendingRollback = null;
    state.ball = buildRollbackBall(pending, bounds);
    state.ownerState = 'owned';
    pushRipple(state, pending.edge, getEdgePerp(state.ball, pending.edge), now);
    return state.ball;
  }

  function acknowledgeHandoff(state, ack) {
    if (state.ownerState !== 'pending_handoff' || !state.pendingRollback) return false;
    if (
      ack.handoffId === state.pendingRollback.handoffId ||
      (ack.ballId === state.pendingRollback.ball.id && ack.epoch >= state.pendingRollback.ball.epoch)
    ) {
      state.pendingRollback = null;
      state.ownerState = 'absent';
      return true;
    }
    return false;
  }

  function receiveHandoff(state, payload, targetBounds, now) {
    if (Number.isFinite(payload.epoch)) {
      state.maxSeenEpoch = Math.max(state.maxSeenEpoch, payload.epoch);
    }
    const pos = Geometry.mapHandoffToLocal(payload, targetBounds, payload.toEdge, payload.radius);
    state.pendingRollback = null;
    state.transitGhost = null;
    state.accumulator = 0;
    state.ball = createBall({
      id: payload.ballId,
      epoch: payload.epoch,
      x: pos.x,
      y: pos.y,
      vx: payload.vx,
      vy: payload.vy,
      radius: payload.radius,
      entryGraceEdge: payload.toEdge,
      createdAt: now
    });
    state.ownerState = 'owned';
    return state.ball;
  }

  /**
   * Resolves simultaneous BALL_CLAIM or peer STATE ownership assertions.
   * Higher epoch wins; equal epoch breaks deterministically by lower ownerId.
   */
  function resolveOwnershipClaim(state, claim, selfId) {
    if (!claim || typeof claim.ownerId !== 'string') return false;
    if (Number.isFinite(claim.epoch)) {
      state.maxSeenEpoch = Math.max(state.maxSeenEpoch, claim.epoch);
    }
    if (claim.ownerId === selfId) return false;

    // Suppress pending rollback immediately if a peer already claims this handoff generation.
    if (state.ownerState === 'pending_handoff' && state.pendingRollback) {
      if (
        claim.ballId === state.pendingRollback.ball.id &&
        claim.epoch >= state.pendingRollback.ball.epoch
      ) {
        state.pendingRollback = null;
        state.ownerState = 'absent';
        return true;
      }
      return false;
    }

    if (state.ownerState !== 'owned' || !state.ball) return false;

    const remoteEpoch = Number.isFinite(claim.epoch) ? claim.epoch : 0;
    const localEpoch = state.ball.epoch;
    let remoteWins = false;

    if (remoteEpoch > localEpoch) {
      remoteWins = true;
    } else if (remoteEpoch === localEpoch) {
      const cmp = Geometry.compareIds(claim.ownerId, selfId);
      if (cmp < 0) remoteWins = true;
    }

    if (remoteWins) {
      state.ball = null;
      state.pendingRollback = null;
      state.ownerState = 'absent';
      return true;
    }
    return false;
  }

  function applyReset(state, msg, selfId, bounds, now) {
    const epoch = Math.max(
      state.maxSeenEpoch + 1,
      msg && Number.isFinite(msg.epoch) ? msg.epoch : 1
    );
    state.maxSeenEpoch = epoch;
    state.pendingRollback = null;
    state.transitGhost = null;
    state.accumulator = 0;

    if (msg && msg.ownerId === selfId) {
      const launch = computeDefaultLaunch(bounds);
      state.ball = createBall({
        id: msg.ballId,
        epoch,
        x: bounds.width * 0.35,
        y: bounds.height * 0.5,
        vx: launch.vx,
        vy: launch.vy,
        radius: Constants.BALL_RADIUS,
        createdAt: now
      });
      state.ownerState = 'owned';
      return state.ball;
    }

    state.ball = null;
    state.ownerState = 'absent';
    return null;
  }

  function computeDefaultLaunch(bounds) {
    // Crisp slight diagonal so the ball both crosses horizontally and explores walls.
    const angle = -0.14;
    const speed = Constants.DEFAULT_LAUNCH_SPEED;
    const vx = Math.cos(angle) * speed * (bounds && bounds.width < 420 ? 0.8 : 1);
    const vy = Math.sin(angle) * speed;
    return { vx, vy };
  }

  function stepSingleSubstep(state, ball, bounds, portals, subDt, now, idFactory) {
    const damp = Math.exp(-Constants.DRAG_PER_SEC * subDt);
    ball.vx *= damp;
    ball.vy *= damp;

    const clamped = clampSpeed(ball.vx, ball.vy, Constants.MAX_SPEED);
    ball.vx = clamped.vx;
    ball.vy = clamped.vy;

    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;

    updateEntryGrace(ball, bounds);

    let transitEvent = null;

    for (let i = 0; i < Constants.EDGES.length; i += 1) {
      const edge = Constants.EDGES[i];
      if (!isExitingEdge(ball, edge)) continue;

      const portal = portals ? portals[edge] : null;
      const perp = getEdgePerp(ball, edge);
      const canUsePortal =
        portal &&
        ball.entryGraceEdge !== edge &&
        Geometry.hasRimClearance(portal, perp, ball.radius);

      if (canUsePortal) {
        if (isCenterPastEdge(ball, bounds, edge)) {
          const handoffEvent = beginHandoff(state, ball, portal, bounds, now, idFactory);
          return { handoffEvent, transitEvent: null };
        }
        if (isRimPastEdge(ball, bounds, edge)) {
          const desktop = Geometry.localToDesktop(ball.x, ball.y, bounds);
          transitEvent = {
            ballId: ball.id,
            epoch: ball.epoch,
            targetId: portal.peerId,
            fromEdge: edge,
            toEdge: portal.oppositeEdge,
            screenX: desktop.x,
            screenY: desktop.y,
            vx: ball.vx,
            vy: ball.vy,
            radius: ball.radius,
            expiresAt: now + Constants.TRANSIT_TTL_MS
          };
        }
        continue;
      }

      // Solid wall (or unaligned portal corner lip outside rim clearance)
      if (edge === 'right' && ball.x + ball.radius >= bounds.width) {
        ball.x = Math.max(ball.radius, bounds.width - ball.radius);
        ball.vx = -Math.abs(ball.vx) * Constants.RESTITUTION;
        pushRipple(state, 'right', ball.y, now);
      } else if (edge === 'left' && ball.x - ball.radius <= 0) {
        ball.x = Math.min(bounds.width - ball.radius, ball.radius);
        ball.vx = Math.abs(ball.vx) * Constants.RESTITUTION;
        pushRipple(state, 'left', ball.y, now);
      } else if (edge === 'bottom' && ball.y + ball.radius >= bounds.height) {
        ball.y = Math.max(ball.radius, bounds.height - ball.radius);
        ball.vy = -Math.abs(ball.vy) * Constants.RESTITUTION;
        pushRipple(state, 'bottom', ball.x, now);
      } else if (edge === 'top' && ball.y - ball.radius <= 0) {
        ball.y = Math.min(bounds.height - ball.radius, ball.radius);
        ball.vy = Math.abs(ball.vy) * Constants.RESTITUTION;
        pushRipple(state, 'top', ball.x, now);
      }
    }

    return { handoffEvent: null, transitEvent };
  }

  function stepPhysics(state, rawDt, bounds, portals, options) {
    const opts = options || {};
    const now = Number.isFinite(opts.now) ? opts.now : Date.now();
    const paused = Boolean(opts.paused);
    const idFactory = opts.idFactory;

    pruneRipples(state, now);
    clearExpiredTransit(state, now);

    const rolledBackBall = checkRollback(state, bounds, now);
    if (paused || state.ownerState !== 'owned' || !state.ball) {
      return {
        handoffEvent: null,
        transitEvent: null,
        rolledBackBall
      };
    }

    const clampedDt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0, 0), Constants.MAX_FRAME_DT);
    state.accumulator += clampedDt;

    let handoffEvent = null;
    let transitEvent = null;
    let steps = 0;

    while (state.accumulator >= Constants.FIXED_DT && steps < Constants.MAX_FIXED_STEPS) {
      steps += 1;
      state.accumulator -= Constants.FIXED_DT;

      const ball = state.ball;
      if (!ball || state.ownerState !== 'owned') break;

      const speed = Math.hypot(ball.vx, ball.vy);
      const maxMove = ball.radius * Constants.SUBSTEP_RADIUS_FACTOR;
      const substeps = Math.max(1, Math.ceil((speed * Constants.FIXED_DT) / Math.max(1, maxMove)));
      const subDt = Constants.FIXED_DT / substeps;

      for (let s = 0; s < substeps; s += 1) {
        const res = stepSingleSubstep(state, ball, bounds, portals, subDt, now, idFactory);
        if (res.transitEvent) transitEvent = res.transitEvent;
        if (res.handoffEvent) {
          handoffEvent = res.handoffEvent;
          break;
        }
      }

      if (handoffEvent) {
        state.accumulator = 0;
        break;
      }
    }

    if (steps === Constants.MAX_FIXED_STEPS && state.accumulator > Constants.FIXED_DT) {
      state.accumulator = Constants.FIXED_DT;
    }

    if (state.ball && state.ownerState === 'owned') {
      pushTrail(state.ball);
    }

    return { handoffEvent, transitEvent, rolledBackBall };
  }

  function estimateFlickVelocity(samples, now) {
    if (!Array.isArray(samples) || samples.length < 2) {
      return { vx: 0, vy: 0, speed: 0 };
    }
    const cutoff = now - Constants.FLICK_WINDOW_MS;
    const recent = [];
    for (let i = 0; i < samples.length; i += 1) {
      if (samples[i].t >= cutoff) recent.push(samples[i]);
    }
    const windowSamples = recent.length >= 2 ? recent : samples.slice(-2);
    const first = windowSamples[0];
    const last = windowSamples[windowSamples.length - 1];
    const dt = Math.max(0.008, (last.t - first.t) / 1000);
    const vx = (last.x - first.x) / dt;
    const vy = (last.y - first.y) / dt;
    return clampSpeed(vx, vy, Constants.MAX_SPEED);
  }

  function estimateSlingVelocity(anchor, current) {
    if (!anchor || !current) return { vx: 0, vy: 0, speed: 0 };
    const vx = (anchor.x - current.x) * Constants.SLING_SCALE;
    const vy = (anchor.y - current.y) * Constants.SLING_SCALE;
    return clampSpeed(vx, vy, Constants.MAX_SPEED);
  }

  return Object.freeze({
    createPhysicsState,
    createBall,
    spawnOwnedBall,
    clampSpeed,
    buildRollbackBall,
    checkRollback,
    acknowledgeHandoff,
    receiveHandoff,
    resolveOwnershipClaim,
    applyReset,
    computeDefaultLaunch,
    stepPhysics,
    estimateFlickVelocity,
    estimateSlingVelocity,
    clearExpiredTransit
  });
});
