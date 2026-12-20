(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LogGenerator = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SERVICES = [
    'edge-gw',
    'auth-svc',
    'order-api',
    'pay-worker',
    'pg-shard-02',
    'redis-bus',
    'search-idx',
    'media-cdn',
    'audit-log',
    'scheduler'
  ];

  var TEMPLATES = {
    DEBUG: [
      'cache lookup miss key=session:{id} shard={shard} ttl=0ms',
      'sql plan selected idx_orders_created rows_est={rows} cost={ms}.4',
      'grpc keepalive ping ok peer={svc}:{port} rtt={ms}ms',
      'token claims parsed sub=usr_{id} scope=read:logs exp=+{rows}s',
      'batch buffer drained count={rows} queue_depth={small} elapsed={ms}ms'
    ],
    INFO: [
      'GET /api/v2/orders?limit=50 status=200 latency={ms}ms req=trc-{id}',
      'POST /api/v2/checkout status=201 latency={ms}ms acct=usr_{id}',
      'worker committed batch #{id} rows={rows} elapsed={ms}ms',
      'webhook delivered target=billing-hook status=204 attempt=1 rtt={ms}ms',
      'health check passed component={svc} heap_mb={heap} open_fds={small}',
      'replication offset synced shard={shard} lag={small}ms'
    ],
    WARN: [
      'upstream slow response svc={svc} status=200 latency={slow}ms threshold=450ms',
      'retry scheduled op=charge_card attempt={attempt}/4 backoff={slow}ms req=trc-{id}',
      'connection pool high watermark active={pool}/64 wait_ms={ms}',
      'rate limit approaching tenant=ent_{small} usage=92% window=60s',
      'stale cache fallback served key=catalog:{id} age={rows}s'
    ],
    ERROR: [
      'POST /api/v2/payments status=502 upstream=pay-worker timeout={slow}ms req=trc-{id}',
      'pg deadlock detected shard={shard} tx={id} aborted after {ms}ms',
      'circuit breaker OPEN service={svc} failures={small} reset_in=30s',
      'jwt verification failed reason=signature_expired req=trc-{id}',
      'queue consumer crashed topic=events.order offset={id} err=ECONNRESET'
    ]
  };

  var XSS_SAMPLES = [
    { level: 'INFO', service: 'edge-gw', message: 'sanitized user payload: <img src=x onerror="window.__xss=1"> req=trc-xss01' },
    { level: 'WARN', service: 'auth-svc', message: 'blocked script fragment in query: <script>window.__xss=1</script> ip=10.4.2.19' },
    { level: 'ERROR', service: 'audit-log', message: 'webhook header echo rejected: <svg onload="window.__xss=1"> </svg> req=trc-xss02' },
    { level: 'INFO', service: 'order-api', message: 'escaped profile bio: " onmouseover="window.__xss=1" data-x="safe"' }
  ];

  function createRng(seed) {
    var s = (seed >>> 0) || 0x4c4f4753;
    return function next() {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pickLevel(r) {
    if (r < 0.22) return 'DEBUG';
    if (r < 0.78) return 'INFO';
    if (r < 0.93) return 'WARN';
    return 'ERROR';
  }

  function formatTemplate(tpl, rng, svc) {
    return tpl
      .replace(/\{id\}/g, Math.floor(rng() * 900000 + 100000).toString(16))
      .replace(/\{svc\}/g, svc)
      .replace(/\{shard\}/g, String(Math.floor(rng() * 8) + 1))
      .replace(/\{port\}/g, String(9000 + Math.floor(rng() * 90)))
      .replace(/\{rows\}/g, String(Math.floor(rng() * 480) + 12))
      .replace(/\{ms\}/g, String(Math.floor(rng() * 85) + 4))
      .replace(/\{slow\}/g, String(Math.floor(rng() * 1400) + 480))
      .replace(/\{small\}/g, String(Math.floor(rng() * 9) + 1))
      .replace(/\{attempt\}/g, String(Math.floor(rng() * 3) + 1))
      .replace(/\{heap\}/g, String(Math.floor(rng() * 340) + 96))
      .replace(/\{pool\}/g, String(Math.floor(rng() * 14) + 50));
  }

  function createEntry(seq, ts, rng) {
    if (seq > 0 && seq % 500 === 0) {
      var xss = XSS_SAMPLES[(seq / 500) % XSS_SAMPLES.length | 0];
      return {
        seq: seq,
        ts: ts,
        level: xss.level,
        service: xss.service,
        message: xss.message
      };
    }
    if (seq === 12 || seq === 48 || seq === 137) {
      var earlyXss = XSS_SAMPLES[seq % XSS_SAMPLES.length];
      return {
        seq: seq,
        ts: ts,
        level: earlyXss.level,
        service: earlyXss.service,
        message: earlyXss.message
      };
    }
    var level = pickLevel(rng());
    var service = SERVICES[Math.floor(rng() * SERVICES.length)];
    var list = TEMPLATES[level];
    var message = formatTemplate(list[Math.floor(rng() * list.length)], rng, service);
    return { seq: seq, ts: ts, level: level, service: service, message: message };
  }

  function create(options) {
    var opts = options || {};
    var initialCount = typeof opts.initialCount === 'number' ? Math.max(0, opts.initialCount | 0) : 50000;
    var ratePerSec = typeof opts.ratePerSec === 'number' ? Math.max(0, opts.ratePerSec) : 25;
    var tickMs = typeof opts.tickMs === 'number' ? Math.max(20, opts.tickMs | 0) : 100;
    var onInitial = typeof opts.onInitial === 'function' ? opts.onInitial : null;
    var onBatch = typeof opts.onBatch === 'function' ? opts.onBatch : null;
    var nowFn = typeof opts.now === 'function' ? opts.now : Date.now;
    var rng = createRng(opts.seed);

    var seq = 1;
    var paused = false;
    var stopped = false;
    var timerId = null;
    var carry = 0;
    var lastTick = 0;

    function buildInitial() {
      var now = nowFn();
      var spanMs = Math.max(initialCount * 2, 60000);
      var out = new Array(initialCount);
      for (var i = 0; i < initialCount; i++) {
        // Place final ~1500 rows across the last 60s so the sparkline opens populated.
        var ts = i >= initialCount - 1500
          ? now - Math.floor(((initialCount - 1 - i) / 1500) * 59000)
          : now - spanMs + Math.floor((i / Math.max(1, initialCount)) * (spanMs - 59000));
        out[i] = createEntry(seq++, ts, rng);
      }
      return out;
    }

    function emitBatch(count) {
      if (count <= 0 || !onBatch) return [];
      var now = nowFn();
      var batch = new Array(count);
      for (var i = 0; i < count; i++) {
        batch[i] = createEntry(seq++, now, rng);
      }
      onBatch(batch);
      return batch;
    }

    function tick() {
      if (stopped || paused) return;
      var now = nowFn();
      var elapsed = Math.min(2000, Math.max(0, now - lastTick));
      lastTick = now;
      carry += (elapsed * ratePerSec) / 1000;
      var whole = Math.floor(carry);
      if (whole > 0) {
        carry -= whole;
        var cap = Math.max(100, Math.ceil(ratePerSec * 2));
        emitBatch(Math.min(whole, cap));
      }
    }

    function start() {
      if (stopped) stopped = false;
      if (onInitial && seq === 1) {
        onInitial(buildInitial());
      }
      if (timerId !== null) return;
      lastTick = nowFn();
      carry = 0;
      if (ratePerSec > 0) {
        timerId = setInterval(tick, tickMs);
      }
    }

    function pause() {
      paused = true;
    }

    function resume() {
      if (stopped) return;
      paused = false;
      lastTick = nowFn();
      carry = 0;
    }

    function stop() {
      stopped = true;
      paused = true;
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    function isPaused() {
      return paused;
    }

    return {
      start: start,
      pause: pause,
      resume: resume,
      stop: stop,
      isPaused: isPaused,
      emitNow: emitBatch
    };
  }

  return {
    create: create,
    SERVICES: SERVICES,
    XSS_SAMPLES: XSS_SAMPLES
  };
});
