(function () {
  'use strict';

  const Engine = window.CadenceLock.Engine;
  const Storage = window.CadenceLock.Storage;
  const Sound = window.CadenceLock.Sound;

  const btnTabEnroll = document.getElementById('tab-enroll');
  const btnTabVerify = document.getElementById('tab-verify');
  const panelEnroll = document.getElementById('panel-enroll');
  const panelVerify = document.getElementById('panel-verify');
  const profileBadge = document.getElementById('profile-badge');
  const alertBanner = document.getElementById('alert-banner');

  const enrollForm = document.getElementById('enroll-form');
  const enrollPhraseInput = document.getElementById('enroll-passphrase');
  const enrollGhost = document.getElementById('enroll-ghost');
  const enrollInput = document.getElementById('enroll-input');
  const enrollRepLabel = document.getElementById('enroll-rep-label');
  const enrollSteps = Array.from(document.querySelectorAll('.rep-step'));
  const enrollProgress = document.getElementById('enroll-progress-bar');
  const enrollFeedback = document.getElementById('enroll-feedback');
  const btnEnrollReset = document.getElementById('btn-enroll-reset');
  const btnResetProfile = document.getElementById('btn-reset-profile');
  const enrollHygiene = document.getElementById('enroll-hygiene');

  const verifyForm = document.getElementById('verify-form');
  const verifyTargetPhrase = document.getElementById('verify-target');
  const verifyGhost = document.getElementById('verify-ghost');
  const verifyInput = document.getElementById('verify-input');
  const verifyHygiene = document.getElementById('verify-hygiene');
  const toleranceSlider = document.getElementById('tolerance-slider');
  const toleranceReadout = document.getElementById('tolerance-val');
  const thresholdReadout = document.getElementById('threshold-val');
  const modeStrictBtn = document.getElementById('mode-strict');
  const modeNormBtn = document.getElementById('mode-normalized');
  const verdictOutput = document.getElementById('verdict-output');
  const verdictTag = document.getElementById('verdict-tag');
  const verdictScore = document.getElementById('verdict-score');
  const verdictDetail = document.getElementById('verdict-detail');
  const cadenceList = document.getElementById('cadence-bars');
  const historyList = document.getElementById('history-list');
  const btnClearHistory = document.getElementById('btn-clear-history');
  const btnSoundToggle = document.getElementById('btn-sound-toggle');
  const soundLabel = document.getElementById('sound-label');

  const enrollTracker = Engine.createKeystrokeTracker();
  const verifyTracker = Engine.createKeystrokeTracker();

  let profile = null;
  let enrollSamples = [];
  let activeMode = 'strict';
  let tolerancePct = Engine.DEFAULT_TOLERANCE;
  let attemptHistory = [];
  let lastAttempt = null; // { text, actualIntervals, textMatched }
  let bannerTimer = null;

  function showAlert(msg, persist) {
    alertBanner.hidden = false;
    alertBanner.textContent = msg;
    if (bannerTimer !== null) {
      window.clearTimeout(bannerTimer);
      bannerTimer = null;
    }
    if (!persist) {
      bannerTimer = window.setTimeout(function () {
        alertBanner.hidden = true;
        alertBanner.textContent = '';
        bannerTimer = null;
      }, 3200);
    }
  }

  function updateHygieneLine(el, tracker) {
    const s = tracker.getStats();
    el.textContent =
      'Chars synced: ' +
      s.length +
      '  |  Repeats ignored: ' +
      s.ignoredRepeats +
      '  |  Pastes blocked: ' +
      s.blockedPastes;
  }

  function setTab(tab) {
    const isEnroll = tab === 'enroll';
    btnTabEnroll.setAttribute('aria-selected', isEnroll ? 'true' : 'false');
    btnTabVerify.setAttribute('aria-selected', isEnroll ? 'false' : 'true');
    panelEnroll.hidden = !isEnroll;
    panelVerify.hidden = isEnroll;
    if (isEnroll) {
      enrollPhraseInput.focus();
    } else if (profile) {
      verifyInput.focus();
    }
  }

  function renderGhostPreview(container, target, typed) {
    if (!container) return;
    clearNode(container);
    const phrase = typeof target === 'string' ? target : '';
    const value = typeof typed === 'string' ? typed : '';
    for (let i = 0; i < phrase.length; i += 1) {
      const span = document.createElement('span');
      const ch = phrase[i];
      let cls = 'ghost-ch';
      if (ch === ' ') cls += ' is-space';
      if (i < value.length) {
        cls += value[i] === ch ? ' is-typed' : ' is-wrong';
      } else if (i === value.length) {
        cls += ' is-caret';
      }
      span.className = cls;
      span.textContent = ch === ' ' ? '\u00A0' : ch;
      container.appendChild(span);
    }
  }

  function updateProfileUi() {
    if (profile) {
      profileBadge.textContent = 'enrolled · ' + profile.passphrase.length + ' chars';
      profileBadge.classList.add('is-enrolled');
      btnTabVerify.disabled = false;
      btnResetProfile.hidden = false;
      verifyTargetPhrase.textContent = profile.passphrase;
      verifyInput.disabled = false;
      renderGhostPreview(verifyGhost, profile.passphrase, verifyInput.value);
      renderCadenceBars(profile.expected, lastAttempt && lastAttempt.textMatched ? lastAttempt.actualIntervals : null, null);
    } else {
      profileBadge.textContent = 'no profile';
      profileBadge.classList.remove('is-enrolled');
      btnTabVerify.disabled = true;
      btnResetProfile.hidden = true;
      verifyTargetPhrase.textContent = '—';
      verifyInput.disabled = true;
      renderGhostPreview(verifyGhost, '', '');
      renderCadenceBars([], null, null);
    }
  }

  function updateEnrollUi() {
    const count = enrollSamples.length;
    enrollRepLabel.textContent = 'Repetition ' + Math.min(count + 1, Engine.ENROLL_REPS) + ' of ' + Engine.ENROLL_REPS;
    enrollProgress.style.width = Math.round((count / Engine.ENROLL_REPS) * 100) + '%';
    for (let i = 0; i < enrollSteps.length; i += 1) {
      enrollSteps[i].classList.toggle('is-done', i < count);
      enrollSteps[i].classList.toggle('is-active', i === count);
    }
    enrollPhraseInput.disabled = count > 0;
    renderGhostPreview(enrollGhost, enrollPhraseInput.value, enrollInput.value);
    updateHygieneLine(enrollHygiene, enrollTracker);
  }

  function attachHygieneHandlers(inputEl, tracker, hygieneEl, onLiveUpdate) {
    inputEl.addEventListener('paste', function (event) {
      event.preventDefault();
      tracker.recordPasteBlocked();
      Sound.playBlocked();
      updateHygieneLine(hygieneEl, tracker);
      showAlert('Clipboard paste is blocked — type the passphrase manually to capture real rhythm.', false);
    });

    inputEl.addEventListener('drop', function (event) {
      event.preventDefault();
      tracker.recordPasteBlocked();
      Sound.playBlocked();
      updateHygieneLine(hygieneEl, tracker);
      showAlert('Drag-and-drop text is blocked — type the passphrase manually.', false);
    });

    inputEl.addEventListener('beforeinput', function (event) {
      if (event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop') {
        event.preventDefault();
        tracker.recordPasteBlocked();
        Sound.playBlocked();
        updateHygieneLine(hygieneEl, tracker);
        showAlert('Paste/drop input is blocked — manual typing required.', false);
      }
    });

    inputEl.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') return;
      // Capture high-resolution timing FIRST so audio never perturbs deltas
      const res = tracker.recordKeydown(event, inputEl.selectionStart, inputEl.selectionEnd, performance.now());
      if (res.action === 'recorded') {
        Sound.playKey(event.key);
      } else if (
        res.action === 'backspace' ||
        res.action === 'backspace-range' ||
        res.action === 'delete' ||
        res.action === 'delete-range'
      ) {
        Sound.playBackspace();
      }
      updateHygieneLine(hygieneEl, tracker);
    });

    inputEl.addEventListener('input', function () {
      const res = tracker.syncWithValue(inputEl.value);
      if (res.reset && inputEl.value.length > 0) {
        inputEl.value = '';
        showAlert('Autofill or out-of-sync edit cleared — type manually to keep timestamps exact.', false);
      }
      updateHygieneLine(hygieneEl, tracker);
      if (typeof onLiveUpdate === 'function') onLiveUpdate();
    });
  }

  function clearNode(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function renderCadenceBars(expected, actual, pairs) {
    clearNode(cadenceList);
    if (!profile || !expected || expected.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'cadence-empty';
      empty.textContent = 'Enroll a passphrase to inspect key-pair flight intervals.';
      cadenceList.appendChild(empty);
      return;
    }

    let maxMs = 100;
    for (let i = 0; i < expected.length; i += 1) {
      if (expected[i] > maxMs) maxMs = expected[i];
      if (actual && actual[i] && actual[i] > maxMs) maxMs = actual[i];
    }

    const phrase = profile.passphrase;
    for (let i = 0; i < expected.length; i += 1) {
      const li = document.createElement('li');
      li.className = 'cadence-row';

      const pairLabel = document.createElement('span');
      pairLabel.className = 'cadence-pair';
      const chA = phrase[i] === ' ' ? '␣' : phrase[i];
      const chB = phrase[i + 1] === ' ' ? '␣' : phrase[i + 1];
      pairLabel.textContent = chA + '→' + chB;

      const track = document.createElement('div');
      track.className = 'cadence-track';

      const expBar = document.createElement('div');
      expBar.className = 'bar-expected';
      expBar.style.width = Math.min(100, (expected[i] / maxMs) * 100).toFixed(1) + '%';
      track.appendChild(expBar);

      if (actual && typeof actual[i] === 'number') {
        const pairInfo = pairs && pairs[i];
        const actBar = document.createElement('div');
        actBar.className = 'bar-actual ' + (pairInfo && !pairInfo.withinTolerance ? 'is-miss' : 'is-hit');
        actBar.style.width = Math.min(100, (actual[i] / maxMs) * 100).toFixed(1) + '%';
        track.appendChild(actBar);
      }

      const readout = document.createElement('span');
      readout.className = 'cadence-ms';
      if (actual && typeof actual[i] === 'number') {
        const sc = pairs && pairs[i] ? pairs[i].score.toFixed(0) + '%' : '';
        readout.textContent = Math.round(expected[i]) + ' / ' + Math.round(actual[i]) + 'ms ' + sc;
      } else {
        readout.textContent = Math.round(expected[i]) + 'ms avg';
      }

      li.appendChild(pairLabel);
      li.appendChild(track);
      li.appendChild(readout);
      cadenceList.appendChild(li);
    }
  }

  function renderHistory() {
    clearNode(historyList);
    if (attemptHistory.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'history-empty';
      empty.textContent = 'No unlock attempts recorded yet.';
      historyList.appendChild(empty);
      btnClearHistory.disabled = true;
      return;
    }
    btnClearHistory.disabled = false;
    for (let i = 0; i < attemptHistory.length; i += 1) {
      const item = attemptHistory[i];
      const li = document.createElement('li');
      li.className = 'history-row ' + (item.granted ? 'is-pass' : 'is-fail');

      const tag = document.createElement('span');
      tag.className = 'hist-verdict';
      tag.textContent = item.granted ? 'UNLOCKED' : 'DENIED';

      const score = document.createElement('span');
      score.className = 'hist-score';
      score.textContent = item.textMatched ? item.score.toFixed(1) + '%' : 'TEXT ERR';

      const meta = document.createElement('span');
      meta.className = 'hist-meta';
      meta.textContent =
        (item.mode === 'normalized' ? 'NORM' : 'STRICT') +
        ' · min ' +
        item.threshold.toFixed(0) +
        '% · ' +
        item.at;

      li.appendChild(tag);
      li.appendChild(score);
      li.appendChild(meta);
      historyList.appendChild(li);
    }
  }

  function evaluateAttempt(recordToHistory) {
    if (!profile || !lastAttempt) return;

    const threshold = Number((100 - tolerancePct).toFixed(1));
    if (!lastAttempt.textMatched) {
      verdictOutput.className = 'verdict-card is-denied';
      verdictTag.textContent = 'DENIED — PASSPHRASE MISMATCH';
      verdictScore.textContent = '0.0%';
      verdictDetail.textContent = 'Typed text did not match the enrolled passphrase exactly.';
      renderCadenceBars(profile.expected, null, null);
      if (recordToHistory) {
        pushHistoryEntry({
          mode: activeMode,
          score: 0,
          threshold,
          textMatched: false,
          granted: false
        });
      }
      return;
    }

    const result = Engine.scoreIntervals(
      profile.expected,
      lastAttempt.actualIntervals,
      tolerancePct,
      activeMode
    );
    verdictOutput.className = 'verdict-card ' + (result.granted ? 'is-unlocked' : 'is-denied');
    verdictTag.textContent = result.granted ? 'UNLOCKED — RHYTHM MATCH' : 'DENIED — RHYTHM MISMATCH';
    verdictScore.textContent = result.score.toFixed(1) + '%';
    verdictDetail.textContent =
      (activeMode === 'normalized' ? 'Normalized rhythm' : 'Strict ms') +
      ' · required ≥ ' +
      result.threshold.toFixed(0) +
      '% (tolerance ±' +
      result.tolerance +
      '%)';
    renderCadenceBars(profile.expected, lastAttempt.actualIntervals, result.pairs);

    if (recordToHistory) {
      pushHistoryEntry({
        mode: activeMode,
        score: result.score,
        threshold: result.threshold,
        textMatched: true,
        granted: result.granted
      });
    }
  }

  function pushHistoryEntry(entry) {
    const now = new Date();
    const stamp = now.toTimeString().slice(0, 8);
    attemptHistory.unshift({
      at: stamp,
      mode: entry.mode,
      score: entry.score,
      threshold: entry.threshold,
      textMatched: entry.textMatched,
      granted: entry.granted
    });
    if (attemptHistory.length > Engine.MAX_HISTORY_ENTRIES) {
      attemptHistory.length = Engine.MAX_HISTORY_ENTRIES;
    }
    Storage.saveHistory(attemptHistory);
    renderHistory();
  }

  function onVerifyLiveUpdate() {
    if (!profile) return;
    renderGhostPreview(verifyGhost, profile.passphrase, verifyInput.value);
    const timestamps = verifyTracker.getTimestamps();
    if (timestamps.length >= 2) {
      const liveIntervals = Engine.getIntervals(timestamps);
      const preview = Engine.scoreIntervals(
        profile.expected.slice(0, Math.min(liveIntervals.length, profile.expected.length)),
        liveIntervals.slice(0, Math.min(liveIntervals.length, profile.expected.length)),
        tolerancePct,
        activeMode
      );
      renderCadenceBars(profile.expected, liveIntervals, preview.pairs);
    } else {
      renderCadenceBars(profile.expected, null, null);
    }
  }

  function onEnrollLiveUpdate() {
    renderGhostPreview(enrollGhost, enrollPhraseInput.value, enrollInput.value);
  }

  function handleEnrollSubmit(event) {
    event.preventDefault();
    const target = enrollPhraseInput.value;
    if (target.length < Engine.MIN_PASSPHRASE_LEN) {
      enrollFeedback.textContent = 'Use a passphrase with at least ' + Engine.MIN_PASSPHRASE_LEN + ' characters.';
      enrollPhraseInput.focus();
      return;
    }

    const typed = enrollInput.value;
    const timestamps = enrollTracker.getTimestamps();

    if (typed !== target) {
      enrollFeedback.textContent = 'Attempt did not match "' + target + '" — try again.';
      enrollInput.value = '';
      enrollTracker.reset();
      updateHygieneLine(enrollHygiene, enrollTracker);
      enrollInput.focus();
      return;
    }
    if (timestamps.length !== target.length) {
      enrollFeedback.textContent = 'Keystroke timestamps were out of sync — please retype manually.';
      enrollInput.value = '';
      enrollTracker.reset();
      updateHygieneLine(enrollHygiene, enrollTracker);
      enrollInput.focus();
      return;
    }

    const deltas = Engine.getIntervals(timestamps);
    enrollSamples.push(deltas);
    enrollInput.value = '';
    enrollTracker.reset();

    if (enrollSamples.length >= Engine.ENROLL_REPS) {
      profile = {
        version: 1,
        passphrase: target,
        expected: Engine.averageIntervals(enrollSamples),
        enrolledAt: new Date().toISOString()
      };
      const saved = Storage.saveProfile(profile);
      if (!saved.ok) {
        showAlert(saved.error, true);
      }
      enrollSamples = [];
      lastAttempt = null;
      enrollFeedback.textContent = 'Profile enrolled across 3 repetitions. Switch to Unlock to test your cadence.';
      Sound.playChime('unlock');
      updateEnrollUi();
      updateProfileUi();
      setTab('verify');
      return;
    }

    enrollFeedback.textContent =
      'Captured repetition ' + enrollSamples.length + ' of ' + Engine.ENROLL_REPS + '. Keep typing naturally.';
    Sound.playChime('rep');
    updateEnrollUi();
    enrollInput.focus();
  }

  function handleVerifySubmit(event) {
    event.preventDefault();
    if (!profile) return;

    const typed = verifyInput.value;
    const timestamps = verifyTracker.getTimestamps();
    const textMatched = typed === profile.passphrase && timestamps.length === profile.passphrase.length;
    const actualIntervals = textMatched ? Engine.getIntervals(timestamps) : [];

    lastAttempt = {
      text: typed,
      actualIntervals,
      textMatched
    };
    evaluateAttempt(true);
    if (!textMatched) {
      Sound.playChime('denied');
    } else {
      const check = Engine.scoreIntervals(profile.expected, actualIntervals, tolerancePct, activeMode);
      Sound.playChime(check.granted ? 'unlock' : 'denied');
    }

    verifyInput.value = '';
    verifyTracker.reset();
    renderGhostPreview(verifyGhost, profile.passphrase, '');
    updateHygieneLine(verifyHygiene, verifyTracker);
    verifyInput.focus();
  }

  function resetEnrollmentProgress() {
    enrollSamples = [];
    enrollInput.value = '';
    enrollTracker.reset();
    enrollFeedback.textContent = 'Enrollment progress reset. Enter your passphrase 3 consecutive times.';
    updateEnrollUi();
  }

  function resetProfileAll() {
    profile = null;
    lastAttempt = null;
    enrollSamples = [];
    enrollInput.value = '';
    verifyInput.value = '';
    enrollTracker.reset();
    verifyTracker.reset();
    Storage.clearProfile();
    enrollFeedback.textContent = '';
    verdictOutput.className = 'verdict-card is-idle';
    verdictTag.textContent = 'AWAITING ATTEMPT';
    verdictScore.textContent = '--%';
    verdictDetail.textContent = 'Type the enrolled passphrase and press Enter to verify.';
    updateEnrollUi();
    updateProfileUi();
    setTab('enroll');
  }

  function setMode(mode) {
    activeMode = mode === 'normalized' ? 'normalized' : 'strict';
    modeStrictBtn.setAttribute('aria-pressed', activeMode === 'strict' ? 'true' : 'false');
    modeNormBtn.setAttribute('aria-pressed', activeMode === 'normalized' ? 'true' : 'false');
    if (lastAttempt) evaluateAttempt(false);
  }

  function updateTolerance() {
    tolerancePct = Number(toleranceSlider.value) || Engine.DEFAULT_TOLERANCE;
    toleranceReadout.textContent = '±' + tolerancePct + '%';
    thresholdReadout.textContent = String(100 - tolerancePct) + '%';
    if (lastAttempt) evaluateAttempt(false);
  }

  function updateSoundUi() {
    const on = Sound.isEnabled();
    btnSoundToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
    soundLabel.textContent = on ? 'sound on' : 'sound off';
  }

  function init() {
    Sound.init();
    const loaded = Storage.loadProfile();
    if (loaded.status === 'ok' && loaded.profile) {
      profile = loaded.profile;
    } else if (loaded.status === 'corrupt') {
      Storage.clearProfile();
      showAlert(loaded.error, false);
    } else if (loaded.status === 'unavailable') {
      showAlert(loaded.error, true);
    }
    attemptHistory = Storage.loadHistory();

    attachHygieneHandlers(enrollInput, enrollTracker, enrollHygiene, onEnrollLiveUpdate);
    attachHygieneHandlers(verifyInput, verifyTracker, verifyHygiene, onVerifyLiveUpdate);
    enrollPhraseInput.addEventListener('input', onEnrollLiveUpdate);

    enrollForm.addEventListener('submit', handleEnrollSubmit);
    verifyForm.addEventListener('submit', handleVerifySubmit);
    btnEnrollReset.addEventListener('click', resetEnrollmentProgress);
    btnResetProfile.addEventListener('click', resetProfileAll);
    btnTabEnroll.addEventListener('click', function () { setTab('enroll'); });
    btnTabVerify.addEventListener('click', function () { if (profile) setTab('verify'); });
    toleranceSlider.addEventListener('input', updateTolerance);
    modeStrictBtn.addEventListener('click', function () { setMode('strict'); });
    modeNormBtn.addEventListener('click', function () { setMode('normalized'); });
    btnClearHistory.addEventListener('click', function () {
      attemptHistory = [];
      Storage.clearHistory();
      renderHistory();
    });
    btnSoundToggle.addEventListener('click', function () {
      Sound.toggle();
      updateSoundUi();
    });

    updateSoundUi();
    updateTolerance();
    updateEnrollUi();
    updateProfileUi();
    renderHistory();
    setTab(profile ? 'verify' : 'enroll');

    window.__CADENCELOCK_DEBUG__ = Object.freeze({
      getState: function () {
        return {
          hasProfile: Boolean(profile),
          expected: profile ? profile.expected.slice() : null,
          enrollReps: enrollSamples.length,
          mode: activeMode,
          tolerance: tolerancePct,
          soundEnabled: Sound.isEnabled(),
          verdictText: verdictTag.textContent,
          scoreText: verdictScore.textContent,
          historyCount: attemptHistory.length,
          enrollStats: enrollTracker.getStats(),
          verifyStats: verifyTracker.getStats()
        };
      }
    });
  }

  init();
})();
