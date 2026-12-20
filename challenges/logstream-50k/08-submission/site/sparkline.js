(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SparklineRenderer = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var COLORS = {
    bg: '#050506',
    grid: '#242429',
    err: '#FF6B5E',
    errCap: '#FFB4AC',
    wrn: '#F5C451',
    wrnFill: 'rgba(245, 196, 81, 0.14)',
    label: '#94949E'
  };

  function create(canvas) {
    var ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    var cssW = 240;
    var cssH = 44;
    var sized = false;
    var dirty = true;
    var lastAriaLabel = '';
    var lastBins = 0;
    var lastMaxBin = -1;
    var lastErrTotal = -1;
    var lastWrnTotal = -1;
    var lastErrCopy = null;
    var lastWrnCopy = null;
    var resizeObserver = null;
    var destroyed = false;

    function resize() {
      if (!canvas || !ctx) return;
      var rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : null;
      var w = rect && rect.width > 0 ? Math.round(rect.width) : 240;
      var h = rect && rect.height > 0 ? Math.round(rect.height) : 44;
      var dpr = typeof window !== 'undefined' && window.devicePixelRatio
        ? Math.min(3, Math.max(1, window.devicePixelRatio))
        : 1;
      var pxW = Math.round(w * dpr);
      var pxH = Math.round(h * dpr);
      var changed = !sized || cssW !== w || cssH !== h || canvas.width !== pxW || canvas.height !== pxH;
      cssW = w;
      cssH = h;
      sized = true;
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (changed) dirty = true;
      return changed;
    }

    function snapshotMatches(snapshot, bins, maxBin) {
      if (dirty || bins !== lastBins || maxBin !== lastMaxBin ||
          snapshot.errTotal !== lastErrTotal || snapshot.wrnTotal !== lastWrnTotal ||
          !lastErrCopy || !lastWrnCopy) {
        return false;
      }
      for (var i = 0; i < bins; i++) {
        if (snapshot.err[i] !== lastErrCopy[i] || snapshot.wrn[i] !== lastWrnCopy[i]) {
          return false;
        }
      }
      return true;
    }

    function cacheSnapshot(snapshot, bins, maxBin) {
      if (!lastErrCopy || lastErrCopy.length !== bins) {
        lastErrCopy = new Uint32Array(bins);
        lastWrnCopy = new Uint32Array(bins);
      }
      for (var i = 0; i < bins; i++) {
        lastErrCopy[i] = snapshot.err[i];
        lastWrnCopy[i] = snapshot.wrn[i];
      }
      lastBins = bins;
      lastMaxBin = maxBin;
      lastErrTotal = snapshot.errTotal;
      lastWrnTotal = snapshot.wrnTotal;
      dirty = false;
    }

    if (canvas && ctx) {
      resize();
      if (typeof window !== 'undefined' && typeof window.ResizeObserver === 'function') {
        resizeObserver = new window.ResizeObserver(function () {
          if (destroyed) return;
          if (resize() && lastErrCopy && lastWrnCopy && dirty) {
            render({
              err: lastErrCopy,
              wrn: lastWrnCopy,
              errTotal: lastErrTotal,
              wrnTotal: lastWrnTotal,
              maxBin: lastMaxBin,
              bins: lastBins
            });
          }
        });
        resizeObserver.observe(canvas);
      }
    }

    function render(snapshot) {
      if (!canvas || !snapshot) return;
      var errLabel = snapshot.errTotal === 1 ? ' error, ' : ' errors, ';
      var wrnLabel = snapshot.wrnTotal === 1 ? ' warning, peak ' : ' warnings, peak ';
      var nextAria = '60-second error and warning rate sparkline: ' +
        snapshot.errTotal + errLabel +
        snapshot.wrnTotal + wrnLabel +
        snapshot.maxBin + ' per second';
      if (nextAria !== lastAriaLabel) {
        canvas.setAttribute('aria-label', nextAria);
        lastAriaLabel = nextAria;
      }
      if (!ctx) return;

      if (!sized) resize();
      var bins = snapshot.bins || snapshot.err.length;
      var maxBin = Math.max(1, snapshot.maxBin || 1);
      if (snapshotMatches(snapshot, bins, maxBin)) {
        return;
      }
      cacheSnapshot(snapshot, bins, maxBin);

      var w = cssW;
      var h = cssH;
      var padTop = 7;
      var padBottom = 13;
      var padLeft = 8;
      var padRight = Math.max(30, String(maxBin).length * 7 + 10);
      var plotW = Math.max(1, w - padLeft - padRight);
      var plotH = Math.max(1, h - padTop - padBottom);
      var baseY = Math.floor(padTop + plotH) + 0.5;
      var midY = Math.floor(padTop + plotH / 2) + 0.5;
      var topY = Math.floor(padTop) + 0.5;

      // Clear true-black telemetry canvas.
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle hairline horizontal gridlines + 15s vertical ticks.
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(padLeft, baseY);
      ctx.lineTo(padLeft + plotW, baseY);
      ctx.stroke();

      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(padLeft, midY);
      ctx.lineTo(padLeft + plotW, midY);
      ctx.moveTo(padLeft, topY);
      ctx.lineTo(padLeft + plotW, topY);
      var quarterCount = 4;
      for (var q = 0; q <= quarterCount; q++) {
        var qx = Math.floor(padLeft + (plotW * q) / quarterCount) + 0.5;
        ctx.moveTo(qx, topY);
        ctx.lineTo(qx, baseY);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      var step = plotW / Math.max(1, bins);

      // WRN soft translucent area fill beneath polyline for crisp depth without CSS gradients.
      ctx.fillStyle = COLORS.wrnFill;
      ctx.beginPath();
      ctx.moveTo(padLeft + step * 0.5, baseY);
      for (var a = 0; a < bins; a++) {
        var av = snapshot.wrn[a];
        var ax = padLeft + a * step + step * 0.5;
        var ay = padTop + plotH - (av / maxBin) * plotH;
        ctx.lineTo(ax, ay);
      }
      ctx.lineTo(padLeft + (bins - 1) * step + step * 0.5, baseY);
      if (typeof ctx.closePath === 'function' && typeof ctx.fill === 'function') {
        ctx.closePath();
        ctx.fill();
      }

      // ERR series: sleek coral bars with crisp peak cap ticks.
      var barW = Math.max(2, Math.floor(step) - 2);
      for (var i = 0; i < bins; i++) {
        var ev = snapshot.err[i];
        if (ev <= 0) continue;
        var bh = Math.max(2, Math.round((ev / maxBin) * plotH));
        var bx = Math.round(padLeft + i * step + (step - barW) * 0.5);
        var by = padTop + plotH - bh;
        ctx.fillStyle = COLORS.err;
        ctx.fillRect(bx, by, barW, bh);
        ctx.fillStyle = COLORS.errCap;
        ctx.fillRect(bx, by, barW, 1);
      }

      // WRN series: dashed amber polyline + live terminal dot (colorblind distinct from bars).
      ctx.strokeStyle = COLORS.wrn;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      var lastWx = padLeft;
      var lastWy = baseY;
      for (var j = 0; j < bins; j++) {
        var wv = snapshot.wrn[j];
        var wx = padLeft + j * step + step * 0.5;
        var wy = padTop + plotH - (wv / maxBin) * plotH;
        if (j === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
        lastWx = wx;
        lastWy = wy;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = COLORS.wrn;
      if (typeof ctx.arc === 'function' && typeof ctx.fill === 'function') {
        ctx.beginPath();
        ctx.arc(lastWx, lastWy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(Math.round(lastWx - 2), Math.round(lastWy - 2), 4, 4);
      }

      // Crisp Y-axis peak & zero labels + X-axis time marks.
      ctx.fillStyle = COLORS.label;
      ctx.font = '9.5px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(String(maxBin), w - 4, 3);
      ctx.textBaseline = 'bottom';
      ctx.fillText('0', w - 4, padTop + plotH + 1);

      ctx.textBaseline = 'bottom';
      ctx.textAlign = 'left';
      ctx.fillText('-60s', padLeft, h - 1);
      ctx.textAlign = 'center';
      ctx.fillText('-30s', padLeft + plotW / 2, h - 1);
      ctx.textAlign = 'right';
      ctx.fillText('now', padLeft + plotW, h - 1);
    }

    function destroy() {
      destroyed = true;
      if (resizeObserver && typeof resizeObserver.disconnect === 'function') {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
    }

    return {
      resize: resize,
      render: render,
      destroy: destroy
    };
  }

  return {
    create: create,
    COLORS: COLORS
  };
});
