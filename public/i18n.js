// Internationalization (EN / RU / KK) + persistent profile settings.
// Works in browsers (window.I18N) and Node (module.exports).
(function (root) {
  'use strict';
  const LANGS = ['en', 'ru', 'kk'];
  const KEYS = { lang: 'cs_lang', nick: 'taboo_nickname', muted: 'cs_muted' };

  const DICT = {
    en: {
      score: 'SCORE', best: 'BEST', personalBest: 'PERSONAL BEST',
      newPersonalBest: 'NEW PERSONAL BEST!', noBestYet: 'NO BEST YET — SET ONE',
      taboo: 'TABOO', norm: 'NORM', contextPrefix: 'CONTEXT:',
      nickname: 'NICKNAME', soloRun: 'SOLO RUN', publicMatch: 'PUBLIC MATCH',
      createRoom: 'CREATE ROOM', codePlaceholder: 'CODE', join: 'JOIN',
      menuBlurb: 'Sort each gesture into <b style="color:#00E676">NORM</b> (right) or <b style="color:#FF1744">TABOO</b> (left) for the active culture. The rule changes mid-run.',
      controlsHint: '← / A TABOO · → / D NORM · SPACE RETRY · SWIPE OR TAP SIDES',
      profileBtn: 'PROFILE', langBtn: '🌐 EN ▾', profileTitle: 'PROFILE & SETTINGS', avatar: 'AVATAR',
      tutStep1: '1. CHECK ACTIVE CULTURE ↑', tutStep2: '2. TAP / SWIPE: TABOO OR NORM',
      language: 'LANGUAGE', audio: 'AUDIO', soundOn: 'SOUND: ON', soundOff: 'SOUND: MUTED', close: 'DONE',
      privateRoom: 'PRIVATE ROOM · SHARE THE CODE', publicMatchmaking: 'PUBLIC MATCHMAKING',
      publicLobby: 'PUBLIC LOBBY', roomPrefix: 'ROOM:', copyCode: 'COPY CODE', copied: 'COPIED!',
      hostTag: '[HOST]', youTag: '(you)', startMatch: 'START MATCH', waitingHost: 'WAITING FOR HOST',
      leave: 'LEAVE', menu: 'MENU',
      matchStartsIn: 'MATCH STARTS IN {s}s', waitingPlayers: 'WAITING FOR PLAYERS... ({n}/2 MIN)',
      playersConnected: '{n} PLAYERS CONNECTED', playerConnectedOne: '1 PLAYER CONNECTED',
      returningLobby: 'RETURNING TO LOBBY...',
      finalScore: 'FINAL SCORE', finalStandings: 'FINAL STANDINGS', finalizing: 'FINALIZING...',
      mistakeRecap: 'MISTAKE RECAP', flawless: 'FLAWLESS — NO MISTAKES',
      retry: 'RETRY', playAgain: 'PLAY AGAIN', leftTag: '(left)',
      tooSlow: 'TOO SLOW:', sabotageSent: 'SABOTAGE SENT!', sabotagedBy: '{name} SABOTAGED YOU!', rival: 'RIVAL',
      connecting: 'CONNECTING...', serverOfflineSolo: 'SERVER OFFLINE — PLAYING SOLO',
      connectionLost: 'CONNECTION LOST — TRY AGAIN OR PLAY SOLO',
      enterCode: 'ENTER A 4-CHARACTER CODE', offline: 'OFFLINE', error: 'ERROR',
      err_room_not_found: 'ROOM NOT FOUND', err_match_in_progress: 'MATCH ALREADY IN PROGRESS',
      err_room_full: 'ROOM IS FULL', err_only_host: 'ONLY THE HOST CAN START', err_not_in_room: 'NOT IN A ROOM',
      globalTop: 'GLOBAL TOP 15', loading: 'LOADING...', noScoresYet: 'NO SCORES YET'
    },
    ru: {
      score: 'СЧЕТ', best: 'РЕКОРД', personalBest: 'ЛИЧНЫЙ РЕКОРД',
      newPersonalBest: 'НОВЫЙ ЛИЧНЫЙ РЕКОРД!', noBestYet: 'РЕКОРДА ПОКА НЕТ',
      taboo: 'ТАБУ', norm: 'НОРМА', contextPrefix: 'КОНТЕКСТ:',
      nickname: 'НИКНЕЙМ', soloRun: 'ОДИНОЧНАЯ', publicMatch: 'ПУБЛИЧНЫЙ МАТЧ',
      createRoom: 'СОЗДАТЬ КОМНАТУ', codePlaceholder: 'КОД', join: 'ВОЙТИ',
      menuBlurb: 'Сортируйте жесты: <b style="color:#00E676">НОРМА</b> (вправо) или <b style="color:#FF1744">ТАБУ</b> (влево) для текущей культуры. Правила меняются на ходу.',
      controlsHint: '← / A ТАБУ · → / D НОРМА · ПРОБЕЛ РЕСТАРТ · СВАЙП ИЛИ ТАП',
      profileBtn: 'ПРОФИЛЬ', langBtn: '🌐 РУС ▾', profileTitle: 'ПРОФИЛЬ И НАСТРОЙКИ', avatar: 'АВАТАР',
      tutStep1: '1. СМОТРИТЕ ТЕКУЩУЮ КУЛЬТУРУ ↑', tutStep2: '2. НАЖМИТЕ / СВАЙПНИТЕ: ТАБУ ИЛИ НОРМА',
      language: 'ЯЗЫК', audio: 'ЗВУК', soundOn: 'ЗВУК: ВКЛ', soundOff: 'ЗВУК: ВЫКЛ', close: 'ГОТОВО',
      privateRoom: 'ПРИВАТНАЯ КОМНАТА · ПОДЕЛИТЕСЬ КОДОМ', publicMatchmaking: 'ПУБЛИЧНЫЙ ПОДБОР',
      publicLobby: 'ПУБЛИЧНОЕ ЛОББИ', roomPrefix: 'КОМНАТА:', copyCode: 'КОПИРОВАТЬ КОД', copied: 'СКОПИРОВАНО!',
      hostTag: '[ХОСТ]', youTag: '(вы)', startMatch: 'НАЧАТЬ МАТЧ', waitingHost: 'ОЖИДАНИЕ ХОСТА',
      leave: 'ВЫЙТИ', menu: 'МЕНЮ',
      matchStartsIn: 'МАТЧ ЧЕРЕЗ {s}с', waitingPlayers: 'ОЖИДАНИЕ ИГРОКОВ... ({n}/2 МИН)',
      playersConnected: 'ИГРОКОВ В КОМНАТЕ: {n}', playerConnectedOne: 'ИГРОКОВ В КОМНАТЕ: 1',
      returningLobby: 'ВОЗВРАТ В ЛОББИ...',
      finalScore: 'ИТОГОВЫЙ СЧЕТ', finalStandings: 'ИТОГОВАЯ ТАБЛИЦА', finalizing: 'ПОДСЧЕТ...',
      mistakeRecap: 'РАЗБОР ОШИБОК', flawless: 'БЕЗУПРЕЧНО — БЕЗ ОШИБОК',
      retry: 'ЕЩЕ РАЗ', playAgain: 'ИГРАТЬ СНОВА', leftTag: '(вышел)',
      tooSlow: 'СЛИШКОМ МЕДЛЕННО:', sabotageSent: 'САБОТАЖ ОТПРАВЛЕН!', sabotagedBy: '{name} УСТРОИЛ САБОТАЖ!', rival: 'СОПЕРНИК',
      connecting: 'ПОДКЛЮЧЕНИЕ...', serverOfflineSolo: 'СЕРВЕР НЕДОСТУПЕН — ОДИНОЧНАЯ ИГРА',
      connectionLost: 'СВЯЗЬ ПОТЕРЯНА — ПОПРОБУЙТЕ СНОВА',
      enterCode: 'ВВЕДИТЕ 4-ЗНАЧНЫЙ КОД', offline: 'ОФЛАЙН', error: 'ОШИБКА',
      err_room_not_found: 'КОМНАТА НЕ НАЙДЕНА', err_match_in_progress: 'МАТЧ УЖЕ ИДЕТ',
      err_room_full: 'КОМНАТА ЗАПОЛНЕНА', err_only_host: 'НАЧАТЬ МОЖЕТ ТОЛЬКО ХОСТ', err_not_in_room: 'ВЫ НЕ В КОМНАТЕ',
      globalTop: 'МИРОВОЙ ТОП-15', loading: 'ЗАГРУЗКА...', noScoresYet: 'ПОКА НЕТ РЕЗУЛЬТАТОВ'
    },
    kk: {
      score: 'ҰПАЙ', best: 'РЕКОРД', personalBest: 'ЖЕКЕ РЕКОРД',
      newPersonalBest: 'ЖАҢА ЖЕКЕ РЕКОРД!', noBestYet: 'РЕКОРД ӘЛІ ЖОҚ',
      taboo: 'ТЫЙЫМ', norm: 'НОРМА', contextPrefix: 'КОНТЕКСТ:',
      nickname: 'ОЙЫНШЫ АТЫ', soloRun: 'ЖЕКЕ ОЙЫН', publicMatch: 'АШЫҚ ОЙЫН',
      createRoom: 'БӨЛМЕ АШУ', codePlaceholder: 'КОД', join: 'КІРУ',
      menuBlurb: 'Әр әрекетті таңдалған мәдениетке сай <span class="norm">НОРМА</span> (оңға) не <span class="taboo">ТЫЙЫМ</span> (солға) деп сұрыптаңыз. Ережелер ойын барысында өзгереді.',
      controlsHint: '← / A ТЫЙЫМ  ·  → / D НОРМА  ·  SPACE ҚАЙТАЛАУ  ·  СЫРҒЫТУ НЕ БАСУ',
      profileBtn: 'ПРОФИЛЬ', langBtn: '🌐 ҚАЗ ▾', profileTitle: 'ПРОФИЛЬ ЖӘНЕ БАПТАУЛАР', avatar: 'АВАТАР',
      tutStep1: '1. БЕЛСЕНДІ МӘДЕНИЕТТІ ҚАРАҢЫЗ ↑', tutStep2: '2. БАСЫҢЫЗ / СЫРҒЫТЫҢЫЗ: ТЫЙЫМ НЕ НОРМА',
      language: 'ТІЛ', audio: 'ДЫБЫС', soundOn: 'ДЫБЫС: ҚОСУЛЫ', soundOff: 'ДЫБЫС: ӨШІРУЛІ', close: 'ДАЙЫН',
      privateRoom: 'ЖЕКЕ БӨЛМЕ · КОДПЕН БӨЛІСІҢІЗ', publicMatchmaking: 'АШЫҚ ІРІКТЕУ',
      publicLobby: 'АШЫҚ ЛОББИ', roomPrefix: 'БӨЛМЕ:', copyCode: 'КОДТЫ КӨШІРУ', copied: 'КӨШІРІЛДІ!',
      hostTag: '[ИЕСІ]', youTag: '(сіз)', startMatch: 'ОЙЫНДЫ БАСТАУ', waitingHost: 'ИЕСІН КҮТУ',
      leave: 'ШЫҒУ', menu: 'МӘЗІР',
      matchStartsIn: 'ОЙЫН {s}с КЕЙІН БАСТАЛАДЫ', waitingPlayers: 'ОЙЫНШЫЛАРДЫ КҮТУ... ({n}/2 МИН)',
      playersConnected: 'ҚОСЫЛҒАН ОЙЫНШЫЛАР: {n}', playerConnectedOne: 'ҚОСЫЛҒАН ОЙЫНШЫЛАР: 1',
      returningLobby: 'ЛОББИГЕ ОРАЛУ...',
      finalScore: 'ҚОРЫТЫНДЫ ҰПАЙ', finalStandings: 'ҚОРЫТЫНДЫ КЕСТЕ', finalizing: 'ЕСЕПТЕУ...',
      mistakeRecap: 'ҚАТЕЛЕРДІ ТАЛДАУ', flawless: 'МІНСІЗ — ҚАТЕСІЗ',
      retry: 'ҚАЙТАЛАУ', playAgain: 'ҚАЙТА ОЙНАУ', leftTag: '(шықты)',
      tooSlow: 'ТЫМ БАЯУ:', sabotageSent: 'САБОТАЖ ЖІБЕРІЛДІ!', sabotagedBy: '{name} САБОТАЖ ЖАСАДЫ!', rival: 'ҚАРСЫЛАС',
      connecting: 'ҚОСЫЛУДА...', serverOfflineSolo: 'СЕРВЕР ҚОЛЖЕТІМСІЗ — ЖЕКЕ ОЙЫН',
      connectionLost: 'БАЙЛАНЫС ҮЗІЛДІ — ҚАЙТА КӨРІҢІЗ',
      enterCode: '4 ТАҢБАЛЫ КОД ЕНГІЗІҢІЗ', offline: 'ОФЛАЙН', error: 'ҚАТЕ',
      err_room_not_found: 'БӨЛМЕ ТАБЫЛМАДЫ', err_match_in_progress: 'ОЙЫН БАСТАЛЫП КЕТТІ',
      err_room_full: 'БӨЛМЕ ТОЛЫ', err_only_host: 'ТЕК БӨЛМЕ ИЕСІ БАСТАЙ АЛАДЫ', err_not_in_room: 'СІЗ БӨЛМЕДЕ ЕМЕССІЗ',
      globalTop: 'ӘЛЕМДІК ТОП-15', loading: 'ЖҮКТЕЛУДЕ...', noScoresYet: 'НӘТИЖЕЛЕР ӘЛІ ЖОҚ'
    }
  };

  const SERVER_ERR_MAP = {
    'Room not found': 'err_room_not_found',
    'Match already in progress': 'err_match_in_progress',
    'Match in progress': 'err_match_in_progress',
    'Room is full': 'err_room_full',
    'Only the host can start': 'err_only_host',
    'Not in a room': 'err_not_in_room'
  };

  function detectLang(navLang) {
    const raw = String(navLang || (typeof navigator !== 'undefined' && navigator.language) || '').toLowerCase();
    if (raw.startsWith('kk') || raw.startsWith('kz')) return 'kk';
    if (raw.startsWith('ru')) return 'ru';
    return 'en';
  }

  function loadLang() {
    try {
      const saved = localStorage.getItem(KEYS.lang);
      if (LANGS.includes(saved)) return saved;
      const detected = detectLang();
      localStorage.setItem(KEYS.lang, detected);
      return detected;
    } catch (e) {
      return detectLang();
    }
  }

  let current = loadLang();

  function setLang(lang) {
    if (!LANGS.includes(lang)) return current;
    current = lang;
    try { localStorage.setItem(KEYS.lang, lang); } catch (e) {}
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = lang;
    }
    return current;
  }

  function t(key, vars) {
    const table = DICT[current] || DICT.en;
    let str = table[key] !== undefined ? table[key] : (DICT.en[key] !== undefined ? DICT.en[key] : key);
    if (vars) {
      Object.keys(vars).forEach(k => { str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k])); });
    }
    return str;
  }

  function loc(obj, lang) {
    if (obj == null) return '';
    if (typeof obj === 'string') return obj;
    const l = lang || current;
    return obj[l] || obj.en || '';
  }

  function translateServerError(msg) {
    const k = SERVER_ERR_MAP[msg];
    return k ? t(k) : (msg ? String(msg).toUpperCase() : t('error'));
  }

  const I18N = {
    LANGS, KEYS, DICT, detectLang, loadLang, setLang, t, loc, translateServerError,
    getLang() { return current; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = I18N;
  root.I18N = I18N;
})(typeof window !== 'undefined' ? window : globalThis);
