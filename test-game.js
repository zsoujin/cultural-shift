'use strict';
// Integration smoke test: runs the real game.js against a stub DOM and tests solo runs, i18n, and profile persistence.
const mk = () => {
  const store = { dataset: {} };
  const target = function () {};
  const p = new Proxy(target, {
    get(t, k) {
      if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains() { return false; } };
      if (k === 'style') return { setProperty() {} };
      if (k === 'querySelectorAll') return () => [];
      if (k === Symbol.toPrimitive) return () => 0;
      if (k in store) return store[k];
      return p;
    },
    set(t, k, v) { store[k] = v; return true; },
    apply() { return p; }
  });
  return p;
};
const lsMap = new Map();
const els = new Map();
global.window = global;
global.document = {
  getElementById: id => { if (!els.has(id)) els.set(id, mk()); return els.get(id); },
  createElement: () => mk(),
  querySelectorAll: () => [],
  addEventListener() {},
  documentElement: { lang: 'en', style: { setProperty() {} } }
};
global.innerWidth = 1000;
global.addEventListener = () => {};
global.localStorage = { getItem: k => lsMap.has(k) ? lsMap.get(k) : null, setItem: (k, v) => lsMap.set(k, String(v)) };
Object.defineProperty(global, 'navigator', { value: { language: 'kk-KZ' }, configurable: true });
global.location = { protocol: 'file:', search: '', host: '' };
let raf = null, now = 0;
global.requestAnimationFrame = f => { raf = f; };
global.performance = { now: () => now };
const realNow = Date.now; let fakeDate = realNow();
Date.now = () => fakeDate;

require('./public/data.js'); require('./public/icons.js'); require('./public/avatars.js'); require('./public/nicknames.js'); require('./public/deck.js'); require('./public/i18n.js');
require('./public/app.js');
const { S, startRun, exitRun, sort, Deck, I18N, AVATARS, NICKNAMES, setLang, setMuted, setAvatar, rerollNick, onNickInput, commitNick } = window.__cs;
const data = window.GAME_DATA;

let failures = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.error('FAIL:', msg); } else console.log('ok  :', msg); };
const tick = (sec) => { for (let t = 0; t < sec; t += 1 / 60) { now += 1000 / 60; fakeDate += 1000 / 60; raf(now); } };

// Auto-detect from navigator.language ('kk-KZ' -> 'kk') and persist to cs_lang
check(I18N.getLang() === 'kk' && lsMap.get('cs_lang') === 'kk', 'auto-detected kk from navigator.language and saved to cs_lang');
check(document.documentElement.lang === 'kk', 'document.documentElement.lang updated to kk');
check(lsMap.has('taboo_nickname') && /^[A-Z]+_\d{2}$/.test(lsMap.get('taboo_nickname')), 'curated random nickname persisted under taboo_nickname');
check(NICKNAMES.LIST.length >= 40 && NICKNAMES.LIST.every(n => n.length <= 9), '40+ curated nicknames all fit within 12-char limit with _NN suffix');
const beforeReroll = els.get('nick').value;
const beforeAv = lsMap.get('taboo_avatar');
const afterReroll = rerollNick();
const afterAv = lsMap.get('taboo_avatar');
check(afterReroll !== beforeReroll && els.get('nick').value === afterReroll && els.get('profNick').value === afterReroll && lsMap.get('taboo_nickname') === afterReroll && afterAv !== beforeAv,
  'rerollNick generates a fresh handle and a different avatar, syncs both inputs, and saves to localStorage');

// Switch to ru and verify instant persistence & UI update
setLang('ru');
check(I18N.getLang() === 'ru' && lsMap.get('cs_lang') === 'ru', 'language switch persists under cs_lang');
check(els.get('btnLang').textContent === '🌐 РУС ▾' && els.get('profBtnLbl').textContent === 'ПРОФИЛЬ', 'split language dropdown and profile button update immediately');
check(I18N.DICT.kk.nickname === 'ОЙЫНШЫ АТЫ' && I18N.DICT.kk.norm === 'НОРМА' && I18N.DICT.kk.taboo === 'ТЫЙЫМ', 'natural Kazakh UI copy applied');

// Mute persistence & top-left / in-game quick sound sync
setMuted(true);
check(lsMap.get('taboo_sound') === 'off' && els.get('btnMute').textContent === 'ЗВУК: ВЫКЛ' && els.get('btnSoundQuick').textContent === '🔇' && els.get('btnGameSound').textContent === '🔇',
  'sound mute persisted under taboo_sound and synced across Profile, Menu, and In-Game HUD');
setMuted(false);
check(lsMap.get('taboo_sound') === 'on' && els.get('btnSoundQuick').textContent === '🔊' && els.get('btnGameSound').textContent === '🔊',
  'unmute persisted under taboo_sound and updates all sound icons');

// Cross-language multiplayer determinism: kk vs ru with same seed -> identical context IDs & item IDs
setLang('kk');
startRun({ multi: true, seed: 555777, startLocal: Date.now() - 10 });
const kkCtx = [S.deck.ctx(0).id, S.deck.ctx(1).id, S.deck.ctx(2).id];
const kkCards = [S.deck.cards(0).join(), S.deck.cards(1).join(), S.deck.cards(2).join()];
setLang('ru');
startRun({ multi: true, seed: 555777, startLocal: Date.now() - 10 });
const ruCtx = [S.deck.ctx(0).id, S.deck.ctx(1).id, S.deck.ctx(2).id];
const ruCards = [S.deck.cards(0).join(), S.deck.cards(1).join(), S.deck.cards(2).join()];
check(kkCtx.join() === ruCtx.join() && kkCards.join() === ruCards.join(), 'kk and ru clients with same seed receive identical context & item IDs');

setLang('en');
// Solo 3-2-1 pre-run countdown & clean cancellation test
startRun({ multi: false, seed: 112233 });
check(S.mode === 'countdown' && els.get('cd').textContent === '3' && S.time === 30, 'solo run starts in 3-2-1 countdown with 30.0s timer paused');
sort('right');
check(S.shownIds.length === 0 && S.score === 0, 'card inputs are locked during solo countdown');
tick(0.7);
check(S.mode === 'countdown' && els.get('cd').textContent === 2, 'countdown steps 3 -> 2 at 650ms');
exitRun();
check(S.mode === 'menu', 'exiting during countdown returns cleanly to menu');
tick(2.5);
check(S.mode === 'menu' && S.shownIds.length === 0, 'no ghost timer starts a run after cancelling countdown');

// First-card interactive tutorial test (when best === 0) after countdown finishes
startRun({ multi: false, seed: 24680 });
tick(2.05);
check(S.mode === 'play' && S.tutorial === true, 'after solo countdown finishes with best === 0, first-card tutorial activates');
tick(2.0);
check(S.time === 30 && S.cardLeft === S.cardLimit, 'countdown timer and card bar stay frozen during first-card tutorial');
const tutFirstId = S.cardIds[0];
sort(data.rules[S.ctx.id][tutFirstId].accept ? 'right' : 'left');
check(S.tutorial === false, 'first swipe immediately dismisses tutorial');
tick(1.0);
check(S.time < 30.3 && S.cardLeft < S.cardLimit, 'timers start running seamlessly after first swipe');

function playRun(accuracy) {
  startRun({ multi: false, seed: 987654 });
  tick(2.05); // finish 3-2-1 solo countdown
  let shifts = 0, lastCtx = S.ctxIdx, guard = 0, shown = 0;
  const seen = [];
  while (S.mode === 'play' && guard++ < 400) {
    tick(0.5);
    if (S.mode !== 'play') break;
    if (S.shifting) continue;
    if (S.ctxIdx !== lastCtx) { shifts++; lastCtx = S.ctxIdx; }
    const id = S.cardIds[S.cardsInCtx];
    seen.push(id);
    const accept = data.rules[S.ctx.id][id].accept;
    const right = Math.random() < accuracy ? accept : !accept;
    sort(right ? 'right' : 'left'); shown++;
  }
  return { shifts, shown, seen };
}

const carry0 = Deck.getCarry().concat(S.shownIds).slice(-Deck.CARRY_LEN);
const perfect = playRun(1.0);
check(S.mode === 'play' || S.mode === 'over', 'solo run plays without exceptions');
check(perfect.shifts >= 2, 'context shifts occur during a run (' + perfect.shifts + ')');
check(S.mistakes.length === 0, 'perfect play records no mistakes');
const d = Deck.create(data, 987654, carry0);
check(S.shownIds.slice(0, 5).join() === d.cards(0).slice(0, 5).join(), 'client shows exactly the seeded deck order');
check(new Set(S.shownIds.slice(0, 12)).size === 12, 'first 12 cards are all distinct');

const sloppy = playRun(0.5);
check(S.mistakes.length > 0 && S.mistakes.every(m => m.note && m.note.length <= 45 && m.ctx && m.title && /^(NORM|TABOO)$/.test(m.verdict)), 'mistakes are recorded with context, title, verdict and a <=45 char note');
const carryBefore = Deck.getCarry();
check(carryBefore.length === 10, 'solo carry-over holds 10 cards after runs (' + carryBefore.length + ')');
startRun({ multi: false, seed: 1111 });
tick(2.05);
const first = Deck.create(data, 1111, carryBefore).cards(0);
check(S.cardIds.join() === first.join(), 'next solo run deck is built with the carry-over cooldown');
check(!S.cardIds.slice(0, 10).some(id => carryBefore.includes(id)), 'previous run\'s last cards do not open the next run');
// Nickname clearing & fallback regression test
els.get('nick').value = '';
onNickInput(els.get('nick'));
check(els.get('nick').value === '' && els.get('profNick').value === '', 'clearing nickname allows empty input while typing without forcing fallback');
commitNick(els.get('nick').value);
check(/^[A-Z]+_\d{2}$/.test(els.get('nick').value) && els.get('profNick').value === els.get('nick').value, 'blur/commit generates curated NAME_NN fallback and syncs both inputs');

// Final card (12th card, index 11) + SHIFT_EVERY_S mid-card regression test
startRun({ multi: false, seed: 424242 });
tick(2.05);
const batch = S.cardIds.slice();
let scored12 = 0;
for (let i = 0; i < batch.length; i++) {
  check(S.ctxIdx === 0 && !S.shifting, 'still in context 0 before sorting card #' + (i + 1));
  const id = batch[i];
  const prevScore = S.score;
  sort(data.rules[S.ctx.id][id].accept ? 'right' : 'left');
  if (S.score > prevScore) scored12++;
}
check(scored12 === batch.length && S.ctxIdx === 1 && S.shifting, 'all 12 cards including final card (index 11) are playable and scored before shifting');

// Once best > 0 (after earlier runs), tutorial must NOT activate
startRun({ multi: false, seed: 13579 });
tick(2.05);
check(S.tutorial === false, 'subsequent solo run with best > 0 skips tutorial freeze');
S.ctxElapsed = 10.5;
tick(0.05);
check(S.ctxIdx === 0 && !S.shifting, 'crossing SHIFT_EVERY_S mid-card does not cut off active card input window');
const activeId = S.cardIds[0];
const scoreBefore = S.score;
sort(data.rules[S.ctx.id][activeId].accept ? 'right' : 'left');
check(S.score > scoreBefore && S.ctxIdx === 1 && S.shifting, 'active card is scored first, then Context Shift triggers immediately after');

// Solo mistake economy: -150 score, escalating time penalties (-3s -> -5s -> -7s), and 350ms lockout
startRun({ multi: false, seed: 808080 });
tick(2.05);
// Get 2 correct first (+200 score)
for (let i = 0; i < 2; i++) {
  const id = S.cardIds[S.cardsInCtx];
  sort(data.rules[S.ctx.id][id].accept ? 'right' : 'left');
}
check(S.score === 200, '2 correct sorts yield 200 points');
// Mistake 1: -150 score -> 50, -3.0s time, 350ms lockout
const tBefore1 = S.time;
const m1Id = S.cardIds[S.cardsInCtx];
sort(data.rules[S.ctx.id][m1Id].accept ? 'left' : 'right');
check(S.score === 50 && Math.abs((tBefore1 - S.time) - 3.0) < 0.05 && Math.abs(S.lockLeft - 0.35) < 0.01,
  '1st solo mistake deducts -150 score, -3.0s time, and activates 350ms lockout');
// Input during lockout is ignored
const cardsBeforeLock = S.cardsInCtx;
sort('right');
check(S.cardsInCtx === cardsBeforeLock, 'inputs are ignored during 350ms error lockout');
// Wait out lockout, then Mistake 2: -150 clamped to 0, -5.0s time
tick(0.4);
check(S.lockLeft === 0, 'lockout clears after 350ms');
const tBefore2 = S.time;
const m2Id = S.cardIds[S.cardsInCtx];
sort(data.rules[S.ctx.id][m2Id].accept ? 'left' : 'right');
check(S.score === 0 && Math.abs((tBefore2 - S.time) - 5.0) < 0.1,
  '2nd consecutive mistake clamps score at 0 and escalates time penalty to -5.0s');
// Wait out lockout, then Mistake 3: -7.0s time
tick(0.4);
const tBefore3 = S.time;
const m3Id = S.cardIds[S.cardsInCtx];
sort(data.rules[S.ctx.id][m3Id].accept ? 'left' : 'right');
check(Math.abs((tBefore3 - S.time) - 7.0) < 0.1,
  '3rd consecutive mistake escalates time penalty to -7.0s');

// Anti-spam simulation: blind single-button spamming across 10 seeds stays low/zero
let maxSpamScore = 0;
for (let s = 1; s <= 10; s++) {
  startRun({ multi: false, seed: s * 5557 });
  tick(2.05);
  let guard = 0;
  while (S.mode === 'play' && guard++ < 2000) {
    sort('right'); // spam NORM every frame
    tick(0.05);
  }
  if (S.score > maxSpamScore) maxSpamScore = S.score;
}
check(maxSpamScore <= 400, `blind single-button spam cannot farm points (max across 10 runs: ${maxSpamScore})`);

// Mid-run exitRun aborts cleanly back to menu without submitting score
startRun({ multi: false, seed: 31415 });
tick(2.05);
check(S.mode === 'play', 'run started before exit test');
exitRun();
check(S.mode === 'menu' && S.score === 0 && S.lockLeft === 0 && S.shifting === false, 'exitRun aborts active run cleanly and returns to menu');

// Avatar persistence & 12-avatar library checks
check(AVATARS && AVATARS.COUNT === 12, '12 geometric SVG avatars defined');
check(lsMap.has('taboo_avatar'), 'default avatarId persisted under taboo_avatar');
setAvatar(7);
check(lsMap.get('taboo_avatar') === '7', 'setAvatar updates taboo_avatar');

console.log(failures ? failures + ' FAILED' : 'GAME SMOKE TEST PASSED');
process.exit(failures ? 1 : 0);
