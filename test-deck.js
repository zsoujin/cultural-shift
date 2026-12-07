'use strict';
// Verifies content integrity and smart-deck guarantees. Run: node test-deck.js
const fs = require('fs');
const Deck = require('./public/deck.js');
const I18N = require('./public/i18n.js');
global.window = {};
require('./public/icons.js');
const data = JSON.parse(fs.readFileSync('./public/data.json', 'utf8'));
const jsData = (() => { const w = {}; new Function('window', fs.readFileSync('./public/data.js', 'utf8'))(w); return w.GAME_DATA; })();

let failures = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.error('FAIL:', msg); } else console.log('ok  :', msg); };
const ctxById = Object.fromEntries(data.contexts.map(c => [c.id, c]));
const itemById = Object.fromEntries(data.items.map(i => [i.id, i]));
const rulesOf = c => data.rules[c.id];
const hasAllLangs = obj => obj && ['en', 'ru', 'kk'].every(l => typeof obj[l] === 'string' && obj[l].trim().length > 0);
const hasCyrillic = s => /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/.test(s);

// ---------- 1. Content & Localization ----------
check(JSON.stringify(jsData) === JSON.stringify(data), 'data.js mirrors data.json');
check(data.contexts.length >= 8 && data.contexts.length <= 10, data.contexts.length + ' contexts');
check(data.contexts.every(c => /^#[0-9A-F]{6}$/i.test(c.color) && hasAllLangs(c.label) && c.id), 'every context has id, hex color, and en/ru/kk labels');
check(data.items.length >= 60, data.items.length + ' items (>=60)');
check(data.items.every(i => hasAllLangs(i.title) && hasCyrillic(i.title.ru) && hasCyrillic(i.title.kk)), 'every item has en/ru/kk titles with Cyrillic for ru/kk');
const pairs = data.contexts.reduce((n, c) => n + Object.keys(rulesOf(c)).length, 0);
check(pairs >= 400, pairs + ' context-item pairs (>=400)');
check(data.contexts.every(c => Object.keys(rulesOf(c)).length >= 26), 'every context has >=26 eligible items (cooldown pool safety)');
let badRule = 0, badNote = 0, badLocNote = 0;
data.contexts.forEach(c => Object.entries(rulesOf(c)).forEach(([id, r]) => {
  if (!itemById[id] || typeof r.accept !== 'boolean') badRule++;
  if (!hasAllLangs(r.note) || r.note.en.length > 45) badNote++;
  if (!hasCyrillic(r.note.ru) || !hasCyrillic(r.note.kk)) badLocNote++;
}));
check(badRule === 0, 'all rules reference real items with boolean accept');
check(badNote === 0, 'all notes present in en/ru/kk and en <= 45 chars');
check(badLocNote === 0, 'all ru/kk rule notes are translated in Cyrillic');
const kkText = JSON.stringify(data) + JSON.stringify(I18N.DICT.kk);
check(/[Әә]/.test(kkText) && /[Ғғ]/.test(kkText) && /[Ққ]/.test(kkText) && /[Ңң]/.test(kkText) && /[Өө]/.test(kkText) && /[Ұұ]/.test(kkText) && /[Үү]/.test(kkText) && /[Іі]/.test(kkText), 'Kazakh extended Cyrillic glyphs present across data/UI');
const enKeys = Object.keys(I18N.DICT.en).sort();
check(JSON.stringify(Object.keys(I18N.DICT.ru).sort()) === JSON.stringify(enKeys) && JSON.stringify(Object.keys(I18N.DICT.kk).sort()) === JSON.stringify(enKeys), 'i18n.js has complete key parity across en/ru/kk');
check(I18N.detectLang('kk-KZ') === 'kk' && I18N.detectLang('ru-RU') === 'ru' && I18N.detectLang('fr-FR') === 'en', 'navigator.language auto-detection works (kk, ru, fallback en)');
check(data.items.every(i => window.ICON.has(i.icon)), 'every item maps to a real SVG icon (no fallback)');
const unusedIcons = window.ICON.keys().filter(k => !data.items.some(i => i.icon === k));
console.log('info: icons defined but unused:', unusedIcons.join(', ') || 'none');

const pol = id => data.contexts.filter(c => rulesOf(c)[id]).map(c => rulesOf(c)[id].accept);
const flipped = data.items.filter(i => { const p = pol(i.id); return p.includes(true) && p.includes(false); });
const cat = k => data.items.filter(i => i.category === k).length;
const pct = n => Math.round(100 * n / data.items.length) + '%';
console.log(`info: polar ${cat('polar')} (${pct(cat('polar'))}) / specific ${cat('specific')} (${pct(cat('specific'))}) / trap ${cat('trap')} (${pct(cat('trap'))}); invertible items: ${flipped.length}`);
check(data.items.filter(i => i.category === 'polar').every(i => flipped.includes(i)), 'every "polar" item has both polarities');
check(cat('polar') / data.items.length >= 0.55 && cat('polar') / data.items.length <= 0.68, 'polarizing ~60% of pool');
check(cat('trap') / data.items.length >= 0.1 && cat('trap') / data.items.length <= 0.2, 'traps ~15% of pool');
check(data.items.every(i => data.contexts.some(c => rulesOf(c)[i.id])), 'no orphan items');

// Spec spot checks (id -> { ctxId: accept })
const R = (ctx, item) => data.rules[ctx][item] && data.rules[ctx][item].accept;
const spec = {
  tipping_15: { us_business: true, jp_dining: false },
  slurping_noodles: { jp_dining: true, it_dining: false, us_business: false },
  direct_eye_contact: { us_business: true, de_business: true, kr_hierarchy: false, jp_dining: false },
  gift_four: { cn_hospitality: false, jp_dining: false, de_business: true, in_social: true },
  gift_eight: { cn_hospitality: true, de_business: true },
  arriving_late: { br_social: true, de_business: false, us_business: false },
  emptying_plate: { de_business: true, jp_dining: true, cn_hospitality: false },
  initial_refusal: { cn_hospitality: true, me_social: true, de_business: false, us_business: false },
  one_hand_biz_card: { us_business: true, jp_dining: false, kr_hierarchy: false },
  shoe_soles: { us_business: true, me_social: false, in_social: false },
  blowing_nose: { de_business: true, jp_dining: false, kr_hierarchy: false },
  cappuccino_noon: { it_dining: false }, leather_wallet: { in_social: false },
  handshake_threshold: { ca_hospitality: false }, red_ink_names: { kr_hierarchy: false },
  left_hand: { in_social: false, me_social: false },
  remove_shoes: { ca_hospitality: true, jp_dining: true }, pour_for_others: { kr_hierarchy: true, jp_dining: true }
};
let specOk = true;
Object.entries(spec).forEach(([id, m]) => Object.entries(m).forEach(([c, v]) => { if (R(c, id) !== v) { specOk = false; console.error('  spec mismatch', id, c); } }));
check(specOk, 'all spec-listed examples match');
const inIndiaFour = data.rules.in_social.gift_four;
check(inIndiaFour && inIndiaFour.accept === true && !/death/i.test(inIndiaFour.note.en), 'tetraphobia decoupled from India (and only CN/JP/KR carry it)');
const tetra = data.contexts.filter(c => rulesOf(c).gift_four && rulesOf(c).gift_four.accept === false).map(c => c.id).sort();
check(JSON.stringify(tetra) === JSON.stringify(['cn_hospitality', 'jp_dining', 'kr_hierarchy']), 'tetraphobia only in East Asian contexts: ' + tetra);

// ---------- 2. Deck engine ----------
const NCTX = 12;
function runDeck(seed, carry, pace) {
  const d = Deck.create(data, seed, carry);
  const shown = [];   // {id, k, i, inj}
  for (let k = 0; k < NCTX; k++) {
    const n = pace(k), cards = d.cards(k), inj = d.injected(k);
    for (let i = 0; i < n; i++) shown.push({ id: cards[i], k, i, inj: inj.includes(cards[i]) && (i === 1 || i === 2) });
  }
  return { d, shown };
}

// determinism
let det = true;
for (let s = 1; s <= 50; s++) {
  const a = Deck.create(data, s * 7919, []), b = Deck.create(data, s * 7919, []);
  for (let k = 0; k < NCTX; k++) {
    if (a.ctx(k).id !== b.ctx(k).id || a.cards(k).join() !== b.cards(k).join()) det = false;
  }
}
check(det, 'same seed -> identical contexts and decks (50 seeds)');
// pace independence: deck k is the same no matter how many cards earlier contexts showed (it never reads "shown")
const d1 = Deck.create(data, 424242, []), d2 = Deck.create(data, 424242, []);
d1.cards(5); // build ahead
check(d1.cards(3).join() === d2.cards(3).join() && d1.ctx(5).id === d2.ctx(5).id, 'decks are independent of build order / pace');
check(Deck.create(data, 1, []).cards(0).join() !== Deck.create(data, 2, []).cards(0).join(), 'different seeds -> different decks');

// no repeats within 15 shown cards, standard pace (8-12 cards per context); flip injections are the only allowed exception
let repeatsNonInj = 0, immediate = 0, injRepeats = 0, runs = 0, cards = 0;
let shifts = 0, shiftsWithFlipAvail = 0, shiftsFlipped = 0, flipPosViolations = 0, injPolarityWrong = 0;
let ctxRepeat = 0;
const pace = seedRng => k => 8 + Math.floor(seedRng() * 5);
for (let s = 1; s <= 400; s++) {
  const rng = Deck.mulberry32(s * 31337);
  const { d, shown } = runDeck(s * 104729, s % 3 === 0 ? ['jp_x'] : [], pace(rng));
  runs++; cards += shown.length;
  const lastIdx = {};
  shown.forEach((c, idx) => {
    if (lastIdx[c.id] !== undefined) {
      const dist = idx - lastIdx[c.id];
      if (dist === 1) immediate++;
      if (dist < 15) { if (c.inj) injRepeats++; else repeatsNonInj++; }
    }
    lastIdx[c.id] = idx;
  });
  for (let k = 1; k < NCTX; k++) {
    shifts++;
    const A = d.ctx(k - 1), B = d.ctx(k), rA = rulesOf(A), rB = rulesOf(B);
    if (A.id === B.id) ctxRepeat++;
    const ref = d.cards(k - 1).slice(Deck.REF_SHOWN - Deck.REF_TAIL, Deck.REF_SHOWN);
    const avail = ref.filter(id => rA[id] && rB[id] && rA[id].accept !== rB[id].accept);
    if (avail.length) shiftsWithFlipAvail++;
    const first3 = d.cards(k).slice(0, 3);
    const hits = first3.filter(id => rA[id] && rB[id] && rA[id].accept !== rB[id].accept && ref.includes(id));
    if (hits.length >= 1 && hits.length <= 3) shiftsFlipped++;
    if (avail.length && hits.length < 1) flipPosViolations++;
    d.injected(k).forEach(id => { if (rA[id].accept === rB[id].accept) injPolarityWrong++; });
  }
}
console.log(`info: ${runs} runs, ${cards} cards; flip-injection repeats (intentional, <15 apart): ${injRepeats}`);
check(immediate === 0, 'no back-to-back repeats');
check(repeatsNonInj === 0, 'no duplicate within a 15-card window at standard pace (excluding deliberate flip injections)');
check(ctxRepeat === 0, 'a context shift never lands on the same context');
check(shiftsWithFlipAvail >= shifts * 0.995, `an invertible item exists for >=99.5% of shifts (${shiftsWithFlipAvail}/${shifts}); the rest are specific-only tails`);
console.log(`info: shifts with invertible item available: ${shiftsWithFlipAvail}/${shifts}`);
check(flipPosViolations === 0 && shiftsFlipped >= shiftsWithFlipAvail, `inverted card surfaces within first 3 draws after every shift (${shiftsFlipped}/${shifts})`);
check(injPolarityWrong === 0, 'injected cards always have opposite polarity vs. previous context');

// inject count is 1-2
let injOk = true;
for (let s = 1; s <= 200; s++) {
  const d = Deck.create(data, s * 17, []);
  for (let k = 1; k < NCTX; k++) {
    const A = d.ctx(k - 1), B = d.ctx(k), rA = rulesOf(A), rB = rulesOf(B), ref = d.cards(k - 1).slice(Deck.REF_SHOWN - Deck.REF_TAIL, Deck.REF_SHOWN);
    const avail = ref.some(id => rA[id] && rB[id] && rA[id].accept !== rB[id].accept);
    const n = d.injected(k).length;
    if (avail ? (n < 1 || n > 2) : n !== 0) injOk = false;
  }
}
check(injOk, 'each shift injects 1-2 inverted items');

// cross-run carry: previous run's last 10 never open the next run
let carryOk = true;
for (let s = 1; s <= 200; s++) {
  const rng = Deck.mulberry32(s);
  const prev = runDeck(s * 99991, [], pace(rng)).shown.map(c => c.id).slice(-10);
  const next = Deck.create(data, s * 13, prev).cards(0).slice(0, 10);
  if (next.some(id => prev.includes(id))) carryOk = false;
}
check(carryOk, 'solo carry-over: last 10 cards of previous run are cooled down in the next run');
Deck.remember(['a', 'b']); Deck.remember('c d e f g h i j k l m'.split(' '));
check(Deck.getCarry().length === 10 && Deck.getCarry()[9] === 'm', 'carry memory keeps the last 10 ids');

// slower pace (6 cards/context) sanity: still no immediate repeats
let slowImm = 0;
for (let s = 1; s <= 100; s++) { const { shown } = runDeck(s * 7, [], () => 6); shown.forEach((c, i) => { if (i && shown[i - 1].id === c.id) slowImm++; }); }
check(slowImm === 0, 'slow pace: still no back-to-back repeats');

// Strict 50/50 polarity balance & max 3 consecutive identical answers within a context
let normCount = 0, totalPol = 0, maxRun = 0;
for (let s = 1; s <= 400; s++) {
  const d = Deck.create(data, s * 104729, []);
  for (let k = 0; k < NCTX; k++) {
    const r = rulesOf(d.ctx(k)), seq = d.cards(k);
    let run = 0, prev = null;
    for (const id of seq) {
      const a = r[id].accept;
      totalPol++; if (a) normCount++;
      run = (a === prev) ? run + 1 : 1; prev = a;
      if (run > maxRun) maxRun = run;
    }
  }
}
const normPct = (100 * normCount / totalPol).toFixed(1);
console.log(`info: polarity balance across ${totalPol} cards: ${normPct}% NORM / ${(100 - normPct).toFixed(1)}% TABOO; max run=${maxRun}`);
check(normCount / totalPol >= 0.46 && normCount / totalPol <= 0.54, `strict ~50/50 polarity balance (${normPct}% NORM)`);
check(maxRun <= 3, `consecutive identical answers capped at <= 3 (max observed: ${maxRun})`);

// card pool exhaustion never forces a fallback in normal data
console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
