// Curated random nickname generator (48 culturally resonant handles + 01-99 suffix).
// Works in browsers (window.NICKNAMES) and Node (module.exports).
(function (root) {
  'use strict';
  const LIST = [
    'NOMAD', 'RONIN', 'KITSUNE', 'BARS', 'SHOGUN', 'STEPPE', 'TULPAR', 'ZENITH',
    'GHOST', 'VIPER', 'KAZAKH', 'SAMURAI', 'SULTAN', 'PHANTOM', 'APEX', 'BERKUT',
    'TENGU', 'MIRAGE', 'FALCON', 'LOTUS', 'KYOTO', 'ASTANA', 'SILK', 'ORBIT',
    'PULSE', 'CIPHER', 'BATYR', 'DERVISH', 'SAMBA', 'VENICE', 'SEOUL', 'KAISER',
    'MOGUL', 'SENSEI', 'SHAMAN', 'SOLAR', 'NEXUS', 'VECTOR', 'KOBRA', 'DRIFT',
    'PRISM', 'VORTEX', 'TITAN', 'ECHO', 'AKIN', 'BAHADUR', 'MONOLITH', 'TAIGA'
  ];

  function randInt(max) {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function random(avoid) {
    for (let i = 0; i < 6; i++) {
      const base = LIST[randInt(LIST.length)];
      const num = String(1 + randInt(99)).padStart(2, '0');
      const name = base + '_' + num;
      if (name !== avoid) return name;
    }
    return LIST[0] + '_' + String(1 + randInt(99)).padStart(2, '0');
  }

  const NICKNAMES = { LIST, random };
  if (typeof module !== 'undefined' && module.exports) module.exports = NICKNAMES;
  root.NICKNAMES = NICKNAMES;
})(typeof window !== 'undefined' ? window : globalThis);
