(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.CadenceLock = root.CadenceLock || {};
    root.CadenceLock.Engine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ENROLL_REPS = 3;
  const MIN_PASSPHRASE_LEN = 4;
  const MAX_HISTORY_ENTRIES = 5;
  const DEFAULT_TOLERANCE = 35;
  const MIN_TOLERANCE = 10;
  const MAX_TOLERANCE = 80;

  /**
   * Computes inter-keystroke flight intervals (ms) from monotonic timestamps.
   * Uses the exact starter pattern from 03_TECHNICAL_DETAILS.MD.
   */
  function getIntervals(timestamps) {
    const deltas = [];
    for (let i = 1; i < timestamps.length; i += 1) {
      const diff = timestamps[i] - timestamps[i - 1];
      deltas.push(Math.max(0, Number(diff.toFixed(2))));
    }
    return deltas;
  }

  /**
   * Averages 3+ enrolled interval arrays element-wise to form the reference profile.
   */
  function averageIntervals(samples) {
    if (!Array.isArray(samples) || samples.length === 0) return [];
    const len = samples[0].length;
    const mean = new Array(len);
    for (let i = 0; i < len; i += 1) {
      let sum = 0;
      for (let s = 0; s < samples.length; s += 1) {
        sum += samples[s][i];
      }
      mean[i] = Number((sum / samples.length).toFixed(2));
    }
    return mean;
  }

  /**
   * Normalizes an interval vector to relative proportions summing to 1.0 so
   * overall typing speed cancels out while rhythm ratios stay intact.
   */
  function normalizeIntervals(intervals) {
    let sum = 0;
    for (let i = 0; i < intervals.length; i += 1) {
      sum += intervals[i];
    }
    if (sum <= 0) {
      return intervals.map(function () { return 0; });
    }
    return intervals.map(function (v) { return v / sum; });
  }

  /**
   * Deterministic similarity scorer (0..100%).
   * For each key pair i:
   *   relErr = |actual[i] - expected[i]| / max(expected[i], eps)
   *   pairScore = max(0, 1 - relErr) * 100
   * Overall score = mean(pairScore).
   * Pass threshold = 100 - tolerancePct (higher tolerance = lower required score).
   */
  function scoreIntervals(expected, actual, tolerancePct, mode) {
    const activeMode = mode === 'normalized' ? 'normalized' : 'strict';
    const tol = Math.min(MAX_TOLERANCE, Math.max(MIN_TOLERANCE, Number(tolerancePct) || DEFAULT_TOLERANCE));
    const threshold = Number((100 - tol).toFixed(1));

    if (!Array.isArray(expected) || !Array.isArray(actual) || expected.length === 0 || expected.length !== actual.length) {
      return {
        mode: activeMode,
        tolerance: tol,
        threshold,
        score: 0,
        granted: false,
        pairs: []
      };
    }

    const expVec = activeMode === 'normalized' ? normalizeIntervals(expected) : expected;
    const actVec = activeMode === 'normalized' ? normalizeIntervals(actual) : actual;
    const eps = activeMode === 'normalized' ? 1e-6 : 1;

    const pairs = [];
    let totalScore = 0;

    for (let i = 0; i < expVec.length; i += 1) {
      const exp = expVec[i];
      const act = actVec[i];
      const relErr = Math.abs(act - exp) / Math.max(exp, eps);
      const pairScore = Math.max(0, 1 - relErr) * 100;
      const withinTolerance = pairScore >= threshold;
      totalScore += pairScore;
      pairs.push({
        index: i,
        expectedMs: expected[i],
        actualMs: actual[i],
        expectedNorm: expVec[i],
        actualNorm: actVec[i],
        relErr: Number((relErr * 100).toFixed(1)),
        score: Number(pairScore.toFixed(1)),
        withinTolerance
      });
    }

    const score = Number((totalScore / expVec.length).toFixed(1));
    return {
      mode: activeMode,
      tolerance: tol,
      threshold,
      score,
      granted: score >= threshold,
      pairs
    };
  }

  /**
   * Parallel keystroke timing tracker that stays strictly synchronized with the
   * input element's text across Backspace, range deletion, Shift/modifiers,
   * held-down key repeats, and clearing.
   */
  function createKeystrokeTracker() {
    let entries = []; // Array<{ char: string, ts: number }>
    let ignoredRepeats = 0;
    let blockedPastes = 0;
    let ignoredModifiers = 0;

    function reset() {
      entries = [];
    }

    function recordKeydown(event, selectionStart, selectionEnd, nowMs) {
      if (!event) return { action: 'ignored' };

      // Ignore IME composition frames
      if (event.isComposing || event.key === 'Process') {
        return { action: 'composing' };
      }

      // Ignore held-down auto-repeat events (prevents skewed zero-flight deltas)
      if (event.repeat) {
        ignoredRepeats += 1;
        return { action: 'ignored-repeat' };
      }

      const key = event.key;
      const start = Number.isInteger(selectionStart) ? Math.max(0, Math.min(selectionStart, entries.length)) : entries.length;
      const end = Number.isInteger(selectionEnd) ? Math.max(start, Math.min(selectionEnd, entries.length)) : start;

      // Keep entries synced on Backspace (range delete or single preceding char)
      if (key === 'Backspace') {
        if (end > start) {
          entries.splice(start, end - start);
          return { action: 'backspace-range', length: entries.length };
        }
        if (start > 0) {
          entries.splice(start - 1, 1);
          return { action: 'backspace', length: entries.length };
        }
        return { action: 'backspace-noop', length: entries.length };
      }

      // Keep entries synced on forward Delete
      if (key === 'Delete') {
        if (end > start) {
          entries.splice(start, end - start);
          return { action: 'delete-range', length: entries.length };
        }
        if (start < entries.length) {
          entries.splice(start, 1);
          return { action: 'delete', length: entries.length };
        }
        return { action: 'delete-noop', length: entries.length };
      }

      // Never record Ctrl/Meta/Alt shortcuts as keystrokes
      if (event.ctrlKey || event.metaKey || event.altKey) {
        ignoredModifiers += 1;
        return { action: 'ignored-shortcut' };
      }

      // Non-printable & modifier keys (Shift, CapsLock, Tab, Enter, Arrows, etc.)
      if (typeof key !== 'string' || key.length !== 1) {
        ignoredModifiers += 1;
        return { action: 'ignored-modifier' };
      }

      // Single printable character -> capture monotonic high-res timestamp
      const ts = Number.isFinite(nowMs) ? nowMs : 0;
      const deleteCount = Math.max(0, end - start);
      entries.splice(start, deleteCount, { char: key, ts });
      return { action: 'recorded', char: key, ts, length: entries.length };
    }

    function recordPasteBlocked() {
      blockedPastes += 1;
    }

    /**
     * Reconciles tracker entries if browser autofill or unexpected edits
     * desynced text.length from entries.length.
     */
    function syncWithValue(value) {
      const text = typeof value === 'string' ? value : '';
      if (text.length === 0) {
        entries = [];
        return { synced: true, reset: false };
      }
      if (entries.length === text.length) {
        let exact = true;
        for (let i = 0; i < text.length; i += 1) {
          if (entries[i].char !== text[i]) {
            exact = false;
            break;
          }
        }
        if (exact) return { synced: true, reset: false };
      }
      // If text drifted unexpectedly (e.g., autofill), clear timestamps cleanly
      // rather than keeping misaligned pairs.
      entries = [];
      return { synced: false, reset: true };
    }

    function getTimestamps() {
      const out = new Array(entries.length);
      for (let i = 0; i < entries.length; i += 1) {
        out[i] = entries[i].ts;
      }
      return out;
    }

    function getEntries() {
      return entries.slice();
    }

    function getStats() {
      return {
        length: entries.length,
        ignoredRepeats,
        blockedPastes,
        ignoredModifiers
      };
    }

    return {
      reset,
      recordKeydown,
      recordPasteBlocked,
      syncWithValue,
      getTimestamps,
      getEntries,
      getStats
    };
  }

  return Object.freeze({
    ENROLL_REPS,
    MIN_PASSPHRASE_LEN,
    MAX_HISTORY_ENTRIES,
    DEFAULT_TOLERANCE,
    MIN_TOLERANCE,
    MAX_TOLERANCE,
    getIntervals,
    averageIntervals,
    normalizeIntervals,
    scoreIntervals,
    createKeystrokeTracker
  });
});
