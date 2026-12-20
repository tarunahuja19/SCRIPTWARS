(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CadenceLock = root.CadenceLock || {};
    root.CadenceLock.Sound = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SOUND_KEY = 'cadencelock.v1.sound';
  const PENTATONIC = [440, 493.88, 523.25, 587.33, 659.25, 783.99];

  let ctx = null;
  let enabled = true;

  function safeReadPref(storage) {
    try {
      const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!store) return true;
      const raw = store.getItem(SOUND_KEY);
      if (raw === 'off') return false;
      if (raw === 'on') return true;
      return true;
    } catch (_) {
      return true;
    }
  }

  function safeSavePref(value, storage) {
    try {
      const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!store) return;
      store.setItem(SOUND_KEY, value ? 'on' : 'off');
    } catch (_) {
      // Ignore storage quota or private-mode restrictions.
    }
  }

  function getContext() {
    if (!enabled) return null;
    try {
      const AudioCtor =
        typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
      if (!AudioCtor) return null;
      if (!ctx) ctx = new AudioCtor();
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(function () {});
      }
      return ctx;
    } catch (_) {
      return null;
    }
  }

  function playTone(freqStart, freqEnd, durationSec, gainPeak, type, delaySec) {
    const audio = getContext();
    if (!audio) return;
    try {
      const start = audio.currentTime + (delaySec || 0);
      const end = start + durationSec;

      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freqStart, start);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), end);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gainPeak, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(end + 0.01);
    } catch (_) {
      // Ignore environments that block audio synthesis.
    }
  }

  function playPop(baseFreq, peak) {
    playTone(baseFreq, baseFreq * 0.72, 0.055, peak, 'triangle', 0);
    playTone(baseFreq * 1.5, baseFreq * 1.05, 0.032, peak * 0.35, 'sine', 0);
  }

  function init(storage) {
    enabled = safeReadPref(storage);
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  function setEnabled(next, storage) {
    enabled = Boolean(next);
    safeSavePref(enabled, storage);
    if (enabled) playTone(523.25, 659.25, 0.07, 0.045, 'sine', 0);
    return enabled;
  }

  function toggle(storage) {
    return setEnabled(!enabled, storage);
  }

  function playKey(char) {
    if (!enabled) return;
    if (char === ' ') {
      playPop(275, 0.06);
      return;
    }
    const code = typeof char === 'string' && char.length > 0 ? char.charCodeAt(0) : 0;
    const base = PENTATONIC[code % PENTATONIC.length];
    playPop(base, 0.05);
  }

  function playBackspace() {
    if (!enabled) return;
    playTone(360, 210, 0.065, 0.05, 'sine', 0);
  }

  function playBlocked() {
    if (!enabled) return;
    playTone(190, 145, 0.07, 0.045, 'triangle', 0);
  }

  function playChime(kind) {
    if (!enabled) return;
    if (kind === 'rep') {
      playTone(523.25, 523.25, 0.1, 0.045, 'sine', 0);
      playTone(659.25, 659.25, 0.13, 0.045, 'sine', 0.07);
    } else if (kind === 'unlock') {
      playTone(523.25, 523.25, 0.11, 0.048, 'sine', 0);
      playTone(659.25, 659.25, 0.11, 0.048, 'sine', 0.065);
      playTone(783.99, 783.99, 0.18, 0.05, 'sine', 0.13);
    } else if (kind === 'denied') {
      playTone(280, 240, 0.09, 0.045, 'triangle', 0);
      playTone(220, 185, 0.13, 0.045, 'triangle', 0.095);
    }
  }

  return Object.freeze({
    SOUND_KEY,
    init,
    isEnabled,
    setEnabled,
    toggle,
    playKey,
    playBackspace,
    playBlocked,
    playChime
  });
});
