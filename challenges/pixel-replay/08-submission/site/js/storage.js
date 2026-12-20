(function (root, factory) {
  'use strict';
  const Constants =
    typeof module === 'object' && module.exports
      ? require('./constants.js')
      : root.PixelReplay.Constants;
  const History =
    typeof module === 'object' && module.exports
      ? require('./history.js')
      : root.PixelReplay.History;
  const api = factory(Constants, History);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.PixelReplay = root.PixelReplay || {};
    root.PixelReplay.Storage = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Constants, History) {
  'use strict';

  const VALID_TOOLS = new Set(['brush', 'eraser', 'fill', 'clear']);

  function isQuotaError(err) {
    if (!err) return false;
    return (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014
    );
  }

  function sanitizeStroke(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.changes)) return null;
    const tool = VALID_TOOLS.has(raw.tool) ? raw.tool : 'brush';
    const changes = [];
    for (let i = 0; i < raw.changes.length; i += 1) {
      const ch = raw.changes[i];
      if (!ch || typeof ch !== 'object') return null;
      if (!Number.isInteger(ch.index) || ch.index < 0 || ch.index >= Constants.CELL_COUNT) {
        return null;
      }
      const before = ch.before === null ? null : History.normalizeColor(ch.before);
      const after = ch.after === null ? null : History.normalizeColor(ch.after);
      if (ch.before !== null && before === null) return null;
      if (ch.after !== null && after === null) return null;
      changes.push({ index: ch.index, before, after });
    }
    if (changes.length === 0) return null;
    return {
      id: Number.isInteger(raw.id) && raw.id > 0 ? raw.id : 1,
      tool,
      color: raw.color === null || raw.color === undefined ? null : History.normalizeColor(raw.color),
      changes
    };
  }

  function serializeState(state) {
    return JSON.stringify({
      version: Constants.SCHEMA_VERSION,
      cells: state.cells,
      undoStack: state.undoStack,
      redoStack: state.redoStack,
      nextStrokeId: state.nextStrokeId
    });
  }

  function validatePayload(raw) {
    if (!raw || typeof raw !== 'object' || raw.version !== Constants.SCHEMA_VERSION) {
      return { ok: false, error: 'Unsupported or missing schema version.' };
    }
    if (!Array.isArray(raw.cells) || raw.cells.length !== Constants.CELL_COUNT) {
      return { ok: false, error: 'Cells array must contain exactly 256 entries.' };
    }
    if (!Array.isArray(raw.undoStack) || !Array.isArray(raw.redoStack)) {
      return { ok: false, error: 'History stacks must be arrays.' };
    }

    const cells = new Array(Constants.CELL_COUNT);
    for (let i = 0; i < Constants.CELL_COUNT; i += 1) {
      const v = raw.cells[i];
      if (v === null) {
        cells[i] = null;
      } else {
        const norm = History.normalizeColor(v);
        if (norm === null) return { ok: false, error: 'Invalid pixel color in saved artwork.' };
        cells[i] = norm;
      }
    }

    const undoStack = [];
    let maxId = 0;
    for (let i = 0; i < raw.undoStack.length && i < Constants.MAX_HISTORY_STROKES; i += 1) {
      const s = sanitizeStroke(raw.undoStack[i]);
      if (!s) return { ok: false, error: 'Corrupt undo history entry.' };
      undoStack.push(s);
      if (s.id > maxId) maxId = s.id;
    }

    const redoStack = [];
    for (let i = 0; i < raw.redoStack.length && i < Constants.MAX_HISTORY_STROKES; i += 1) {
      const s = sanitizeStroke(raw.redoStack[i]);
      if (!s) return { ok: false, error: 'Corrupt redo history entry.' };
      redoStack.push(s);
      if (s.id > maxId) maxId = s.id;
    }

    const nextStrokeId = Math.max(
      Number.isInteger(raw.nextStrokeId) && raw.nextStrokeId > 0 ? raw.nextStrokeId : 1,
      maxId + 1
    );

    const state = History.createState();
    state.cells = cells;
    state.undoStack = undoStack;
    state.redoStack = redoStack;
    state.nextStrokeId = nextStrokeId;
    // Rebuild replay log cleanly up to the last clear stroke (if any)
    let startIdx = 0;
    for (let i = undoStack.length - 1; i >= 0; i -= 1) {
      if (undoStack[i].tool === 'clear') {
        startIdx = i + 1;
        break;
      }
    }
    const log = [];
    for (let i = startIdx; i < undoStack.length; i += 1) {
      const st = undoStack[i];
      for (let j = 0; j < st.changes.length; j += 1) {
        log.push({
          strokeId: st.id,
          index: st.changes[j].index,
          color: st.changes[j].after,
          tool: st.tool
        });
      }
    }
    state.replayLog = log;
    return { ok: true, state };
  }

  function saveState(state, storageObj) {
    const store = storageObj !== undefined ? storageObj : (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) {
      return { ok: false, error: 'localStorage is unavailable; changes stay in memory only.' };
    }
    try {
      store.setItem(Constants.STORAGE_KEY, serializeState(state));
      return { ok: true, error: null };
    } catch (err) {
      if (isQuotaError(err)) {
        return { ok: false, error: 'localStorage quota exceeded; artwork stays in memory only.' };
      }
      return { ok: false, error: 'localStorage blocked by browser policy; artwork stays in memory only.' };
    }
  }

  function loadState(storageObj) {
    const store = storageObj !== undefined ? storageObj : (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) {
      return { status: 'unavailable', state: null, error: 'localStorage is unavailable; running in memory.' };
    }
    let rawText;
    try {
      rawText = store.getItem(Constants.STORAGE_KEY);
    } catch (_err) {
      return { status: 'unavailable', state: null, error: 'localStorage blocked by browser policy; running in memory.' };
    }
    if (!rawText) {
      return { status: 'empty', state: null, error: null };
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_err) {
      return { status: 'corrupt', state: null, error: 'Saved artwork was corrupted; loaded a fresh studio canvas.' };
    }
    const res = validatePayload(parsed);
    if (!res.ok) {
      return { status: 'corrupt', state: null, error: 'Saved artwork could not be validated (' + res.error + ').' };
    }
    return { status: 'ok', state: res.state, error: null };
  }

  return Object.freeze({
    isQuotaError,
    serializeState,
    validatePayload,
    saveState,
    loadState
  });
});
