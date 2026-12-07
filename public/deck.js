// Smart deck engine. Pure function of (data, seed, carry) so every client derives the identical deck.
// Works in browsers (window.Deck) and Node (module.exports).
(function (root) {
  'use strict';
  const COOLDOWN = 24;      // sliding cooldown (>= the 18-card spec; sized so shift timing can't create repeats <15 cards apart)
  const DECK_LEN = 12;      // cards pre-drawn per context == the 12-card shift cap, so canonical and shown distances stay aligned
  const REF_SHOWN = 8;      // canonical "cards shown in Context A" at the moment of a shift
  const REF_TAIL = 5;       // inspect the last 5 of those
  const CARRY_LEN = 10;     // cards remembered across consecutive solo runs

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashSeed(seed, k) {
    let h = ((seed >>> 0) ^ Math.imul(k + 1, 0x9E3779B1)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Deck of context k depends only on (seed, k, previous canonical decks) - never on how many cards a player
  // actually sorted - which keeps multiplayer decks identical regardless of pace.
  function create(data, seed, carry) {
    const ctxs = data.contexts;
    const rulesOf = c => (data.rules ? data.rules[c.id] : c.rules) || {};
    const ctxRng = mulberry32(seed);
    const seqCtx = [], decks = [], injected = [];
    const full = (carry || []).slice(-CARRY_LEN);   // canonical draw history (oldest -> newest)

    function flips(A, B, ids) {
      const rA = rulesOf(A), rB = rulesOf(B);
      return ids.filter(id => rA[id] && rB[id] && rA[id].accept !== rB[id].accept);
    }

    function selectCtx(k) {
      if (k === 0) return ctxs[Math.floor(ctxRng() * ctxs.length)];
      const A = seqCtx[k - 1], ref = decks[k - 1].slice(REF_SHOWN - REF_TAIL, REF_SHOWN);
      // Prefer contexts not used in the last 2 shifts; widen to any other context if none can invert a recent card.
      let cand = [];
      for (const keep of [2, 1]) {
        const recent = seqCtx.slice(-keep);
        cand = shuffle(ctxs.filter(c => !recent.includes(c)), ctxRng).map(c => ({ c, s: flips(A, c, ref).length }));
        if (cand.some(x => x.s > 0)) break;
      }
      const withFlip = cand.filter(x => x.s > 0);
      if (withFlip.length) cand = withFlip;
      cand.sort((a, b) => b.s - a.s);                                   // stable: ties stay in shuffled order
      return cand[Math.floor(ctxRng() * Math.min(6, cand.length))].c;   // friction-heavy, still varied
    }

    function build(k) {
      const B = seqCtx[k], rules = rulesOf(B), ids = Object.keys(rules);
      const rng = mulberry32(hashSeed(seed, k));
      const slots = new Array(DECK_LEN).fill(null), inj = [];

      // Polarity-flip priority: re-test items from the tail of Context A that invert in Context B.
      if (k > 0) {
        const A = seqCtx[k - 1], ref = decks[k - 1].slice(REF_SHOWN - REF_TAIL, REF_SHOWN);
        const cands = shuffle([...new Set(flips(A, B, ref))], rng);
        const n = cands.length ? (cands.length > 1 && rng() < 0.5 ? 2 : 1) : 0;
        const positions = shuffle([1, 2], rng);   // within the next 3 draws; never position 0 (no back-to-back repeat)
        for (let j = 0; j < n; j++) { slots[positions[j]] = cands[j]; inj.push(cands[j]); }
      }

      const pending = new Set(inj), seq = [], hist = full.slice();
      for (let i = 0; i < DECK_LEN; i++) {
        let id;
        if (slots[i]) { id = slots[i]; pending.delete(id); }          // bypasses cooldown on purpose
        else {
          const win = new Set(hist.slice(-COOLDOWN));
          let pool = ids.filter(x => !win.has(x) && !pending.has(x));
          if (!pool.length) {                                          // tiny-context safety valve
            const win2 = new Set(hist.slice(-Math.floor(COOLDOWN / 2)));
            pool = ids.filter(x => !win2.has(x) && !pending.has(x));
          }
          if (!pool.length) pool = ids.filter(x => x !== hist[hist.length - 1]);

          // Strict 50/50 polarity balancing, capping consecutive identical answers at max 3 in a row.
          const last3 = seq.slice(-3).map(x => rules[x].accept);
          const mustFlip = last3.length === 3 && last3[0] === last3[1] && last3[1] === last3[2];
          let want = mustFlip ? !last3[0] : (rng() < 0.5);
          // Also avoid setting up a 4-in-a-row when the next slot is pre-injected
          const nextInj = slots[i + 1] ? rules[slots[i + 1]].accept : null;
          if (!mustFlip && nextInj !== null && last3.length >= 2 && last3[last3.length - 1] === nextInj && last3[last3.length - 2] === nextInj) {
            want = !nextInj;
          }
          let sidePool = pool.filter(x => rules[x].accept === want);
          if (!sidePool.length && mustFlip) {
            const win15 = new Set(hist.slice(-15));
            sidePool = ids.filter(x => !win15.has(x) && !pending.has(x) && rules[x].accept === want);
          }
          if (sidePool.length) pool = sidePool;
          id = pool[Math.floor(rng() * pool.length)];
        }
        seq.push(id); hist.push(id);
      }
      return { seq, inj };
    }

    function ensure(k) {
      while (decks.length <= k) {
        const i = decks.length;
        seqCtx[i] = selectCtx(i);
        const b = build(i);
        decks[i] = b.seq; injected[i] = b.inj;
        full.push.apply(full, b.seq);
      }
    }
    return {
      ctx(k) { ensure(k); return seqCtx[k]; },
      cards(k) { ensure(k); return decks[k]; },
      injected(k) { ensure(k); return injected[k]; }
    };
  }

  // Solo carry-over: last CARRY_LEN cards of previous solo runs, kept in memory only.
  const memory = { carry: [] };
  const Deck = {
    create, mulberry32, hashSeed, COOLDOWN, DECK_LEN, REF_SHOWN, REF_TAIL, CARRY_LEN,
    getCarry() { return memory.carry.slice(); },
    remember(ids) { memory.carry = memory.carry.concat(ids).slice(-CARRY_LEN); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Deck;
  root.Deck = Deck;
})(typeof window !== 'undefined' ? window : globalThis);
