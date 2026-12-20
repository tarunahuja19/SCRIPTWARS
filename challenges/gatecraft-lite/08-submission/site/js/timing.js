(function (root, factory) {
  const constants =
    typeof module === 'object' && module.exports
      ? require('./constants.js')
      : root.GateCraftConstants;
  const renderer =
    typeof module === 'object' && module.exports
      ? require('./renderer.js')
      : root.GateCraftRenderer;
  const api = factory(constants, renderer);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.GateCraftTiming = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Renderer) {
  'use strict';

  function createTimingDiagram(svgRoot, metaEl) {
    const history = new Map();

    function reset() {
      history.clear();
    }

    function getActiveProbeIds(state) {
      const explicit = Array.isArray(state.probes)
        ? state.probes.filter((id) => state.gates.has(id))
        : [];
      if (explicit.length > 0) {
        return explicit.slice(0, C.MAX_PROBES);
      }
      // Auto-select LEDs, CLOCKs, then logic/input gates when no custom probes pinned.
      const auto = [];
      const order = ['LED', 'CLOCK', 'NOR', 'NAND', 'XOR', 'NOT', 'AND', 'OR', 'INPUT'];
      for (const t of order) {
        for (const gate of state.gates.values()) {
          if (gate.type === t && auto.length < 4) {
            auto.push(gate.id);
          }
        }
      }
      return auto;
    }

    function recordTick(state) {
      const ids = getActiveProbeIds(state);
      for (const id of Array.from(history.keys())) {
        if (!state.gates.has(id)) {
          history.delete(id);
        }
      }
      for (const id of ids) {
        const gate = state.gates.get(id);
        if (!gate) continue;
        let samples = history.get(id);
        if (!samples) {
          samples = [];
          history.set(id, samples);
        }
        if (samples.length > 0 && samples[samples.length - 1].tick === state.tick) {
          samples[samples.length - 1].value = gate.outputValue ? 1 : 0;
        } else {
          samples.push({ tick: state.tick, value: gate.outputValue ? 1 : 0 });
          if (samples.length > C.TIMING_HISTORY_LEN) {
            samples.shift();
          }
        }
      }
    }

    function render(state) {
      const ids = getActiveProbeIds(state);
      while (svgRoot.firstChild) {
        svgRoot.removeChild(svgRoot.firstChild);
      }

      if (metaEl) {
        metaEl.textContent = `${ids.length} probe${ids.length === 1 ? '' : 's'} · ${C.TIMING_HISTORY_LEN}-tick window`;
      }

      const width = 960;
      const height = 88;
      const labelW = 88;
      const plotW = width - labelW - 10;

      if (ids.length === 0) {
        svgRoot.appendChild(
          Renderer.svgEl(
            'text',
            { x: width / 2, y: height / 2 + 4, class: 'timing-empty' },
            'No signals on board. Place a gate or enable Probe in Inspector.'
          )
        );
        return;
      }

      // Faint vertical tick grid lines
      const cols = 12;
      for (let i = 0; i <= cols; i += 1) {
        const x = labelW + (plotW * i) / cols;
        svgRoot.appendChild(
          Renderer.svgEl('line', { x1: x, y1: 0, x2: x, y2: height, class: 'timing-grid' })
        );
      }

      const padY = 4;
      const rowH = (height - padY * 2) / ids.length;
      const stepW = plotW / C.TIMING_HISTORY_LEN;

      ids.forEach((id, rowIdx) => {
        const gate = state.gates.get(id);
        if (!gate) return;
        const samples = history.get(id) || [{ tick: state.tick, value: gate.outputValue ? 1 : 0 }];
        const top = padY + rowIdx * rowH;
        const yHigh = top + Math.max(3, rowH * 0.2);
        const yLow = top + Math.min(rowH - 3, rowH * 0.8);
        const curHigh = Boolean(gate.outputValue);

        const label = (typeof gate.label === 'string' && gate.label.trim()) || gate.id;
        svgRoot.appendChild(
          Renderer.svgEl(
            'text',
            {
              x: 6,
              y: top + rowH / 2 + 3.5,
              class: curHigh ? 'timing-label timing-label-high' : 'timing-label',
            },
            `${label.slice(0, 7)} [${curHigh ? 1 : 0}]`
          )
        );

        const startOffset = Math.max(0, C.TIMING_HISTORY_LEN - samples.length);
        if (samples.length === 1) {
          const isHigh = Boolean(samples[0].value);
          const y = isHigh ? yHigh : yLow;
          svgRoot.appendChild(
            Renderer.svgEl('path', {
              d: `M ${labelW} ${y.toFixed(1)} L ${labelW + plotW} ${y.toFixed(1)}`,
              class: isHigh ? 'timing-wave-high' : 'timing-wave-low',
            })
          );
          return;
        }

        const lowSegs = [];
        const highSegs = [];
        for (let i = 0; i < samples.length; i += 1) {
          const x0 = labelW + (startOffset + i) * stepW;
          const x1 = labelW + (startOffset + i + 1) * stepW;
          const curHighVal = Boolean(samples[i].value);
          const yCur = curHighVal ? yHigh : yLow;
          if (i > 0) {
            const prevHigh = Boolean(samples[i - 1].value);
            if (prevHigh !== curHighVal) {
              const yPrev = prevHigh ? yHigh : yLow;
              highSegs.push(`M ${x0.toFixed(1)} ${yPrev.toFixed(1)} L ${x0.toFixed(1)} ${yCur.toFixed(1)}`);
            }
          }
          const horiz = `M ${x0.toFixed(1)} ${yCur.toFixed(1)} L ${x1.toFixed(1)} ${yCur.toFixed(1)}`;
          if (curHighVal) {
            highSegs.push(horiz);
          } else {
            lowSegs.push(horiz);
          }
        }

        if (lowSegs.length > 0) {
          svgRoot.appendChild(
            Renderer.svgEl('path', {
              d: lowSegs.join(' '),
              class: 'timing-wave-low',
            })
          );
        }
        if (highSegs.length > 0) {
          svgRoot.appendChild(
            Renderer.svgEl('path', {
              d: highSegs.join(' '),
              class: 'timing-wave-high',
            })
          );
        }
      });
    }

    return {
      reset,
      recordTick,
      render,
    };
  }

  return Object.freeze({
    createTimingDiagram,
  });
});
