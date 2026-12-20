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
    bg: '#0D0C0A',
    grid: '#2E2A25',
    err: '#FF703D',
    wrn: '#F2B830',
    label: '#A69D8E'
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
      var padTop = 6;
      var padBottom = 5;
      var padLeft = 4;
      var padRight = Math.max(28, String(maxBin).length * 7 + 8);
      var plotW = Math.max(1, w - padLeft - padRight);
      var plotH = Math.max(1, h - padTop - padBottom);

      // Clear recessed chassis.
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle hairline baseline & mid-grid (decorative only).
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(padLeft, Math.floor(padTop + plotH) + 0.5);
      ctx.lineTo(padLeft + plotW, Math.floor(padTop + plotH) + 0.5);
      ctx.moveTo(padLeft, Math.floor(padTop + plotH / 2) + 0.5);
      ctx.lineTo(padLeft + plotW, Math.floor(padTop + plotH / 2) + 0.5);
      ctx.stroke();

      // ERR series: solid vermilion bars.
      var step = plotW / Math.max(1, bins);
      var barW = Math.max(1, Math.floor(step) - 1);
      ctx.fillStyle = COLORS.err;
      for (var i = 0; i < bins; i++) {
        var ev = snapshot.err[i];
        if (ev <= 0) continue;
        var bh = Math.max(2, Math.round((ev / maxBin) * plotH));
        var bx = Math.round(padLeft + i * step);
        ctx.fillRect(bx, padTop + plotH - bh, barW, bh);
      }

      // WRN series: dashed amber polyline (color-blind distinct from solid bars).
      ctx.strokeStyle = COLORS.wrn;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (var j = 0; j < bins; j++) {
        var wv = snapshot.wrn[j];
        var wx = padLeft + j * step + step * 0.5;
        var wy = padTop + plotH - (wv / maxBin) * plotH;
        if (j === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Scale annotations.
      ctx.fillStyle = COLORS.label;
      ctx.font = '10px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(String(maxBin), w - 3, 2);
      ctx.textBaseline = 'bottom';
      ctx.fillText('0', w - 3, h - 2);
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
