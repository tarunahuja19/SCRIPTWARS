(function (root, factory) {
  'use strict';
  const Constants =
    typeof module === 'object' && module.exports
      ? require('./constants.js')
      : root.PixelReplay.Constants;
  const api = factory(Constants);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.PixelReplay = root.PixelReplay || {};
    root.PixelReplay.Exporter = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Constants) {
  'use strict';

  /**
   * Renders the 16x16 pure-DOM pixel array onto an offscreen canvas with
   * nearest-neighbor scaling (imageSmoothingEnabled = false) and exports
   * a crisp lossless transparent PNG via canvas.toBlob().
   */
  function exportPng(cells, scaleOverride) {
    return new Promise(function (resolve, reject) {
      if (typeof document === 'undefined') {
        reject(new Error('Document unavailable'));
        return;
      }
      const scale = Math.max(1, Math.round(scaleOverride || Constants.EXPORT_SCALE));
      const size = Constants.GRID_SIZE;
      const canvas = document.createElement('canvas');
      canvas.width = size * scale;
      canvas.height = size * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < cells.length; i += 1) {
        const color = cells[i];
        if (!color) continue;
        const r = Math.floor(i / size);
        const c = i % size;
        ctx.fillStyle = color;
        ctx.fillRect(c * scale, r * scale, scale, scale);
      }

      canvas.toBlob(function (blob) {
        if (!blob) {
          reject(new Error('PNG encoding failed'));
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'pixelreplay-' + size + 'x' + size + '.png';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(function () {
          URL.revokeObjectURL(url);
        }, 1000);
        resolve(blob);
      }, 'image/png');
    });
  }

  return Object.freeze({ exportPng });
});
