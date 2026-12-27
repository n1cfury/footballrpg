/* DYNASTY D20 — a chaos roller for college football dynasty modes.
 * Vanilla JS, no build step. Everything is applied by hand in your game. */
(function () {
  'use strict';

  var STORE_KEY = 'dynastyD20.v1';
  var REG_WEEKS = 12;
  var LOG_MAX = 400;
  var CUSTOM_WEIGHT = 0.5; // your own events show up a bit less often than a built-in event in the same slot

  // ---------- tiny helpers ----------
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    if (html != null) e.innerHTML = html;
    return e;
  }
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- random numbers ----------
  function cryptoRandom() {
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] / 4294967296;
    }
    return Math.random();
  }
  // cyrb53 string hash -> 32-bit seed
  function hashString(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return ((h2 & 0x1fffff) * 4294967296 + (h1 >>> 0)) >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRng(seed) { return seed ? mulberry32(hashString(seed)) : cryptoRandom; }
  function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }

  // ---------- state ----------
  var DATA = null;
  var TEAMS = [];          // [{name}], A to Z
  var badTables = new Set();
  var canSave = true;
  var rolling = false;
  var lastResult = null;

  function defaults() {
    return {
      settings: {
        version: 'ncaa14',
        online: false,
        myTeam: '',
        humanTeams: [],
        confTeams: [],        // the player's own conference, picked by hand
        leagueCode: '',
        chaos: 'mild',
        tablesOn: { gameweek: true, offseason: true, newdynasty: true, chaos: true, postseason: true, rivalry: true },
        chaosPick: 'all',
        ratingEdits: 'auto',
        theme: 'auto'
      },
      season: 1,
      week: 1,
      phase: 'regular',     // 'regular' | 'post'
      postGames: 0,
      tab: 'gameweek',
      postseason: false,
      rivalry: false,
      log: [],
      custom: [],
      sanction: null,       // {level, startSeason}
      vacated: 0,
      debts: [],            // {id, text, season}
      seenWelcome: false
    };
  }
  var S = defaults();

  function load() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      var d = defaults();
      Object.keys(d).forEach(function (k) { if (saved[k] !== undefined) d[k] = saved[k]; });
      d.settings = Object.assign(defaults().settings, saved.settings || {});
      d.settings.tablesOn = Object.assign(defaults().settings.tablesOn, (saved.settings && saved.settings.tablesOn) || {});
      if (!Array.isArray(d.log)) d.log = [];
      if (!Array.isArray(d.custom)) d.custom = [];
      if (!Array.isArray(d.debts)) d.debts = [];
      if (!Array.isArray(d.settings.humanTeams)) d.settings.humanTeams = [];
      if (!Array.isArray(d.settings.confTeams)) d.settings.confTeams = [];
      S = d;
    } catch (e) {
      // Saved data unreadable or storage blocked: start fresh, keep working.
    }
  }
  function save() {
    if (!canSave) return;
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(S));
    } catch (e) {
      canSave = false;
      $('#saveNote').hidden = false;
    }
  }
  function storageWorks() {
    try {
      var k = STORE_KEY + '.test';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }

  // ---------- data lookups ----------
  function tableById(id) { return DATA.tables.filter(function (t) { return t.id === id; })[0]; }
  function versionInfo() {
    return DATA.versions.filter(function (v) { return v.id === S.settings.version; })[0] || DATA.versions[0];
  }
  function chaosLevel() {
    return DATA.chaosLevels.filter(function (c) { return c.id === S.settings.chaos; })[0] || DATA.chaosLevels[0];
  }
  function sanctionLevel(id) {
    return DATA.sanctions.levels.filter(function (l) { return l.id === id; })[0];
  }
  function sanctionRank(id) {
    return DATA.sanctions.levels.map(function (l) { return l.id; }).indexOf(id);
  }
  function canEditRatings() {
    var r = S.settings.ratingEdits;
    if (r === 'yes') return true;
    if (r === 'no') return false;
    var v = versionInfo();
    return S.settings.online ? !!v.ratingEditsOnline : !!v.ratingEdits;
  }
  function needsRatings(ev) {
    return ev.effectType === 'RATING' || (ev.tags || []).indexOf('ratings') !== -1;
  }
  function tableOn(id) {
    return S.settings.tablesOn[id] !== false && !badTables.has(id);
  }
  function tabTables() {
    return DATA.tables.filter(function (t) { return t.tab && tableOn(t.id); });
  }
  function posName(code) { return (DATA.positionNames && DATA.positionNames[code]) || code; }
  function effRange(ev) { return window.DD20Check.effectiveRange(ev, S.settings.chaos); }
  function bandTone(ev) {
    if (ev.tone) return ev.tone;
    var r = ev.range;
    if (r[1] <= 7) return 'bad';
    if (r[0] >= 14) return 'good';
    return 'neutral';
  }

  // ---------- sanctions ----------
  function sanctionStatus() {
    if (!S.sanction || !DATA) return null;
    var lvl = sanctionLevel(S.sanction.level);
    if (!lvl || !lvl.seasons.length) return null;
    var idx = S.season - S.sanction.startSeason;
    if (idx >= lvl.seasons.length) return { expired: true, lvl: lvl };
    return {
      lvl: lvl,
      idx: idx,
      pending: idx < 0,
      season: idx >= 0 ? lvl.seasons[idx] : null,
      left: lvl.seasons.length - Math.max(idx, 0)
    };
  }
  function activeSanctionSeason() {
    var st = sanctionStatus();
    return st && !st.expired && !st.pending ? st.season : null;
  }
  function ruleLines(season) {
    var rules = DATA.sanctions.rules;
    var out = [];
    ['simAll', 'bowlBan', 'scholarshipCap', 'visitLimit', 'rollShift', 'vacate'].forEach(function (k) {
      if (season[k] === undefined || season[k] === false) return;
      var n = typeof season[k] === 'number' ? Math.abs(season[k]) : '';
      out.push({
        key: k,
        text: rules[k].text.replace(/\{n\}/g, n),
        howTo: rules[k].howTo.replace(/\{n\}/g, n)
      });
    });
    return out;
  }
  function applySanction(levelId, from) {
    var lvl = sanctionLevel(levelId);
    if (!lvl) return;
    if (levelId === 'none') {
      S.sanction = null;
      addNote('Sanctions lifted.');
      save(); renderAll();
      return;
    }
    // Death penalty always starts next season. Others start now, unless the season is already over.
    var nextSeason = levelId === 'death' || S.phase === 'post' || from === 'offseason';
    S.sanction = { level: levelId, startSeason: S.season + (nextSeason ? 1 : 0) };
    if (lvl.seasons[0] && lvl.seasons[0].vacate) {
      S.vacated += 1;
      addNote(lvl.name + ' sanctions applied. Last season\'s wins are vacated.');
    } else {
      addNote(lvl.name + ' sanctions applied' + (nextSeason ? ', starting next season.' : '.'));
    }
    save(); renderAll();
    toast(lvl.name + ' sanctions are on the books.');
  }

  // ---------- teams & positions ----------
  function teamPool() {
    var me = S.settings.myTeam;
    var humans = S.settings.humanTeams;
    var pool = TEAMS.filter(function (t) { return t.name !== me; });
    var mode = S.settings.chaosPick;
    var filtered = pool;
    if (mode === 'conf') {
      filtered = pool.filter(function (t) { return S.settings.confTeams.indexOf(t.name) !== -1; });
    } else if (mode === 'cpu') {
      filtered = pool.filter(function (t) { return humans.indexOf(t.name) === -1; });
    }
    if (filtered.length < 2) filtered = pool;
    return filtered;
  }
  function positionList(ev) {
    var p = ev.positions || 'any';
    if (Array.isArray(p)) return p;
    return DATA.positions[p] || DATA.positions.any;
  }
  function makeVars(ev, rng) {
    var list = positionList(ev);
    var pos = pick(list, rng);
    var rest = list.filter(function (x) { return x !== pos; });
    var pos2 = rest.length ? pick(rest, rng) : pos;
    var pool = teamPool();
    var team = pool.length ? pick(pool, rng).name : 'a random team';
    var pool2 = pool.filter(function (t) { return t.name !== team; });
    var team2 = pool2.length ? pick(pool2, rng).name : 'another team';
    return { pos: pos, pos2: pos2, team: team, team2: team2 };
  }
  function fill(text, v) {
    if (!text) return text;
    return text.replace(/\{(pos2|pos|team2|team)\}/g, function (m, k) {
      if (k === 'pos' || k === 'pos2') return posName(v[k]);
      return v[k];
    });
  }
  function usesTeams(ev) {
    return /\{team2?\}/.test([ev.title, ev.flavor, ev.effect, ev.fallback || '', ev.howTo || ''].join(' '));
  }

  // ---------- picking an event ----------
  function eventsInSlot(tableId, n) {
    return DATA.events.filter(function (e) {
      if (e.table !== tableId) return false;
      var r = effRange(e);
      return n >= r[0] && n <= r[1];
    });
  }
  function pickEvent(tableId, n, rng, allowCustom) {
    var evs = eventsInSlot(tableId, n);
    var pool = evs.map(function (e) { return { e: e, w: 1 }; });
    if (allowCustom && evs.length) {
      var r = effRange(evs[0]);
      var tone = bandTone(evs[0]);
      var extreme = r[0] === 1 || r[1] === 20;
      if (!extreme) {
        S.custom.forEach(function (c) {
          if (c.table !== tableId) return;
          if (tone === 'neutral' || c.tone === tone) pool.push({ e: c, w: CUSTOM_WEIGHT });
        });
      }
    }
    var total = pool.reduce(function (s, p) { return s + p.w; }, 0);
    var x = rng() * total;
    for (var i = 0; i < pool.length; i++) {
      x -= pool[i].w;
      if (x < 0) return pool[i].e;
    }
    return pool[pool.length - 1].e;
  }

  // ---------- the season tracker ----------
  function whenLabel() {
    if (S.phase === 'post') return 'Season ' + S.season + ' · Postseason';
    return 'Season ' + S.season + ' · Week ' + S.week + ' of ' + REG_WEEKS;
  }
  function shortWhen(tableId, post) {
    if (tableId === 'offseason') return 'S' + S.season + ' offseason';
    if (tableId === 'newdynasty') return 'S' + S.season + ' new dynasty';
    if (post || S.phase === 'post') return 'S' + S.season + ' postseason';
    return 'S' + S.season + ' W' + S.week;
  }
  function seedFor(tabId, post, rival) {
    var code = (S.settings.leagueCode || '').trim().toLowerCase();
    if (!code) return null;
    var wk;
    if (tabId === 'offseason') wk = 'offseason';
    else if (tabId === 'newdynasty') wk = 'new';
    else if (tabId === 'gameweek' && post) wk = 'post' + (S.postGames + 1);
    else if (S.phase === 'post') wk = 'post';
    else wk = 'week' + S.week;
    return [code, 'season' + S.season, wk, tabId, post ? 'P' : '', rival ? 'R' : ''].join('|');
  }
  function advanceAfterGame(post) {
    if (post) { S.postGames += 1; return; }
    if (S.phase === 'post') return;
    if (S.week < REG_WEEKS) {
      S.week += 1;
    } else {
      S.phase = 'post';
      S.postseason = true;
      toast('Regular season done. Postseason is on.');
    }
  }
  function startNextSeason() {
    S.season += 1;
    S.week = 1;
    S.phase = 'regular';
    S.postGames = 0;
    S.postseason = false;
    S.rivalry = false;
    if (S.tab === 'offseason' || S.tab === 'newdynasty') S.tab = 'gameweek';
    addNote('Season ' + S.season + ' kicked off.');
    var st = sanctionStatus();
    if (st && st.expired) {
      S.sanction = null;
      addNote('Sanctions are over. The compliance office sends a fruit basket.');
      toast('Your sanctions are over!');
    } else if (st && !st.pending) {
      toast(st.lvl.name + ' sanctions: ' + st.left + (st.left === 1 ? ' season' : ' seasons') + ' left.');
    } else {
      toast('Season ' + S.season + ' is here. Good luck.');
    }
    save();
    renderAll();
  }

  // ---------- rolling ----------
  function buildRoll() {
    var tabId = S.tab;
    var isGame = tabId === 'gameweek';
    var post = isGame && S.postseason && tableOn('postseason');
    var rival = isGame && S.rivalry && tableOn('rivalry');
    var seed = seedFor(tabId, post, rival);
    var rng = makeRng(seed);

    var faces = [1 + Math.floor(rng() * 20)];
    if (rival) faces.push(1 + Math.floor(rng() * 20));
    var face = faces[0];
    if (faces.length > 1 && Math.abs(faces[1] - 10.5) > Math.abs(faces[0] - 10.5)) face = faces[1];

    var tableId = tabId;
    if (post && rival) tableId = rng() < 0.5 ? 'postseason' : 'rivalry';
    else if (post) tableId = 'postseason';
    else if (rival) tableId = 'rivalry';

    var sSeason = activeSanctionSeason();
    var chaosShift = chaosLevel().shift || 0;
    var sanctionShift = (sSeason && sSeason.rollShift) || 0;
    var shift = chaosShift + sanctionShift;
    var n = face;
    if (face !== 1 && face !== 20) n = clamp(face + shift, 2, 19);

    var res = {
      t: Date.now(),
      season: S.season,
      when: shortWhen(tabId, post),
      tab: tabId,
      table: tableId,
      faces: faces,
      face: face,
      n: n,
      chaosShift: chaosShift,
      sanctionShift: sanctionShift,
      post: post,
      rival: rival,
      seeded: !!seed
    };

    // Sanction overrides
    if (post && sSeason && sSeason.bowlBan) {
      res.special = 'bowlban';
      res.title = 'Bowl Banned';
      res.flavor = 'The NCAA said no bowl. The players got a pizza party in the film room instead.';
      res.effect = 'Bowl banned: sim it and take the loss (or skip the bowl).';
      res.howTo = DATA.sanctions.rules.bowlBan.howTo;
      res.effectType = 'SIM';
      return res;
    }
    if (isGame && !post && sSeason && sSeason.simAll) {
      res.special = 'deathsim';
      res.title = 'Death Penalty Season';
      res.flavor = 'The stadium is quiet. A lone tumbleweed rolls across midfield.';
      res.effect = 'Sim this game and accept the result.';
      res.howTo = DATA.sanctions.rules.simAll.howTo;
      res.effectType = 'SIM';
      return res;
    }

    var ev = pickEvent(tableId, n, rng, !seed);
    var vars = makeVars(ev, rng);
    res.eventId = ev.id;
    res.custom = !!ev.custom;
    res.vars = vars;
    resolveEvent(res, ev);
    return res;
  }

  function fallbackHowTo(text) {
    var types = DATA.effectTypes;
    if (/difficulty/i.test(text)) return types.HANDICAP.howTo;
    if (/depth chart|second string|third string|bench|starter|starts|sits?\b/i.test(text)) {
      return 'Open the depth chart and make the move. When the games are up, put it back the way it was.';
    }
    if (/\bcut\b/i.test(text)) return types.CUT.howTo;
    if (/recruit|scholarship|pitch/i.test(text)) return types.RECRUITING.howTo;
    return 'Just follow this rule while you play.';
  }

  function resolveEvent(res, ev) {
    var v = res.vars;
    var types = DATA.effectTypes;
    res.title = fill(ev.title, v);
    res.flavor = fill(ev.flavor, v);
    res.effectType = ev.effectType || 'CUSTOM';
    res.usesTeams = usesTeams(ev);
    res.sanctionOffer = ev.sanction && ev.sanction !== 'none' ? ev.sanction : null;
    res.clearsSanction = !!ev.clearsSanction;
    res.later = ev.later || null;
    res.tags = ev.tags || [];

    var effect = fill(ev.effect, v);
    var howTo = ev.howTo ? fill(ev.howTo, v) : (types[ev.effectType] ? types[ev.effectType].howTo : 'Make the change in your game by hand.');
    res.original = null;
    res.backupReason = null;

    if (!ev.custom && needsRatings(ev) && !canEditRatings() && ev.fallback) {
      res.original = effect;
      effect = fill(ev.fallback, v);
      howTo = ev.fallbackHowTo ? fill(ev.fallbackHowTo, v) : fallbackHowTo(effect);
      res.backupReason = 'Your game can\'t change ratings here, so this is the backup version.';
    }
    res.effect = effect;
    res.howTo = howTo;

    res.approval = !ev.custom && S.settings.online && ev.onlineSafe === false;
    res.alt = null;
    if (res.approval && ev.fallback && !res.original) res.alt = fill(ev.fallback, v);

    // A little version help when the effect involves editing ratings.
    res.versionHelp = null;
    if (!ev.custom && needsRatings(ev) && !res.original) res.versionHelp = versionInfo().help;

    // Sanction limits ride along with recruiting and offseason results.
    var sSeason = activeSanctionSeason();
    res.limits = [];
    if (sSeason && (res.table === 'offseason' || res.effectType === 'RECRUITING')) {
      res.limits = ruleLines(sSeason).filter(function (r) { return r.key === 'scholarshipCap' || r.key === 'visitLimit'; })
        .map(function (r) { return r.text; });
    }
  }

  function roll() {
    if (rolling || !DATA) return;
    if (!tabTables().length) return;
    rolling = true;
    var btn = $('#rollBtn');
    btn.disabled = true;

    var res = buildRoll();
    var die = $('#die');
    var num = $('#dieNum');
    var mini = $('#die2');
    die.classList.remove('nat20', 'nat1', 'landed');
    mini.hidden = true;

    function land() {
      num.textContent = res.face;
      die.classList.remove('rolling');
      if (res.face === 20) die.classList.add('nat20');
      if (res.face === 1) die.classList.add('nat1');
      if (!reduceMotion) { void die.getBoundingClientRect(); die.classList.add('landed'); }
      if (res.faces.length > 1) {
        mini.textContent = res.faces[0] === res.face ? res.faces[1] : res.faces[0];
        mini.hidden = false;
      }
      commit(res);
      rolling = false;
      btn.disabled = false;
    }

    if (reduceMotion) {
      land();
      return;
    }
    die.classList.add('rolling');
    var timer = setInterval(function () {
      num.textContent = 1 + Math.floor(Math.random() * 20);
    }, 60);
    setTimeout(function () { clearInterval(timer); land(); }, 900);
  }

  function commit(res) {
    lastResult = res;
    var isGame = res.tab === 'gameweek';
    if (isGame) advanceAfterGame(res.post);
    if (res.later && !S.debts.some(function (d) { return d.text === res.later; })) {
      S.debts.push({ id: 'd' + Date.now(), text: res.later, season: S.season + (S.phase === 'post' ? 1 : 0) });
    }
    pushLog(res);
    save();
    renderResult(res);
    renderTracker();
    renderToggles();
    renderSanctionBanner();
    renderDebts();
    renderLog();
    renderHint();
    if (res.face === 20 && navigator.vibrate && !reduceMotion) { try { navigator.vibrate([40, 40, 80]); } catch (e) { /* ignore */ } }
  }

  function pushLog(res) {
    S.log.push({
      t: res.t,
      season: res.season,
      when: res.when,
      table: res.table,
      tab: res.tab,
      face: res.face,
      n: res.n,
      title: res.title,
      effect: res.effect,
      approval: !!res.approval,
      post: !!res.post,
      rival: !!res.rival,
      special: res.special || null,
      custom: !!res.custom
    });
    if (S.log.length > LOG_MAX) S.log = S.log.slice(-LOG_MAX);
  }
  function addNote(text) {
    S.log.push({ t: Date.now(), season: S.season, note: text });
    if (S.log.length > LOG_MAX) S.log = S.log.slice(-LOG_MAX);
  }

  // ---------- rendering ----------
  function renderTheme() {
    var t = S.settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
  }

  function renderTracker() {
    $('#trackerBtn').textContent = whenLabel();
    $('#seasonOut').textContent = S.season;
    $('#weekOut').textContent = S.phase === 'post' ? 'Postseason' : S.week;
  }

  function renderTabs() {
    var nav = $('#tabs');
    nav.innerHTML = '';
    var list = tabTables();
    if (!list.length) {
      $('#tableWhen').textContent = 'All rolls are turned off. Turn some on in Settings → More options.';
      $('#rollBtn').disabled = true;
      return;
    }
    $('#rollBtn').disabled = rolling;
    if (!list.some(function (t) { return t.id === S.tab; })) S.tab = list[0].id;
    list.forEach(function (t) {
      var b = el('button', {
        class: 'tab', type: 'button', role: 'tab', id: 'tab-' + t.id,
        'aria-selected': String(t.id === S.tab), tabindex: t.id === S.tab ? '0' : '-1'
      });
      b.textContent = t.short || t.name;
      b.addEventListener('click', function () { selectTab(t.id); });
      nav.appendChild(b);
    });
    var cur = tableById(S.tab);
    $('#tableWhen').textContent = cur ? cur.when : '';
    $('#seasonActions').hidden = S.tab !== 'offseason';
    $('#nextSeasonBtn').textContent = 'Start Season ' + (S.season + 1);
  }
  function selectTab(id) {
    if (S.tab === id) return;
    S.tab = id;
    save();
    renderTabs();
    renderToggles();
    renderDebts();
    renderHint();
    $('#result').innerHTML = '';
    var b = $('#tab-' + id);
    if (b) b.focus();
  }
  function onTabKeys(e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var list = tabTables().map(function (t) { return t.id; });
    var i = list.indexOf(S.tab);
    if (i === -1) return;
    var next = list[(i + (e.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length];
    e.preventDefault();
    selectTab(next);
  }

  function renderToggles() {
    var show = S.tab === 'gameweek';
    var postOn = tableOn('postseason');
    var rivalOn = tableOn('rivalry');
    $('#gameToggles').hidden = !show || (!postOn && !rivalOn);
    $('#postToggleWrap').hidden = !postOn;
    $('#rivalToggleWrap').hidden = !rivalOn;
    $('#postToggle').checked = !!S.postseason;
    $('#rivalToggle').checked = !!S.rivalry;
  }

  function renderHint() {
    var bits = [];
    var lvl = chaosLevel();
    if (lvl.shift) bits.push('Chaos: ' + lvl.name);
    var ss = activeSanctionSeason();
    if (ss && ss.rollShift) bits.push('Probation: rolls ' + Math.abs(ss.rollShift) + ' worse');
    if ((S.settings.leagueCode || '').trim()) bits.push('League code on: your league sees the same roll');
    if (S.tab === 'newdynasty') bits.push('Roll this once per school');
    $('#rollHint').textContent = bits.join(' · ');
  }

  function renderSanctionBanner() {
    var box = $('#sanctionBanner');
    var st = sanctionStatus();
    if (!st || st.expired) { box.hidden = true; box.innerHTML = ''; return; }
    var left = st.left + (st.left === 1 ? ' season left' : ' seasons left');
    var headLeft = st.pending ? 'Starts next season' : left;
    var season = st.pending ? st.lvl.seasons[0] : st.season;
    var lines = ruleLines(season);
    var html = '<div class="sb-head"><span class="sb-level">⚖ ' + esc(st.lvl.name) + ' sanctions</span>' +
      '<span class="sb-left">' + esc(headLeft) + '</span></div>' +
      '<details><summary>' + (st.pending ? 'What happens next season' : 'What this means this season') + '</summary><ul>' +
      lines.map(function (r) {
        return '<li>' + esc(r.text) + '<span class="tip">How to do this: ' + esc(r.howTo) + '</span></li>';
      }).join('') + '</ul></details>';
    box.innerHTML = html;
    box.hidden = false;
  }

  function renderDebts() {
    var box = $('#debtBanner');
    var due = S.debts.filter(function (d) { return S.season >= d.season; });
    if (S.tab !== 'offseason' || !due.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = '<h2>Debts due this offseason</h2><ul>' + due.map(function (d) {
      return '<li><span>' + esc(d.text) + '</span><button class="btn btn-small btn-gold" type="button" data-debt="' + esc(d.id) + '">Done</button></li>';
    }).join('') + '</ul>';
    box.hidden = false;
  }

  function tagsHtml(r) {
    var t = '';
    if (r.post) t += '<span class="tag post">Postseason</span> ';
    if (r.rival) t += '<span class="tag rival">Rivalry</span> ';
    if (r.custom) t += '<span class="tag">Your event</span> ';
    if (r.approval) t += '<span class="tag warn">Needs commissioner OK</span> ';
    return t;
  }

  function renderResult(res) {
    var zone = $('#result');
    var nat = res.face === 20 ? 'nat20' : res.face === 1 ? 'nat1' : '';
    var tbl = tableById(res.table);
    var h = '';
    h += '<article class="card result' + (nat ? ' is-' + nat : '') + '">';
    h += '<div class="r-top"><div class="r-num" aria-hidden="true">' + res.n + '</div><div>';
    if (nat === 'nat20') h += '<div class="r-nat">Natural 20 · Divine intervention</div>';
    if (nat === 'nat1') h += '<div class="r-nat">Natural 1 · Catastrophe</div>';
    h += '<div class="r-meta">' + esc(tbl ? tbl.name : '') + ' · ' + esc(res.when.replace(/^S(\d+) W(\d+)$/, 'Season $1, Week $2').replace(/^S(\d+) /, 'Season $1 ')) + '</div>';
    h += '<div class="r-meta">' + tagsHtml(res) + '</div>';
    h += '</div></div>';

    var diceNotes = [];
    if (res.faces.length > 1) {
      diceNotes.push('Rivalry game: rolled ' + res.faces[0] + ' and ' + res.faces[1] + '. The wilder one counts.');
    }
    if (res.n !== res.face) {
      var why = [];
      if (res.chaosShift) why.push(chaosLevel().name + ' chaos');
      if (res.sanctionShift) why.push('probation');
      diceNotes.push('The die says ' + res.face + '. ' + why.join(' and ') + ' make' + (why.length > 1 ? '' : 's') + ' it ' + res.n + '.');
    }
    if (res.post && res.rival && !res.special) diceNotes.push('Rivalry bowl rematch: this came from the ' + (tbl ? tbl.name : '') + ' list.');
    diceNotes.forEach(function (d) { h += '<p class="r-dice">' + esc(d) + '</p>'; });

    h += '<h2 class="r-title">' + esc(res.title) + '</h2>';
    h += '<p class="r-flavor">' + esc(res.flavor) + '</p>';
    if (res.approval) h += '<div class="badge">⚠ Commissioner approval needed</div>';

    h += '<h3 class="r-label">What happens</h3><p class="r-effect">' + esc(res.effect) + '</p>';
    if (res.backupReason) h += '<p class="r-small">' + esc(res.backupReason) + ' Original: ' + esc(res.original) + '</p>';
    if (res.limits && res.limits.length) {
      h += '<h3 class="r-label">Sanction limits still apply</h3><ul class="limits">' +
        res.limits.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
    }
    h += '<h3 class="r-label">How to do this</h3><p class="r-how">' + esc(res.howTo) + '</p>';
    if (res.versionHelp) h += '<p class="r-small">' + esc(res.versionHelp) + '</p>';
    if (res.alt) h += '<div class="alt"><strong>No approval? Do this instead:</strong><p>' + esc(res.alt) + '</p></div>';
    if (res.later) h += '<p class="r-small">📌 Saved a reminder for your next offseason: ' + esc(res.later) + '</p>';
    if (res.tab === 'newdynasty') h += '<p class="r-small">You roll this once per school. No take-backs.</p>';

    // Sanctions offer
    var st = sanctionStatus();
    var activeLvl = st && !st.expired ? st.lvl.id : null;
    if (res.sanctionOffer) {
      var lvl = sanctionLevel(res.sanctionOffer);
      if (activeLvl && sanctionRank(activeLvl) >= sanctionRank(res.sanctionOffer)) {
        h += '<div class="offer"><h3>The NCAA is on the phone</h3><p>This calls for ' + esc(lvl.name) +
          ' sanctions, but you\'re already under ' + esc(st.lvl.name) + ' sanctions. Nothing gets worse. This time.</p></div>';
      } else {
        h += '<div class="offer" id="offerBox"><h3>The NCAA is on the phone</h3><p>This one comes with <strong>' + esc(lvl.name) +
          ' sanctions</strong>: ' + esc(lvl.about) + (activeLvl ? ' (Replaces your current sanctions.)' : '') + '</p><p>Apply sanctions?</p>' +
          '<div class="row wrap"><button class="btn btn-gold" type="button" data-offer="yes" data-level="' + esc(lvl.id) + '">Yes, apply them</button>' +
          '<button class="btn btn-ghost" type="button" data-offer="no">I\'ll pretend I didn\'t see that</button></div></div>';
      }
    }
    if (res.clearsSanction && activeLvl) {
      h += '<div class="offer" id="offerBox"><h3>Clean slate</h3><p>Your ' + esc(st.lvl.name) + ' sanctions can end right now.</p>' +
        '<div class="row wrap"><button class="btn btn-gold" type="button" data-offer="clear">End my sanctions</button></div></div>';
    }

    var actions = '';
    if (res.usesTeams) actions += '<button class="btn btn-small" type="button" data-act="reteam">Pick another team</button>';
    if (actions) h += '<div class="r-actions">' + actions + '</div>';
    h += '</article>';

    zone.innerHTML = h;
    if (!reduceMotion) zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function rerollTeams() {
    var res = lastResult;
    if (!res || !res.eventId) return;
    var ev = DATA.events.filter(function (e) { return e.id === res.eventId; })[0];
    if (!ev) return;
    var v = makeVars(ev, cryptoRandom);
    res.vars.team = v.team;
    res.vars.team2 = v.team2;
    resolveEvent(res, ev);
    var last = S.log[S.log.length - 1];
    if (last && last.t === res.t) { last.title = res.title; last.effect = res.effect; }
    save();
    renderResult(res);
    renderLog();
  }

  function logLine(entry) {
    if (entry.note) return '<li><span class="l-head">Season ' + entry.season + '</span><div class="l-note">' + esc(entry.note) + '</div></li>';
    var cls = entry.face === 20 ? ' n20' : entry.face === 1 ? ' n1' : '';
    var tbl = tableById(entry.table);
    var tags = '';
    if (entry.post) tags += ' <span class="tag post">Post</span>';
    if (entry.rival) tags += ' <span class="tag rival">Rivalry</span>';
    if (entry.approval) tags += ' <span class="tag warn">Commish OK</span>';
    if (entry.custom) tags += ' <span class="tag">Yours</span>';
    return '<li><div class="l-head">' + esc(entry.when) + ' · ' + esc(tbl ? tbl.short || tbl.name : entry.table) + tags + '</div>' +
      '<div><span class="l-num' + cls + '">' + entry.n + '</span><span class="l-title">' + esc(entry.title) + '</span></div>' +
      '<div class="l-effect">' + esc(entry.effect) + '</div></li>';
  }
  function renderLog() {
    var ol = $('#log');
    var items = S.log.slice().reverse();
    ol.innerHTML = items.map(logLine).join('');
    $('#logEmpty').hidden = items.length > 0;
    $('#copyBtn').hidden = !S.log.some(function (e) { return !e.note; });
    var rolls = S.log.filter(function (e) { return !e.note; });
    var stats = [];
    if (rolls.length) {
      var n20 = rolls.filter(function (e) { return e.face === 20; }).length;
      var n1 = rolls.filter(function (e) { return e.face === 1; }).length;
      stats.push(rolls.length + (rolls.length === 1 ? ' roll' : ' rolls'));
      stats.push(n20 + ' natural 20' + (n20 === 1 ? '' : 's'));
      stats.push(n1 + ' natural 1' + (n1 === 1 ? '' : 's'));
    }
    if (S.vacated) stats.push('Seasons of wins vacated: ' + S.vacated);
    $('#histStats').textContent = stats.join(' · ');
  }

  // ---------- copy for Discord / Facebook ----------
  function buildPost() {
    var v = versionInfo();
    var lines = [];
    var season = S.season;
    var entries = S.log.filter(function (e) { return e.season === season; });
    if (!entries.some(function (e) { return !e.note; })) {
      // Nothing this season yet: use the last season that has rolls.
      var lastRoll = S.log.slice().reverse().filter(function (e) { return !e.note; })[0];
      if (lastRoll) { season = lastRoll.season; entries = S.log.filter(function (e) { return e.season === season; }); }
    }
    var head = '🎲 DYNASTY D20 · Season ' + season + (S.settings.myTeam ? ' · ' + S.settings.myTeam : '') +
      '\n' + v.name + ' · ' + (S.settings.online ? 'Online' : 'Offline') + ' dynasty · Chaos: ' + chaosLevel().name;
    var st = sanctionStatus();
    if (st && !st.expired) head += '\n⚖ Under ' + st.lvl.name + ' sanctions';
    if (S.vacated) head += '\nSeasons of wins vacated: ' + S.vacated;
    entries.forEach(function (e) {
      if (e.note) { lines.push('📝 ' + e.note); return; }
      var tbl = tableById(e.table);
      var mark = e.face === 20 ? ' ✨ NAT 20' : e.face === 1 ? ' 💀 NAT 1' : '';
      var tags = [];
      if (e.post) tags.push('Postseason');
      if (e.rival) tags.push('Rivalry');
      var wk = /^S\d+ W\d+$/.test(e.when) ? 'Week ' + e.when.replace(/^S\d+ W/, '') + ' · ' : '';
      lines.push(wk + (tbl ? tbl.name : e.table) + (tags.length ? ' [' + tags.join(', ') + ']' : '') +
        ' · rolled ' + e.n + mark + '\n“' + e.title + '”\n→ ' + e.effect + (e.approval ? ' (needs commissioner OK)' : ''));
    });
    var foot = '\nRolled with DYNASTY D20';
    // Discord messages max out at 2000 characters, so drop the oldest rolls if needed.
    var dropped = 0;
    function assemble() {
      return head + '\n\n' + (dropped ? '(' + dropped + ' older rolls left out)\n\n' : '') + lines.join('\n\n') + '\n' + foot;
    }
    var text = assemble();
    while (text.length > 1950 && lines.length > 1) { lines.shift(); dropped++; text = assemble(); }
    return text;
  }
  function copyPost() {
    var text = buildPost();
    function fallback() {
      var ta = $('#copyText');
      ta.value = text;
      openDialog('#copyDlg');
      ta.focus();
      ta.select();
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        toast('Copied! Paste it in Discord or Facebook.');
      }, function () {
        legacyCopy(text) ? toast('Copied! Paste it in Discord or Facebook.') : fallback();
      });
    } else if (legacyCopy(text)) {
      toast('Copied! Paste it in Discord or Facebook.');
    } else {
      fallback();
    }
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  // ---------- dialogs ----------
  function openDialog(sel) {
    var d = $(sel);
    if (typeof d.showModal === 'function') {
      if (!d.open) d.showModal();
    } else {
      d.setAttribute('open', '');
    }
  }
  function closeDialog(d) {
    if (typeof d.close === 'function') d.close(); else d.removeAttribute('open');
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  // ---------- settings ----------
  function teamOptions(select, placeholder, exclude) {
    select.innerHTML = '';
    select.appendChild(el('option', { value: '' }, esc(placeholder)));
    TEAMS.forEach(function (t) {
      if (exclude && exclude.indexOf(t.name) !== -1) return;
      select.appendChild(el('option', { value: t.name }, esc(t.name)));
    });
  }
  // A "pick teams" menu plus the list of teams already picked.
  function renderTeamPicker(key, placeholder) {
    var picked = S.settings[key];
    teamOptions($('[data-addteam="' + key + '"]'), placeholder, picked.concat(S.settings.myTeam ? [S.settings.myTeam] : []));
    $('[data-teamlist="' + key + '"]').innerHTML = picked.map(function (t) {
      return '<li>' + esc(t) + '<button type="button" data-unpick="' + esc(t) + '" data-key="' + key + '" aria-label="Remove ' + esc(t) + '">×</button></li>';
    }).join('');
  }

  function renderSettings() {
    var s = S.settings;
    // versions
    var vc = $('#versionChoices');
    vc.innerHTML = '';
    DATA.versions.forEach(function (v) {
      var lab = el('label', { class: 'choice' });
      lab.innerHTML = '<input type="radio" name="version" value="' + esc(v.id) + '"' + (v.id === s.version ? ' checked' : '') + '>' +
        '<span><strong>' + esc(v.name) + '</strong>' + (v.note ? '<small>' + esc(v.note) + '</small>' : '') + '</span>';
      vc.appendChild(lab);
    });
    $('#versionHelp').textContent = versionInfo().help;
    $$('input[name="dynasty"]').forEach(function (i) { i.checked = (i.value === 'online') === !!s.online; });
    $('#onlineHelp').hidden = !s.online;

    teamOptions($('#myTeam'), 'No team picked');
    $('#myTeam').value = s.myTeam || '';

    // chaos
    var cc = $('#chaosChoices');
    cc.innerHTML = '';
    DATA.chaosLevels.forEach(function (c) {
      var lab = el('label', { class: 'choice' });
      lab.innerHTML = '<input type="radio" name="chaos" value="' + esc(c.id) + '"' + (c.id === s.chaos ? ' checked' : '') + '>' +
        '<span><strong>' + esc(c.name) + '</strong><small>' + esc(c.about) + '</small></span>';
      cc.appendChild(lab);
    });

    // table switches
    var ts = $('#tableSwitches');
    ts.innerHTML = '';
    DATA.tables.forEach(function (t) {
      var broken = badTables.has(t.id);
      var lab = el('label');
      lab.innerHTML = '<input type="checkbox" data-table="' + esc(t.id) + '"' + (s.tablesOn[t.id] !== false && !broken ? ' checked' : '') +
        (broken ? ' disabled' : '') + '><span>' + esc(t.name) + (broken ? ' (broken, see the error at the top)' : '') + '</span>';
      ts.appendChild(lab);
    });

    $$('input[name="chaosPick"]').forEach(function (i) { i.checked = i.value === s.chaosPick; });
    $('#confHint').textContent = s.confTeams.length < 2 ? 'Add at least 2 teams below first.' : s.confTeams.length + ' teams picked below.';
    renderTeamPicker('confTeams', '+ Add a team in my conference');
    renderTeamPicker('humanTeams', '+ Add a team run by a person');

    $('#leagueCode').value = s.leagueCode || '';
    $$('input[name="ratingEdits"]').forEach(function (i) { i.checked = i.value === s.ratingEdits; });
    $$('input[name="theme"]').forEach(function (i) { i.checked = i.value === s.theme; });

    // sanctions
    var st = sanctionStatus();
    $('#sanctionNow').textContent = st && !st.expired
      ? 'Right now: ' + st.lvl.name + (st.pending ? ' (starts next season)' : ' · ' + st.left + (st.left === 1 ? ' season left' : ' seasons left'))
      : 'Right now: no sanctions.';
    var sp = $('#sanctionPick');
    if (!sp.options.length) {
      DATA.sanctions.levels.forEach(function (l) { sp.appendChild(el('option', { value: l.id }, esc(l.name))); });
    }
    sp.value = st && !st.expired ? st.lvl.id : 'none';
    $('#sanctionAbout').textContent = (sanctionLevel(sp.value) || {}).about || '';
    $('#sanctionHistory').textContent = DATA.sanctions.history || '';
  }

  function setSetting(key, val) {
    S.settings[key] = val;
    save();
    renderAll();
  }

  function wireSettings() {
    var dlg = $('#settingsDlg');
    dlg.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name === 'version') setSetting('version', t.value);
      else if (t.name === 'dynasty') setSetting('online', t.value === 'online');
      else if (t.id === 'myTeam') {
        dropFromLists(t.value);
        setSetting('myTeam', t.value);
      }
      else if (t.name === 'chaos') setSetting('chaos', t.value);
      else if (t.dataset && t.dataset.table) {
        S.settings.tablesOn[t.dataset.table] = t.checked;
        if (t.dataset.table === 'postseason' && !t.checked) S.postseason = false;
        if (t.dataset.table === 'rivalry' && !t.checked) S.rivalry = false;
        save(); renderAll();
      }
      else if (t.name === 'chaosPick') setSetting('chaosPick', t.value);
      else if (t.dataset && t.dataset.addteam) {
        var list = S.settings[t.dataset.addteam];
        if (t.value && list.indexOf(t.value) === -1) list.push(t.value);
        list.sort(byName);
        save(); renderAll();
      }
      else if (t.name === 'ratingEdits') setSetting('ratingEdits', t.value);
      else if (t.name === 'theme') setSetting('theme', t.value);
      else if (t.id === 'sanctionPick') $('#sanctionAbout').textContent = (sanctionLevel(t.value) || {}).about || '';
    });
    $('#leagueCode').addEventListener('input', function (e) {
      S.settings.leagueCode = e.target.value;
      save();
      renderHint();
    });
    dlg.addEventListener('click', function (e) {
      var t = e.target.closest('[data-unpick]');
      if (t) {
        var name = t.getAttribute('data-unpick');
        var key = t.getAttribute('data-key');
        S.settings[key] = S.settings[key].filter(function (x) { return x !== name; });
        save(); renderAll();
      }
    });
    $('#sanctionApply').addEventListener('click', function () {
      var v = $('#sanctionPick').value;
      applySanction(v, 'settings');
    });
    $('#clearLog').addEventListener('click', function () {
      if (!window.confirm('Clear your whole roll history? This can\'t be undone.')) return;
      S.log = [];
      S.vacated = 0;
      save(); renderAll();
      toast('Roll history cleared.');
    });
    $('#resetAll').addEventListener('click', function () {
      if (!window.confirm('Reset everything? Your settings, season, history and your own events will all be erased from this phone.')) return;
      S = defaults();
      S.seenWelcome = true;
      save();
      closeDialog(dlg);
      $('#result').innerHTML = '';
      renderAll();
      toast('Fresh start.');
    });
  }

  // ---------- new coaching job ----------
  function byName(a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; }
  function dropFromLists(team) {
    ['humanTeams', 'confTeams'].forEach(function (k) {
      S.settings[k] = S.settings[k].filter(function (x) { return x !== team; });
    });
  }
  function openJobDialog() {
    if (!DATA) return;
    var me = S.settings.myTeam;
    teamOptions($('#jobTeam'), 'Pick your new school', me ? [me] : []);
    $('#jobError').textContent = '';
    openDialog('#jobDlg');
  }
  function takeJob(team) {
    var old = S.settings.myTeam;
    // Same conference? Your old school takes your spot on the list. Otherwise start the list over.
    var sameConf = S.settings.confTeams.indexOf(team) !== -1;
    dropFromLists(team);
    if (!sameConf) S.settings.confTeams = [];
    else if (old) S.settings.confTeams = S.settings.confTeams.concat([old]).sort(byName);
    S.settings.myTeam = team;
    // Penalties and old deals belong to the school, not the coach.
    var hadSanctions = !!S.sanction;
    S.sanction = null;
    S.debts = [];
    addNote('New job! ' + (old ? 'Left ' + old + ' for ' + team : 'Took over at ' + team) + '.' +
      (hadSanctions ? ' The sanctions are somebody else\'s problem now.' : ''));
    lastResult = null;
    $('#result').innerHTML = '';
    if (tableOn('newdynasty')) S.tab = 'newdynasty';
    save();
    renderAll();
    toast('Welcome to ' + team + '!' + (S.tab === 'newdynasty' ? ' Roll to see what you walked into.' : ''));
  }
  function wireJob() {
    $$('[data-newjob]').forEach(function (b) { b.addEventListener('click', openJobDialog); });
    $('#jobTake').addEventListener('click', function () {
      var team = $('#jobTeam').value;
      if (!team) { $('#jobError').textContent = 'Pick a school first.'; $('#jobTeam').focus(); return; }
      closeDialog($('#jobDlg'));
      if ($('#settingsDlg').open) closeDialog($('#settingsDlg'));
      takeJob(team);
    });
  }

  // ---------- season / week dialog ----------
  function wireTracker() {
    $('#trackerBtn').addEventListener('click', function () { renderTracker(); openDialog('#trackerDlg'); });
    $('#trackerDlg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-step]');
      if (!b) return;
      var dir = Number(b.getAttribute('data-dir'));
      if (b.getAttribute('data-step') === 'season') {
        S.season = Math.max(1, S.season + dir);
      } else {
        if (S.phase === 'post') {
          if (dir < 0) { S.phase = 'regular'; S.week = REG_WEEKS; S.postseason = false; }
        } else if (dir > 0 && S.week >= REG_WEEKS) {
          S.phase = 'post'; S.postseason = true;
        } else {
          S.week = clamp(S.week + dir, 1, REG_WEEKS);
        }
      }
      var st = sanctionStatus();
      if (st && st.expired) { S.sanction = null; addNote('Sanctions are over.'); }
      save();
      renderAll();
    });
    function confirmNext() {
      if (window.confirm('Start Season ' + (S.season + 1) + '? Week goes back to 1.')) {
        var d = $('#trackerDlg');
        if (d.open) closeDialog(d);
        startNextSeason();
      }
    }
    $('#trackerNextSeason').addEventListener('click', confirmNext);
    $('#nextSeasonBtn').addEventListener('click', confirmNext);
  }

  // ---------- reference ----------
  var refTab = 'gameweek';
  function renderReference() {
    var tabs = $('#refTabs');
    tabs.innerHTML = '';
    DATA.tables.forEach(function (t) {
      var b = el('button', { class: 'tab', type: 'button', role: 'tab', 'aria-selected': String(t.id === refTab) });
      b.textContent = t.short || t.name;
      b.addEventListener('click', function () { refTab = t.id; renderReference(); });
      tabs.appendChild(b);
    });
    var tbl = tableById(refTab);
    var lvl = chaosLevel();
    var note = (tbl ? tbl.when + ' ' : '') + 'Chaos level: ' + lvl.name + '. ' + (lvl.shift ? lvl.about + ' ' : '') +
      'When a slot has more than one event, one is picked at random.';
    if (refTab === 'rivalry') note += ' Rivalry games roll two dice and keep the wilder one.';
    $('#refNote').textContent = note;

    var slots = {};
    DATA.events.filter(function (e) { return e.table === refTab; }).forEach(function (e) {
      var r = effRange(e);
      var k = r[0] + '-' + r[1];
      (slots[k] = slots[k] || { r: r, evs: [] }).evs.push(e);
    });
    var keys = Object.keys(slots).sort(function (a, b) { return slots[a].r[0] - slots[b].r[0]; });
    var html = keys.map(function (k) {
      var s = slots[k];
      var r = s.r;
      var label = r[0] === r[1] ? String(r[0]) : r[0] + '–' + r[1];
      var cls = r[0] === 1 && r[1] <= 2 ? ' b-nat1' : r[1] === 20 && r[0] >= 19 ? ' b-nat20' : '';
      var name = r[0] === 1 && r[1] === 1 ? 'Natural 1 · Catastrophe' : r[0] === 20 ? 'Natural 20 · Divine intervention' :
        r[0] === 1 ? 'Catastrophe' : r[1] === 20 ? 'Divine intervention' :
        bandTone(s.evs[0]) === 'bad' ? 'Bad news' : bandTone(s.evs[0]) === 'good' ? 'Good news' : 'Middle of the road';
      return '<section class="ref-band' + cls + '"><h3><span class="rng">' + esc(label) + '</span>' + esc(name) + '</h3><ul>' +
        s.evs.map(function (e) {
          var extra = [];
          if (!e.onlineSafe) extra.push('Online: needs commissioner OK');
          if (e.sanction) extra.push('Can bring ' + (sanctionLevel(e.sanction) || {}).name + ' sanctions');
          return '<li><strong>' + esc(e.title.replace(/\{(\w+)\}/g, refToken)) + '</strong><span>' +
            esc(e.effect.replace(/\{(\w+)\}/g, refToken)) + (extra.length ? ' (' + esc(extra.join('; ')) + ')' : '') + '</span></li>';
        }).join('') + '</ul></section>';
    }).join('');
    var mine = S.custom.filter(function (c) { return c.table === refTab; });
    if (mine.length) {
      html += '<section class="ref-band"><h3><span class="rng">You</span>Your own events</h3><ul>' + mine.map(function (c) {
        return '<li><strong>' + esc(c.title) + '</strong><span>' + esc(c.effect) + ' (' + (c.tone === 'good' ? 'good' : 'bad') + ')</span></li>';
      }).join('') + '</ul></section>';
    }
    $('#refBody').innerHTML = html;
  }
  function refToken(m, k) {
    return { pos: '[random position]', pos2: '[another position]', team: '[random team]', team2: '[another team]' }[k] || m;
  }

  // ---------- add your own ----------
  function renderAddForm() {
    var sel = $('#addTable');
    var cur = sel.value || S.tab;
    sel.innerHTML = '';
    DATA.tables.forEach(function (t) {
      sel.appendChild(el('option', { value: t.id }, esc(t.name)));
    });
    sel.value = tableById(cur) ? cur : 'gameweek';
    var list = $('#customList');
    list.innerHTML = S.custom.map(function (c) {
      var t = tableById(c.table);
      return '<li><div><div class="c-title">' + esc(c.title) + '</div><div class="c-sub">' + esc(t ? t.name : '') + ' · ' +
        (c.tone === 'good' ? 'Good' : 'Bad') + ' · ' + esc(c.effect) + '</div></div>' +
        '<button class="btn btn-small btn-danger" type="button" data-delcustom="' + esc(c.id) + '">Delete</button></li>';
    }).join('');
    $('#customEmpty').hidden = S.custom.length > 0;
  }
  function wireAddForm() {
    $('#addForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var title = $('#addTitleIn').value.trim();
      var flavor = $('#addFlavor').value.trim();
      var effect = $('#addEffect').value.trim();
      var toneEl = $('input[name="addTone"]:checked');
      var err = $('#addError');
      if (!title) { err.textContent = 'Give your event a name.'; $('#addTitleIn').focus(); return; }
      if (!effect) { err.textContent = 'Say what happens in your game.'; $('#addEffect').focus(); return; }
      err.textContent = '';
      S.custom.push({
        id: 'mine-' + Date.now(),
        custom: true,
        table: $('#addTable').value,
        title: title,
        flavor: flavor || 'Nobody saw this coming.',
        effect: effect,
        tone: toneEl ? toneEl.value : 'bad',
        effectType: 'CUSTOM',
        onlineSafe: true,
        tags: ['custom']
      });
      save();
      $('#addTitleIn').value = '';
      $('#addFlavor').value = '';
      $('#addEffect').value = '';
      renderAddForm();
      toast('Saved! It\'s in the mix now.');
    });
    $('#addDlg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-delcustom]');
      if (!b) return;
      var id = b.getAttribute('data-delcustom');
      var c = S.custom.filter(function (x) { return x.id === id; })[0];
      if (c && window.confirm('Delete "' + c.title + '"?')) {
        S.custom = S.custom.filter(function (x) { return x.id !== id; });
        save();
        renderAddForm();
      }
    });
  }

  // ---------- load error ----------
  function showLoadError(title, items) {
    var box = $('#loadError');
    box.innerHTML = '<h2>' + esc(title) + '</h2>' +
      (items && items.length ? '<ul>' + items.slice(0, 12).map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>' +
        (items.length > 12 ? '<p>…and ' + (items.length - 12) + ' more.</p>' : '') : '');
    box.hidden = false;
  }

  // ---------- render all ----------
  function renderAll() {
    renderTheme();
    renderTracker();
    if (!DATA) return;
    renderTabs();
    renderToggles();
    renderHint();
    renderSanctionBanner();
    renderDebts();
    renderLog();
    if ($('#settingsDlg').open) renderSettings();
  }

  // ---------- events wiring ----------
  function wire() {
    $('#rollBtn').addEventListener('click', roll);
    $('#tabs').addEventListener('keydown', onTabKeys);
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'r' || e.key === 'R') { e.preventDefault(); roll(); }
    });
    $('#postToggle').addEventListener('change', function (e) { S.postseason = e.target.checked; save(); renderHint(); });
    $('#rivalToggle').addEventListener('change', function (e) { S.rivalry = e.target.checked; save(); renderHint(); });

    $('#settingsBtn').addEventListener('click', function () { renderSettings(); openDialog('#settingsDlg'); });
    $('#settingsBtn2').addEventListener('click', function () { renderSettings(); openDialog('#settingsDlg'); });
    $('#refBtn').addEventListener('click', function () { refTab = S.tab === 'gameweek' && S.rivalry ? 'rivalry' : S.tab === 'gameweek' && S.postseason ? 'postseason' : S.tab; renderReference(); openDialog('#refDlg'); });
    $('#addBtn').addEventListener('click', function () { renderAddForm(); openDialog('#addDlg'); });
    $('#copyBtn').addEventListener('click', copyPost);
    $('#welcomeOk').addEventListener('click', function () {
      S.seenWelcome = true; save();
      $('#welcome').hidden = true;
      $('#rollBtn').focus();
    });

    $$('dialog').forEach(function (d) {
      d.addEventListener('click', function (e) {
        if (e.target.closest('[data-close]')) closeDialog(d);
        else if (e.target === d) closeDialog(d); // tap on the dark backdrop
      });
    });

    $('#result').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var offer = b.getAttribute('data-offer');
      if (offer === 'yes') {
        applySanction(b.getAttribute('data-level'), lastResult ? lastResult.table : '');
        $('#offerBox').innerHTML = '<h3>Sanctions applied</h3><p>Check the banner at the top for what you can and can\'t do.</p>';
      } else if (offer === 'no') {
        addNote('Sanctions were offered. Nobody saw anything. 👀');
        save(); renderLog();
        $('#offerBox').innerHTML = '<h3>What sanctions?</h3><p>The compliance office is "looking into it."</p>';
      } else if (offer === 'clear') {
        S.sanction = null;
        addNote('Sanctions ended early. The compliance office was on a cruise.');
        save(); renderAll();
        $('#offerBox').innerHTML = '<h3>Free at last</h3><p>Your sanctions are gone.</p>';
      } else if (b.getAttribute('data-act') === 'reteam') {
        rerollTeams();
      }
    });
    $('#debtBanner').addEventListener('click', function (e) {
      var b = e.target.closest('[data-debt]');
      if (!b) return;
      var id = b.getAttribute('data-debt');
      var d = S.debts.filter(function (x) { return x.id === id; })[0];
      S.debts = S.debts.filter(function (x) { return x.id !== id; });
      if (d) addNote('Paid up: ' + d.text);
      save();
      renderDebts();
      renderLog();
    });

    wireSettings();
    wireTracker();
    wireJob();
    wireAddForm();
  }

  // ---------- start ----------
  function fetchJson(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' (' + r.status + ')');
      return r.json();
    });
  }

  function start() {
    if (!storageWorks()) { canSave = false; $('#saveNote').hidden = false; }
    load();
    renderTheme();
    wire();
    renderTracker();
    if (!S.seenWelcome) $('#welcome').hidden = false;

    Promise.all([fetchJson('data/events.json'), fetchJson('data/teams.json')]).then(function (res) {
      DATA = res[0];
      var teamsDoc = res[1];
      TEAMS = ((teamsDoc && teamsDoc.teams) || []).slice().sort(byName).map(function (t) { return { name: t }; });

      var check = window.DD20Check.validateEvents(DATA);
      badTables = check.badTables;
      if (check.errors.length) {
        showLoadError('Some events have a problem, so those lists are turned off.', check.errors.concat(
          ['If you just edited data/events.json, fix the lines above and reload. Run "node tools/check-events.js" for the full list.']));
        if (!DATA.tables || !DATA.events || !DATA.chaosLevels || !DATA.effectTypes || !DATA.sanctions || !DATA.versions || !DATA.positions) {
          $('#rollBtn').disabled = true;
          return;
        }
      }
      if (check.warnings.length && window.console) console.warn('DYNASTY D20:', check.warnings);
      if (!TEAMS.length) TEAMS = [{ name: 'a random team' }, { name: 'another random team' }];
      renderAll();
    }).catch(function (err) {
      var local = location.protocol === 'file:';
      showLoadError('The event list didn\'t load.', [
        local ? 'This page has to be opened from a website (like GitHub Pages), not straight from a file on your computer. To test on your computer, run "node tools/serve.js" (see CONTRIBUTING.md).' :
          'Check your connection and reload the page.',
        String(err && err.message || err)
      ]);
      $('#rollBtn').disabled = true;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
