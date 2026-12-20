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
  const api = factory(Constants, Geometry, root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.PortalTab = root.PortalTab || {};
    root.PortalTab.Protocol = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Constants, Geometry, root) {
  'use strict';

  const VALID_TYPES = new Set([
    'HELLO',
    'STATE',
    'BYE',
    'HANDOFF',
    'HANDOFF_ACK',
    'BALL_TRANSIT',
    'BALL_CLAIM',
    'RESET'
  ]);

  function createWindowId(cryptoObj) {
    const c = cryptoObj !== undefined ? cryptoObj : root.crypto;
    if (c && typeof c.randomUUID === 'function') {
      return c.randomUUID();
    }
    if (c && typeof c.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      c.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = [];
      for (let i = 0; i < 16; i += 1) {
        hex.push(bytes[i].toString(16).padStart(2, '0'));
      }
      return (
        hex.slice(0, 4).join('') +
        '-' +
        hex.slice(4, 6).join('') +
        '-' +
        hex.slice(6, 8).join('') +
        '-' +
        hex.slice(8, 10).join('') +
        '-' +
        hex.slice(10, 16).join('')
      );
    }
    // Non-crypto emergency fallback only.
    const tpl = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';
    return tpl.replace(/[xy]/g, function (ch) {
      const r = (Math.random() * 16) | 0;
      const v = ch === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function isValidBounds(b) {
    return (
      b &&
      typeof b === 'object' &&
      typeof b.id === 'string' &&
      Number.isFinite(b.x) &&
      Number.isFinite(b.y) &&
      Number.isFinite(b.width) &&
      Number.isFinite(b.height) &&
      b.width > 0 &&
      b.height > 0
    );
  }

  function isValidEdge(edge) {
    return edge === 'left' || edge === 'right' || edge === 'top' || edge === 'bottom';
  }

  function isValidPhysicsMotion(msg) {
    return (
      Number.isFinite(msg.screenX) &&
      Number.isFinite(msg.screenY) &&
      Number.isFinite(msg.vx) &&
      Number.isFinite(msg.vy) &&
      Number.isFinite(msg.radius) &&
      msg.radius > 0 &&
      isValidEdge(msg.fromEdge) &&
      isValidEdge(msg.toEdge)
    );
  }

  function isValidMessage(msg, selfId) {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.v !== Constants.PROTOCOL_VERSION) return false;
    if (!VALID_TYPES.has(msg.type)) return false;
    if (typeof msg.senderId !== 'string' || !msg.senderId) return false;
    if (msg.senderId === selfId) return false;
    if (!Number.isFinite(msg.sentAt)) return false;

    if ((msg.type === 'HELLO' || msg.type === 'STATE') && !isValidBounds(msg.bounds)) {
      return false;
    }
    if (msg.type === 'HANDOFF') {
      if (
        typeof msg.handoffId !== 'string' ||
        typeof msg.targetId !== 'string' ||
        typeof msg.ballId !== 'string' ||
        !Number.isFinite(msg.epoch) ||
        !isValidPhysicsMotion(msg)
      ) {
        return false;
      }
    }
    if (msg.type === 'HANDOFF_ACK') {
      if (
        typeof msg.handoffId !== 'string' ||
        typeof msg.targetId !== 'string' ||
        typeof msg.ballId !== 'string' ||
        !Number.isFinite(msg.epoch)
      ) {
        return false;
      }
    }
    if (msg.type === 'BALL_TRANSIT') {
      if (
        typeof msg.ballId !== 'string' ||
        typeof msg.targetId !== 'string' ||
        !Number.isFinite(msg.epoch) ||
        !Number.isFinite(msg.expiresAt) ||
        !isValidPhysicsMotion(msg)
      ) {
        return false;
      }
    }
    if (msg.type === 'BALL_CLAIM') {
      if (
        typeof msg.ballId !== 'string' ||
        typeof msg.ownerId !== 'string' ||
        !Number.isFinite(msg.epoch)
      ) {
        return false;
      }
    }
    if (msg.type === 'RESET') {
      if (
        typeof msg.ballId !== 'string' ||
        typeof msg.ownerId !== 'string' ||
        !Number.isFinite(msg.epoch)
      ) {
        return false;
      }
    }

    return true;
  }

  function createProtocolClient(options) {
    const opts = options || {};
    const channelName = opts.channelName || Constants.CHANNEL_NAME;
    const nowFn = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };
    const selfId = opts.id || createWindowId(opts.crypto);
    const shortId = selfId.replace(/-/g, '').slice(0, 4).toUpperCase();
    const isFileOrigin =
      typeof opts.isFileOrigin === 'boolean'
        ? opts.isFileOrigin
        : Boolean(root.location && root.location.protocol === 'file:');

    const makeChannel =
      typeof opts.channelFactory === 'function'
        ? opts.channelFactory
        : function (name) {
            if (typeof BroadcastChannel !== 'function') {
              return null;
            }
            return new BroadcastChannel(name);
          };

    const setIntervalFn =
      typeof opts.setInterval === 'function'
        ? opts.setInterval
        : function (fn, ms) { return globalThis.setInterval(fn, ms); };
    const clearIntervalFn =
      typeof opts.clearInterval === 'function'
        ? opts.clearInterval
        : function (id) { return globalThis.clearInterval(id); };
    const setTimeoutFn =
      typeof opts.setTimeout === 'function'
        ? opts.setTimeout
        : function (fn, ms) { return globalThis.setTimeout(fn, ms); };
    const clearTimeoutFn =
      typeof opts.clearTimeout === 'function'
        ? opts.clearTimeout
        : function (id) { return globalThis.clearTimeout(id); };

    const peers = new Map();
    const seenHandoffs = new Map();
    const packetLog = [];
    const handlers = {
      onPeerChange: opts.onPeerChange || null,
      onHandoff: opts.onHandoff || null,
      onHandoffAck: opts.onHandoffAck || null,
      onTransit: opts.onTransit || null,
      onBallClaim: opts.onBallClaim || null,
      onReset: opts.onReset || null,
      onPeerState: opts.onPeerState || null,
      onPeerBye: opts.onPeerBye || null,
      onPacket: opts.onPacket || null
    };

    let channel = null;
    let supported = true;
    let unsupportedReason = null;
    let closed = false;
    let byeSent = false;
    let heartbeatTimer = null;
    let pollTimer = null;
    let startupTimer = null;
    let seq = 0;

    function recordPacket(direction, msg) {
      if (msg.type === 'HELLO' || msg.type === 'STATE') return;
      seq += 1;
      const entry = {
        seq,
        direction,
        type: msg.type,
        at: nowFn(),
        senderId: msg.senderId.replace(/-/g, '').slice(0, 4).toUpperCase(),
        targetId: msg.targetId ? msg.targetId.replace(/-/g, '').slice(0, 4).toUpperCase() : null,
        epoch: Number.isFinite(msg.epoch) ? msg.epoch : null,
        fromEdge: msg.fromEdge || null,
        toEdge: msg.toEdge || null,
        screenX: Number.isFinite(msg.screenX) ? Math.round(msg.screenX) : null,
        screenY: Number.isFinite(msg.screenY) ? Math.round(msg.screenY) : null,
        handoffId: msg.handoffId ? msg.handoffId.slice(0, 8) : null,
        accepted: typeof msg.accepted === 'boolean' ? msg.accepted : null
      };
      packetLog.unshift(entry);
      if (packetLog.length > Constants.INSPECTOR_MAX_ENTRIES) {
        packetLog.length = Constants.INSPECTOR_MAX_ENTRIES;
      }
      if (handlers.onPacket) handlers.onPacket(entry, packetLog);
    }

    function pruneSeenHandoffs(now) {
      for (const [key, ts] of seenHandoffs.entries()) {
        if (now - ts >= Constants.DEDUP_TTL_MS) {
          seenHandoffs.delete(key);
        }
      }
      while (seenHandoffs.size > Constants.DEDUP_MAX) {
        const oldestKey = seenHandoffs.keys().next().value;
        if (oldestKey === undefined) break;
        seenHandoffs.delete(oldestKey);
      }
    }

    function markHandoffSeen(handoffId, now) {
      pruneSeenHandoffs(now);
      if (seenHandoffs.has(handoffId)) {
        return false;
      }
      seenHandoffs.set(handoffId, now);
      pruneSeenHandoffs(now);
      return true;
    }

    function emitPeerChange() {
      if (handlers.onPeerChange) handlers.onPeerChange(peers);
    }

    function upsertPeer(msg, now) {
      const existing = peers.get(msg.senderId);
      const record = {
        id: msg.senderId,
        shortId: msg.senderId.replace(/-/g, '').slice(0, 4).toUpperCase(),
        bounds: {
          id: msg.senderId,
          x: msg.bounds.x,
          y: msg.bounds.y,
          width: msg.bounds.width,
          height: msg.bounds.height,
          outerWidth: msg.bounds.outerWidth,
          outerHeight: msg.bounds.outerHeight,
          dpr: msg.bounds.dpr || 1,
          anomaly: msg.bounds.anomaly || null,
          timestamp: msg.bounds.timestamp || now
        },
        hasBall: Boolean(msg.hasBall),
        activeBallId: typeof msg.activeBallId === 'string' ? msg.activeBallId : null,
        epoch: Number.isFinite(msg.epoch) ? msg.epoch : 0,
        lastSeen: now
      };
      peers.set(msg.senderId, record);
      if (!existing) {
        emitPeerChange();
      }
      if (handlers.onPeerState) {
        handlers.onPeerState(record, msg, !existing);
      }
    }

    function send(type, payload) {
      if (!channel || closed) return false;
      const msg = Object.assign(
        {
          v: Constants.PROTOCOL_VERSION,
          type,
          senderId: selfId,
          sentAt: nowFn()
        },
        payload || {}
      );
      try {
        channel.postMessage(msg);
        recordPacket('TX', msg);
        return true;
      } catch (_err) {
        return false;
      }
    }

    function handleRawMessage(event) {
      const msg = event && event.data !== undefined ? event.data : event;
      if (!isValidMessage(msg, selfId)) return;
      const now = nowFn();

      if (msg.type === 'HELLO') {
        upsertPeer(msg, now);
        // Reply immediately with current state so the newcomer discovers us in <10ms.
        if (typeof opts.getStateSnapshot === 'function') {
          const snap = opts.getStateSnapshot();
          if (snap) send('STATE', snap);
        }
        return;
      }

      if (msg.type === 'STATE') {
        upsertPeer(msg, now);
        return;
      }

      if (msg.type === 'BYE') {
        const had = peers.delete(msg.senderId);
        recordPacket('RX', msg);
        if (had) {
          emitPeerChange();
          if (handlers.onPeerBye) handlers.onPeerBye(msg.senderId, msg);
        }
        return;
      }

      if (msg.type === 'HANDOFF') {
        if (msg.targetId !== selfId) return;
        recordPacket('RX', msg);
        const isFirst = markHandoffSeen(msg.handoffId, now);
        if (!isFirst) {
          // Idempotent ACK protects sender from spurious rollback if first ACK dropped,
          // while strictly refusing to spawn a duplicate ball.
          send('HANDOFF_ACK', {
            handoffId: msg.handoffId,
            targetId: msg.senderId,
            ballId: msg.ballId,
            epoch: msg.epoch,
            accepted: true,
            duplicate: true
          });
          return;
        }
        const accepted = handlers.onHandoff ? Boolean(handlers.onHandoff(msg, now)) : false;
        send('HANDOFF_ACK', {
          handoffId: msg.handoffId,
          targetId: msg.senderId,
          ballId: msg.ballId,
          epoch: msg.epoch,
          accepted
        });
        return;
      }

      if (msg.type === 'HANDOFF_ACK') {
        if (msg.targetId !== selfId) return;
        recordPacket('RX', msg);
        if (handlers.onHandoffAck) handlers.onHandoffAck(msg, now);
        return;
      }

      if (msg.type === 'BALL_TRANSIT') {
        if (msg.targetId !== selfId) return;
        if (now >= msg.expiresAt) return;
        recordPacket('RX', msg);
        if (handlers.onTransit) handlers.onTransit(msg, now);
        return;
      }

      if (msg.type === 'BALL_CLAIM') {
        recordPacket('RX', msg);
        const peer = peers.get(msg.senderId);
        if (peer) {
          peer.lastSeen = now;
          peer.hasBall = msg.ownerId === msg.senderId;
          peer.activeBallId = msg.ballId;
          peer.epoch = Math.max(peer.epoch, msg.epoch);
        }
        if (handlers.onBallClaim) handlers.onBallClaim(msg, now);
        return;
      }

      if (msg.type === 'RESET') {
        recordPacket('RX', msg);
        if (handlers.onReset) handlers.onReset(msg, now);
      }
    }

    function sweepPeers(nowOverride) {
      const now = Number.isFinite(nowOverride) ? nowOverride : nowFn();
      const expired = [];
      for (const [peerId, record] of peers.entries()) {
        if (now - record.lastSeen >= Constants.PEER_TIMEOUT_MS) {
          expired.push(peerId);
        }
      }
      if (expired.length > 0) {
        for (let i = 0; i < expired.length; i += 1) {
          peers.delete(expired[i]);
        }
        emitPeerChange();
        if (handlers.onPeerBye) {
          for (let i = 0; i < expired.length; i += 1) {
            handlers.onPeerBye(expired[i], null);
          }
        }
      }
      pruneSeenHandoffs(now);
      return expired;
    }

    function open() {
      if (channel && !closed) return true;
      closed = false;
      byeSent = false;

      if (isFileOrigin) {
        unsupportedReason = 'file-origin';
      }

      try {
        const ch = makeChannel(channelName);
        if (!ch) {
          supported = false;
          if (!unsupportedReason) unsupportedReason = 'no-api';
          return false;
        }
        channel = ch;
        supported = true;
        if (typeof channel.addEventListener === 'function') {
          channel.addEventListener('message', handleRawMessage);
        } else {
          channel.onmessage = handleRawMessage;
        }
      } catch (_err) {
        channel = null;
        supported = false;
        unsupportedReason = unsupportedReason || 'security-error';
        return false;
      }
      return true;
    }

    function startTimers(callbacks) {
      stopTimers();
      const cb = callbacks || {};
      // Heartbeats MUST run on setInterval — rAF pauses in unfocused tabs.
      heartbeatTimer = setIntervalFn(function () {
        if (closed) return;
        sweepPeers();
        if (typeof cb.onHeartbeat === 'function') {
          cb.onHeartbeat();
        }
      }, Constants.HEARTBEAT_MS);

      pollTimer = setIntervalFn(function () {
        if (closed) return;
        sweepPeers();
        if (typeof cb.onBoundsPoll === 'function') {
          cb.onBoundsPoll();
        }
      }, Constants.BOUNDS_POLL_MS);
    }

    function stopTimers() {
      if (heartbeatTimer !== null) {
        clearIntervalFn(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (pollTimer !== null) {
        clearIntervalFn(pollTimer);
        pollTimer = null;
      }
      if (startupTimer !== null) {
        clearTimeoutFn(startupTimer);
        startupTimer = null;
      }
    }

    function scheduleStartupElection(callback) {
      if (startupTimer !== null) {
        clearTimeoutFn(startupTimer);
      }
      startupTimer = setTimeoutFn(function () {
        startupTimer = null;
        if (closed) return;
        const peerList = Array.from(peers.values());
        let anyPeerHasBall = false;
        let lowestId = selfId;
        for (let i = 0; i < peerList.length; i += 1) {
          const p = peerList[i];
          if (p.hasBall) anyPeerHasBall = true;
          if (Geometry.compareIds(p.id, lowestId) < 0) {
            lowestId = p.id;
          }
        }
        const shouldSpawn = !anyPeerHasBall && lowestId === selfId;
        if (typeof callback === 'function') callback(shouldSpawn, peerList);
      }, Constants.STARTUP_ELECT_MS);
    }

    function sendBye() {
      if (byeSent || !channel || closed) return false;
      byeSent = true;
      return send('BYE', {});
    }

    function close() {
      if (closed) return;
      sendBye();
      stopTimers();
      closed = true;
      if (channel) {
        try {
          if (typeof channel.removeEventListener === 'function') {
            channel.removeEventListener('message', handleRawMessage);
          } else {
            channel.onmessage = null;
          }
          if (typeof channel.close === 'function') {
            channel.close();
          }
        } catch (_err) {
          // Ignore close errors during teardown.
        }
        channel = null;
      }
    }

    function getStatus() {
      return {
        selfId,
        shortId,
        supported,
        unsupportedReason,
        isFileOrigin,
        closed,
        peerCount: peers.size
      };
    }

    return {
      selfId,
      shortId,
      peers,
      seenHandoffs,
      packetLog,
      open,
      close,
      send,
      sendBye,
      startTimers,
      stopTimers,
      scheduleStartupElection,
      sweepPeers,
      handleRawMessage,
      getStatus
    };
  }

  return Object.freeze({
    createWindowId,
    isValidMessage,
    createProtocolClient
  });
});
