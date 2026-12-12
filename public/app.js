(function () {
  'use strict';
  const DATA = window.GAME_DATA;
  const ITEMS = Object.fromEntries(DATA.items.map(i => [i.id, i]));
  const CTX_BY_ID = Object.fromEntries(DATA.contexts.map(c => [c.id, c]));
  const RULES = DATA.rules || Object.fromEntries(DATA.contexts.map(c => [c.id, c.rules]));
  const I18N = window.I18N;
  const AVATARS = window.AVATARS;
  const NICKNAMES = window.NICKNAMES;
  const t = (k, v) => I18N.t(k, v);
  const loc = obj => I18N.loc(obj);

  // ---- Tunables ----
  const START_TIME = 30, GOOD_BONUS = 0.3, BAD_PENALTY = 3.0, ERR_ESCALATE = 2.0, ERR_LOCK_S = 0.35;
  const SCORE_PENALTY = 150, MP_DURATION = 45000, SOLO_CD_STEP_MS = 650;
  const SHIFT_EVERY_S = 10, SHIFT_EVERY_CARDS = 12, SHIFT_DUR = 0.8, SHIFT_SLOW = 0.3;
  const CARD_TIME = { 1: 3.0, 2: 2.5, 4: 2.0, 8: 1.5 };
  const BEST_KEY = 'taboo.best', LEGACY_BEST_KEY = 'culturalShift.best', PLAYER_ID_KEY = 'cs_player_id', AVATAR_KEY = 'taboo_avatar', LEGACY_AVATAR_KEY = 'taboo_avatar_id';
  const NICK_KEY = I18N.KEYS.nick, LEGACY_NICK_KEYS = ['cs_nickname', 'culturalShift.nick'];
  const SOUND_KEY = I18N.KEYS.sound, LEGACY_MUTED_KEY = I18N.KEYS.muted;

  // Seeded RNG (Mulberry32) and the smart deck live in deck.js (shared, deterministic).
  const Deck = window.Deck;
  const newSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2147483646) + 1;

  const $ = id => document.getElementById(id);
  const el = {};
  ['app', 'frame', 'score', 'time', 'timer', 'best', 'combo', 'streakfill', 'pbrow', 'pbfill', 'pbval', 'pblabel', 'banner',
    'stage', 'toast', 'flash', 'overlay', 'result', 'retry', 'leave', 'lb', 'cd', 'podium', 'recap', 'recapwrap',
    'nick', 'code', 'btnSolo', 'btnPublic', 'btnCreate', 'btnJoin', 'menuMsg', 'roomcode', 'plist', 'lobbyInfo', 'lobbyKind',
    'btnCopy', 'btnStart', 'btnLeaveLobby', 'btnProfile', 'profileModal', 'profNick', 'btnMute', 'btnProfClose',
    'langBtns', 'menuBlurb', 'controlsHint', 'controlsHintMobile', 'lblScore', 'lblBest', 'hintL', 'hintR', 'recapTitle',
    'btnGlobalLb', 'lbModal', 'globalList', 'btnLbClose', 'watermark', 'btnMenuAvatar', 'avatarGrid',
    'profBtnAv', 'profBtnLbl', 'tutTop', 'tutBot', 'hint', 'btnRerollMenu', 'btnRerollProf',
    'overlayBar', 'topControls', 'btnLang', 'langMenu', 'topLeftControls', 'btnHelp', 'btnSoundQuick',
    'helpModal', 'btnHelpClose', 'btnCopyLink', 'cardSlot', 'btnGameExit', 'btnGameSound'].forEach(id => el[id] = $(id));
  const screens = { menu: $('s-menu'), lobby: $('s-lobby'), results: $('s-results') };
  function showScreen(name) {
    el.overlay.classList.toggle('hidden', !name);
    el.app.classList.toggle('in-menu', name === 'menu');
    Object.keys(screens).forEach(k => screens[k].classList.toggle('hidden', k !== name));
    const showTop = name === 'menu' || name === 'results';
    if (el.overlayBar) el.overlayBar.classList.toggle('hidden', !showTop);
    const inGame = !name;
    if (el.btnGameExit) el.btnGameExit.classList.toggle('hidden', !inGame);
    if (el.btnGameSound) el.btnGameSound.classList.toggle('hidden', !inGame);
    if (!showTop) { setLangMenu(false); showHelp(false); }
  }

  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY) || localStorage.getItem(LEGACY_BEST_KEY), 10) || 0; } catch (e) {}
  let playerId = '';
  try { playerId = localStorage.getItem(PLAYER_ID_KEY) || ''; } catch (e) {}
  if (!playerId) {
    playerId = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem(PLAYER_ID_KEY, playerId); } catch (e) {}
  }
  let avatarId = 0;
  try {
    const savedAv = localStorage.getItem(AVATAR_KEY);
    const legacyAv = savedAv === null ? localStorage.getItem(LEGACY_AVATAR_KEY) : null;
    if (savedAv !== null) avatarId = AVATARS.normalize(savedAv);
    else if (legacyAv !== null) avatarId = AVATARS.normalize(legacyAv);
    else avatarId = Math.floor(Math.random() * (AVATARS ? AVATARS.COUNT : 12));
    localStorage.setItem(AVATAR_KEY, String(avatarId));
  } catch (e) { avatarId = Math.floor(Math.random() * 12); }

  function renderAvatarUI() {
    if (!AVATARS) return;
    if (el.btnMenuAvatar) el.btnMenuAvatar.innerHTML = AVATARS.svg(avatarId);
    if (el.profBtnAv) el.profBtnAv.innerHTML = AVATARS.svg(avatarId);
    if (el.avatarGrid && el.avatarGrid.querySelectorAll) {
      el.avatarGrid.querySelectorAll('[data-avatar]').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.avatar) === avatarId);
      });
    }
  }
  function setAvatar(id) {
    avatarId = AVATARS ? AVATARS.normalize(id) : 0;
    try { localStorage.setItem(AVATAR_KEY, String(avatarId)); } catch (e) {}
    renderAvatarUI();
  }
  function randomOtherAvatar() {
    const count = AVATARS ? AVATARS.COUNT : 12;
    let next = Math.floor(Math.random() * count);
    if (next === avatarId) next = (next + 1 + Math.floor(Math.random() * (count - 1))) % count;
    setAvatar(next);
    return next;
  }
  function buildAvatarGrid() {
    if (!AVATARS || !el.avatarGrid) return;
    el.avatarGrid.innerHTML = '';
    AVATARS.LIST.forEach(a => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'avatar-opt' + (a.id === avatarId ? ' active' : '');
      btn.dataset.avatar = String(a.id);
      btn.title = a.name;
      btn.innerHTML = AVATARS.svg(a.id);
      el.avatarGrid.appendChild(btn);
    });
  }
  function makeAvatarEl(id, sizeClass) {
    const span = document.createElement('span');
    span.className = sizeClass ? 'avatar-badge ' + sizeClass : 'avatar-badge';
    if (AVATARS) span.innerHTML = AVATARS.svg(id);
    return span;
  }
  const genNick = avoid => NICKNAMES ? NICKNAMES.random(avoid) : 'NOMAD_' + String(1 + Math.floor(Math.random() * 99)).padStart(2, '0');
  let nick = '';
  try {
    nick = localStorage.getItem(NICK_KEY) || '';
    if (!nick) {
      for (const k of LEGACY_NICK_KEYS) { const v = localStorage.getItem(k); if (v) { nick = v; break; } }
    }
  } catch (e) {}
  if (!nick) nick = genNick();
  try { localStorage.setItem(NICK_KEY, nick); } catch (e) {}
  el.nick.value = nick;
  if (el.profNick) el.profNick.value = nick;

  const sanitizeNickLive = raw => String(raw == null ? '' : raw).replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 12);
  function onNickInput(src) {
    const clean = sanitizeNickLive(src.value);
    if (src.value !== clean) src.value = clean;
    const other = src === el.nick ? el.profNick : el.nick;
    if (other && document.activeElement !== other && other.value !== clean) other.value = clean;
    const trimmed = clean.trim();
    if (trimmed) {
      nick = trimmed;
      try { localStorage.setItem(NICK_KEY, trimmed); } catch (e) {}
    }
  }
  function commitNick(raw) {
    const cleaned = sanitizeNickLive(raw).trim();
    const n = cleaned || genNick();
    nick = n;
    if (el.nick && el.nick.value !== n) el.nick.value = n;
    if (el.profNick && el.profNick.value !== n) el.profNick.value = n;
    try { localStorage.setItem(NICK_KEY, n); } catch (e) {}
    return n;
  }
  function rerollNick() {
    const fresh = genNick(nick);
    nick = fresh;
    if (el.nick) el.nick.value = fresh;
    if (el.profNick) el.profNick.value = fresh;
    try { localStorage.setItem(NICK_KEY, fresh); } catch (e) {}
    randomOtherAvatar();
    return fresh;
  }
  const getNick = () => {
    const activeVal = profileOpen && el.profNick ? el.profNick.value : (el.nick ? el.nick.value : nick);
    return commitNick(activeVal);
  };

  let muted = false;
  try {
    const savedSound = localStorage.getItem(SOUND_KEY);
    if (savedSound !== null) muted = savedSound === 'off';
    else muted = localStorage.getItem(LEGACY_MUTED_KEY) === '1';
  } catch (e) {}
  function setMuted(val) {
    muted = !!val;
    try {
      localStorage.setItem(SOUND_KEY, muted ? 'off' : 'on');
      localStorage.setItem(LEGACY_MUTED_KEY, muted ? '1' : '0');
    } catch (e) {}
    updateProfileControls();
  }

  // ---- Audio ----
  let actx = null;
  function audio() {
    if (muted) return null;
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(freq, dur, type, vol, when = 0, endFreq) {
    if (muted) return;
    const a = audio(); if (!a) return;
    const t0 = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];
  const sfx = {
    blip(streak) {
      const f = 261.63 * Math.pow(2, SCALE[Math.min(Math.max(streak - 1, 0), SCALE.length - 1)] / 12);
      tone(f, 0.14, 'square', 0.12); tone(f * 2, 0.08, 'triangle', 0.06);
    },
    error() { tone(90, 0.35, 'sawtooth', 0.28, 0, 45); tone(135, 0.3, 'square', 0.12, 0, 60); },
    shift() { for (let i = 0; i < 2; i++) tone(380, 0.4, 'sawtooth', 0.12, i * 0.4, 1100); },
    beep(hi) { tone(hi ? 880 : 440, 0.12, 'square', 0.1); },
    start() { [0, 4, 7, 12].forEach((s, i) => tone(261.63 * Math.pow(2, s / 12), 0.12, 'square', 0.1, i * 0.06)); },
    over() { [12, 7, 4, 0].forEach((s, i) => tone(261.63 * Math.pow(2, s / 12), 0.2, 'triangle', 0.16, i * 0.12)); }
  };

  // ---- Networking (Cloudflare Workers REST + Durable Object WebSockets) ----
  const API_BASE = (function () {
    if (location.protocol === 'file:') return 'http://localhost:8787';
    return '';
  })();
  const wsUrlForRoom = roomCode => {
    const q = new URLSearchParams(location.search).get('server');
    if (q) return q.replace(/\/$/, '') + '/ws/' + roomCode;
    if (location.protocol === 'file:') return 'ws://localhost:8787/ws/' + roomCode;
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/' + roomCode;
  };
  const Net = {
    ws: null, id: null, offset: 0, room: null, offline: false,
    close() {
      if (Net.ws) {
        const old = Net.ws;
        Net.ws = null;
        try { old.close(1000, 'Closed'); } catch (e) {}
      }
    },
    connectRoom(roomCode) {
      return new Promise(resolve => {
        Net.close();
        const url = wsUrlForRoom(roomCode);
        let attempt = 0;
        const tryOnce = () => {
          attempt++;
          let done = false, ws;
          const fin = ok => {
            if (done) return; done = true; clearTimeout(to);
            if (ok) return resolve(true);
            try { ws.close(); } catch (e) {}
            if (attempt < 3) setTimeout(tryOnce, 500 * attempt); else { Net.ws = null; resolve(false); }
          };
          try { ws = new WebSocket(url); } catch (e) { attempt = 3; return fin(false); }
          const to = setTimeout(() => fin(false), 3000);
          ws.onopen = () => { Net.ws = ws; Net.offline = false; fin(true); };
          ws.onmessage = ev => { try { onMessage(JSON.parse(ev.data)); } catch (e) {} };
          ws.onclose = () => { if (!done) fin(false); else if (Net.ws === ws) { Net.ws = null; onDisconnect(); } };
          ws.onerror = () => {};
        };
        tryOnce();
      });
    },
    send(type, payload) {
      if (Net.ws && Net.ws.readyState === 1) { Net.ws.send(JSON.stringify(Object.assign({ type }, payload))); return true; }
      return false;
    },
    now() { return Date.now() + Net.offset; },
    sync(serverNow) { if (serverNow) Net.offset = serverNow - Date.now(); }
  };

  function submitGlobalScore(score) {
    if (typeof fetch !== 'function') return;
    if (!Number.isInteger(score) || score <= 0 || score > 15000 || score % 50 !== 0) return;
    fetch(API_BASE + '/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId, nickname: getNick(), score, avatarId })
    }).catch(() => {});
  }

  // ---- Game state ----
  const S = { mode: 'menu', multi: false, awaiting: false, tutorial: false, pendingTutorial: false, seed: 1, deck: null, cardIds: [], shownIds: [], ctxIdx: 0,
    time: START_TIME, score: 0, streak: 0, errStreak: 0, lockLeft: 0, mult: 1, ctx: null, prevCtx: null, ctxElapsed: 0, cardsInCtx: 0,
    shifting: false, shiftLeft: 0, cardLeft: 0, cardLimit: 3, mistakes: [],
    startLocal: 0, endLocal: 0, cdStepMs: 1000, rankings: [], finalRankings: null, lastCd: 0 };
  let cur = null;
  let drag = { active: false, id: null, sx: 0, x: 0, moved: false };
  const flyers = [];
  let toastTimer = 0, last = performance.now(), finalizeTimer = 0, profileOpen = false, lbOpen = false, langMenuOpen = false, helpOpen = false;

  const multOf = st => st >= 15 ? 8 : st >= 10 ? 4 : st >= 5 ? 2 : 1;

  // ---- Smart deck (see deck.js): contexts and cards are a pure function of the seed ----
  function setContext(k) {
    S.ctxIdx = k; S.prevCtx = S.ctx; S.ctx = S.deck.ctx(k); S.cardIds = S.deck.cards(k);
    S.cardsInCtx = 0; S.ctxElapsed = 0;
    applyTheme(S.ctx);
  }
  function applyTheme(ctx) {
    if (!ctx) { el.banner.textContent = '--'; return; }
    const c = ctx.color || '#FFFFFF';
    const n = parseInt(c.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    const root = document.documentElement.style;
    root.setProperty('--accent', c); root.setProperty('--ink', lum > 0.55 ? '#000' : '#fff');
    el.banner.textContent = loc(ctx.label);
  }
  function pickItem() {
    const id = S.cardIds[Math.min(S.cardsInCtx, S.cardIds.length - 1)];
    S.shownIds.push(id);
    return ITEMS[id];
  }

  // ---- Cards ----
  function buildCard(item) {
    const wrap = document.createElement('div'); wrap.className = 'wrap';
    wrap.innerHTML = '<div class="card pop"><div class="bar"></div>' + ICON(item.icon) + '<div class="label"></div></div>';
    wrap.querySelector('.label').textContent = loc(item.title);
    (el.cardSlot || el.stage).appendChild(wrap);
    return { item, rule: RULES[S.ctx.id][item.id], ctxId: S.ctx.id, wrap, bar: wrap.querySelector('.bar'), x: 0 };
  }
  function spawn() {
    cur = buildCard(pickItem());
    S.cardLimit = CARD_TIME[S.mult]; S.cardLeft = S.cardLimit;
    place(cur.wrap, 0, 0, 0);
  }
  function place(w, x, y, r) { w.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) rotate(${r}deg)`; }
  let gridKickTimer = 0;
  function kickGrid(dir) {
    if (typeof document === 'undefined' || !document.body || !document.body.style) return;
    const shift = dir === 'right' ? '8px' : '-8px';
    document.body.style.setProperty('--gx', shift);
    clearTimeout(gridKickTimer);
    gridKickTimer = setTimeout(() => {
      if (document.body && document.body.style) document.body.style.setProperty('--gx', '0px');
    }, 150);
  }
  function fly(card, dir, ok) {
    card.wrap.classList.add(ok ? 'fly-ok' : 'fly-no');
    if (dir === 'left' || dir === 'right') {
      kickGrid(dir);
      const cardEl = card.wrap.querySelector && card.wrap.querySelector('.card');
      if (cardEl) {
        const st = document.createElement('div');
        st.className = 'stamp ' + (dir === 'right' ? 'norm' : 'taboo');
        st.textContent = dir === 'right' ? t('norm') : t('taboo');
        cardEl.appendChild(st);
      }
    }
    const sign = dir === 'right' ? 1 : -1;
    const tilt = dir === 'down' ? 0 : sign * 14;
    const f = { w: card.wrap, x: card.x, y: 0, vx: sign * window.innerWidth * 2.4, vy: -120, r: tilt, vr: sign * 180, life: 0 };
    if (dir === 'down') { f.vx = 0; f.vy = 1400; f.vr = 40; }
    place(f.w, f.x, f.y, f.r);
    flyers.push(f);
  }
  function stepFlyers(dt) {
    for (let i = flyers.length - 1; i >= 0; i--) {
      const f = flyers[i]; f.life += dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.r += f.vr * dt;
      place(f.w, f.x, f.y, f.r);
      if (f.life > 0.6) { f.w.remove(); flyers.splice(i, 1); }
    }
  }
  function clearCards() {
    flyers.forEach(f => f.w.remove()); flyers.length = 0;
    if (cur) { cur.wrap.remove(); cur = null; }
  }

  function setTutorial(on) {
    S.tutorial = !!on;
    if (el.tutTop) { el.tutTop.textContent = t('tutStep1'); el.tutTop.classList.toggle('hidden', !S.tutorial); }
    if (el.tutBot) { el.tutBot.textContent = t('tutStep2'); el.tutBot.classList.toggle('hidden', !S.tutorial); }
  }
  function bannerCallout() {
    if (!el.banner) return;
    el.banner.classList.remove('callout');
    void el.banner.offsetWidth;
    el.banner.classList.add('callout');
  }

  // ---- Run lifecycle ----
  function startRun(opts) {
    showProfile(false);
    clearTimeout(finalizeTimer);
    clearCards();
    const seed = opts.seed || newSeed();
    rememberSoloRun();   // an abandoned solo run still feeds the cross-run cooldown
    // Multiplayer decks must be identical for everyone, so only solo runs inherit the cross-run cooldown.
    Object.assign(S, { multi: !!opts.multi, seed, deck: Deck.create(window.GAME_DATA, seed, opts.multi ? [] : Deck.getCarry()),
      shownIds: [], ctx: null, prevCtx: null, ctxIdx: 0,
      time: opts.multi ? MP_DURATION / 1000 : START_TIME, score: 0, streak: 0, errStreak: 0, lockLeft: 0, mult: 1, shifting: false, shiftLeft: 0,
      mistakes: [], finalRankings: null, rankings: [], lastCd: 0, awaiting: false, pendingTutorial: false });
    setContext(0);
    setTutorial(false);
    S.pendingTutorial = !S.multi && best === 0;
    rememberedRun = S.multi;
    drag.active = false;
    el.toast.classList.remove('show');
    el.pbrow.classList.toggle('hidden', S.multi);
    el.lb.classList.toggle('hidden', !S.multi);
    el.lb.innerHTML = '';
    showScreen(null);
    if (el.hint) el.hint.classList.add('locked');
    S.mode = 'countdown';
    el.cd.classList.remove('hidden');
    if (S.multi) {
      S.cdStepMs = 1000;
      S.startLocal = opts.startLocal; S.endLocal = opts.startLocal + MP_DURATION;
    } else {
      S.cdStepMs = SOLO_CD_STEP_MS;
      S.startLocal = Date.now() + 3 * SOLO_CD_STEP_MS;
      S.lastCd = 3;
      el.cd.textContent = '3';
      el.cd.classList.remove('pop'); void el.cd.offsetWidth; el.cd.classList.add('pop');
      sfx.beep(false);
    }
    bannerCallout();
    hud(true);
  }

  function themeFlash() {
    el.frame.classList.remove('flash'); void el.frame.offsetWidth; el.frame.classList.add('flash');
    el.app.classList.remove('hshake'); void el.app.offsetWidth; el.app.classList.add('hshake');
    el.banner.classList.remove('glitch', 'callout'); void el.banner.offsetWidth; el.banner.classList.add('callout');
  }
  function startShift() {
    S.shifting = true; S.shiftLeft = SHIFT_DUR;
    if (cur) { fly(cur, 'down', true); cur = null; }
    setContext(S.ctxIdx + 1);
    themeFlash(); sfx.shift();
  }
  function endShift() { S.shifting = false; spawn(); }

  function flashRed() { el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on'); }
  function shake() { el.app.classList.remove('shake'); void el.app.offsetWidth; el.app.classList.add('shake'); }
  function toast(msg, good) {
    el.toast.firstElementChild.textContent = msg; el.toast.classList.toggle('good', !!good); el.toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1600);
  }

  function sort(dir) {
    if (S.mode !== 'play' || S.shifting || S.lockLeft > 0 || !cur) return;
    if (S.tutorial) setTutorial(false);
    const c = cur; cur = null;
    const ok = (dir === 'right') === c.rule.accept;
    fly(c, dir, ok);
    S.cardsInCtx++;
    if (ok) {
      S.score += 100 * S.mult; S.streak++; S.errStreak = 0;
      if (!S.multi) S.time += GOOD_BONUS;
      const nm = multOf(S.streak);
      if (nm !== S.mult) {
        S.mult = nm; popCombo();
        if (nm === 8 && S.multi) {
          markDirty(true);
          Net.send('TRIGGER_SABOTAGE', { roomCode: Net.room && Net.room.roomCode });
          toast(t('sabotageSent'), true);
        }
      }
      sfx.blip(S.streak);
    } else mistake(c, 'WRONG');
    if (S.mode !== 'play') return;
    afterCard();
    if (S.multi) markDirty();
  }

  function mistake(c, tag) {
    S.streak = 0; S.mult = 1; S.errStreak++;
    S.lockLeft = ERR_LOCK_S;
    if (el.hint) el.hint.classList.add('locked');
    const ctxObj = CTX_BY_ID[c.ctxId];
    const verdict = c.rule.accept ? t('norm') : t('taboo');
    S.mistakes.push({
      ctxId: c.ctxId, itemId: c.item.id, accept: c.rule.accept,
      ctx: loc(ctxObj.label), title: loc(c.item.title), verdict, note: loc(c.rule.note)
    });
    S.score = Math.max(0, S.score - SCORE_PENALTY);
    let pen = ' (-' + SCORE_PENALTY;
    if (!S.multi) {
      const timePen = BAD_PENALTY + Math.min(S.errStreak - 1, 2) * ERR_ESCALATE;
      S.time -= timePen;
      pen += ', -' + timePen.toFixed(1) + 's';
    }
    pen += ')';
    sfx.error(); flashRed(); shake();
    toast((tag === 'SLOW' ? t('tooSlow') + ' ' : '') + loc(c.item.title) + ' = ' + loc(c.rule.note) + ' (' + verdict + ')' + pen);
    if (!S.multi && S.time <= 0) { S.time = 0; gameOver(); }
  }

  function afterCard() {
    const batchDone = S.cardsInCtx >= S.cardIds.length || S.cardsInCtx >= SHIFT_EVERY_CARDS;
    if (S.ctxElapsed >= SHIFT_EVERY_S || batchDone) startShift();
    else spawn();
    hud();
  }

  function popCombo() { el.combo.classList.remove('pop'); void el.combo.offsetWidth; el.combo.classList.add('pop'); }

  // ---- Multiplayer sync (throttled 250ms) ----
  let lastSync = 0, syncTimer = 0;
  function sendSync() {
    lastSync = Date.now(); syncTimer = 0;
    Net.send('SYNC_STATE', { roomCode: Net.room && Net.room.roomCode, score: S.score, combo: S.mult });
  }
  function markDirty(now) {
    if (!S.multi || !Net.ws) return;
    const wait = 250 - (Date.now() - lastSync);
    if (now || wait <= 0) { clearTimeout(syncTimer); sendSync(); }
    else if (!syncTimer) syncTimer = setTimeout(sendSync, wait);
  }

  // ---- End of run ----
  function recapInto(ul) {
    ul.innerHTML = '';
    const seen = new Set(), picks = [];
    for (let i = S.mistakes.length - 1; i >= 0 && picks.length < 3; i--) {
      const m = S.mistakes[i], key = m.ctxId + '|' + m.itemId;
      if (!seen.has(key)) { seen.add(key); picks.push(m); }
    }
    if (!picks.length) {
      const li = document.createElement('li'); li.className = 'none'; li.textContent = t('flawless'); ul.appendChild(li); return;
    }
    picks.forEach(m => {
      const ctxObj = CTX_BY_ID[m.ctxId], itemObj = ITEMS[m.itemId], ruleObj = RULES[m.ctxId][m.itemId];
      const li = document.createElement('li');
      li.textContent = loc(ctxObj.label) + ': ' + loc(itemObj.title) + ' \u2192 ' + (m.accept ? t('norm') : t('taboo'));
      const s = document.createElement('small'); s.textContent = loc(ruleObj.note); li.appendChild(s);
      ul.appendChild(li);
    });
  }

  let rememberedRun = true;
  function rememberSoloRun() {
    if (!rememberedRun && !S.multi) Deck.remember(S.shownIds);
    rememberedRun = true;
  }

  function gameOver() {
    clearCards(); sfx.over();
    rememberSoloRun();
    submitGlobalScore(S.score);
    S.mode = 'over'; el.cd.classList.add('hidden');
    if (S.multi) {
      markDirty(true);
      el.time.textContent = '0.0'; el.timer.classList.remove('low');
      showResults();
      finalizeTimer = setTimeout(() => { if (!S.finalRankings) { S.finalRankings = localRankings(); showResults(); } }, 4000);
    } else {
      showResults();
    }
    hud(true);
  }

  function localRankings() {
    return S.rankings.length ? S.rankings.map(r => r.id === Net.id ? Object.assign({}, r, { score: S.score }) : r)
      : [{ id: Net.id || 'me', nickname: getNick(), score: S.score, combo: 1 }];
  }

  function showResults() {
    showScreen('results');
    recapInto(el.recap);
    if (!S.multi) {
      const nb = S.score > best;
      if (nb) { best = S.score; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) {} }
      el.result.innerHTML = '<div class="sub">' + t('finalScore') + '</div><div class="big">' + S.score + '</div>' +
        (nb ? '<div class="nb">' + t('newPersonalBest') + '</div>' : '<div class="sub">' + t('best') + ' ' + best + '</div>');
      el.podium.classList.add('hidden');
      el.retry.textContent = t('retry'); el.leave.textContent = t('menu'); el.retry.disabled = false;
      return;
    }
    el.podium.classList.remove('hidden');
    const ranks = S.finalRankings;
    el.result.innerHTML = '<div class="sub">' + (ranks ? t('finalStandings') : t('finalizing')) + '</div><div class="big">' + S.score + '</div>';
    el.podium.innerHTML = '';
    (ranks || []).forEach((r, i) => {
      const li = document.createElement('li');
      if (i === 0) li.classList.add('win'); if (r.id === Net.id) li.classList.add('me');
      const a = document.createElement('span'); a.className = 'rk'; a.textContent = '#' + (i + 1);
      const av = makeAvatarEl(r.avatarId, '');
      const b = document.createElement('span'); b.className = 'nm'; b.textContent = (i === 0 ? '\u2605 ' : '') + r.nickname + (r.disconnected ? ' ' + t('leftTag') : '');
      const c = document.createElement('span'); c.textContent = r.score;
      li.append(a, av, b, c); el.podium.appendChild(li);
    });
    el.retry.textContent = t('playAgain'); el.leave.textContent = t('leave');
    el.retry.disabled = !ranks || !Net.ws;
  }

  // ---- HUD ----
  let lastHud = '';
  function hud(force) {
    const tm = Math.max(0, S.time);
    el.time.textContent = tm.toFixed(1);
    el.timer.classList.toggle('low', tm < 8 && (S.mode === 'play'));
    const sig = S.score + '|' + S.mult + '|' + S.streak + '|' + best + '|' + S.multi + '|' + I18N.getLang();
    if (force || sig !== lastHud) {
      lastHud = sig;
      el.score.textContent = S.score;
      el.combo.textContent = 'x' + S.mult; el.combo.classList.toggle('hot', S.mult > 1);
      if (el.watermark) el.watermark.textContent = (S.mode === 'play' && S.mult >= 2) ? 'x' + S.mult : '';
      el.best.textContent = Math.max(best, S.multi ? 0 : S.score);
      el.streakfill.style.width = (S.mult >= 8 ? 100 : (S.streak % 5) / 5 * 100) + '%';
      if (best > 0) {
        const p = Math.min(100, S.score / best * 100), beat = S.score > best;
        el.pbfill.style.width = p + '%'; el.pbfill.classList.toggle('beat', S.score >= best && S.score > 0);
        el.pblabel.textContent = beat ? t('newPersonalBest') : t('personalBest');
        el.pbval.textContent = Math.min(S.score, best) + ' / ' + best;
      } else { el.pbfill.style.width = '100%'; el.pbfill.classList.add('beat'); el.pblabel.textContent = t('noBestYet'); el.pbval.textContent = ''; }
      if (S.multi) renderLB();
    }
  }

  function renderLB() {
    const list = S.rankings.length ? S.rankings.slice() : [{ id: Net.id, nickname: getNick(), score: S.score, avatarId }];
    const meIdx = list.findIndex(r => r.id === Net.id);
    if (meIdx >= 0) list[meIdx] = Object.assign({}, list[meIdx], { score: S.score, avatarId });
    list.sort((a, b) => b.score - a.score);
    const rows = list.slice(0, 5).map((r, i) => ({ r, i }));
    const mi = list.findIndex(r => r.id === Net.id);
    if (mi >= 5) rows.push({ r: list[mi], i: mi });
    el.lb.innerHTML = '';
    rows.forEach(({ r, i }) => {
      const li = document.createElement('li');
      if (r.id === Net.id) li.className = 'me'; else if (r.disconnected) li.className = 'off';
      const a = document.createElement('span'); a.className = 'rk'; a.textContent = i + 1;
      const av = makeAvatarEl(r.avatarId, 'sm');
      const b = document.createElement('span'); b.className = 'nm'; b.textContent = r.nickname.slice(0, 10);
      const c = document.createElement('span'); c.textContent = r.score;
      li.append(a, av, b, c); el.lb.appendChild(li);
    });
    if (Net.offline) { const li = document.createElement('li'); li.textContent = t('offline'); el.lb.appendChild(li); }
  }

  // ---- Main loop ----
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (S.mode === 'countdown') {
      const rem = S.startLocal - Date.now();
      if (rem <= 0) {
        S.mode = 'play';
        el.cd.classList.add('hidden');
        if (el.hint) el.hint.classList.remove('locked');
        if (S.pendingTutorial) { setTutorial(true); S.pendingTutorial = false; }
        spawn();
        sfx.beep(true);
        if (S.multi) bannerCallout();
      } else {
        const n = Math.min(3, Math.ceil(rem / (S.cdStepMs || 1000)));
        if (n !== S.lastCd) {
          S.lastCd = n;
          el.cd.textContent = n;
          el.cd.classList.remove('pop'); void el.cd.offsetWidth; el.cd.classList.add('pop');
          sfx.beep(false);
        }
      }
    } else if (S.mode === 'play') {
      if (S.tutorial) {
        if (cur) { cur.bar.style.transform = 'scaleX(1)'; cur.bar.classList.remove('warn'); }
        hud();
      } else {
        if (S.multi) {
          S.time = (S.endLocal - Date.now()) / 1000;
          if (S.time <= 0) { S.time = 0; gameOver(); }
        } else {
          S.time -= dt * (S.shifting ? SHIFT_SLOW : 1);
          if (S.time <= 0) { S.time = 0; gameOver(); }
        }
        if (S.mode === 'play') {
          if (S.lockLeft > 0) {
            S.lockLeft = Math.max(0, S.lockLeft - dt);
            if (S.lockLeft === 0 && el.hint) el.hint.classList.remove('locked');
          }
          if (S.shifting) { S.shiftLeft -= dt; if (S.shiftLeft <= 0) endShift(); }
          else {
            S.ctxElapsed += dt; S.cardLeft -= dt;
            if (cur) {
              const p = Math.max(0, S.cardLeft / S.cardLimit);
              cur.bar.style.transform = 'scaleX(' + p + ')'; cur.bar.classList.toggle('warn', p < 0.3);
            }
            if (S.cardLeft <= 0 && cur) {
              const c = cur; cur = null; fly(c, 'down', false); S.cardsInCtx++;
              mistake(c, 'SLOW'); if (S.mode === 'play') { afterCard(); if (S.multi) markDirty(); }
            } else if (S.mode === 'play' && !cur && S.ctxElapsed >= SHIFT_EVERY_S) startShift();
          }
          hud();
        }
      }
    } else if (S.mode === 'lobby') updateLobbyCountdown();

    if (cur) {
      if (!drag.active) cur.x *= Math.pow(0.001, dt);
      place(cur.wrap, cur.x, 0, cur.x * 0.05);
    }
    stepFlyers(dt);
    requestAnimationFrame(frame);
  }

  // ---- Lobby UI ----
  function renderLobby(m) {
    Net.room = m; Net.sync(m.serverNow);
    S.mode = 'lobby'; S.awaiting = false;
    showScreen('lobby');
    el.roomcode.textContent = m.isPublic ? t('publicLobby') : t('roomPrefix') + ' ' + m.roomCode;
    el.roomcode.style.fontSize = m.isPublic ? 'clamp(28px, 8vw, 56px)' : '';
    el.btnCopy.classList.toggle('hidden', m.isPublic);
    el.btnCopy.textContent = t('copyCode');
    if (el.btnCopyLink) { el.btnCopyLink.classList.toggle('hidden', m.isPublic); el.btnCopyLink.textContent = t('copyInvite'); }
    el.lobbyKind.textContent = m.isPublic ? t('publicMatchmaking') : t('privateRoom');
    el.plist.innerHTML = '';
    m.players.forEach(p => {
      const li = document.createElement('li');
      if (p.isHost) li.classList.add('host'); if (p.id === Net.id) li.classList.add('me');
      const av = makeAvatarEl(p.avatarId, '');
      const txt = document.createElement('span');
      txt.textContent = (p.isHost ? t('hostTag') + ' ' : '') + p.nickname + (p.id === Net.id ? ' ' + t('youTag') : '');
      li.append(av, txt);
      el.plist.appendChild(li);
    });
    const amHost = m.hostId === Net.id;
    el.btnStart.classList.toggle('hidden', m.isPublic);
    el.btnStart.disabled = !amHost;
    el.btnStart.textContent = amHost ? t('startMatch') : t('waitingHost');
    updateLobbyCountdown();
  }
  function updateLobbyCountdown() {
    const m = Net.room; if (!m) return;
    let txt;
    if (m.isPublic) {
      if (m.startsAt) txt = t('matchStartsIn', { s: Math.max(0, Math.ceil((m.startsAt - Net.now()) / 1000)) });
      else txt = t('waitingPlayers', { n: m.players.length });
    } else txt = m.players.length === 1 ? t('playerConnectedOne') : t('playersConnected', { n: m.players.length });
    if (el.lobbyInfo.textContent !== txt) el.lobbyInfo.textContent = txt;
  }

  function toMenu(msg) {
    clearTimeout(finalizeTimer); clearTimeout(toastTimer); clearTimeout(gridKickTimer); clearTimeout(syncTimer);
    syncTimer = 0; clearCards();
    setTutorial(false);
    Net.close();
    drag = { active: false, id: null, sx: 0, x: 0, moved: false };
    tint(0);
    if (el.toast) el.toast.classList.remove('show');
    if (el.hint) el.hint.classList.remove('locked');
    S.mode = 'menu'; S.multi = false; S.awaiting = false; S.shifting = false; S.shiftLeft = 0;
    S.lockLeft = 0; S.errStreak = 0; S.pendingTutorial = false; S.lastCd = 0; Net.room = null;
    el.pbrow.classList.remove('hidden'); el.lb.classList.add('hidden'); el.cd.classList.add('hidden');
    S.time = START_TIME; S.score = 0; S.streak = 0; S.mult = 1; hud(true);
    el.menuMsg.textContent = msg || '';
    showScreen('menu');
  }

  function exitRun() {
    if (S.mode !== 'play' && S.mode !== 'countdown') return;
    rememberSoloRun();
    if (S.multi) Net.send('LEAVE_ROOM');
    toMenu('');
  }

  function fallbackOfflineSolo() {
    el.menuMsg.textContent = t('serverOfflineSolo');
    Net.offline = true;
    setTimeout(() => { if (S.mode === 'menu') startRun({ multi: false }); }, 900);
  }

  async function joinRoomByCode(roomCode, nickname) {
    audio();
    el.menuMsg.style.color = ''; el.menuMsg.textContent = t('connecting');
    const ok = await Net.connectRoom(roomCode);
    if (!ok) { fallbackOfflineSolo(); return; }
    el.menuMsg.textContent = '';
    S.awaiting = true;
    Net.send('JOIN', { nickname, avatarId });
  }

  async function requestAndJoinRoom(endpoint, nickname) {
    audio();
    el.menuMsg.style.color = ''; el.menuMsg.textContent = t('connecting');
    try {
      const res = await fetch(API_BASE + endpoint, { method: 'POST' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !data.roomCode) throw new Error('No roomCode');
      await joinRoomByCode(data.roomCode, nickname);
    } catch (e) {
      fallbackOfflineSolo();
    }
  }

  async function showGlobalLb(open) {
    lbOpen = !!open;
    if (!el.lbModal) return;
    el.lbModal.classList.toggle('hidden', !lbOpen);
    if (!lbOpen || !el.globalList) return;
    el.globalList.innerHTML = '<li class="empty">' + t('loading') + '</li>';
    try {
      const res = await fetch(API_BASE + '/api/leaderboard');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const rows = (data && data.leaderboard) || [];
      el.globalList.innerHTML = '';
      if (!rows.length) {
        const li = document.createElement('li'); li.className = 'empty'; li.textContent = t('noScoresYet');
        el.globalList.appendChild(li); return;
      }
      rows.forEach((r, i) => {
        const li = document.createElement('li');
        if (i === 0) li.classList.add('win');
        if (r.player_id === playerId) li.classList.add('me');
        const a = document.createElement('span'); a.className = 'rk'; a.textContent = '#' + (i + 1);
        const av = makeAvatarEl(r.avatar_id, '');
        const b = document.createElement('span'); b.className = 'nm'; b.textContent = (i === 0 ? '\u2605 ' : '') + r.nickname;
        const c = document.createElement('span'); c.textContent = r.best_score;
        li.append(a, av, b, c);
        el.globalList.appendChild(li);
      });
    } catch (e) {
      el.globalList.innerHTML = '<li class="empty">' + t('offline') + '</li>';
    }
  }

  // ---- Server messages ----
  function onMessage(m) {
    switch (m.type) {
      case 'WELCOME': Net.id = m.id; Net.sync(m.serverNow); break;
      case 'LOBBY_STATE':
        if (S.mode === 'lobby' || S.awaiting) renderLobby(m);
        break;
      case 'MATCH_START':
        if (S.mode === 'lobby' || S.awaiting) {
          Net.sync(m.serverNow);
          startRun({ multi: true, seed: m.seed, startLocal: m.startAt - Net.offset });
        }
        break;
      case 'LEADERBOARD_UPDATE':
        S.rankings = m.rankings; if (S.multi && S.mode !== 'menu') renderLB();
        break;
      case 'FORCE_SHIFT':
        if (S.multi && S.mode === 'play' && !S.shifting) {
          toast(t('sabotagedBy', { name: m.from || t('rival') }));
          startShift();
        }
        break;
      case 'MATCH_END':
        if (S.multi && (S.mode === 'over' || S.mode === 'play')) {
          S.rankings = m.rankings; S.finalRankings = m.rankings;
          if (S.mode === 'play') gameOver(); else showResults();
        }
        break;
      case 'ERROR':
        S.awaiting = false;
        if (S.mode === 'menu') { el.menuMsg.style.color = ''; el.menuMsg.textContent = I18N.translateServerError(m.message); }
        else if (S.mode === 'lobby') el.lobbyInfo.textContent = I18N.translateServerError(m.message);
        break;
    }
  }
  function onDisconnect() {
    if (S.mode === 'lobby' || S.awaiting) { toMenu(t('connectionLost')); return; }
    if (S.multi) {   // keep playing the seeded run locally; results fall back to local score
      Net.offline = true; renderLB();
      if (S.mode === 'over' && !S.finalRankings) { S.finalRankings = localRankings(); showResults(); }
    }
  }

  // ---- Profile modal & live i18n ----
  function setLangMenu(open) {
    langMenuOpen = !!open;
    if (el.langMenu) el.langMenu.classList.toggle('hidden', !langMenuOpen);
    if (el.btnLang && el.btnLang.setAttribute) el.btnLang.setAttribute('aria-expanded', langMenuOpen ? 'true' : 'false');
  }

  function updateProfileControls() {
    const active = I18N.getLang();
    [el.langBtns, el.langMenu].forEach(box => {
      if (box && box.querySelectorAll) {
        box.querySelectorAll('[data-lang]').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.lang === active);
        });
      }
    });
    if (el.btnLang) el.btnLang.textContent = t('langBtn');
    if (el.btnMute) {
      el.btnMute.textContent = muted ? t('soundOff') : t('soundOn');
      el.btnMute.classList.toggle('muted', muted);
    }
    [el.btnSoundQuick, el.btnGameSound].forEach(btn => {
      if (!btn) return;
      btn.textContent = muted ? '🔇' : '🔊';
      btn.classList.toggle('muted', muted);
    });
  }

  function showHelp(open) {
    helpOpen = !!open;
    if (el.helpModal) el.helpModal.classList.toggle('hidden', !helpOpen);
  }

  function showProfile(open) {
    profileOpen = !!open;
    if (!el.profileModal) return;
    el.profileModal.classList.toggle('hidden', !profileOpen);
    if (profileOpen) {
      if (el.profNick) el.profNick.value = el.nick ? el.nick.value : nick;
      updateProfileControls();
    } else if (el.profNick) {
      commitNick(el.profNick.value);
    }
  }

  function applyI18n() {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = I18N.getLang();
    }
    if (typeof document !== 'undefined' && document.querySelectorAll) {
      document.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = t(node.dataset.i18n); });
      document.querySelectorAll('[data-i18n-placeholder]').forEach(node => { node.placeholder = t(node.dataset.i18nPlaceholder); });
    }
    if (el.menuBlurb) el.menuBlurb.innerHTML = t('menuBlurb');
    if (el.controlsHint) el.controlsHint.textContent = t('controlsHint');
    if (el.controlsHintMobile) el.controlsHintMobile.textContent = t('controlsHintMobile');
    if (el.hintL) el.hintL.innerHTML = '← ' + t('taboo') + '<kbd>A</kbd>';
    if (el.hintR) el.hintR.innerHTML = '<kbd>D</kbd>' + t('norm') + ' →';
    if (el.profBtnLbl) el.profBtnLbl.textContent = t('profileBtn');
    else if (el.btnProfile) el.btnProfile.textContent = t('profileBtn');
    if (el.tutTop) el.tutTop.textContent = t('tutStep1');
    if (el.tutBot) el.tutBot.textContent = t('tutStep2');
    if (el.recapTitle) el.recapTitle.textContent = t('mistakeRecap');
    updateProfileControls();
    applyTheme(S.ctx);
    if (cur && cur.wrap && cur.wrap.querySelector) {
      const lbl = cur.wrap.querySelector('.label');
      if (lbl) lbl.textContent = loc(cur.item.title);
    }
    if (S.mode === 'lobby' && Net.room) renderLobby(Net.room);
    if (S.mode === 'over') showResults();
    hud(true);
  }

  function setLang(lang) {
    I18N.setLang(lang);
    applyI18n();
  }

  // ---- Input ----
  const typing = e => e.target && e.target.tagName === 'INPUT';
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && langMenuOpen) { e.preventDefault(); setLangMenu(false); return; }
    if (e.key === 'Escape' && helpOpen) { e.preventDefault(); showHelp(false); return; }
    if (e.key === 'Escape' && profileOpen) { e.preventDefault(); showProfile(false); return; }
    if (e.key === 'Escape' && lbOpen) { e.preventDefault(); showGlobalLb(false); return; }
    if (e.key === 'Escape' && (S.mode === 'play' || S.mode === 'countdown')) { e.preventDefault(); exitRun(); return; }
    if (typing(e)) {
      if (e.key === 'Enter' && e.target === el.code) el.btnJoin.click();
      if (e.key === 'Enter' && e.target === el.profNick) showProfile(false);
      return;
    }
    if (profileOpen || lbOpen || helpOpen) return;
    if (e.repeat) return;
    const k = e.key;
    if (k === ' ' || k === 'Spacebar') {
      e.preventDefault();
      if (S.mode === 'menu') startRun({ multi: false });
      else if (!S.multi && (S.mode === 'play' || S.mode === 'over' || S.mode === 'countdown')) startRun({ multi: false });
      else if (S.multi && S.mode === 'over' && !el.retry.disabled) el.retry.click();
      return;
    }
    if (S.mode !== 'play' || S.lockLeft > 0) return;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); flashActionBtn('left'); sort('left'); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); flashActionBtn('right'); sort('right'); }
  });
  function flashActionBtn(dir) {
    const btn = dir === 'left' ? el.hintL : el.hintR;
    if (!btn || !btn.classList) return;
    btn.classList.add('pressed');
    setTimeout(() => btn.classList.remove('pressed'), 110);
  }
  function bindActionBtn(btn, dir) {
    if (!btn) return;
    const fire = e => {
      e.preventDefault();
      if (S.mode !== 'play' || S.lockLeft > 0) return;
      audio();
      flashActionBtn(dir);
      sort(dir);
    };
    btn.addEventListener('pointerdown', fire);
    btn.addEventListener('click', e => e.preventDefault());
  }
  bindActionBtn(el.hintL, 'left');
  bindActionBtn(el.hintR, 'right');
  function tint(x) { el.stage.classList.toggle('tintL', x < -20); el.stage.classList.toggle('tintR', x > 20); }
  el.stage.addEventListener('pointerdown', e => {
    if (S.mode !== 'play' || S.lockLeft > 0 || drag.active) return;
    audio();
    drag = { active: true, id: e.pointerId, sx: e.clientX, x: 0, moved: false };
    el.stage.setPointerCapture(e.pointerId);
  });
  el.stage.addEventListener('pointermove', e => {
    if (!drag.active || e.pointerId !== drag.id) return;
    drag.x = e.clientX - drag.sx;
    if (Math.abs(drag.x) > 10) drag.moved = true;
    if (drag.moved && cur) { cur.x = drag.x; tint(drag.x); }
  });
  function release(e) {
    if (!drag.active || e.pointerId !== drag.id) return;
    const d = drag; drag = { active: false, id: null, sx: 0, x: 0, moved: false };
    tint(0);
    if (S.mode !== 'play') return;
    if (d.moved) { if (Math.abs(d.x) > 50) sort(d.x > 0 ? 'right' : 'left'); }
    else sort(e.clientX < window.innerWidth / 2 ? 'left' : 'right');
  }
  el.stage.addEventListener('pointerup', release);
  el.stage.addEventListener('pointercancel', () => { if (drag.active) { drag.active = false; tint(0); } });
  document.addEventListener('contextmenu', e => e.preventDefault());

  // Menu / lobby / results / profile buttons
  el.nick.addEventListener('input', () => onNickInput(el.nick));
  el.nick.addEventListener('blur', () => commitNick(el.nick.value));
  if (el.profNick) {
    el.profNick.addEventListener('input', () => onNickInput(el.profNick));
    el.profNick.addEventListener('blur', () => commitNick(el.profNick.value));
  }
  if (el.btnRerollMenu) el.btnRerollMenu.addEventListener('click', () => { audio(); rerollNick(); });
  if (el.btnRerollProf) el.btnRerollProf.addEventListener('click', () => { audio(); rerollNick(); });
  if (el.btnLang) {
    el.btnLang.addEventListener('click', e => {
      e.stopPropagation();
      setLangMenu(!langMenuOpen);
    });
  }
  if (el.langMenu) {
    el.langMenu.addEventListener('click', e => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-lang]') : null;
      if (btn && btn.dataset.lang) { setLang(btn.dataset.lang); setLangMenu(false); }
    });
  }
  document.addEventListener('click', e => {
    if (langMenuOpen && el.langMenu && el.btnLang && !el.langMenu.contains(e.target) && !el.btnLang.contains(e.target)) {
      setLangMenu(false);
    }
  });
  if (el.btnHelp) el.btnHelp.addEventListener('click', () => { setLangMenu(false); showHelp(true); });
  if (el.btnHelpClose) el.btnHelpClose.addEventListener('click', () => showHelp(false));
  if (el.helpModal) el.helpModal.addEventListener('click', e => { if (e.target === el.helpModal) showHelp(false); });
  if (el.btnSoundQuick) el.btnSoundQuick.addEventListener('click', () => { setMuted(!muted); if (!muted) sfx.beep(true); });
  if (el.btnGameSound) el.btnGameSound.addEventListener('click', e => { e.stopPropagation(); setMuted(!muted); if (!muted) sfx.beep(true); });
  if (el.btnGameExit) el.btnGameExit.addEventListener('click', e => { e.stopPropagation(); exitRun(); });
  if (el.btnProfile) el.btnProfile.addEventListener('click', () => { setLangMenu(false); showProfile(true); });
  if (el.btnMenuAvatar) el.btnMenuAvatar.addEventListener('click', () => showProfile(true));
  if (el.avatarGrid) {
    el.avatarGrid.addEventListener('click', e => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-avatar]') : null;
      if (btn && btn.dataset.avatar !== undefined) setAvatar(Number(btn.dataset.avatar));
    });
  }
  if (el.btnProfClose) el.btnProfClose.addEventListener('click', () => showProfile(false));
  if (el.profileModal) el.profileModal.addEventListener('click', e => { if (e.target === el.profileModal) showProfile(false); });
  if (el.btnMute) el.btnMute.addEventListener('click', () => { setMuted(!muted); if (!muted) sfx.beep(true); });
  if (el.langBtns) {
    el.langBtns.addEventListener('click', e => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-lang]') : null;
      if (btn && btn.dataset.lang) setLang(btn.dataset.lang);
    });
  }

  if (el.btnGlobalLb) el.btnGlobalLb.addEventListener('click', () => showGlobalLb(true));
  if (el.btnLbClose) el.btnLbClose.addEventListener('click', () => showGlobalLb(false));
  if (el.lbModal) el.lbModal.addEventListener('click', e => { if (e.target === el.lbModal) showGlobalLb(false); });

  el.btnSolo.addEventListener('click', () => { getNick(); audio(); startRun({ multi: false }); });
  el.btnPublic.addEventListener('click', () => requestAndJoinRoom('/api/room/public', getNick()));
  el.btnCreate.addEventListener('click', () => requestAndJoinRoom('/api/room/create', getNick()));
  el.btnJoin.addEventListener('click', () => {
    const c = el.code.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 4) { el.menuMsg.textContent = t('enterCode'); return; }
    joinRoomByCode(c, getNick());
  });
  el.code.addEventListener('input', () => { el.code.value = el.code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  el.btnStart.addEventListener('click', () => Net.send('START_MATCH', { roomCode: Net.room && Net.room.roomCode }));
  el.btnLeaveLobby.addEventListener('click', () => { Net.send('LEAVE_ROOM'); toMenu(''); });
  el.btnCopy.addEventListener('click', () => {
    const code = Net.room && Net.room.roomCode; if (!code) return;
    const done = () => { el.btnCopy.textContent = t('copied'); setTimeout(() => el.btnCopy.textContent = t('copyCode'), 1200); };
    if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, done); else done();
  });
  if (el.btnCopyLink) {
    el.btnCopyLink.addEventListener('click', () => {
      const code = Net.room && Net.room.roomCode; if (!code) return;
      const inviteUrl = location.origin + '/?room=' + encodeURIComponent(code);
      const done = () => { el.btnCopyLink.textContent = t('copied'); setTimeout(() => el.btnCopyLink.textContent = t('copyInvite'), 1200); };
      if (navigator.clipboard) navigator.clipboard.writeText(inviteUrl).then(done, done); else done();
    });
  }
  el.retry.addEventListener('click', () => {
    audio();
    if (!S.multi) { startRun({ multi: false }); return; }
    if (!Net.ws) { toMenu(t('offline')); return; }
    S.awaiting = true; Net.send('PLAY_AGAIN', { roomCode: Net.room && Net.room.roomCode });
    S.mode = 'lobby'; el.lobbyInfo.textContent = t('returningLobby');
    showScreen('lobby');
  });
  el.leave.addEventListener('click', () => { if (S.multi) Net.send('LEAVE_ROOM'); toMenu(''); });
  el.retry.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); });

  // init
  buildAvatarGrid();
  renderAvatarUI();
  applyI18n();
  toMenu('');
  // Direct invite URL auto-join: /?room=XXXX
  const inviteCode = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (inviteCode.length === 4) {
    if (typeof history !== 'undefined' && history.replaceState) {
      try { history.replaceState({}, '', '/'); } catch (e) {}
    }
    joinRoomByCode(inviteCode, getNick());
  }
  requestAnimationFrame(frame);
  window.__cs = { S, startRun, exitRun, sort, Deck, I18N, AVATARS, NICKNAMES, setLang, setMuted, setAvatar, rerollNick, showProfile, showHelp, showGlobalLb, onNickInput, commitNick, playerId }; // debug hook
})();
