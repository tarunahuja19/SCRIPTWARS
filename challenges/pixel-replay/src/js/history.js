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
    root.PixelReplay.History = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Constants) {
  'use strict';

  const HEX_RE = /^#[0-9A-F]{6}$/;

  function normalizeColor(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value !== 'string') return null;
    const upper = value.trim().toUpperCase();
    return HEX_RE.test(upper) ? upper : null;
  }

  function createEmptyCells() {
    return new Array(Constants.CELL_COUNT).fill(null);
  }

  function createState() {
    return {
      cells: createEmptyCells(),
      undoStack: [],
      redoStack: [],
      replayLog: [], // Separate flat chronological action log read by Replay playback
      nextStrokeId: 1,
      activeStroke: null
    };
  }

  function appendStrokeToReplayLog(replayLog, stroke) {
    for (let i = 0; i < stroke.changes.length; i += 1) {
      const ch = stroke.changes[i];
      replayLog.push({
        strokeId: stroke.id,
        index: ch.index,
        color: ch.after,
        tool: stroke.tool
      });
    }
  }

  function rebuildReplayLog(state) {
    const log = [];
    for (let i = 0; i < state.undoStack.length; i += 1) {
      appendStrokeToReplayLog(log, state.undoStack[i]);
    }
    state.replayLog = log;
    return log;
  }

  /**
   * Starts a continuous paint/erase stroke. `seen` tracks each cell's original
   * `before` color only the FIRST time it is touched in this drag so revisiting
   * a cell never clobbers the pre-stroke value needed for accurate Undo.
   */
  function beginStroke(state, tool, color) {
    state.activeStroke = {
      tool: tool || 'brush',
      color: tool === 'eraser' ? null : normalizeColor(color),
      seen: new Map()
    };
    return state.activeStroke;
  }

  function applyStrokeCell(state, index) {
    const stroke = state.activeStroke;
    if (!stroke) return null;
    if (!Number.isInteger(index) || index < 0 || index >= Constants.CELL_COUNT) return null;

    const target = stroke.color;
    const current = state.cells[index];
    if (current === target) return null;

    let entry = stroke.seen.get(index);
    if (!entry) {
      entry = { index, before: current, after: target };
      stroke.seen.set(index, entry);
    } else {
      entry.after = target;
    }
    state.cells[index] = target;
    return entry;
  }

  function commitStroke(state) {
    const stroke = state.activeStroke;
    state.activeStroke = null;
    if (!stroke) return null;

    const changes = [];
    stroke.seen.forEach(function (entry) {
      if (entry.before !== entry.after) {
        changes.push({
          index: entry.index,
          before: entry.before,
          after: entry.after
        });
      }
    });
    if (changes.length === 0) return null;

    const record = {
      id: state.nextStrokeId++,
      tool: stroke.tool,
      color: stroke.color,
      changes
    };
    state.undoStack.push(record);
    if (state.undoStack.length > Constants.MAX_HISTORY_STROKES) {
      state.undoStack.shift();
      rebuildReplayLog(state);
    } else {
      appendStrokeToReplayLog(state.replayLog, record);
    }
    state.redoStack = []; // Clear redo branch on any new edit
    return record;
  }

  function recordAction(state, strokeRecord) {
    if (!strokeRecord || !Array.isArray(strokeRecord.changes) || strokeRecord.changes.length === 0) {
      return null;
    }
    const id = Number.isInteger(strokeRecord.id) && strokeRecord.id > 0
      ? strokeRecord.id
      : state.nextStrokeId++;
    state.nextStrokeId = Math.max(state.nextStrokeId, id + 1);
    const record = {
      id,
      tool: strokeRecord.tool || 'brush',
      color: strokeRecord.tool === 'eraser' ? null : normalizeColor(strokeRecord.color),
      changes: strokeRecord.changes.map(function (c) {
        return {
          index: c.index,
          before: normalizeColor(c.before),
          after: normalizeColor(c.after)
        };
      })
    };
    for (let i = 0; i < record.changes.length; i += 1) {
      state.cells[record.changes[i].index] = record.changes[i].after;
    }
    state.undoStack.push(record);
    if (state.undoStack.length > Constants.MAX_HISTORY_STROKES) {
      state.undoStack.shift();
      rebuildReplayLog(state);
    } else {
      appendStrokeToReplayLog(state.replayLog, record);
    }
    state.redoStack = [];
    return record;
  }

  function undo(state) {
    if (state.undoStack.length === 0) return null;
    const action = state.undoStack.pop();
    for (let i = action.changes.length - 1; i >= 0; i -= 1) {
      const ch = action.changes[i];
      state.cells[ch.index] = ch.before;
    }
    state.redoStack.push(action);
    rebuildReplayLog(state);
    return action;
  }

  function redo(state) {
    if (state.redoStack.length === 0) return null;
    const action = state.redoStack.pop();
    for (let i = 0; i < action.changes.length; i += 1) {
      const ch = action.changes[i];
      state.cells[ch.index] = ch.after;
    }
    state.undoStack.push(action);
    appendStrokeToReplayLog(state.replayLog, action);
    return action;
  }

  /**
   * Iterative 4-connected BFS flood fill (no recursion risk).
   */
  function computeFloodFillChanges(cells, startIndex, fillColor) {
    if (!Number.isInteger(startIndex) || startIndex < 0 || startIndex >= Constants.CELL_COUNT) {
      return [];
    }
    const nextColor = normalizeColor(fillColor);
    const targetColor = cells[startIndex];
    if (targetColor === nextColor) return [];

    const size = Constants.GRID_SIZE;
    const visited = new Uint8Array(Constants.CELL_COUNT);
    const queue = [startIndex];
    visited[startIndex] = 1;
    const changes = [];

    for (let head = 0; head < queue.length; head += 1) {
      const idx = queue[head];
      if (cells[idx] !== targetColor) continue;
      changes.push({ index: idx, before: targetColor, after: nextColor });

      const r = Math.floor(idx / size);
      const c = idx % size;
      if (r > 0) {
        const up = idx - size;
        if (!visited[up] && cells[up] === targetColor) { visited[up] = 1; queue.push(up); }
      }
      if (r < size - 1) {
        const dn = idx + size;
        if (!visited[dn] && cells[dn] === targetColor) { visited[dn] = 1; queue.push(dn); }
      }
      if (c > 0) {
        const lt = idx - 1;
        if (!visited[lt] && cells[lt] === targetColor) { visited[lt] = 1; queue.push(lt); }
      }
      if (c < size - 1) {
        const rt = idx + 1;
        if (!visited[rt] && cells[rt] === targetColor) { visited[rt] = 1; queue.push(rt); }
      }
    }
    return changes;
  }

  function applyClearBoard(state) {
    const changes = [];
    for (let i = 0; i < Constants.CELL_COUNT; i += 1) {
      if (state.cells[i] !== null) {
        changes.push({ index: i, before: state.cells[i], after: null });
        state.cells[i] = null;
      }
    }
    if (changes.length === 0) return null;
    const record = {
      id: state.nextStrokeId++,
      tool: 'clear',
      color: null,
      changes
    };
    state.undoStack.push(record);
    if (state.undoStack.length > Constants.MAX_HISTORY_STROKES) {
      state.undoStack.shift();
    }
    // Reset replayLog so Replay starts clean from the cleared board until new edits arrive.
    // Undo restores both the artwork AND the prior stroke timeline via rebuildReplayLog().
    state.replayLog = [];
    state.redoStack = [];
    return record;
  }

  function countFilledCells(cells) {
    let n = 0;
    for (let i = 0; i < cells.length; i += 1) {
      if (cells[i] !== null) n += 1;
    }
    return n;
  }

  function loadSampleArtwork(state) {
    const strokes = Constants.buildSampleStrokes();
    for (let i = 0; i < strokes.length; i += 1) {
      recordAction(state, strokes[i]);
    }
    return state;
  }

  return Object.freeze({
    normalizeColor,
    createEmptyCells,
    createState,
    rebuildReplayLog,
    beginStroke,
    applyStrokeCell,
    commitStroke,
    recordAction,
    undo,
    redo,
    computeFloodFillChanges,
    applyClearBoard,
    countFilledCells,
    loadSampleArtwork
  });
});
