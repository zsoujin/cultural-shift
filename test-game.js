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

require('./public/data.js'); require('./public/icons.js'); require('./public/avatars.js'); require('./public/deck.js'); require('./public/i18n.js');
require('./public/app.js');
const { S, startRun, sort, Deck, I18N, AVATARS, setLang, setMuted, setAvatar, onNickInput, commitNick } = window.__cs;
const data = window.GAME_DATA;

let failures = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.error('FAIL:', msg); } else console.log('ok  :', msg); };
const tick = (sec) => { for (let t = 0; t < sec; t += 1 / 60) { now += 1000 / 60; fakeDate += 1000 / 60; raf(now); } };

// Auto-detect from navigator.language ('kk-KZ' -> 'kk') and persist to cs_lang
check(I18N.getLang() === 'kk' && lsMap.get('cs_lang') === 'kk', 'auto-detected kk from navigator.language and saved to cs_lang');
check(document.documentElement.lang === 'kk', 'document.documentElement.lang updated to kk');
check(lsMap.has('cs_nickname'), 'default nickname persisted under cs_nickname');

// Switch to ru and verify instant persistence & UI update
setLang('ru');
check(I18N.getLang() === 'ru' && lsMap.get('cs_lang') === 'ru', 'language switch persists under cs_lang');
check(els.get('btnProfile').textContent === '⚙ ПРОФИЛЬ', 'UI updates immediately on language switch');

// Mute persistence
setMuted(true);
check(lsMap.get('cs_muted') === '1' && els.get('btnMute').textContent === 'ЗВУК: ВЫКЛ', 'mute state persisted under cs_muted');
setMuted(false);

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
function playRun(accuracy) {
  startRun({ multi: false, seed: 987654 });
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

const perfect = playRun(1.0);
check(S.mode === 'play' || S.mode === 'over', 'solo run plays without exceptions');
check(perfect.shifts >= 2, 'context shifts occur during a run (' + perfect.shifts + ')');
check(S.mistakes.length === 0, 'perfect play records no mistakes');
const d = Deck.create(data, 987654, []);
check(S.shownIds.slice(0, 5).join() === d.cards(0).slice(0, 5).join(), 'client shows exactly the seeded deck order');
check(new Set(S.shownIds.slice(0, 12)).size === 12, 'first 12 cards are all distinct');

const sloppy = playRun(0.5);
check(S.mistakes.length > 0 && S.mistakes.every(m => m.note && m.note.length <= 45 && m.ctx && m.title && /^(NORM|TABOO)$/.test(m.verdict)), 'mistakes are recorded with context, title, verdict and a <=45 char note');
const carryBefore = Deck.getCarry();
check(carryBefore.length === 10, 'solo carry-over holds 10 cards after runs (' + carryBefore.length + ')');
startRun({ multi: false, seed: 1111 });
const first = Deck.create(data, 1111, carryBefore).cards(0);
check(S.cardIds.join() === first.join(), 'next solo run deck is built with the carry-over cooldown');
check(!S.cardIds.slice(0, 10).some(id => carryBefore.includes(id)), 'previous run\'s last cards do not open the next run');
// Nickname clearing & fallback regression test
els.get('nick').value = '';
onNickInput(els.get('nick'));
check(els.get('nick').value === '' && els.get('profNick').value === '', 'clearing nickname allows empty input while typing without forcing fallback');
commitNick(els.get('nick').value);
check(/^AGENT_\d{4}$/.test(els.get('nick').value) && els.get('profNick').value === els.get('nick').value, 'blur/commit restores AGENT_XXXX fallback and syncs both inputs');

// Final card (12th card, index 11) + SHIFT_EVERY_S mid-card regression test
startRun({ multi: false, seed: 424242 });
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

// Reaching SHIFT_EVERY_S mid-card does not yank active card away until sorted
startRun({ multi: false, seed: 13579 });
S.ctxElapsed = 10.5;
tick(0.05);
check(S.ctxIdx === 0 && !S.shifting, 'crossing SHIFT_EVERY_S mid-card does not cut off active card input window');
const activeId = S.cardIds[0];
const scoreBefore = S.score;
sort(data.rules[S.ctx.id][activeId].accept ? 'right' : 'left');
check(S.score > scoreBefore && S.ctxIdx === 1 && S.shifting, 'active card is scored first, then Context Shift triggers immediately after');

// Avatar persistence & 12-avatar library checks
check(AVATARS && AVATARS.COUNT === 12, '12 geometric SVG avatars defined');
check(lsMap.has('taboo_avatar_id'), 'default avatarId persisted under taboo_avatar_id');
setAvatar(7);
check(lsMap.get('taboo_avatar_id') === '7', 'setAvatar updates taboo_avatar_id');

console.log(failures ? failures + ' FAILED' : 'GAME SMOKE TEST PASSED');
process.exit(failures ? 1 : 0);
