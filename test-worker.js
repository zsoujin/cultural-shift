'use strict';
// Unit tests for src/worker.js (Worker REST API + D1 + Matchmaker DO + GameRoom DO Hibernation API).
const { pathToFileURL } = require('url');
const path = require('path');

let failures = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.error('FAIL:', msg); } else console.log('ok  :', msg); };

// ---- Mock WebSocketPair & Cloudflare DO runtime ----
class MockWebSocket {
  constructor() {
    this.sent = [];
    this.attachment = null;
    this.closed = false;
  }
  send(data) { this.sent.push(JSON.parse(data)); }
  serializeAttachment(v) { this.attachment = JSON.parse(JSON.stringify(v)); }
  deserializeAttachment() { return this.attachment ? JSON.parse(JSON.stringify(this.attachment)) : null; }
  close() { this.closed = true; }
  last(type) { return [...this.sent].reverse().find(m => m.type === type); }
}

global.WebSocketPair = class {
  constructor() {
    this[0] = new MockWebSocket();
    this[1] = new MockWebSocket();
  }
};

// Node's Response rejects status 101, so shim Response for 101 WebSocket upgrades in unit tests
const NativeResponse = global.Response;
global.Response = class extends NativeResponse {
  constructor(body, init) {
    if (init && init.status === 101) {
      super(null, { status: 200 });
      this._status = 101;
      this.webSocket = init.webSocket;
    } else {
      super(body, init);
      this._status = init?.status ?? 200;
    }
  }
  get status() { return this._status; }
};

function makeDOState() {
  const store = new Map();
  const sockets = new Set();
  let alarmAt = null;
  return {
    sockets,
    getAlarm: () => alarmAt,
    acceptWebSocket(ws) { sockets.add(ws); },
    getWebSockets() { return [...sockets].filter(s => !s.closed); },
    storage: {
      async get(k) { return store.has(k) ? JSON.parse(JSON.stringify(store.get(k))) : undefined; },
      async put(k, v) { store.set(k, JSON.parse(JSON.stringify(v))); },
      async setAlarm(t) { alarmAt = t; },
      async deleteAlarm() { alarmAt = null; }
    }
  };
}

function makeMockDB() {
  const rows = new Map();
  return {
    prepare(sql) {
      return {
        _params: [],
        bind(...p) { this._params = p; return this; },
        async run() {
          const [pid, nick, score, avId] = this._params;
          const prev = rows.get(pid);
          rows.set(pid, {
            player_id: pid,
            nickname: nick,
            best_score: prev ? Math.max(prev.best_score, score) : score,
            avatar_id: avId ?? 0,
            updated_at: new Date().toISOString()
          });
          return { success: true };
        },
        async all() {
          const results = [...rows.values()]
            .sort((a, b) => b.best_score - a.best_score)
            .slice(0, 15)
            .map(({ player_id, nickname, best_score, avatar_id }) => ({ player_id, nickname, best_score, avatar_id }));
          return { results };
        }
      };
    }
  };
}

(async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, 'src/worker.js')).href);
  const worker = mod.default;
  const { Matchmaker, GameRoom } = mod;

  const mmInstances = new Map();
  const roomInstances = new Map();
  const roomStates = new Map();

  const env = {
    DB: makeMockDB(),
    ASSETS: { async fetch() { return new NativeResponse('<html>OK</html>', { status: 200 }); } },
    MATCHMAKER: {
      idFromName: name => name,
      get(id) {
        if (!mmInstances.has(id)) mmInstances.set(id, new Matchmaker(makeDOState(), env));
        return mmInstances.get(id);
      }
    },
    GAME_ROOM: {
      idFromName: name => name,
      get(id) {
        if (!roomInstances.has(id)) {
          const st = makeDOState();
          roomStates.set(id, st);
          roomInstances.set(id, new GameRoom(st, env));
        }
        return roomInstances.get(id);
      }
    }
  };

  // 1. Static asset fallback + robots.txt + favicon.svg / favicon.ico
  const rIndex = await worker.fetch(new Request('https://taboo.soujin.me/'), env);
  check(rIndex.status === 200 && (await rIndex.text()).includes('OK'), 'static assets fallback works');
  const rRobots = await worker.fetch(new Request('https://taboo.soujin.me/robots.txt'), env);
  const robotsBody = await rRobots.text();
  check(rRobots.status === 200 && robotsBody.includes('Disallow: /api/') && rRobots.headers.get('Cache-Control') === 'public, max-age=86400',
    'GET /robots.txt returns 200 with Disallow: /api/ and 1-day Cache-Control');
  const rFavIco = await worker.fetch(new Request('https://taboo.soujin.me/favicon.ico'), env);
  const rFavSvg = await worker.fetch(new Request('https://taboo.soujin.me/favicon.svg'), env);
  check(rFavIco.status === 200 && rFavSvg.status === 200 && (await rFavIco.text()).includes('<svg') && rFavIco.headers.get('Cache-Control') === 'public, max-age=604800',
    'GET /favicon.ico and /favicon.svg return 200 SVG with 7-day Cache-Control');

  // 2. D1 Score validation, profanity filter, rate limiting & Leaderboard GET
  const bad1 = await worker.fetch(new Request('https://taboo.soujin.me/api/score', {
    method: 'POST', body: JSON.stringify({ playerId: 'short', nickname: 'A', score: 100 })
  }), env);
  check(bad1.status === 400, 'rejects short/invalid playerId (<8 chars)');

  const bad2 = await worker.fetch(new Request('https://taboo.soujin.me/api/score', {
    method: 'POST', body: JSON.stringify({ playerId: 'player_11111111', nickname: 'A', score: 125 })
  }), env);
  check(bad2.status === 400, 'rejects score not divisible by 50');

  const bad3 = await worker.fetch(new Request('https://taboo.soujin.me/api/score', {
    method: 'POST', body: JSON.stringify({ playerId: 'player_11111111', nickname: 'A', score: 15500 })
  }), env);
  check(bad3.status === 400, 'rejects score > 15000');

  const ok1 = await worker.fetch(new Request('https://taboo.soujin.me/api/score', {
    method: 'POST', headers: { 'CF-Connecting-IP': '1.1.1.1' },
    body: JSON.stringify({ playerId: 'player_11111111', nickname: 'Айбек', score: 1200, avatarId: 5 })
  }), env);
  const rateLimited = await worker.fetch(new Request('https://taboo.soujin.me/api/score', {
    method: 'POST', headers: { 'CF-Connecting-IP': '1.1.1.1' },
    body: JSON.stringify({ playerId: 'player_11111111', nickname: 'Айбек', score: 1400, avatarId: 9 })
  }), env);
  check(rateLimited.status === 429, 'rate limits duplicate submission within 5s with 429');

  const ok2 = await worker.fetch(new Request('https://taboo.soujin.me/api/score', {
    method: 'POST', headers: { 'CF-Connecting-IP': '2.2.2.2' },
    body: JSON.stringify({ playerId: 'player_22222222', nickname: 'Alice', score: 2500, avatarId: 3 })
  }), env);
  const okProfane = await worker.fetch(new Request('https://taboo.soujin.me/api/score', {
    method: 'POST', headers: { 'CF-Connecting-IP': '3.3.3.3' },
    body: JSON.stringify({ playerId: 'player_33333333', nickname: '<b>fuck</b>', score: 500, avatarId: 99 })
  }), env);
  check(ok1.status === 200 && ok2.status === 200 && okProfane.status === 200, 'valid scores upsert cleanly');

  const lbRes = await worker.fetch(new Request('https://taboo.soujin.me/api/leaderboard'), env);
  const lb = (await lbRes.json()).leaderboard;
  check(lb.length === 3 && lb[0].nickname === 'Alice' && lb[0].best_score === 2500 && lb[0].avatar_id === 3 && lb[2].nickname === 'PLAYER' && lb[2].avatar_id === 11,
    'D1 leaderboard sorts top scores, filters profanity to PLAYER, and clamps avatar_id to 0..11');

  // 3. Private Room create + WS upgrade + Lobby + Host promotion + Match + Sabotage
  const crRes = await worker.fetch(new Request('https://taboo.soujin.me/api/room/create', { method: 'POST' }), env);
  const { roomCode } = await crRes.json();
  check(/^[A-Z0-9]{4}$/.test(roomCode), 'POST /api/room/create returns 4-char code (' + roomCode + ')');

  const noUpgrade = await worker.fetch(new Request('https://taboo.soujin.me/ws/' + roomCode), env);
  check(noUpgrade.status === 426, 'GET /ws/:code without Upgrade header returns 426');

  const wsReq = code => new Request('https://taboo.soujin.me/ws/' + code, { headers: { Upgrade: 'websocket' } });
  const up1 = await worker.fetch(wsReq(roomCode), env);
  const up2 = await worker.fetch(wsReq(roomCode), env);
  check(up1.status === 101 && up2.status === 101, 'WS upgrades return 101');

  const roomDO = roomInstances.get(roomCode);
  const [s1, s2] = roomStates.get(roomCode).getWebSockets();
  await roomDO.webSocketMessage(s1, JSON.stringify({ type: 'JOIN', nickname: 'Host1', avatarId: 2 }));
  await roomDO.webSocketMessage(s2, JSON.stringify({ type: 'JOIN', nickname: 'Guest2', avatarId: 11 }));
  const lobby1 = s1.last('LOBBY_STATE');
  check(lobby1 && lobby1.players.length === 2 && lobby1.players[0].isHost && lobby1.players[0].avatarId === 2 && lobby1.players[1].avatarId === 11,
    'GameRoom broadcasts LOBBY_STATE with host assignment and avatarId');

  // Non-host cannot start
  await roomDO.webSocketMessage(s2, JSON.stringify({ type: 'START_MATCH' }));
  check(!s1.last('MATCH_START') && s2.last('ERROR'), 'non-host cannot start private match');

  // Host starts match
  await roomDO.webSocketMessage(s1, JSON.stringify({ type: 'START_MATCH' }));
  const ms1 = s1.last('MATCH_START'), ms2 = s2.last('MATCH_START');
  check(ms1 && ms2 && ms1.seed === ms2.seed && ms1.duration === 45000, 'MATCH_START broadcasts shared seed & 45s duration');

  // Advance startAt so SYNC_STATE is in window
  roomDO.meta.startAt = Date.now() - 1000;
  // Spoofed delta > +800 is rejected
  await roomDO.webSocketMessage(s1, JSON.stringify({ type: 'SYNC_STATE', score: 1500, combo: 8 }));
  check(s1.deserializeAttachment().score === 0, 'GameRoom rejects SYNC_STATE jump > +800');
  // Valid +800 delta accepted
  await roomDO.webSocketMessage(s1, JSON.stringify({ type: 'SYNC_STATE', score: 800, combo: 8 }));
  // Rapid message < 180ms ignored
  await roomDO.webSocketMessage(s1, JSON.stringify({ type: 'SYNC_STATE', score: 1600, combo: 8 }));
  check(s1.deserializeAttachment().score === 800, 'GameRoom enforces 180ms minimum interval between SYNC_STATE messages');
  await roomDO.webSocketMessage(s2, JSON.stringify({ type: 'SYNC_STATE', score: 600, combo: 2 }));
  const liveLb = s2.last('LEADERBOARD_UPDATE').rankings;
  check(liveLb[0].nickname === 'Host1' && liveLb[0].score === 800 && liveLb[0].avatarId === 2, 'SYNC_STATE broadcasts sorted LEADERBOARD_UPDATE with avatarId');

  await roomDO.webSocketMessage(s1, JSON.stringify({ type: 'TRIGGER_SABOTAGE' }));
  check(!!s2.last('FORCE_SHIFT') && !s1.last('FORCE_SHIFT'), 'TRIGGER_SABOTAGE sends FORCE_SHIFT only to rivals');

  // End match via alarm
  roomDO.meta.matchEndsAt = Date.now() - 10;
  await roomDO.alarm();
  check(!!s1.last('MATCH_END') && s1.last('MATCH_END').rankings[0].nickname === 'Host1', 'match alarm triggers MATCH_END');

  // 4. Public matchmaking + 10s auto-start alarm + host promotion on disconnect
  const pub1 = await (await worker.fetch(new Request('https://taboo.soujin.me/api/room/public', { method: 'POST' }), env)).json();
  const pub2 = await (await worker.fetch(new Request('https://taboo.soujin.me/api/room/public', { method: 'POST' }), env)).json();
  check(pub1.roomCode === pub2.roomCode, 'POST /api/room/public pairs two players into the same open public room');

  await worker.fetch(wsReq(pub1.roomCode), env);
  await worker.fetch(wsReq(pub1.roomCode), env);
  const pubDO = roomInstances.get(pub1.roomCode);
  const pubState = roomStates.get(pub1.roomCode);
  const [ps1, ps2] = pubState.getWebSockets();
  await pubDO.webSocketMessage(ps1, JSON.stringify({ type: 'JOIN', nickname: 'PubA' }));
  check(!pubState.getAlarm(), 'public room with 1 player does not schedule alarm yet');
  await pubDO.webSocketMessage(ps2, JSON.stringify({ type: 'JOIN', nickname: 'PubB' }));
  check(!!pubState.getAlarm() && !!ps2.last('LOBBY_STATE').startsAt, 'public room with >=2 players schedules 10s auto-start alarm');

  // Disconnect first player -> cancels alarm & promotes PubB to host
  ps1.close();
  await pubDO.webSocketClose(ps1);
  const afterLeave = ps2.last('LOBBY_STATE');
  check(!pubState.getAlarm() && afterLeave.players.length === 1 && afterLeave.players[0].isHost,
    'disconnect cancels public alarm and promotes remaining player to host');

  console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nWORKER & DO TESTS PASSED');
  process.exit(failures ? 1 : 0);
})();
