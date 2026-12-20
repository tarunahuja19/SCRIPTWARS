(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LogStore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LEVEL_DEBUG = 0;
  var LEVEL_INFO = 1;
  var LEVEL_WARN = 2;
  var LEVEL_ERROR = 3;

  var LEVEL_NAMES = ['DEBUG', 'INFO', 'WARN', 'ERROR'];
  var LEVEL_TAGS = ['DBG', 'INF', 'WRN', 'ERR'];
  var LEVEL_GLYPHS = ['·', '│', '▲', '■'];
  var LEVEL_BITS = [1, 2, 4, 8];
  var ALL_LEVELS_MASK = 15;

  var DEFAULT_CAPACITY = 200000;
  var COMPACT_THRESHOLD = 16384;
  var MAX_QUERY_LEN = 120;
  var MAX_LINE_SCAN = 2000;
  var REGEX_TIME_BUDGET_MS = 50;
  var MAX_QUANTIFIER_REPEAT = 256;
  var SPARK_BINS = 60;

  var LEVEL_LOOKUP = {
    DEBUG: LEVEL_DEBUG,
    DBG: LEVEL_DEBUG,
    INFO: LEVEL_INFO,
    INF: LEVEL_INFO,
    WARN: LEVEL_WARN,
    WARNING: LEVEL_WARN,
    WRN: LEVEL_WARN,
    ERROR: LEVEL_ERROR,
    ERR: LEVEL_ERROR
  };

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function normalizeLevel(level) {
    if (typeof level === 'number' && level >= 0 && level <= 3) {
      return level | 0;
    }
    if (typeof level === 'string') {
      var mapped = LEVEL_LOOKUP[level.toUpperCase()];
      if (mapped !== undefined) return mapped;
    }
    return LEVEL_INFO;
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function parseBraceQuantifier(pattern, start) {
    var i = start + 1;
    var num1 = '';
    while (i < pattern.length && pattern[i] >= '0' && pattern[i] <= '9') {
      num1 += pattern[i++];
    }
    if (num1.length === 0) return null;
    var min = parseInt(num1, 10);
    var max = min;
    var unbounded = false;
    if (pattern[i] === ',') {
      i++;
      var num2 = '';
      while (i < pattern.length && pattern[i] >= '0' && pattern[i] <= '9') {
        num2 += pattern[i++];
      }
      if (num2.length === 0) {
        unbounded = true;
        max = Infinity;
      } else {
        max = parseInt(num2, 10);
      }
    }
    if (pattern[i] !== '}') return null;
    return {
      endIndex: i,
      min: min,
      max: max,
      unbounded: unbounded,
      repeats: unbounded || max >= 2
    };
  }

  function readQuantifier(pattern, index) {
    var ch = pattern[index];
    if (ch === '+' || ch === '*') {
      var lazy = pattern[index + 1] === '?';
      return {
        endIndex: index + (lazy ? 1 : 0),
        min: ch === '*' ? 0 : 1,
        max: Infinity,
        unbounded: true,
        repeats: true,
        isWide: true,
        isOptional: false
      };
    }
    if (ch === '?') {
      var lazyQ = pattern[index + 1] === '?';
      return {
        endIndex: index + (lazyQ ? 1 : 0),
        min: 0,
        max: 1,
        unbounded: false,
        repeats: false,
        isWide: false,
        isOptional: true
      };
    }
    if (ch === '{') {
      var parsed = parseBraceQuantifier(pattern, index);
      if (parsed) {
        if (pattern[parsed.endIndex + 1] === '?') parsed.endIndex++;
        parsed.isWide = parsed.unbounded || (parsed.max > parsed.min && parsed.max >= 2);
        parsed.isOptional = !parsed.unbounded && parsed.min === 0 && parsed.max === 1;
        return parsed;
      }
    }
    return null;
  }

  var ATOM_ALPHA = 1;
  var ATOM_DIGIT = 2;
  var ATOM_UNDER = 4;
  var ATOM_SPACE = 8;
  var ATOM_PUNCT = 16;
  var ATOM_ALL = 31;

  function charMask(ch) {
    var code = ch.charCodeAt(0);
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) return ATOM_ALPHA;
    if (code >= 48 && code <= 57) return ATOM_DIGIT;
    if (code === 95) return ATOM_UNDER;
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v') return ATOM_SPACE;
    return ATOM_PUNCT;
  }

  function makeCharDesc(ch) {
    var lc = ch.toLowerCase();
    var set = Object.create(null);
    set[lc] = true;
    return { mask: charMask(lc), exactSet: set, exactCount: 1, negated: false };
  }

  function makeMaskDesc(mask) {
    return { mask: mask, exactSet: null, exactCount: 0, negated: false };
  }

  function cloneDesc(d) {
    if (!d) return null;
    if (!d.exactSet) return makeMaskDesc(d.mask);
    var copy = Object.create(null);
    var keys = Object.keys(d.exactSet);
    for (var i = 0; i < keys.length; i++) copy[keys[i]] = true;
    return { mask: d.mask, exactSet: copy, exactCount: d.exactCount, negated: d.negated };
  }

  function mergeDesc(a, b) {
    if (!a) return cloneDesc(b);
    if (!b) return cloneDesc(a);
    var mask = a.mask | b.mask;
    if (!a.negated && !b.negated && a.exactSet && b.exactSet) {
      var merged = Object.create(null);
      var count = 0;
      var ak = Object.keys(a.exactSet);
      for (var i = 0; i < ak.length; i++) {
        merged[ak[i]] = true;
        count++;
      }
      var bk = Object.keys(b.exactSet);
      for (var j = 0; j < bk.length; j++) {
        if (!merged[bk[j]]) {
          merged[bk[j]] = true;
          count++;
        }
      }
      if (count <= 16) {
        return { mask: mask, exactSet: merged, exactCount: count, negated: false };
      }
    }
    return makeMaskDesc(mask);
  }

  function descsMayOverlap(a, b) {
    if (!a || !b) return false;
    if ((a.mask & b.mask) === 0) return false;
    if (!a.negated && a.exactSet && !b.negated && b.exactSet) {
      var keys = Object.keys(a.exactSet);
      for (var i = 0; i < keys.length; i++) {
        if (b.exactSet[keys[i]]) return true;
      }
      return false;
    }
    if (!a.negated && a.exactSet && b.negated && b.exactSet) {
      var ak = Object.keys(a.exactSet);
      for (var j = 0; j < ak.length; j++) {
        if (!b.exactSet[ak[j]]) return true;
      }
      return false;
    }
    if (a.negated && a.exactSet && !b.negated && b.exactSet) {
      var bk = Object.keys(b.exactSet);
      for (var k = 0; k < bk.length; k++) {
        if (!a.exactSet[bk[k]]) return true;
      }
      return false;
    }
    return true;
  }

  function intersectDesc(a, b) {
    if (!a || !b) return null;
    var mask = a.mask & b.mask;
    if (mask === 0) return null;
    if (!a.negated && a.exactSet && !b.negated && b.exactSet) {
      var both = Object.create(null);
      var count = 0;
      var ak = Object.keys(a.exactSet);
      for (var i = 0; i < ak.length; i++) {
        if (b.exactSet[ak[i]]) {
          both[ak[i]] = true;
          count++;
        }
      }
      return count > 0 ? { mask: mask, exactSet: both, exactCount: count, negated: false } : null;
    }
    if (!a.negated && a.exactSet && b.negated && b.exactSet) {
      var subA = Object.create(null);
      var cA = 0;
      var keysA = Object.keys(a.exactSet);
      for (var j = 0; j < keysA.length; j++) {
        var ka = keysA[j];
        if (!b.exactSet[ka] && (charMask(ka) & mask) !== 0) {
          subA[ka] = true;
          cA++;
        }
      }
      return cA > 0 ? { mask: mask, exactSet: subA, exactCount: cA, negated: false } : null;
    }
    if (a.negated && a.exactSet && !b.negated && b.exactSet) {
      return intersectDesc(b, a);
    }
    if (a.negated && a.exactSet && b.negated && b.exactSet) {
      var excl = Object.create(null);
      var ec = 0;
      var eak = Object.keys(a.exactSet);
      for (var m = 0; m < eak.length; m++) {
        excl[eak[m]] = true;
        ec++;
      }
      var ebk = Object.keys(b.exactSet);
      for (var n = 0; n < ebk.length; n++) {
        if (!excl[ebk[n]]) {
          excl[ebk[n]] = true;
          ec++;
        }
      }
      return ec <= 16 ? { mask: mask, exactSet: excl, exactCount: ec, negated: true } : makeMaskDesc(mask);
    }
    if (!a.negated && a.exactSet) {
      var filtA = Object.create(null);
      var fcA = 0;
      var fak = Object.keys(a.exactSet);
      for (var p = 0; p < fak.length; p++) {
        if ((charMask(fak[p]) & mask) !== 0) {
          filtA[fak[p]] = true;
          fcA++;
        }
      }
      return fcA > 0 ? { mask: mask, exactSet: filtA, exactCount: fcA, negated: false } : null;
    }
    if (!b.negated && b.exactSet) {
      return intersectDesc(b, a);
    }
    if (a.negated && a.exactSet) {
      var ca = cloneDesc(a);
      ca.mask = mask;
      return ca;
    }
    if (b.negated && b.exactSet) {
      var cb = cloneDesc(b);
      cb.mask = mask;
      return cb;
    }
    return makeMaskDesc(mask);
  }

  var MAX_OPTIONAL_SAME = 6;
  var MAX_OPTIONAL_TOTAL = 12;

  function checkQuantifierBound(q) {
    if (!q) return null;
    if (q.min > MAX_QUANTIFIER_REPEAT || (q.max !== Infinity && q.max > MAX_QUANTIFIER_REPEAT)) {
      return 'Quantifier exceeds maximum repeat bound (' + MAX_QUANTIFIER_REPEAT + ').';
    }
    return null;
  }

  function addOptionalRun(branch, desc, countToAdd) {
    var add = countToAdd > 0 ? countToAdd : 1;
    if (!desc || desc.mask === 0) return null;
    var kept = [];
    var mergedDesc = cloneDesc(desc);
    var maxOverlap = 0;
    var newTotal = 0;
    for (var i = 0; i < branch.optionalRuns.length; i++) {
      var run = branch.optionalRuns[i];
      if (descsMayOverlap(run.desc, desc)) {
        if (run.count > maxOverlap) maxOverlap = run.count;
        mergedDesc = mergeDesc(mergedDesc, run.desc);
      } else {
        kept.push(run);
        newTotal += run.count;
      }
    }
    var nextCount = maxOverlap + add;
    if (nextCount >= MAX_OPTIONAL_SAME) {
      return 'Excessive chained optional quantifiers are rejected for ReDoS safety.';
    }
    newTotal += nextCount;
    if (newTotal >= MAX_OPTIONAL_TOTAL) {
      return 'Excessive chained optional quantifiers are rejected for ReDoS safety.';
    }
    if (kept.length < 16) {
      kept.push({ desc: mergedDesc, count: nextCount });
    }
    branch.optionalRuns = kept;
    branch.optionalTotal = newTotal;
    return null;
  }

  function filterOptionalRuns(branch, desc) {
    if (branch.optionalRuns.length === 0) return;
    var kept = [];
    var total = 0;
    for (var i = 0; i < branch.optionalRuns.length; i++) {
      var run = branch.optionalRuns[i];
      if (descsMayOverlap(run.desc, desc)) {
        kept.push(run);
        total += run.count;
      }
    }
    branch.optionalRuns = kept;
    branch.optionalTotal = total;
  }

  function clearOptionalRuns(branch) {
    branch.optionalRuns = [];
    branch.optionalTotal = 0;
  }

  function isHexDigit(ch) {
    return (ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'F');
  }

  function parseEscapeToken(pattern, slashIdx) {
    var next = pattern[slashIdx + 1];
    if (next === 'w') return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_ALPHA | ATOM_DIGIT | ATOM_UNDER), branchKey: '*', isAssertion: false, litChar: null };
    if (next === 'W') return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_SPACE | ATOM_PUNCT), branchKey: '*', isAssertion: false, litChar: null };
    if (next === 'd') return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_DIGIT), branchKey: '*', isAssertion: false, litChar: null };
    if (next === 'D') return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_ALPHA | ATOM_UNDER | ATOM_SPACE | ATOM_PUNCT), branchKey: '*', isAssertion: false, litChar: null };
    if (next === 's') return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_SPACE), branchKey: '*', isAssertion: false, litChar: null };
    if (next === 'S') return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_ALPHA | ATOM_DIGIT | ATOM_UNDER | ATOM_PUNCT), branchKey: '*', isAssertion: false, litChar: null };
    if (next === 'b' || next === 'B') return { endIndex: slashIdx + 1, desc: makeMaskDesc(0), branchKey: '*', isAssertion: true, litChar: null };
    if (next === 'x') {
      if (slashIdx + 3 < pattern.length && isHexDigit(pattern[slashIdx + 2]) && isHexDigit(pattern[slashIdx + 3])) {
        var hx = parseInt(pattern.slice(slashIdx + 2, slashIdx + 4), 16);
        if (hx <= 127) {
          var hCh = String.fromCharCode(hx);
          return { endIndex: slashIdx + 3, desc: makeCharDesc(hCh), branchKey: hCh.toLowerCase(), isAssertion: false, litChar: hCh };
        }
        return { endIndex: slashIdx + 3, desc: makeMaskDesc(ATOM_ALL), branchKey: '*', isAssertion: false, litChar: null };
      }
      return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_ALL), branchKey: '*', isAssertion: false, litChar: null };
    }
    if (next === 'u') {
      if (pattern[slashIdx + 2] === '{') {
        var closeBrace = pattern.indexOf('}', slashIdx + 3);
        if (closeBrace !== -1) {
          var hexSlice = pattern.slice(slashIdx + 3, closeBrace);
          var allHex = hexSlice.length > 0;
          for (var hi = 0; hi < hexSlice.length; hi++) {
            if (!isHexDigit(hexSlice[hi])) { allHex = false; break; }
          }
          if (allHex) {
            var cp = parseInt(hexSlice, 16);
            if (cp <= 127) {
              var cpCh = String.fromCharCode(cp);
              return { endIndex: closeBrace, desc: makeCharDesc(cpCh), branchKey: cpCh.toLowerCase(), isAssertion: false, litChar: cpCh };
            }
            return { endIndex: closeBrace, desc: makeMaskDesc(ATOM_ALL), branchKey: '*', isAssertion: false, litChar: null };
          }
        }
      } else if (
        slashIdx + 5 < pattern.length &&
        isHexDigit(pattern[slashIdx + 2]) &&
        isHexDigit(pattern[slashIdx + 3]) &&
        isHexDigit(pattern[slashIdx + 4]) &&
        isHexDigit(pattern[slashIdx + 5])
      ) {
        var ux = parseInt(pattern.slice(slashIdx + 2, slashIdx + 6), 16);
        if (ux <= 127) {
          var uCh = String.fromCharCode(ux);
          return { endIndex: slashIdx + 5, desc: makeCharDesc(uCh), branchKey: uCh.toLowerCase(), isAssertion: false, litChar: uCh };
        }
        return { endIndex: slashIdx + 5, desc: makeMaskDesc(ATOM_ALL), branchKey: '*', isAssertion: false, litChar: null };
      }
      return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_ALL), branchKey: '*', isAssertion: false, litChar: null };
    }
    if (next === 'c') {
      var ctrl = pattern[slashIdx + 2];
      if (ctrl && ((ctrl >= 'A' && ctrl <= 'Z') || (ctrl >= 'a' && ctrl <= 'z'))) {
        var cCh = String.fromCharCode(ctrl.toUpperCase().charCodeAt(0) - 64);
        return { endIndex: slashIdx + 2, desc: makeCharDesc(cCh), branchKey: cCh.toLowerCase(), isAssertion: false, litChar: cCh };
      }
      return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_ALL), branchKey: '*', isAssertion: false, litChar: null };
    }
    if (next === '0') {
      var octNext = pattern[slashIdx + 2];
      if (octNext >= '0' && octNext <= '7') {
        return { endIndex: slashIdx + 1, desc: makeMaskDesc(ATOM_ALL), branchKey: '*', isAssertion: false, litChar: null };
      }
      return { endIndex: slashIdx + 1, desc: makeCharDesc('\0'), branchKey: '\0', isAssertion: false, litChar: '\0' };
    }
    var ctrlMap = { n: '\n', r: '\r', t: '\t', f: '\f', v: '\v' };
    if (Object.prototype.hasOwnProperty.call(ctrlMap, next)) {
      var mappedCh = ctrlMap[next];
      return { endIndex: slashIdx + 1, desc: makeCharDesc(mappedCh), branchKey: mappedCh, isAssertion: false, litChar: mappedCh };
    }
    return { endIndex: slashIdx + 1, desc: makeCharDesc(next), branchKey: next.toLowerCase(), isAssertion: false, litChar: next };
  }

  function makeBranchState(entryGapStay) {
    return {
      firstKeys: Object.create(null),
      wildcard: false,
      open: true,
      leadWide: null,
      leadIsWildcard: false,
      trailWide: null,
      trailIsWildcard: false,
      gapLength: 0,
      gapStayDesc: null,
      inGapStay: cloneDesc(entryGapStay),
      wildcardCount: 0,
      lastWildGapLen: -1,
      optionalRuns: [],
      optionalTotal: 0,
      allAtomDesc: null,
      hasWildcardAtom: false
    };
  }

  function makeGroupFrame(isAssertion, entryGapStay) {
    var stayCopy = cloneDesc(entryGapStay);
    return {
      hasQuantifier: false,
      hasAlt: false,
      hasUnsafeAlt: false,
      isAssertion: !!isAssertion,
      entryGapStay: stayCopy,
      branches: [makeBranchState(stayCopy)]
    };
  }

  function recordBranchAtom(branch, atomKey, isNullable) {
    if (!branch.open) return;
    if (atomKey === '*') {
      branch.wildcard = true;
      if (!isNullable) branch.open = false;
      return;
    }
    branch.firstKeys[atomKey] = true;
    if (!isNullable) {
      branch.open = false;
    }
  }

  function branchAtomKeyFromEscape(escChar) {
    if (escChar === 'w' || escChar === 'W' || escChar === 'd' || escChar === 'D' ||
        escChar === 's' || escChar === 'S' || escChar === 'b' || escChar === 'B' ||
        escChar === 'x' || escChar === 'u' || escChar === '0' || escChar === 'c') {
      return '*';
    }
    return escChar.toLowerCase();
  }

  function isFullWildcardClass(content) {
    return content === '\\s\\S' || content === '\\S\\s' ||
      content === '\\d\\D' || content === '\\D\\d' ||
      content === '\\w\\W' || content === '\\W\\w';
  }

  function parseCharClassDescriptor(content) {
    if (!content) return makeMaskDesc(0);
    if (isFullWildcardClass(content)) return makeMaskDesc(ATOM_ALL);
    if (content === '^\\s') return makeMaskDesc(ATOM_ALL & ~ATOM_SPACE);
    if (content === '^\\d') return makeMaskDesc(ATOM_ALL & ~ATOM_DIGIT);
    if (content === '^\\w') return makeMaskDesc(ATOM_ALL & ~(ATOM_ALPHA | ATOM_DIGIT | ATOM_UNDER));
    if (content === '^\\S') return makeMaskDesc(ATOM_SPACE);
    if (content === '^\\D') return makeMaskDesc(ATOM_DIGIT);
    if (content === '^\\W') return makeMaskDesc(ATOM_ALPHA | ATOM_DIGIT | ATOM_UNDER);

    var negated = content[0] === '^';
    var idx = negated ? 1 : 0;
    var mask = 0;
    var onlyLiterals = true;
    var exactSet = Object.create(null);
    var exactCount = 0;

    while (idx < content.length) {
      var startChar = null;
      var startMask = 0;
      if (content[idx] === '\\' && idx + 1 < content.length) {
        var esc = parseEscapeToken(content, idx);
        idx = esc.endIndex + 1;
        if (esc.litChar !== null) {
          startChar = esc.litChar;
          startMask = charMask(esc.litChar);
        } else {
          onlyLiterals = false;
          startMask = esc.desc.mask;
        }
      } else {
        startChar = content[idx++];
        startMask = charMask(startChar);
      }

      if (startChar !== null && content[idx] === '-' && idx + 1 < content.length) {
        idx++;
        var endChar = null;
        if (content[idx] === '\\' && idx + 1 < content.length) {
          var endEsc = parseEscapeToken(content, idx);
          idx = endEsc.endIndex + 1;
          endChar = endEsc.litChar;
          if (endChar === null) mask |= endEsc.desc.mask;
        } else {
          endChar = content[idx++];
        }
        onlyLiterals = false;
        if (endChar !== null) {
          var c1 = startChar.charCodeAt(0);
          var c2 = endChar.charCodeAt(0);
          if (c1 <= c2 && c2 - c1 <= 128) {
            for (var c = c1; c <= c2; c++) {
              mask |= charMask(String.fromCharCode(c));
            }
          } else {
            mask = ATOM_ALL;
          }
        } else {
          mask |= startMask | ATOM_PUNCT;
        }
        continue;
      }

      mask |= startMask;
      if (startChar !== null && onlyLiterals && exactCount < 16) {
        var lc = startChar.toLowerCase();
        if (!exactSet[lc]) {
          exactSet[lc] = true;
          exactCount++;
        }
      } else if (startChar === null) {
        onlyLiterals = false;
      }
    }

    if (negated) {
      if (onlyLiterals && exactCount > 0 && exactCount <= 16) {
        return { mask: ATOM_ALL, exactSet: exactSet, exactCount: exactCount, negated: true };
      }
      return makeMaskDesc(ATOM_ALL);
    }
    if (onlyLiterals && exactCount > 0) {
      return { mask: mask, exactSet: exactSet, exactCount: exactCount, negated: false };
    }
    return makeMaskDesc(mask || ATOM_ALL);
  }

  function skipGroupModifier(pattern, openIdx) {
    if (pattern[openIdx + 1] !== '?') {
      return { index: openIdx, isAssertion: false };
    }
    var p2 = pattern[openIdx + 2];
    if (p2 === ':') {
      return { index: openIdx + 2, isAssertion: false };
    }
    if (p2 === '=' || p2 === '!') {
      return { index: openIdx + 2, isAssertion: true };
    }
    if (p2 === '<') {
      var p3 = pattern[openIdx + 3];
      if (p3 === '=' || p3 === '!') {
        return { index: openIdx + 3, isAssertion: true };
      }
      var closeAngle = pattern.indexOf('>', openIdx + 3);
      if (closeAngle !== -1) {
        return { index: closeAngle, isAssertion: false };
      }
    }
    return { index: openIdx, isAssertion: false };
  }

  function checkWideCollision(branch, nextLeadDesc, nextLeadIsWildcard) {
    if (!branch.trailWide || !nextLeadDesc) return null;
    if (branch.gapLength === 0) {
      if (descsMayOverlap(branch.trailWide, nextLeadDesc)) {
        return 'Adjacent overlapping quantifiers are rejected for ReDoS safety.';
      }
      return null;
    }
    if (branch.trailIsWildcard && nextLeadIsWildcard) {
      // Allow two .* separated by a multi-char non-uniform literal (e.g. err.*pool.*timeout);
      // reject uniform-char gaps (e.g. .*aa.*z$), 1-char gaps (.*a.*z$), and 3+ wildcards.
      if (branch.gapLength >= 2 && !branch.gapStayDesc) {
        return null;
      }
      return 'Repeated overlapping quantifiers are rejected for ReDoS safety.';
    }
    if (branch.gapStayDesc && descsMayOverlap(branch.gapStayDesc, nextLeadDesc)) {
      return 'Repeated overlapping quantifiers are rejected for ReDoS safety.';
    }
    return null;
  }

  function applyAtomToBranch(branch, top, desc, branchKey, q, isWildcard, isAssertion) {
    if (isAssertion) {
      recordBranchAtom(branch, '*', true);
      return null;
    }

    var isNullable = q ? q.min === 0 : false;
    var isWide = q ? q.isWide : false;
    var isOptional = q ? q.isOptional : false;

    if (q && q.repeats) {
      top.hasQuantifier = true;
    }

    if (desc && desc.mask !== 0) {
      branch.allAtomDesc = mergeDesc(branch.allAtomDesc, desc);
      if (isWildcard) branch.hasWildcardAtom = true;
    }

    if (isWide) {
      var err = checkWideCollision(branch, desc, isWildcard);
      if (err) return err;
      if (isWildcard) {
        if (branch.lastWildGapLen >= 0 && branch.lastWildGapLen < 2) {
          return 'Repeated overlapping quantifiers are rejected for ReDoS safety.';
        }
        branch.wildcardCount++;
        if (branch.wildcardCount >= 3) {
          return 'Sequential unbounded wildcards are rejected for ReDoS safety.';
        }
        branch.lastWildGapLen = 0;
      }
      if (branch.open) {
        branch.leadWide = mergeDesc(branch.leadWide, desc);
        if (isWildcard) branch.leadIsWildcard = true;
      }
      if (isNullable && branch.trailWide) {
        branch.trailWide = mergeDesc(branch.trailWide, desc);
        branch.trailIsWildcard = branch.trailIsWildcard || isWildcard;
        branch.gapStayDesc = cloneDesc(branch.trailWide);
      } else {
        branch.trailWide = cloneDesc(desc);
        branch.trailIsWildcard = isWildcard;
        branch.gapLength = 0;
        branch.gapStayDesc = cloneDesc(desc);
      }
      branch.inGapStay = null;
      clearOptionalRuns(branch);
      recordBranchAtom(branch, branchKey, isNullable);
      return null;
    }

    if (isOptional) {
      var optErr = addOptionalRun(branch, desc, 1);
      if (optErr) return optErr;
      recordBranchAtom(branch, branchKey, true);
      return null;
    }

    if (isNullable) {
      recordBranchAtom(branch, branchKey, true);
      return null;
    }

    // Non-nullable fixed atom (literal, fixed-width quantifier like {4}, or single class).
    filterOptionalRuns(branch, desc);
    if (branch.trailWide) {
      var nextStay = intersectDesc(branch.gapStayDesc, desc);
      if (nextStay) {
        branch.gapLength++;
        branch.gapStayDesc = nextStay;
      } else {
        branch.trailWide = null;
        branch.trailIsWildcard = false;
        branch.gapLength = 0;
        branch.gapStayDesc = null;
      }
    }
    if (branch.inGapStay) {
      branch.inGapStay = intersectDesc(branch.inGapStay, desc);
    }
    if (branch.lastWildGapLen >= 0) {
      branch.lastWildGapLen++;
    }
    recordBranchAtom(branch, branchKey, false);
    return null;
  }

  function applyGroupToParent(parentBranch, group, qGrp) {
    if (group.isAssertion) {
      recordBranchAtom(parentBranch, '*', true);
      return null;
    }
    if (qGrp && qGrp.max === 0) {
      recordBranchAtom(parentBranch, '*', true);
      return null;
    }

    var grpNullable = hasNullableBranch(group.branches);
    var grpAtomNullable = qGrp ? (qGrp.min === 0 || grpNullable) : grpNullable;
    var grpIsWide = qGrp ? qGrp.isWide : false;
    var grpIsOptional = qGrp ? qGrp.isOptional : false;
    var grpLeadWide = null;
    var grpLeadIsWild = false;
    var grpTrailWide = null;
    var grpTrailIsWild = false;
    var grpAllDesc = null;
    var grpHasWild = false;
    var unionGapStay = null;
    var maxWildCount = 0;
    var bestOptBranch = null;

    for (var bi = 0; bi < group.branches.length; bi++) {
      var br = group.branches[bi];
      if (br.allAtomDesc) grpAllDesc = mergeDesc(grpAllDesc, br.allAtomDesc);
      if (br.hasWildcardAtom) grpHasWild = true;
      if (br.leadWide) {
        grpLeadWide = mergeDesc(grpLeadWide, br.leadWide);
        if (br.leadIsWildcard) grpLeadIsWild = true;
      }
      if (br.trailWide) {
        grpTrailWide = mergeDesc(grpTrailWide, br.trailWide);
        if (br.trailIsWildcard) grpTrailIsWild = true;
      }
      if (br.inGapStay) {
        unionGapStay = mergeDesc(unionGapStay, br.inGapStay);
      }
      if (br.wildcardCount > maxWildCount) maxWildCount = br.wildcardCount;
      if (br.optionalTotal > 0 && (!bestOptBranch || br.optionalTotal > bestOptBranch.optionalTotal)) {
        bestOptBranch = br;
      }
    }

    if (grpIsWide && grpAllDesc) {
      grpLeadWide = mergeDesc(grpLeadWide, grpAllDesc);
      grpTrailWide = mergeDesc(grpTrailWide, grpAllDesc);
      if (grpHasWild) {
        grpLeadIsWild = true;
        grpTrailIsWild = true;
      }
    }

    if (grpAllDesc && grpAllDesc.mask !== 0) {
      parentBranch.allAtomDesc = mergeDesc(parentBranch.allAtomDesc, grpAllDesc);
      if (grpHasWild) parentBranch.hasWildcardAtom = true;
    }

    if (parentBranch.trailWide && grpLeadWide) {
      var colErr = checkWideCollision(parentBranch, grpLeadWide, grpLeadIsWild);
      if (colErr) return colErr;
    }

    if (parentBranch.wildcardCount + maxWildCount >= 3) {
      return 'Sequential unbounded wildcards are rejected for ReDoS safety.';
    }
    if (parentBranch.lastWildGapLen >= 0 && (maxWildCount > 0 || (grpIsWide && grpHasWild)) && parentBranch.lastWildGapLen < 2) {
      return 'Repeated overlapping quantifiers are rejected for ReDoS safety.';
    }
    parentBranch.wildcardCount += maxWildCount;

    if (grpIsWide && grpHasWild) {
      parentBranch.wildcardCount++;
      if (parentBranch.wildcardCount >= 3) {
        return 'Sequential unbounded wildcards are rejected for ReDoS safety.';
      }
    }
    if (maxWildCount > 0 || (grpIsWide && grpHasWild)) {
      parentBranch.lastWildGapLen = 0;
    } else if (!grpAtomNullable && parentBranch.lastWildGapLen >= 0) {
      parentBranch.lastWildGapLen++;
    }

    if (grpIsOptional && grpAllDesc) {
      var grpOptErr = addOptionalRun(parentBranch, grpAllDesc, 1);
      if (grpOptErr) return grpOptErr;
    } else if (bestOptBranch) {
      for (var oi = 0; oi < bestOptBranch.optionalRuns.length; oi++) {
        var oRun = bestOptBranch.optionalRuns[oi];
        var mergeOptErr = addOptionalRun(parentBranch, oRun.desc, oRun.count);
        if (mergeOptErr) return mergeOptErr;
      }
    } else if (!grpAtomNullable && grpAllDesc) {
      filterOptionalRuns(parentBranch, grpAllDesc);
    }

    if (grpLeadWide && parentBranch.open) {
      parentBranch.leadWide = mergeDesc(parentBranch.leadWide, grpLeadWide);
      if (grpLeadIsWild) parentBranch.leadIsWildcard = true;
    }

    if (grpTrailWide) {
      if (unionGapStay && !grpAtomNullable) {
        grpTrailWide = mergeDesc(grpTrailWide, unionGapStay);
      }
      if (grpAtomNullable && parentBranch.trailWide) {
        parentBranch.trailWide = mergeDesc(parentBranch.trailWide, grpTrailWide);
        parentBranch.trailIsWildcard = parentBranch.trailIsWildcard || grpTrailIsWild;
        parentBranch.gapStayDesc = cloneDesc(parentBranch.trailWide);
      } else {
        parentBranch.trailWide = cloneDesc(grpTrailWide);
        parentBranch.trailIsWildcard = grpTrailIsWild;
        parentBranch.gapLength = 0;
        parentBranch.gapStayDesc = cloneDesc(grpTrailWide);
      }
      parentBranch.inGapStay = null;
      clearOptionalRuns(parentBranch);
    } else if (!grpAtomNullable) {
      if (parentBranch.trailWide) {
        if (unionGapStay) {
          parentBranch.gapLength++;
          parentBranch.gapStayDesc = unionGapStay;
        } else {
          parentBranch.trailWide = null;
          parentBranch.trailIsWildcard = false;
          parentBranch.gapLength = 0;
          parentBranch.gapStayDesc = null;
        }
      }
      if (parentBranch.inGapStay) {
        parentBranch.inGapStay = unionGapStay;
      }
    }

    recordBranchAtom(parentBranch, '*', grpAtomNullable);
    return null;
  }

  function branchesMayOverlap(branches) {
    if (branches.length < 2) return false;
    var seen = Object.create(null);
    for (var i = 0; i < branches.length; i++) {
      var b = branches[i];
      if (b.wildcard || b.open) {
        return true;
      }
      var keys = Object.keys(b.firstKeys);
      if (keys.length === 0) return true;
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (seen[key]) {
          return true;
        }
        seen[key] = true;
      }
    }
    return false;
  }

  function hasNullableBranch(branches) {
    for (var i = 0; i < branches.length; i++) {
      if (branches[i].open) return true;
    }
    return false;
  }

  function hasUnsafeRegexPattern(pattern) {
    var stack = [makeGroupFrame(false, null)];
    var inClass = false;
    var classStart = -1;

    for (var i = 0; i < pattern.length; i++) {
      var ch = pattern[i];
      var top = stack[stack.length - 1];
      var curBranch = top.branches[top.branches.length - 1];

      if (ch === '\\') {
        if (i + 1 >= pattern.length) break;
        var next = pattern[i + 1];
        if (!inClass && ((next >= '1' && next <= '9') || (next === 'k' && pattern[i + 2] === '<'))) {
          return 'Backreferences are disabled for ReDoS safety.';
        }
        if (inClass) {
          i++;
          continue;
        }
        var escTok = parseEscapeToken(pattern, i);
        i = escTok.endIndex;
        var qEsc = readQuantifier(pattern, i + 1);
        if (qEsc) {
          var qEscErr = checkQuantifierBound(qEsc);
          if (qEscErr) return qEscErr;
          i = qEsc.endIndex;
        }
        var escErr = applyAtomToBranch(
          curBranch,
          top,
          escTok.desc,
          escTok.branchKey || branchAtomKeyFromEscape(next),
          qEsc,
          false,
          escTok.isAssertion
        );
        if (escErr) return escErr;
        continue;
      }

      if (inClass) {
        if (ch === ']') {
          inClass = false;
          var classContent = pattern.slice(classStart + 1, i);
          var isWildClass = isFullWildcardClass(classContent);
          var clsDesc = parseCharClassDescriptor(classContent);
          var qCls = readQuantifier(pattern, i + 1);
          if (qCls) {
            var qClsErr = checkQuantifierBound(qCls);
            if (qClsErr) return qClsErr;
            i = qCls.endIndex;
          }
          var clsErr = applyAtomToBranch(curBranch, top, clsDesc, '*', qCls, isWildClass, false);
          if (clsErr) return clsErr;
        }
        continue;
      }

      if (ch === '[') {
        inClass = true;
        classStart = i;
        continue;
      }

      if (ch === '(') {
        var mod = skipGroupModifier(pattern, i);
        var entryStay = curBranch.trailWide ? curBranch.gapStayDesc : curBranch.inGapStay;
        stack.push(makeGroupFrame(mod.isAssertion, entryStay));
        i = mod.index;
        continue;
      }

      if (ch === ')') {
        if (stack.length === 1) continue;
        var group = stack.pop();
        var parent = stack[stack.length - 1];
        var parentBranch = parent.branches[parent.branches.length - 1];
        var groupHasOverlap = group.hasUnsafeAlt || (group.hasAlt && branchesMayOverlap(group.branches));
        var groupNullable = hasNullableBranch(group.branches);
        var qGrp = readQuantifier(pattern, i + 1);
        if (qGrp) {
          var qGrpErr = checkQuantifierBound(qGrp);
          if (qGrpErr) return qGrpErr;
          if (qGrp.repeats) {
            parent.hasQuantifier = true;
            if (group.isAssertion) {
              return 'Quantified lookaround assertion is rejected for ReDoS safety.';
            }
            if (group.hasQuantifier) {
              return 'Nested quantifiers are rejected for ReDoS safety.';
            }
            if (groupHasOverlap) {
              return 'Quantified overlapping alternation is rejected for ReDoS safety.';
            }
            if (groupNullable) {
              return 'Quantified nullable group is rejected for ReDoS safety.';
            }
          } else if (group.hasQuantifier && !group.isAssertion) {
            parent.hasQuantifier = true;
          }
          if (!qGrp.repeats && groupHasOverlap && !group.isAssertion) {
            parent.hasUnsafeAlt = true;
          }
          i = qGrp.endIndex;
        } else {
          if (group.hasQuantifier && !group.isAssertion) {
            parent.hasQuantifier = true;
          }
          if (groupHasOverlap && !group.isAssertion) {
            parent.hasUnsafeAlt = true;
          }
        }
        var grpErr = applyGroupToParent(parentBranch, group, qGrp);
        if (grpErr) return grpErr;
        continue;
      }

      if (ch === '|') {
        top.hasAlt = true;
        top.branches.push(makeBranchState(top.entryGapStay));
        continue;
      }

      var isAnchor = ch === '^' || ch === '$';
      var isDot = ch === '.';
      var atomDesc = isDot ? makeMaskDesc(ATOM_ALL) : (isAnchor ? makeMaskDesc(0) : makeCharDesc(ch));
      var q = readQuantifier(pattern, i + 1);
      if (q) {
        var qErr = checkQuantifierBound(q);
        if (qErr) return qErr;
        i = q.endIndex;
      }
      var brKey = (isDot || isAnchor) ? '*' : ch.toLowerCase();
      var atomErr = applyAtomToBranch(curBranch, top, atomDesc, brKey, q, isDot, isAnchor);
      if (atomErr) return atomErr;
    }

    return null;
  }

  function compileSearch(query, isRegex, options) {
    var opts = options || {};
    var budgetMs = typeof opts.timeBudgetMs === 'number' && opts.timeBudgetMs > 0
      ? opts.timeBudgetMs
      : REGEX_TIME_BUDGET_MS;
    var clockFn = typeof opts.now === 'function' ? opts.now : nowMs;
    var raw = typeof query === 'string' ? query : '';
    if (raw.length === 0) {
      return {
        active: false,
        query: '',
        isRegex: !!isRegex,
        error: null,
        testLine: function () { return false; },
        findRanges: function () { return []; }
      };
    }

    if (raw.length > MAX_QUERY_LEN) {
      return {
        active: false,
        query: raw,
        isRegex: !!isRegex,
        error: 'Search query exceeds ' + MAX_QUERY_LEN + ' characters.',
        testLine: function () { return false; },
        findRanges: function () { return []; }
      };
    }

    if (!isRegex) {
      var needle = raw.toLowerCase();
      var fallbackRe = new RegExp(escapeRegExp(raw), 'gi');
      return {
        active: true,
        query: raw,
        isRegex: false,
        error: null,
        testLine: function (text) {
          var slice = text.length > MAX_LINE_SCAN ? text.slice(0, MAX_LINE_SCAN) : text;
          var lower = slice.toLowerCase();
          if (lower.length === slice.length) {
            return lower.indexOf(needle) !== -1;
          }
          fallbackRe.lastIndex = 0;
          return fallbackRe.test(slice);
        },
        findRanges: function (text) {
          var slice = text.length > MAX_LINE_SCAN ? text.slice(0, MAX_LINE_SCAN) : text;
          var lower = slice.toLowerCase();
          var ranges = [];
          if (lower.length === slice.length) {
            var pos = 0;
            var nLen = needle.length;
            while (pos <= lower.length - nLen && ranges.length < 64) {
              var idx = lower.indexOf(needle, pos);
              if (idx === -1) break;
              ranges.push([idx, idx + nLen]);
              pos = idx + nLen;
            }
            return ranges;
          }
          fallbackRe.lastIndex = 0;
          var m;
          while ((m = fallbackRe.exec(slice)) !== null && ranges.length < 64) {
            if (m[0].length === 0) {
              fallbackRe.lastIndex++;
              continue;
            }
            ranges.push([m.index, m.index + m[0].length]);
          }
          return ranges;
        }
      };
    }

    var unsafeReason = hasUnsafeRegexPattern(raw);
    if (unsafeReason) {
      return {
        active: false,
        query: raw,
        isRegex: true,
        error: unsafeReason,
        testLine: function () { return false; },
        findRanges: function () { return []; }
      };
    }

    var testRe;
    var globalRe;
    try {
      testRe = new RegExp(raw, 'i');
      globalRe = new RegExp(raw, 'gi');
    } catch (err) {
      return {
        active: false,
        query: raw,
        isRegex: true,
        error: 'Invalid regex: ' + (err && err.message ? err.message : 'syntax error'),
        testLine: function () { return false; },
        findRanges: function () { return []; }
      };
    }

    return {
      active: true,
      query: raw,
      isRegex: true,
      error: null,
      testLine: function (text) {
        var slice = text.length > MAX_LINE_SCAN ? text.slice(0, MAX_LINE_SCAN) : text;
        testRe.lastIndex = 0;
        var m = testRe.exec(slice);
        if (!m) return false;
        if (m[0].length > 0) return true;
        globalRe.lastIndex = m.index + 1;
        var started = clockFn();
        while (globalRe.lastIndex <= slice.length && (m = globalRe.exec(slice)) !== null) {
          if (clockFn() - started > budgetMs) break;
          if (m[0].length > 0) return true;
          globalRe.lastIndex = m.index + 1;
        }
        return false;
      },
      findRanges: function (text) {
        var slice = text.length > MAX_LINE_SCAN ? text.slice(0, MAX_LINE_SCAN) : text;
        globalRe.lastIndex = 0;
        var ranges = [];
        var m;
        var started = clockFn();
        while ((m = globalRe.exec(slice)) !== null && ranges.length < 64) {
          if (clockFn() - started > budgetMs) break;
          if (m[0].length === 0) {
            globalRe.lastIndex = m.index + 1;
            if (globalRe.lastIndex > slice.length) break;
            continue;
          }
          ranges.push([m.index, m.index + m[0].length]);
        }
        return ranges;
      }
    };
  }

  function binarySearchUint32(arr, head, len, target) {
    var lo = 0;
    var hi = len - 1;
    while (lo <= hi) {
      var mid = (lo + hi) >>> 1;
      var val = arr[head + mid];
      if (val === target) return mid;
      if (val < target) lo = mid + 1;
      else hi = mid - 1;
    }
    return -1;
  }

  function LogStore(options) {
    var opts = options || {};
    this.capacity = typeof opts.capacity === 'number' && opts.capacity > 0
      ? opts.capacity | 0
      : DEFAULT_CAPACITY;
    this.compactThreshold = typeof opts.compactThreshold === 'number' && opts.compactThreshold > 0
      ? opts.compactThreshold | 0
      : COMPACT_THRESHOLD;
    this.regexTimeBudgetMs = typeof opts.regexTimeBudgetMs === 'number' && opts.regexTimeBudgetMs > 0
      ? opts.regexTimeBudgetMs
      : REGEX_TIME_BUDGET_MS;
    this._nowFn = typeof opts.now === 'function' ? opts.now : nowMs;
    this._wallClockFn = typeof opts.wallClock === 'function' ? opts.wallClock : Date.now;

    // Ring buffers indexed by slot = internalId % capacity.
    this.levels = new Uint8Array(this.capacity);
    this.ts = new Float64Array(this.capacity);
    this.seqs = new Uint32Array(this.capacity);
    this.services = new Array(this.capacity);
    this.messages = new Array(this.capacity);

    // Filtered & matched monotonic internal IDs with lazy head compaction.
    var idxBufCap = this.capacity + this.compactThreshold;
    this.filteredSeqs = new Uint32Array(idxBufCap);
    this.filteredHead = 0;
    this.filteredLen = 0;

    this.matchSeqs = new Uint32Array(idxBufCap);
    this.matchHead = 0;
    this.matchLen = 0;

    this.levelCounts = new Uint32Array(4);
    this.totalSeen = 0;
    this.evicted = 0;
    this.levelMask = ALL_LEVELS_MASK;

    this.query = '';
    this.isRegex = false;
    this.queryVersion = 1;
    this.searchError = null;
    this.matcher = compileSearch('', false);

    this.matchCursor = -1;
    this.activeMatchId = -1;

    // 60-bin 1Hz telemetry sparkline ring.
    this.sparkBins = SPARK_BINS;
    this.errBins = new Uint32Array(SPARK_BINS);
    this.wrnBins = new Uint32Array(SPARK_BINS);
    this.sparkLastSec = Math.floor(this._wallClockFn() / 1000);
  }

  LogStore.prototype._compactIfNeeded = function (isMatch) {
    if (isMatch) {
      if (this.matchHead >= this.compactThreshold || this.matchHead + this.matchLen >= this.matchSeqs.length) {
        this.matchSeqs.copyWithin(0, this.matchHead, this.matchHead + this.matchLen);
        this.matchHead = 0;
      }
    } else {
      if (this.filteredHead >= this.compactThreshold || this.filteredHead + this.filteredLen >= this.filteredSeqs.length) {
        this.filteredSeqs.copyWithin(0, this.filteredHead, this.filteredHead + this.filteredLen);
        this.filteredHead = 0;
      }
    }
  };

  LogStore.prototype._evictOne = function () {
    var evictedId = this.evicted;
    var evictedSlot = evictedId % this.capacity;
    var evictedLevel = this.levels[evictedSlot];
    if (this.levelCounts[evictedLevel] > 0) {
      this.levelCounts[evictedLevel]--;
    }
    this.evicted = evictedId + 1;

    while (this.filteredLen > 0 && this.filteredSeqs[this.filteredHead] < this.evicted) {
      this.filteredHead++;
      this.filteredLen--;
    }
    this._compactIfNeeded(false);

    var evictedMatches = 0;
    while (this.matchLen > 0 && this.matchSeqs[this.matchHead] < this.evicted) {
      this.matchHead++;
      this.matchLen--;
      evictedMatches++;
    }
    if (evictedMatches > 0) {
      if (this.matchLen === 0) {
        this.matchCursor = -1;
        this.activeMatchId = -1;
      } else if (this.matchCursor >= 0) {
        if (this.activeMatchId < this.evicted) {
          this.matchCursor = 0;
          this.activeMatchId = this.matchSeqs[this.matchHead];
        } else {
          this.matchCursor = Math.max(0, this.matchCursor - evictedMatches);
        }
      }
    }
    this._compactIfNeeded(true);
  };

  LogStore.prototype.advanceSparkline = function (clockMs) {
    var sec = Math.floor((typeof clockMs === 'number' ? clockMs : this._wallClockFn()) / 1000);
    var delta = sec - this.sparkLastSec;
    if (delta <= 0) return;
    if (delta >= this.sparkBins) {
      this.errBins.fill(0);
      this.wrnBins.fill(0);
      this.sparkLastSec = sec;
      return;
    }
    this.errBins.copyWithin(0, delta);
    this.wrnBins.copyWithin(0, delta);
    this.errBins.fill(0, this.sparkBins - delta);
    this.wrnBins.fill(0, this.sparkBins - delta);
    this.sparkLastSec = sec;
  };

  LogStore.prototype._recordSparkline = function (lvl, entryTs, refSec, isInitialBulk) {
    if (lvl !== LEVEL_ERROR && lvl !== LEVEL_WARN) return;
    var bucketIdx = this.sparkBins - 1;
    if (isInitialBulk) {
      var entrySec = Math.floor(entryTs / 1000);
      var age = refSec - entrySec;
      if (age < 0 || age >= this.sparkBins) return;
      bucketIdx = this.sparkBins - 1 - age;
    }
    if (lvl === LEVEL_ERROR) {
      this.errBins[bucketIdx]++;
    } else {
      this.wrnBins[bucketIdx]++;
    }
  };

  LogStore.prototype.appendBatch = function (entries, options) {
    if (!entries || entries.length === 0) return { added: 0, addedFiltered: 0, addedMatches: 0 };
    var isInitialBulk = !!(options && options.isInitial);
    var wallMs = this._wallClockFn();
    if (isInitialBulk) {
      var maxTs = wallMs;
      for (var t = entries.length - 1; t >= 0; t--) {
        if (entries[t] && typeof entries[t].ts === 'number') {
          maxTs = entries[t].ts;
          break;
        }
      }
      this.errBins.fill(0);
      this.wrnBins.fill(0);
      this.sparkLastSec = Math.floor(maxTs / 1000);
    } else {
      this.advanceSparkline(wallMs);
    }

    var refSec = this.sparkLastSec;
    var added = 0;
    var addedFiltered = 0;
    var addedMatches = 0;
    var scanned = 0;
    var checkBudget = this.matcher.active && this.matcher.isRegex;
    var started = checkBudget ? this._nowFn() : 0;

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      if (!entry) continue;
      added++;

      if (this.totalSeen - this.evicted >= this.capacity) {
        this._evictOne();
      }

      var id = this.totalSeen;
      var slot = id % this.capacity;
      var lvl = normalizeLevel(entry.level);
      var msg = typeof entry.message === 'string' ? entry.message : String(entry.message == null ? '' : entry.message);
      var svc = typeof entry.service === 'string' ? entry.service : String(entry.service == null ? 'app' : entry.service);
      var tsVal = typeof entry.ts === 'number' ? entry.ts : wallMs;
      var seqVal = typeof entry.seq === 'number' ? (entry.seq >>> 0) : ((id + 1) >>> 0);

      this.levels[slot] = lvl;
      this.ts[slot] = tsVal;
      this.seqs[slot] = seqVal;
      this.services[slot] = svc;
      this.messages[slot] = msg;
      this.levelCounts[lvl]++;
      this.totalSeen = id + 1;

      this._recordSparkline(lvl, tsVal, refSec, isInitialBulk);

      if ((this.levelMask & LEVEL_BITS[lvl]) !== 0) {
        this._compactIfNeeded(false);
        this.filteredSeqs[this.filteredHead + this.filteredLen] = id;
        this.filteredLen++;
        addedFiltered++;

        if (this.matcher.active) {
          if (checkBudget && (scanned++ & 15) === 0 && (this._nowFn() - started > this.regexTimeBudgetMs)) {
            this.searchError = 'Regex search aborted: exceeded ' + this.regexTimeBudgetMs + 'ms time budget.';
            this.matcher = compileSearch('', true);
            this.matchHead = 0;
            this.matchLen = 0;
            this.matchCursor = -1;
            this.activeMatchId = -1;
            this.queryVersion++;
            checkBudget = false;
          } else if (this.matcher.testLine(msg) || this.matcher.testLine(svc)) {
            this._compactIfNeeded(true);
            this.matchSeqs[this.matchHead + this.matchLen] = id;
            this.matchLen++;
            addedMatches++;
          }
        }
      }
    }

    return {
      added: added,
      addedFiltered: addedFiltered,
      addedMatches: addedMatches
    };
  };

  LogStore.prototype._rebuildFilteredAndMatches = function () {
    this.filteredHead = 0;
    this.filteredLen = 0;
    this.matchHead = 0;
    this.matchLen = 0;

    var prevActive = this.activeMatchId;
    this.matchCursor = -1;
    this.activeMatchId = -1;

    var checkBudget = this.matcher.active && this.matcher.isRegex;
    var started = checkBudget ? this._nowFn() : 0;
    var aborted = false;
    var scanned = 0;

    for (var id = this.evicted; id < this.totalSeen; id++) {
      var slot = id % this.capacity;
      var lvl = this.levels[slot];
      if ((this.levelMask & LEVEL_BITS[lvl]) === 0) continue;

      this.filteredSeqs[this.filteredLen++] = id;

      if (this.matcher.active && !aborted) {
        if (checkBudget && (scanned++ & 15) === 0 && (this._nowFn() - started > this.regexTimeBudgetMs)) {
          aborted = true;
          this.searchError = 'Regex search aborted: exceeded ' + this.regexTimeBudgetMs + 'ms time budget.';
          this.matcher = compileSearch('', true);
          this.matchLen = 0;
          this.matchCursor = -1;
          this.activeMatchId = -1;
          continue;
        }
        var msg = this.messages[slot];
        var svc = this.services[slot];
        if (this.matcher.testLine(msg) || this.matcher.testLine(svc)) {
          var mIdx = this.matchLen;
          this.matchSeqs[this.matchLen++] = id;
          if (id === prevActive) {
            this.matchCursor = mIdx;
            this.activeMatchId = id;
          }
        }
      }
    }

    if (this.matchLen > 0 && this.matchCursor === -1) {
      this.matchCursor = -1;
      this.activeMatchId = -1;
    }
    this.queryVersion++;
  };

  LogStore.prototype.setLevelMask = function (mask) {
    var clean = mask & ALL_LEVELS_MASK;
    if (clean === this.levelMask) return false;
    this.levelMask = clean;
    this._rebuildFilteredAndMatches();
    return true;
  };

  LogStore.prototype.toggleLevel = function (level) {
    var lvl = normalizeLevel(level);
    var next = this.levelMask ^ LEVEL_BITS[lvl];
    return this.setLevelMask(next);
  };

  LogStore.prototype.setSearch = function (query, isRegex) {
    var q = typeof query === 'string' ? query : '';
    var rx = !!isRegex;
    this.query = q;
    this.isRegex = rx;
    this.matcher = compileSearch(q, rx, { timeBudgetMs: this.regexTimeBudgetMs, now: this._nowFn });
    this.searchError = this.matcher.error;
    this._rebuildFilteredAndMatches();
    return {
      active: this.matcher.active,
      error: this.searchError,
      matchCount: this.matchLen
    };
  };

  LogStore.prototype.stepMatch = function (delta) {
    if (this.matchLen === 0) {
      this.matchCursor = -1;
      this.activeMatchId = -1;
      return { cursor: -1, filteredIndex: -1, matchId: -1 };
    }
    var step = delta < 0 ? -1 : 1;
    var next;
    if (this.matchCursor === -1) {
      next = step > 0 ? 0 : this.matchLen - 1;
    } else {
      next = (this.matchCursor + step + this.matchLen) % this.matchLen;
    }
    this.matchCursor = next;
    this.activeMatchId = this.matchSeqs[this.matchHead + next];
    return {
      cursor: next,
      filteredIndex: this.getMatchFilteredIndex(next),
      matchId: this.activeMatchId
    };
  };

  LogStore.prototype.getMatchFilteredIndex = function (cursor) {
    var c = typeof cursor === 'number' ? cursor | 0 : this.matchCursor;
    if (c < 0 || c >= this.matchLen) return -1;
    var targetId = this.matchSeqs[this.matchHead + c];
    return binarySearchUint32(this.filteredSeqs, this.filteredHead, this.filteredLen, targetId);
  };

  LogStore.prototype.isMatchId = function (internalId) {
    if (this.matchLen === 0 || internalId < this.evicted) return false;
    return binarySearchUint32(this.matchSeqs, this.matchHead, this.matchLen, internalId) !== -1;
  };

  LogStore.prototype.getRowAtFilteredIndex = function (filteredIdx) {
    if (filteredIdx < 0 || filteredIdx >= this.filteredLen) return null;
    var id = this.filteredSeqs[this.filteredHead + filteredIdx];
    var slot = id % this.capacity;
    var lvl = this.levels[slot];
    return {
      internalId: id,
      seq: this.seqs[slot],
      ts: this.ts[slot],
      level: lvl,
      levelName: LEVEL_NAMES[lvl],
      levelTag: LEVEL_TAGS[lvl],
      levelGlyph: LEVEL_GLYPHS[lvl],
      service: this.services[slot],
      message: this.messages[slot]
    };
  };

  LogStore.prototype.getRowByInternalId = function (id) {
    if (id < this.evicted || id >= this.totalSeen) return null;
    var slot = id % this.capacity;
    var lvl = this.levels[slot];
    return {
      internalId: id,
      seq: this.seqs[slot],
      ts: this.ts[slot],
      level: lvl,
      levelName: LEVEL_NAMES[lvl],
      levelTag: LEVEL_TAGS[lvl],
      levelGlyph: LEVEL_GLYPHS[lvl],
      service: this.services[slot],
      message: this.messages[slot]
    };
  };

  LogStore.prototype.getRetainedCount = function () {
    return this.totalSeen - this.evicted;
  };

  LogStore.prototype.getSparklineSnapshot = function (advanceClockMs) {
    if (typeof advanceClockMs === 'number') {
      this.advanceSparkline(advanceClockMs);
    }
    var errTotal = 0;
    var wrnTotal = 0;
    var maxBin = 1;
    for (var i = 0; i < this.sparkBins; i++) {
      var e = this.errBins[i];
      var w = this.wrnBins[i];
      errTotal += e;
      wrnTotal += w;
      if (e > maxBin) maxBin = e;
      if (w > maxBin) maxBin = w;
    }
    return {
      err: this.errBins,
      wrn: this.wrnBins,
      errTotal: errTotal,
      wrnTotal: wrnTotal,
      maxBin: maxBin,
      bins: this.sparkBins
    };
  };

  LogStore.prototype.clear = function () {
    this.filteredHead = 0;
    this.filteredLen = 0;
    this.matchHead = 0;
    this.matchLen = 0;
    this.levelCounts.fill(0);
    this.totalSeen = 0;
    this.evicted = 0;
    this.matchCursor = -1;
    this.activeMatchId = -1;
    this.errBins.fill(0);
    this.wrnBins.fill(0);
    this.sparkLastSec = Math.floor(this._wallClockFn() / 1000);
    this.services = new Array(this.capacity);
    this.messages = new Array(this.capacity);
    this.queryVersion++;
  };

  return {
    LogStore: LogStore,
    compileSearch: compileSearch,
    hasUnsafeRegexPattern: hasUnsafeRegexPattern,
    binarySearchUint32: binarySearchUint32,
    normalizeLevel: normalizeLevel,
    LEVEL_DEBUG: LEVEL_DEBUG,
    LEVEL_INFO: LEVEL_INFO,
    LEVEL_WARN: LEVEL_WARN,
    LEVEL_ERROR: LEVEL_ERROR,
    LEVEL_NAMES: LEVEL_NAMES,
    LEVEL_TAGS: LEVEL_TAGS,
    LEVEL_GLYPHS: LEVEL_GLYPHS,
    LEVEL_BITS: LEVEL_BITS,
    ALL_LEVELS_MASK: ALL_LEVELS_MASK,
    DEFAULT_CAPACITY: DEFAULT_CAPACITY,
    COMPACT_THRESHOLD: COMPACT_THRESHOLD,
    MAX_QUERY_LEN: MAX_QUERY_LEN,
    MAX_LINE_SCAN: MAX_LINE_SCAN,
    REGEX_TIME_BUDGET_MS: REGEX_TIME_BUDGET_MS,
    SPARK_BINS: SPARK_BINS
  };
});
