// Bold geometric SVG icons (64x64 viewBox). Stroke-based, brutalist.
(function () {
  const P = (d, extra = '') => `<path d="${d}" ${extra}/>`;
  const C = (cx, cy, r, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" ${extra}/>`;
  const R = (x, y, w, h, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;
  const F = 'class="f"';
  const I = {
    noodles: P('M6 30h52c0 14-10 24-26 24S6 44 6 30z') + P('M18 24c0-6 6-6 6-14M32 24c0-6 6-6 6-14M46 24c0-6 6-6 6-14'),
    chopsticks: P('M24 4v44M40 4v44') + P('M10 48h44v10H10z', F),
    cash: R(4, 16, 56, 32) + C(32, 32, 8) + P('M12 24v0M52 40v0', 'stroke-width="6"'),
    bottle: P('M26 4h12v12l6 10v32H20V26l6-10z') + P('M20 38h24'),
    eye: P('M2 32C14 14 50 14 62 32 50 50 14 50 2 32z') + C(32, 32, 9, F),
    thumb: R(6, 28, 12, 28) + P('M18 30h10l6-20c7 0 9 7 7 14h14l-4 32H18z'),
    hand: P('M18 32V12M28 32V6M38 32V10M48 32V18') + P('M14 34l-8-6M14 34v10l10 14h22l8-14V32H14z'),
    shoe: P('M6 42V20h14l6 10 24 6c5 1 8 4 8 8v4H6z') + P('M6 52h52', 'stroke-width="8"'),
    flower: C(32, 32, 7, F) + C(32, 14, 9) + C(50, 28, 9) + C(43, 50, 9) + C(21, 50, 9) + C(14, 28, 9),
    bow: C(16, 14, 8, F) + P('M20 24l26 6M46 30l-6 28M20 24L8 58M46 30l12 28'),
    handshake: P('M2 26l14-8 16 6 16-6 14 8-14 22-10-8-8 8z') + P('M16 18v16M48 18v16'),
    card: R(4, 14, 56, 36) + P('M12 26h24M12 34h16'),
    cardtoss: '<g transform="rotate(-18 32 32)">' + R(14, 20, 38, 26) + P('M20 30h16M20 37h10') + '</g>' + P('M4 12h12M2 24h10M2 36h8', 'stroke-width="3"'),
    stop: C(32, 32, 24) + P('M15 49L49 15'),
    plate: C(32, 32, 26) + C(32, 32, 14),
    finger: P('M26 6h10v26h6V22h8v8h4v28H18V38l-10-8 6-6 12 8z'),
    sole: P('M24 4c12 0 16 10 14 22-1 8 0 14-2 20s-6 14-12 12-6-10-6-18C16 28 8 4 24 4z') + P('M22 56h6', 'stroke-width="6"'),
    clock: C(32, 32, 26) + P('M32 14v18l12 8'),
    heart: P('M32 56L8 30C-2 16 16 2 26 12l6 6 6-6c10-10 28 4 18 18z'),
    four: P('M44 58V6L6 42h52'),
    gift: R(8, 26, 48, 30) + R(4, 16, 56, 10) + P('M32 16v40M32 16c-8-14-20-6-12 0M32 16c8-14 20-6 12 0'),
    pen: P('M8 56l4-16L42 10l12 12-30 30z') + P('M36 16l12 12'),
    headpat: C(32, 44, 14) + P('M8 18h32l8-8M8 26h24'),
    ok: C(26, 38, 12) + P('M36 30l14-20M42 38l16-10M42 46l16-4M26 26V12'),
    briefcase: R(4, 20, 56, 36) + P('M22 20V8h20v12M4 36h56'),
    arrow: P('M4 32h46M34 14l20 18-20 18'),
    hug: C(18, 14, 8, F) + C(46, 14, 8, F) + P('M6 58V34l12-8 14 8 14-8 12 8v24'),
    tissue: R(8, 26, 48, 30) + P('M20 26c0-10 8-10 8-20M36 26c0-10 8-10 8-20') + P('M16 40h32'),
    star: P('M32 4l9 20 22 2-17 14 5 22-19-12-19 12 5-22L1 26l22-2z'),
    nametag: R(4, 12, 56, 40) + P('M12 24h40M12 34h24M12 42h16'),
    glass: P('M12 6h40L32 34z') + P('M32 34v22M18 58h28'),
    pig: C(32, 34, 22) + R(22, 34, 20, 14, F) + P('M10 16l10 8M54 16l-10 8M28 40v2M36 40v2', 'stroke-width="5"'),
    cow: P('M10 12c-6 8 0 14 8 16M54 12c6 8 0 14-8 16') + R(16, 20, 32, 38) + R(20, 42, 24, 16, F) + P('M24 32v0M40 32v0', 'stroke-width="6"'),
    house: P('M4 30L32 6l28 24') + P('M12 26v32h40V26') + R(26, 40, 12, 18),
    wobble: C(32, 26, 14, F) + P('M4 54c10 8 46 8 56 0M4 54l2-8M60 54l-2-8'),
    namaste: P('M32 4L18 32v26h28V32z') + P('M32 4v54'),
    wallet: R(4, 14, 56, 38) + P('M40 28h20v14H40z') + C(48, 35, 2, F) + P('M4 22h40'),
    tea: P('M8 22h38v16c0 12-8 20-19 20S8 50 8 38z') + P('M46 26h6c8 0 8 16 0 16h-6') + P('M18 4v10M30 4v10', 'stroke-width="3"')
  };
  window.ICON = function (key) {
    const body = I[key] || I.star;
    return `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
  };
})();
