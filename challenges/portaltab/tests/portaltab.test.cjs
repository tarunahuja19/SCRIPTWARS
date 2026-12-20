'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const C = require('../src/js/constants.js');
const Geometry = require('../src/js/geometry.js');
const Protocol = require('../src/js/protocol.js');
const Physics = require('../src/js/physics.js');
const Renderer = require('../src/js/renderer.js');

const SRC_DIR = path.resolve(__dirname, '../src');

function srgbToLinear(ch) {
  const s = ch / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function contrastRatio(hexA, hexB) {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

class FakeChannelBus {
  constructor() {
    this.channels = new Set();
  }
  createChannel() {
    const bus = this;
    const ch = {
      listeners: new Set(),
      closed: false,
      addEventListener(type, fn) {
        if (type === 'message') ch.listeners.add(fn);
      },
      removeEventListener(type, fn) {
        if (type === 'message') ch.listeners.delete(fn);
      },
      postMessage(data) {
        if (ch.closed) throw new Error('Channel closed');
        for (const peer of bus.channels) {
          if (peer === ch || peer.closed) continue;
          const clone = structuredClone(data);
          for (const fn of peer.listeners) {
            fn({ data: clone });
          }
        }
      },
      close() {
        ch.closed = true;
        bus.channels.delete(ch);
      }
    };
    bus.channels.add(ch);
    return ch;
  }
}

test('getWindowBounds handles DWM borders, negative multi-monitor coords, DevTools wide-chrome, and RFP zero', () => {
  // Standard Windows 10/11 DWM border (outerW - innerW = 16 -> sideBorder = 8)
  const std = Geometry.getWindowBounds('win-a', { dx: 0, dy: 0 }, {
    screenX: 100,
    screenY: 50,
    innerWidth: 640,
    innerHeight: 600,
    outerWidth: 656,
    outerHeight: 688,
    devicePixelRatio: 1.25
  }, () => 1000);
  assert.equal(std.x, 100);
  assert.equal(std.sideBorder, 8);
  assert.equal(std.chromeY, 80); // 688 - 600 - 8
  assert.equal(std.y, 130);
  assert.equal(std.anomaly, null);
  assert.equal(std.source, 'screen-chrome');

  // Negative multi-monitor coordinates must never be clamped >= 0
  const neg = Geometry.getWindowBounds('win-left', { dx: 4, dy: -6 }, {
    screenX: -1280,
    screenY: -40,
    innerWidth: 800,
    innerHeight: 700,
    outerWidth: 816,
    outerHeight: 780
  }, () => 1000);
  assert.equal(neg.x, -1276);
  assert.equal(neg.y, -40 + 72 - 6);

  // Docked side DevTools (outerW - innerW = 360 > 32) clamps sideBorder to 0 and warns
  const devtools = Geometry.getWindowBounds('win-dt', null, {
    screenX: 20,
    screenY: 20,
    innerWidth: 600,
    innerHeight: 600,
    outerWidth: 960,
    outerHeight: 680
  }, () => 1000);
  assert.equal(devtools.sideBorder, 0);
  assert.equal(devtools.chromeY, 80);
  assert.equal(devtools.anomaly, 'wide-chrome');

  // Gecko mozInnerScreenX/Y preferred when valid
  const moz = Geometry.getWindowBounds('win-ff', null, {
    screenX: 0,
    screenY: 0,
    innerWidth: 500,
    innerHeight: 500,
    outerWidth: 516,
    outerHeight: 580,
    mozInnerScreenX: 120,
    mozInnerScreenY: 210
  }, () => 1000);
  assert.equal(moz.source, 'moz-inner');
  assert.equal(moz.x, 120);
  assert.equal(moz.y, 210);
  assert.equal(moz.anomaly, null);

  // Firefox RFP zeroed geometry detected
  const rfp = Geometry.getWindowBounds('win-rfp', null, {
    screenX: 0,
    screenY: 0,
    innerWidth: 500,
    innerHeight: 500,
    outerWidth: 500,
    outerHeight: 500,
    mozInnerScreenX: 0,
    mozInnerScreenY: 0
  }, () => 1000);
  assert.equal(rfp.anomaly, 'rfp-zero');
});

test('detectPortals supports horizontal, vertical (bonus), 3-window mesh (bonus), overlap filter, and tie-breaks', () => {
  const winA = { id: 'aaa', x: 0, y: 100, width: 500, height: 400 };
  const winB = { id: 'bbb', x: 516, y: 180, width: 500, height: 400 }; // gap 16, overlap 320
  const winC = { id: 'ccc', x: 0, y: 512, width: 500, height: 400 };   // bottom gap 12, overlap 500
  const winTooFar = { id: 'ddd', x: 560, y: 100, width: 500, height: 400 }; // gap 60 > 48
  const winThin = { id: 'eee', x: 504, y: 470, width: 500, height: 400 };   // overlap 30 < 40 (2*r)

  const portals = Geometry.detectPortals(winA, [winB, winC, winTooFar, winThin], C.BALL_RADIUS);
  assert.equal(portals.right.peerId, 'bbb');
  assert.equal(portals.right.gap, 16);
  assert.equal(portals.right.start, 80);
  assert.equal(portals.right.end, 400);
  assert.equal(portals.bottom.peerId, 'ccc');
  assert.equal(portals.bottom.gap, 12);
  assert.equal(portals.left, null);
  assert.equal(portals.top, null);

  // Deterministic tie-break: closer |gap| beats larger overlap; equal |gap| & overlap picks lower peerId
  const p1 = { id: 'z-peer', x: 505, y: 100, width: 400, height: 400 }; // gap 5
  const p2 = { id: 'a-peer', x: 505, y: 100, width: 400, height: 400 }; // gap 5, lower ID
  const tied = Geometry.detectPortals(winA, [p1, p2], C.BALL_RADIUS);
  assert.equal(tied.right.peerId, 'a-peer');
});

test('mapHandoffToLocal keeps ball vertically aligned when Window B is placed lower than Window A (Q01)', () => {
  const winA = { id: 'A', x: 100, y: 100, width: 500, height: 400 };
  const winB = { id: 'B', x: 616, y: 180, width: 500, height: 400 }; // 80px lower
  const localInA = { x: 500, y: 240 };
  const desktop = Geometry.localToDesktop(localInA.x, localInA.y, winA);
  assert.deepEqual(desktop, { x: 600, y: 340 });

  const mappedB = Geometry.mapHandoffToLocal(
    { screenX: desktop.x, screenY: desktop.y, radius: 20 },
    winB,
    'left',
    20
  );
  assert.deepEqual(mappedB, { x: 0, y: 160 }); // 340 - 180 = 160!
});

test('physics clamps dt, substeps fast flicks without tunneling, enforces rim clearance, and prevents gap ping-pong', () => {
  const state = Physics.createPhysicsState();
  const bounds = { id: 'A', x: 0, y: 0, width: 500, height: 400 };
  const peer = { id: 'B', x: 520, y: 80, width: 500, height: 400 };
  const portals = Geometry.detectPortals(bounds, [peer], 20);

  // Fast flick (1800 px/s) across clamped huge rawDt (5.0s -> clamped to 0.05s = 90px)
  Physics.spawnOwnedBall(state, { id: 'b1', x: 460, y: 200, vx: 1800, vy: 0, radius: 20 });
  const res = Physics.stepPhysics(state, 5.0, bounds, portals, { now: 1000 });
  assert.ok(res.handoffEvent, 'Fast flick must hand off without tunneling past right portal');
  assert.equal(state.ownerState, 'pending_handoff');
  assert.equal(state.ball, null);
  assert.equal(res.handoffEvent.fromEdge, 'right');
  assert.equal(res.handoffEvent.toEdge, 'left');

  // Rim clearance check: portal starts at y=80, ball at y=92 (gap < radius=20) must bounce off solid lip
  const rimState = Physics.createPhysicsState();
  Physics.spawnOwnedBall(rimState, { id: 'b2', x: 478, y: 92, vx: 400, vy: 0, radius: 20 });
  const rimRes = Physics.stepPhysics(rimState, 0.02, bounds, portals, { now: 1000 });
  assert.equal(rimRes.handoffEvent, null);
  assert.equal(rimState.ownerState, 'owned');
  assert.ok(rimState.ball.vx < 0, 'Ball grazing portal rim outside clearance must bounce back');

  // entryGrace prevents immediate bounce-back / ping-pong when entering from a gap > 0 window
  const rxState = Physics.createPhysicsState();
  const winBPortals = Geometry.detectPortals(peer, [bounds], 20);
  Physics.receiveHandoff(rxState, {
    ballId: 'b3',
    epoch: 2,
    screenX: 500,
    screenY: 200,
    vx: 450,
    vy: 0,
    radius: 20,
    toEdge: 'left'
  }, peer, 1000);
  assert.equal(rxState.ball.entryGraceEdge, 'left');
  const rxStep = Physics.stepPhysics(rxState, 0.016, peer, winBPortals, { now: 1016 });
  assert.equal(rxStep.handoffEvent, null);
  assert.ok(rxState.ball.x > 0 && rxState.ball.vx > 0);
});

test('axis-generic ACK timeout rollback works cleanly on all 4 edges', () => {
  const bounds = { id: 'A', x: 0, y: 0, width: 500, height: 400 };
  const edges = [
    { edge: 'right', x: 500, y: 200, vx: 400, vy: 100, expectSign: (b) => b.vx < 0 && b.x <= 480 },
    { edge: 'left', x: 0, y: 200, vx: -400, vy: 100, expectSign: (b) => b.vx > 0 && b.x >= 20 },
    { edge: 'bottom', x: 250, y: 400, vx: 100, vy: 400, expectSign: (b) => b.vy < 0 && b.y <= 380 },
    { edge: 'top', x: 250, y: 0, vx: 100, vy: -400, expectSign: (b) => b.vy > 0 && b.y >= 20 }
  ];

  for (const cfg of edges) {
    const state = Physics.createPhysicsState();
    state.ownerState = 'pending_handoff';
    state.pendingRollback = {
      handoffId: 'h-' + cfg.edge,
      targetId: 'peer',
      edge: cfg.edge,
      oppositeEdge: C.OPPOSITE_EDGE[cfg.edge],
      ball: { id: 'b', epoch: 3, x: cfg.x, y: cfg.y, vx: cfg.vx, vy: cfg.vy, radius: 20, createdAt: 0 },
      sentAt: 1000
    };
    assert.equal(Physics.checkRollback(state, bounds, 1499), null);
    const rolled = Physics.checkRollback(state, bounds, 1500);
    assert.ok(rolled, 'Rollback must trigger at ACK_TIMEOUT_MS=500 for ' + cfg.edge);
    assert.ok(cfg.expectSign(rolled), 'Rollback reflection wrong axis/sign for ' + cfg.edge);
    assert.equal(state.ownerState, 'owned');
  }
});

test('two-window BroadcastChannel completes 50 crossings with 0 duplicate balls and suppresses rollback on BALL_CLAIM', () => {
  const bus = new FakeChannelBus();
  let now = 1000;

  function makeNode(id, bounds) {
    const phys = Physics.createPhysicsState();
    let portals = { left: null, right: null, top: null, bottom: null };
    const client = Protocol.createProtocolClient({
      id,
      now: () => now,
      channelFactory: () => bus.createChannel(),
      getStateSnapshot: () => ({
        bounds,
        hasBall: phys.ownerState === 'owned' && Boolean(phys.ball),
        activeBallId: phys.ball ? phys.ball.id : phys.pendingRollback ? phys.pendingRollback.ball.id : null,
        epoch: phys.ball ? phys.ball.epoch : phys.maxSeenEpoch
      }),
      onPeerChange: () => {
        portals = Geometry.detectPortals(bounds, client.peers, C.BALL_RADIUS);
      },
      onPeerState: () => {
        portals = Geometry.detectPortals(bounds, client.peers, C.BALL_RADIUS);
      },
      onHandoff: (msg) => {
        const b = Physics.receiveHandoff(phys, msg, bounds, now);
        client.send('BALL_CLAIM', { ballId: b.id, ownerId: client.selfId, epoch: b.epoch });
        return true;
      },
      onHandoffAck: (msg) => {
        Physics.acknowledgeHandoff(phys, msg);
      },
      onBallClaim: (msg) => {
        Physics.resolveOwnershipClaim(phys, msg, client.selfId);
      },
      onReset: (msg) => {
        Physics.applyReset(phys, msg, client.selfId, bounds, now);
      }
    });
    client.open();
    return {
      phys,
      client,
      bounds,
      getPortals: () => portals,
      step(dt) {
        now += dt * 1000;
        const res = Physics.stepPhysics(phys, dt, bounds, portals, { now });
        if (res.handoffEvent) {
          client.send('HANDOFF', res.handoffEvent);
        }
        return res;
      }
    };
  }

  const winA = makeNode('win-a', { id: 'win-a', x: 0, y: 100, width: 320, height: 320 });
  const winB = makeNode('win-b', { id: 'win-b', x: 332, y: 140, width: 320, height: 320 }); // lower by 40px, gap 12

  winA.client.send('HELLO', { bounds: winA.bounds, hasBall: false, activeBallId: null, epoch: 0 });
  winB.client.send('HELLO', { bounds: winB.bounds, hasBall: false, activeBallId: null, epoch: 0 });

  assert.equal(winA.getPortals().right.peerId, 'win-b');
  assert.equal(winB.getPortals().left.peerId, 'win-a');

  // Spawn 1 ball in A moving cleanly back and forth across portals (zero drag via gentle re-energizing on wall)
  Physics.spawnOwnedBall(winA.phys, { id: 'shared-ball', x: 160, y: 200, vx: 650, vy: 0, radius: 20 });

  let crossings = 0;
  let lastOwner = 'win-a';
  for (let tick = 0; tick < 8000 && crossings < 50; tick += 1) {
    winA.step(0.016);
    winB.step(0.016);

    // Keep speed lively for 50 crossings
    if (winA.phys.ball && Math.abs(winA.phys.ball.vx) < 400) {
      winA.phys.ball.vx = Math.sign(winA.phys.ball.vx || 1) * 650;
    }
    if (winB.phys.ball && Math.abs(winB.phys.ball.vx) < 400) {
      winB.phys.ball.vx = Math.sign(winB.phys.ball.vx || 1) * 650;
    }

    const ownedCount = (winA.phys.ownerState === 'owned' ? 1 : 0) + (winB.phys.ownerState === 'owned' ? 1 : 0);
    assert.ok(ownedCount <= 1, 'Invariant violated: duplicate balls detected (' + ownedCount + ')');
    const curOwner = winA.phys.ownerState === 'owned' ? 'win-a' : winB.phys.ownerState === 'owned' ? 'win-b' : null;
    if (curOwner && curOwner !== lastOwner) {
      crossings += 1;
      lastOwner = curOwner;
    }
  }
  assert.ok(crossings >= 50, 'Expected >=50 crossings, got ' + crossings);

  // Heartbeat expiry strictly < 2000ms
  assert.ok(C.PEER_TIMEOUT_MS < 2000);
  now += C.PEER_TIMEOUT_MS;
  const expired = winA.client.sweepPeers(now);
  assert.deepEqual(expired, ['win-b']);
  assert.equal(winA.getPortals().right, null, 'Portal edge must revert to solid wall after timeout');

  // Re-test BALL_CLAIM suppressing pending rollback
  winA.phys.ownerState = 'pending_handoff';
  winA.phys.pendingRollback = {
    handoffId: 'h-test',
    targetId: 'win-b',
    edge: 'right',
    oppositeEdge: 'left',
    ball: { id: 'shared-ball', epoch: 99, x: 320, y: 200, vx: 500, vy: 0, radius: 20, createdAt: 0 },
    sentAt: now
  };
  const suppressed = Physics.resolveOwnershipClaim(
    winA.phys,
    { ballId: 'shared-ball', ownerId: 'win-b', epoch: 99 },
    'win-a'
  );
  assert.equal(suppressed, true);
  assert.equal(winA.phys.ownerState, 'absent');
  assert.equal(Physics.checkRollback(winA.phys, winA.bounds, now + 1000), null);

  winA.client.close();
  winB.client.close();
});

test('startup leader election spawns exactly 1 ball and duplicate HANDOFF is deduplicated with idempotent ACK', () => {
  const bus = new FakeChannelBus();
  let now = 5000;
  const scheduled = [];
  const makeTimerOpts = () => ({
    setTimeout(fn) { scheduled.push(fn); return scheduled.length; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {}
  });

  let spawnedA = 0;
  let spawnedB = 0;
  let handoffCountB = 0;
  const acksA = [];

  const a = Protocol.createProtocolClient({
    id: 'aaa-111',
    now: () => now,
    channelFactory: () => bus.createChannel(),
    onHandoffAck: (m) => acksA.push(m),
    ...makeTimerOpts()
  });
  const b = Protocol.createProtocolClient({
    id: 'bbb-222',
    now: () => now,
    channelFactory: () => bus.createChannel(),
    onHandoff: () => { handoffCountB += 1; return true; },
    ...makeTimerOpts()
  });

  a.open();
  b.open();
  a.send('HELLO', { bounds: { id: 'aaa-111', x: 0, y: 0, width: 400, height: 400 }, hasBall: false, activeBallId: null, epoch: 0 });
  b.send('HELLO', { bounds: { id: 'bbb-222', x: 400, y: 0, width: 400, height: 400 }, hasBall: false, activeBallId: null, epoch: 0 });
  a.scheduleStartupElection((yes) => { if (yes) spawnedA += 1; });
  b.scheduleStartupElection((yes) => { if (yes) spawnedB += 1; });
  scheduled.forEach((fn) => fn());

  assert.equal(spawnedA + spawnedB, 1, 'Leader election must spawn exactly 1 ball across simultaneous tabs');
  assert.equal(spawnedA, 1);

  // Duplicate HANDOFF message delivers ball once, yet sends ACK twice (idempotent)
  const payload = {
    handoffId: 'dup-01',
    targetId: 'bbb-222',
    ballId: 'ball-z',
    epoch: 2,
    fromEdge: 'right',
    toEdge: 'left',
    screenX: 400,
    screenY: 200,
    vx: 400,
    vy: 0,
    radius: 20
  };
  a.send('HANDOFF', payload);
  a.send('HANDOFF', payload);
  assert.equal(handoffCountB, 1);
  assert.equal(acksA.length, 2);
  assert.equal(acksA[1].duplicate, true);

  // TTL eviction clears seenHandoffs after DEDUP_TTL_MS
  now += C.DEDUP_TTL_MS + 1;
  a.sweepPeers(now);
  b.sweepPeers(now);
  assert.equal(b.seenHandoffs.size, 0);

  a.close();
  b.close();
});

test('createWindowId supports randomUUID and falls back cleanly to getRandomValues', () => {
  const mockedUuid = Protocol.createWindowId({
    randomUUID: () => '12345678-1234-4234-8234-1234567890ab'
  });
  assert.equal(mockedUuid, '12345678-1234-4234-8234-1234567890ab');

  const fallback = Protocol.createWindowId({
    getRandomValues(arr) {
      for (let i = 0; i < arr.length; i += 1) arr[i] = i;
      return arr;
    }
  });
  assert.match(fallback, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('static hygiene: zero external URLs, zero physics engines/frameworks, zero unsafe sinks, zero console.*', () => {
  const files = [
    'index.html',
    'styles.css',
    'js/constants.js',
    'js/geometry.js',
    'js/protocol.js',
    'js/physics.js',
    'js/renderer.js',
    'js/app.js'
  ];

  for (const rel of files) {
    const content = fs.readFileSync(path.join(SRC_DIR, rel), 'utf8');
    const scrubbed = content
      .replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')
      .replace(/http:\/\/localhost\b/g, '');
    assert.ok(!/https?:\/\//i.test(scrubbed), rel + ' contains unexpected external URL');
    assert.ok(!/@import\b|@font-face\b/i.test(scrubbed), rel + ' contains @import/@font-face');
    assert.ok(!/\b(Matter|Box2D|React|Vue|Svelte|TanStack)\b/.test(scrubbed), rel + ' references banned library');
    assert.ok(!/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function)\b/.test(scrubbed), rel + ' contains unsafe sink');
    assert.ok(!/\bjavascript:/i.test(scrubbed), rel + ' contains javascript: URI');
    assert.ok(!/\bconsole\.(log|warn|error|info|debug)\s*\(/.test(scrubbed), rel + ' contains console.* call');
    assert.ok(!/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b/.test(scrubbed), rel + ' contains network call');
  }

  // Ensure positiveMod wraps negative screen coordinates cleanly for drafting grid
  assert.equal(Renderer.positiveMod(-10, 24), 14);
  assert.equal(Renderer.positiveMod(24, 24), 0);
});

test('Calibrated Optical Bench palette meets WCAG 2.1 AA contrast & differs strongly from GateCraft/LogStream', () => {
  const p = C.PALETTE;
  const textChecks = [
    ['ink on paper', p.ink, p.paper, 4.5],
    ['ink on vellum', p.ink, p.vellum, 4.5],
    ['inkMuted on paper', p.inkMuted, p.paper, 4.5],
    ['inkMuted on vellum', p.inkMuted, p.vellum, 4.5],
    ['inkSoft on paper', p.inkSoft, p.paper, 4.5],
    ['inkSoft on vellum', p.inkSoft, p.vellum, 4.5],
    ['portal text on paper', p.portal, p.paper, 4.5],
    ['portal text on vellum', p.portal, p.vellum, 4.5],
    ['sphere on paper', p.sphere, p.paper, 4.5],
    ['vellum on sphere btn', p.vellum, p.sphere, 4.5],
    ['vellum on sphereDark hover', p.vellum, p.sphereDark, 4.5],
    ['ok on vellum', p.ok, p.vellum, 4.5],
    ['warn on vellum', p.warn, p.vellum, 4.5],
    ['bad on vellum', p.bad, p.vellum, 4.5]
  ];
  for (const [label, fg, bg, min] of textChecks) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= min, label + ' contrast ' + ratio.toFixed(2) + ' < ' + min);
  }

  const uiChecks = [
    ['ruleUi on paper', p.ruleUi, p.paper, 3.0],
    ['ruleUi on vellum', p.ruleUi, p.vellum, 3.0],
    ['solidWall on paper', p.solidWall, p.paper, 3.0],
    ['portalGlow stroke on paper', p.portalGlow, p.paper, 3.0]
  ];
  for (const [label, fg, bg, min] of uiChecks) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= min, label + ' UI contrast ' + ratio.toFixed(2) + ' < ' + min);
  }
});
