(function (root, factory) {
  'use strict';
  const Engine =
    typeof module === 'object' && module.exports
      ? require('./engine.js')
      : root.CadenceLock.Engine;
  const api = factory(Engine);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.CadenceLock = root.CadenceLock || {};
    root.CadenceLock.Storage = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine) {
  'use strict';

  const PROFILE_KEY = 'cadencelock.v1.profile';
  const HISTORY_KEY = 'cadencelock.v1.history';
  const SCHEMA_VERSION = 1;

  function isQuotaError(err) {
    if (!err) return false;
    return (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014
    );
  }

  function validateProfile(raw) {
    if (!raw || typeof raw !== 'object' || raw.version !== SCHEMA_VERSION) return null;
    if (typeof raw.passphrase !== 'string' || raw.passphrase.length < Engine.MIN_PASSPHRASE_LEN) return null;
    const expectedLen = raw.passphrase.length - 1;
    if (!Array.isArray(raw.expected) || raw.expected.length !== expectedLen) return null;
    const expected = [];
    for (let i = 0; i < expectedLen; i += 1) {
      const v = raw.expected[i];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null;
      expected.push(Number(v.toFixed(2)));
    }
    return {
      version: SCHEMA_VERSION,
      passphrase: raw.passphrase,
      expected,
      enrolledAt: typeof raw.enrolledAt === 'string' ? raw.enrolledAt : ''
    };
  }

  function validateHistory(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (let i = 0; i < raw.length && i < Engine.MAX_HISTORY_ENTRIES; i += 1) {
      const item = raw[i];
      if (!item || typeof item !== 'object') continue;
      if (typeof item.score !== 'number' || !Number.isFinite(item.score)) continue;
      if (typeof item.threshold !== 'number' || !Number.isFinite(item.threshold)) continue;
      out.push({
        at: typeof item.at === 'string' ? item.at : '',
        mode: item.mode === 'normalized' ? 'normalized' : 'strict',
        score: Number(item.score.toFixed(1)),
        threshold: Number(item.threshold.toFixed(1)),
        textMatched: Boolean(item.textMatched),
        granted: Boolean(item.granted)
      });
    }
    return out;
  }

  function resolveStore(storageObj) {
    return storageObj !== undefined ? storageObj : (typeof localStorage !== 'undefined' ? localStorage : null);
  }

  function saveProfile(profile, storageObj) {
    const store = resolveStore(storageObj);
    if (!store) return { ok: false, error: 'localStorage unavailable; profile kept in memory only.' };
    try {
      store.setItem(PROFILE_KEY, JSON.stringify(profile));
      return { ok: true, error: null };
    } catch (err) {
      return {
        ok: false,
        error: isQuotaError(err)
          ? 'localStorage quota exceeded; profile kept in memory only.'
          : 'localStorage blocked by browser policy; profile kept in memory only.'
      };
    }
  }

  function loadProfile(storageObj) {
    const store = resolveStore(storageObj);
    if (!store) return { status: 'unavailable', profile: null, error: 'localStorage unavailable; running in memory.' };
    let text;
    try {
      text = store.getItem(PROFILE_KEY);
    } catch (_err) {
      return { status: 'unavailable', profile: null, error: 'localStorage blocked by browser policy; running in memory.' };
    }
    if (!text) return { status: 'empty', profile: null, error: null };
    try {
      const profile = validateProfile(JSON.parse(text));
      if (!profile) return { status: 'corrupt', profile: null, error: 'Saved rhythm profile was invalid and cleared.' };
      return { status: 'ok', profile, error: null };
    } catch (_err) {
      return { status: 'corrupt', profile: null, error: 'Saved rhythm profile could not be parsed.' };
    }
  }

  function clearProfile(storageObj) {
    const store = resolveStore(storageObj);
    if (!store) return;
    try {
      store.removeItem(PROFILE_KEY);
    } catch (_err) {
      // Ignore removal error in restricted environments.
    }
  }

  function saveHistory(history, storageObj) {
    const store = resolveStore(storageObj);
    if (!store) return { ok: false };
    try {
      store.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, Engine.MAX_HISTORY_ENTRIES)));
      return { ok: true };
    } catch (_err) {
      return { ok: false };
    }
  }

  function loadHistory(storageObj) {
    const store = resolveStore(storageObj);
    if (!store) return [];
    try {
      const text = store.getItem(HISTORY_KEY);
      if (!text) return [];
      return validateHistory(JSON.parse(text));
    } catch (_err) {
      return [];
    }
  }

  function clearHistory(storageObj) {
    const store = resolveStore(storageObj);
    if (!store) return;
    try {
      store.removeItem(HISTORY_KEY);
    } catch (_err) {
      // Ignore.
    }
  }

  return Object.freeze({
    PROFILE_KEY,
    HISTORY_KEY,
    validateProfile,
    validateHistory,
    saveProfile,
    loadProfile,
    clearProfile,
    saveHistory,
    loadHistory,
    clearHistory
  });
});
