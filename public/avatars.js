// 12 sharp geometric brutalist SVG avatars (64x64 viewBox).
// Works in browsers (window.AVATARS) and Node (module.exports).
(function (root) {
  'use strict';
  const LIST = [
    {
      id: 0, name: 'Totem Mask', accent: '#FF6D00',
      svg: '<rect x="14" y="8" width="36" height="48" fill="#FF6D00"/><rect x="20" y="18" width="9" height="7" fill="#0A0A0A"/><rect x="35" y="18" width="9" height="7" fill="#0A0A0A"/><polygon points="32,26 27,36 37,36" fill="#0A0A0A"/><rect x="21" y="42" width="22" height="5" fill="#0A0A0A"/><rect x="10" y="16" width="4" height="14" fill="#FFFFFF"/><rect x="50" y="16" width="4" height="14" fill="#FFFFFF"/>'
    },
    {
      id: 1, name: 'Cyber Visor', accent: '#00E5FF',
      svg: '<polygon points="16,12 48,12 54,28 48,52 16,52 10,28" fill="#1A1A1A" stroke="#00E5FF" stroke-width="3"/><rect x="12" y="23" width="40" height="11" fill="#00E5FF"/><rect x="16" y="26" width="14" height="4" fill="#0A0A0A"/><rect x="24" y="42" width="16" height="3" fill="#FFFFFF"/>'
    },
    {
      id: 2, name: 'Oni Horns', accent: '#FF1744',
      svg: '<polygon points="14,22 10,6 24,18" fill="#FFFFFF"/><polygon points="50,22 54,6 40,18" fill="#FFFFFF"/><polygon points="14,20 50,20 46,54 18,54" fill="#FF1744"/><polygon points="20,29 29,33 20,36" fill="#0A0A0A"/><polygon points="44,29 35,33 44,36" fill="#0A0A0A"/><rect x="22" y="43" width="20" height="5" fill="#0A0A0A"/><polygon points="25,43 28,48 31,43" fill="#FFFFFF"/><polygon points="33,43 36,48 39,43" fill="#FFFFFF"/>'
    },
    {
      id: 3, name: 'Nomad Hood', accent: '#FFD600',
      svg: '<polygon points="32,6 56,54 8,54" fill="#FFD600"/><polygon points="32,18 45,46 19,46" fill="#0A0A0A"/><rect x="24" y="30" width="5" height="5" fill="#FFD600"/><rect x="35" y="30" width="5" height="5" fill="#FFD600"/><rect x="24" y="48" width="16" height="3" fill="#0A0A0A"/>'
    },
    {
      id: 4, name: 'Cyclops', accent: '#00E676',
      svg: '<rect x="12" y="10" width="40" height="44" fill="#1C1C1C" stroke="#00E676" stroke-width="3"/><rect x="18" y="18" width="28" height="18" fill="#FFFFFF"/><rect x="27" y="22" width="10" height="10" fill="#00E676"/><rect x="30" y="25" width="4" height="4" fill="#0A0A0A"/><rect x="22" y="44" width="20" height="4" fill="#00E676"/>'
    },
    {
      id: 5, name: 'Minimalist Fox', accent: '#FF9100',
      svg: '<polygon points="10,10 26,22 12,34" fill="#FF9100"/><polygon points="54,10 38,22 52,34" fill="#FF9100"/><polygon points="12,24 52,24 32,56" fill="#FF9100"/><polygon points="22,38 42,38 32,56" fill="#FFFFFF"/><rect x="22" y="29" width="5" height="5" fill="#0A0A0A"/><rect x="37" y="29" width="5" height="5" fill="#0A0A0A"/><polygon points="29,48 35,48 32,54" fill="#0A0A0A"/>'
    },
    {
      id: 6, name: 'Geometric Skull', accent: '#FFFFFF',
      svg: '<polygon points="16,10 48,10 54,24 46,44 42,54 22,54 18,44 10,24" fill="#FFFFFF"/><rect x="18" y="23" width="10" height="10" fill="#0A0A0A"/><rect x="36" y="23" width="10" height="10" fill="#0A0A0A"/><polygon points="32,34 28,41 36,41" fill="#0A0A0A"/><rect x="25" y="46" width="3" height="8" fill="#0A0A0A"/><rect x="31" y="46" width="3" height="8" fill="#0A0A0A"/><rect x="37" y="46" width="3" height="8" fill="#0A0A0A"/>'
    },
    {
      id: 7, name: 'Ronin', accent: '#E040FB',
      svg: '<polygon points="4,24 32,10 60,24" fill="#E040FB"/><rect x="16" y="24" width="32" height="28" fill="#181818" stroke="#FFFFFF" stroke-width="2.5"/><rect x="21" y="30" width="8" height="4" fill="#E040FB"/><rect x="35" y="30" width="8" height="4" fill="#E040FB"/><polygon points="16,40 48,40 44,52 20,52" fill="#E040FB"/>'
    },
    {
      id: 8, name: 'Pyramid Eye', accent: '#FFEA00',
      svg: '<polygon points="32,8 56,54 8,54" fill="#1A1A1A" stroke="#FFEA00" stroke-width="3"/><polygon points="18,38 32,26 46,38 32,48" fill="#FFEA00"/><circle cx="32" cy="37" r="5" fill="#0A0A0A"/><rect x="31" y="33" width="2" height="8" fill="#FFEA00"/>'
    },
    {
      id: 9, name: 'Glitch Face', accent: '#651FFF',
      svg: '<rect x="10" y="12" width="40" height="40" fill="#651FFF"/><rect x="14" y="12" width="40" height="14" fill="#00E676" opacity="0.85"/><rect x="14" y="26" width="36" height="14" fill="#FF1744" opacity="0.85"/><rect x="18" y="20" width="8" height="8" fill="#0A0A0A"/><rect x="38" y="22" width="8" height="8" fill="#0A0A0A"/><rect x="20" y="40" width="24" height="5" fill="#FFFFFF"/>'
    },
    {
      id: 10, name: 'Crown', accent: '#FFC400',
      svg: '<polygon points="8,48 8,20 20,32 32,14 44,32 56,20 56,48" fill="#FFC400"/><rect x="8" y="48" width="48" height="6" fill="#FFFFFF"/><rect x="29" y="30" width="6" height="6" fill="#0A0A0A"/><rect x="15" y="36" width="5" height="5" fill="#0A0A0A"/><rect x="44" y="36" width="5" height="5" fill="#0A0A0A"/>'
    },
    {
      id: 11, name: 'Astral', accent: '#2979FF',
      svg: '<rect x="10" y="10" width="44" height="44" fill="#101828" stroke="#2979FF" stroke-width="3"/><polygon points="32,12 37,27 52,32 37,37 32,52 27,37 12,32 27,27" fill="#2979FF"/><polygon points="32,22 35,29 42,32 35,35 32,42 29,35 22,32 29,29" fill="#FFFFFF"/>'
    }
  ];

  function normalize(id) {
    const n = Number(id);
    if (!Number.isInteger(n) || n < 0 || n >= LIST.length) return 0;
    return n;
  }

  function svg(id) {
    const a = LIST[normalize(id)];
    return `<svg viewBox="0 0 64 64" aria-hidden="true">${a.svg}</svg>`;
  }

  function badge(id, sizeClass) {
    const a = LIST[normalize(id)];
    const cls = sizeClass ? 'avatar-badge ' + sizeClass : 'avatar-badge';
    return `<span class="${cls}" style="--av:${a.accent}" title="${a.name}">${svg(a.id)}</span>`;
  }

  const AVATARS = {
    LIST,
    COUNT: LIST.length,
    normalize,
    svg,
    badge,
    randomId() { return Math.floor(Math.random() * LIST.length); }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = AVATARS;
  root.AVATARS = AVATARS;
})(typeof window !== 'undefined' ? window : globalThis);
