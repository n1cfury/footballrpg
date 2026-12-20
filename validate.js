/*
 * DYNASTY D20 event checker.
 * Used by the web page (on load) and by `node tools/check-events.js` (on pull requests).
 * Returns { errors: [...], warnings: [...], badTables: Set } with plain-language messages.
 */
(function (root) {
  'use strict';

  var TOKENS = ['pos', 'pos2', 'team', 'team2'];
  var TONES = ['good', 'bad', 'neutral'];

  function isInt(n) { return typeof n === 'number' && Math.floor(n) === n; }
  function isRange(r) {
    return Array.isArray(r) && r.length === 2 && isInt(r[0]) && isInt(r[1]) &&
      r[0] >= 1 && r[1] <= 20 && r[0] <= r[1];
  }
  function rangeText(r) { return r[0] === r[1] ? String(r[0]) : r[0] + '-' + r[1]; }

  // The range an event uses at a given chaos level.
  function effectiveRange(ev, levelId) {
    if (ev.chaosRanges && ev.chaosRanges[levelId]) return ev.chaosRanges[levelId];
    return ev.range;
  }

  function validateEvents(data) {
    var errors = [];
    var warnings = [];
    var badTables = new Set();

    if (!data || typeof data !== 'object') {
      return { errors: ['The event file is empty or not readable.'], warnings: warnings, badTables: badTables };
    }
    var tables = Array.isArray(data.tables) ? data.tables : [];
    var events = Array.isArray(data.events) ? data.events : [];
    var levels = Array.isArray(data.chaosLevels) ? data.chaosLevels : [];
    var types = data.effectTypes || {};
    var positions = data.positions || {};
    var sanctionIds = ((data.sanctions && data.sanctions.levels) || []).map(function (l) { return l.id; });

    if (!tables.length) errors.push('"tables" is missing or empty.');
    if (!events.length) errors.push('"events" is missing or empty.');
    if (!levels.length) errors.push('"chaosLevels" is missing or empty.');

    var tableIds = tables.map(function (t) { return t.id; });
    var tableName = {};
    tables.forEach(function (t) { tableName[t.id] = t.name || t.id; });
    var levelIds = levels.map(function (l) { return l.id; });
    var seen = {};

    events.forEach(function (ev, i) {
      var where = 'Event #' + (i + 1) + (ev && ev.id ? ' ("' + ev.id + '")' : '');
      function bad(msg) {
        errors.push(where + ': ' + msg);
        if (ev && tableIds.indexOf(ev.table) !== -1) badTables.add(ev.table);
      }
      if (!ev || typeof ev !== 'object') { errors.push(where + ' is not an event.'); return; }

      if (typeof ev.id !== 'string' || !ev.id.trim()) bad('needs an "id".');
      else if (seen[ev.id]) bad('the id "' + ev.id + '" is used twice. Every id must be unique.');
      else seen[ev.id] = true;

      if (tableIds.indexOf(ev.table) === -1) bad('"table" must be one of: ' + tableIds.join(', ') + '.');
      if (!isRange(ev.range)) bad('"range" must look like [3, 5]: two whole numbers from 1 to 20, smallest first.');
      ['title', 'flavor', 'effect'].forEach(function (k) {
        if (typeof ev[k] !== 'string' || !ev[k].trim()) bad('needs a "' + k + '".');
      });
      if (!Object.prototype.hasOwnProperty.call(types, ev.effectType)) {
        bad('"effectType" must be one of: ' + Object.keys(types).join(', ') + '.');
      }
      if (typeof ev.onlineSafe !== 'boolean') bad('"onlineSafe" must be true or false.');
      if (!Array.isArray(ev.tags)) bad('"tags" must be a list, like ["arrest", "food"].');
      if (ev.fallback !== undefined && (typeof ev.fallback !== 'string' || !ev.fallback.trim())) bad('"fallback" must be text.');
      if (ev.howTo !== undefined && typeof ev.howTo !== 'string') bad('"howTo" must be text.');
      if (ev.fallbackHowTo !== undefined && typeof ev.fallbackHowTo !== 'string') bad('"fallbackHowTo" must be text.');
      if (ev.tone !== undefined && TONES.indexOf(ev.tone) === -1) bad('"tone" must be good, bad or neutral.');
      if (ev.sanction !== undefined && sanctionIds.indexOf(ev.sanction) === -1) bad('"sanction" must be one of: ' + sanctionIds.join(', ') + '.');
      if (ev.positions !== undefined) {
        var okPos = (typeof ev.positions === 'string' && positions[ev.positions]) ||
          (Array.isArray(ev.positions) && ev.positions.length > 0);
        if (!okPos) bad('"positions" must be one of: ' + Object.keys(positions).join(', ') + ', or a list of positions.');
      }
      if (ev.chaosRanges !== undefined) {
        if (typeof ev.chaosRanges !== 'object' || Array.isArray(ev.chaosRanges)) bad('"chaosRanges" must look like {"floridaMan": [1, 3]}.');
        else Object.keys(ev.chaosRanges).forEach(function (k) {
          if (levelIds.indexOf(k) === -1) bad('"chaosRanges" uses unknown chaos level "' + k + '".');
          else if (!isRange(ev.chaosRanges[k])) bad('"chaosRanges.' + k + '" must look like [3, 5].');
        });
      }
      var needsRatings = ev.effectType === 'RATING' || (Array.isArray(ev.tags) && ev.tags.indexOf('ratings') !== -1);
      if (needsRatings && !ev.fallback) bad('changes ratings, so it needs a "fallback" for games that can\'t edit ratings.');

      ['title', 'flavor', 'effect', 'fallback', 'howTo', 'fallbackHowTo'].forEach(function (k) {
        if (typeof ev[k] !== 'string') return;
        var m = ev[k].match(/\{[^}]*\}/g) || [];
        m.forEach(function (tok) {
          if (TOKENS.indexOf(tok.slice(1, -1)) === -1) bad('"' + k + '" uses ' + tok + '. Allowed: {pos}, {pos2}, {team}, {team2}.');
        });
      });
    });

    // Coverage: for every table and chaos level, the distinct ranges must cover 1-20 exactly once.
    tables.forEach(function (t) {
      var tEvents = events.filter(function (e) { return e && e.table === t.id; });
      if (!tEvents.length) {
        errors.push(tableName[t.id] + ' has no events.');
        badTables.add(t.id);
        return;
      }
      levels.forEach(function (lvl) {
        var label = tableName[t.id] + ' (' + (lvl.name || lvl.id) + ')';
        var slots = {};
        tEvents.forEach(function (e) {
          var r = effectiveRange(e, lvl.id);
          if (isRange(r)) slots[r[0] + '-' + r[1]] = r;
        });
        var ranges = Object.keys(slots).map(function (k) { return slots[k]; })
          .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
        var owner = [];
        for (var n = 1; n <= 20; n++) owner[n] = [];
        ranges.forEach(function (r) { for (var n = r[0]; n <= r[1]; n++) owner[n].push(r); });
        var gaps = [];
        var overlaps = [];
        for (var n2 = 1; n2 <= 20; n2++) {
          if (owner[n2].length === 0) gaps.push(n2);
          else if (owner[n2].length > 1) overlaps.push(n2 + ' (' + owner[n2].map(rangeText).join(' and ') + ')');
        }
        if (gaps.length) {
          errors.push(label + ': no event covers ' + (gaps.length === 1 ? 'the number ' : 'the numbers ') + gaps.join(', ') + '.');
          badTables.add(t.id);
        }
        if (overlaps.length) {
          errors.push(label + ': ranges overlap at ' + overlaps.join('; ') + '. Events sharing a slot must use the exact same range.');
          badTables.add(t.id);
        }
      });
      var has1 = tEvents.some(function (e) { return isRange(e.range) && e.range[0] === 1; });
      var has20 = tEvents.some(function (e) { return isRange(e.range) && e.range[1] === 20; });
      if (!has1 || !has20) warnings.push(tableName[t.id] + ' should have a natural 1 and a natural 20 event.');
    });

    return { errors: errors, warnings: warnings, badTables: badTables };
  }

  var api = { validateEvents: validateEvents, effectiveRange: effectiveRange, rangeText: rangeText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DD20Check = api;
})(typeof window !== 'undefined' ? window : this);
