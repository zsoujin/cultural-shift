// TABOO (taboo.soujin.me) — Cloudflare Worker + D1 Leaderboard + Durable Objects (Matchmaker & GameRoom)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MATCH_MS = 45000;
const START_DELAY = 3000;
const LOBBY_COUNTDOWN = 10000;
const END_GRACE = 1500;
const MAX_PLAYERS = 20;
const STALE_ROOM_MS = 10 * 60 * 1000;
const MAX_SCORE = 15000;
const MAX_SYNC_DELTA = 800;
const MIN_SYNC_INTERVAL_MS = 180;
const SCORE_RATE_LIMIT_MS = 5000;

const PLAYER_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const PROFANITY_RE = /\b(fuck|shit|bitch|cunt|dick|cock|pussy|asshole|nigger|nigga|faggot|whore|slut|bastard|blyat|blyad|suka|cyka|pidor|хуй|пизд|бляд|блят|сука|ебан|ёбан|нахуй|пидор|гандон|шлюха|қотақ|сігейін|шешең)\b/iu;
const scoreRateMap = new Map(); // key -> lastSubmitMs

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function randomInt(max) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

function randomSeed() {
  return randomInt(2147483646) + 1;
}

function cleanNickname(raw, maxLen = 16, fallback = null) {
  const stripped = String(raw == null ? '' : raw)
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .trim()
    .slice(0, maxLen);
  if (!stripped || PROFANITY_RE.test(stripped)) {
    return fallback || 'PLAYER';
  }
  return stripped;
}

function cleanAvatarId(raw) {
  const n = Number(raw);
  if (!Number.isInteger(n)) return 0;
  return Math.max(0, Math.min(11, n));
}

function isRateLimited(playerId, ip) {
  const now = Date.now();
  if (scoreRateMap.size > 500) {
    for (const [k, ts] of scoreRateMap.entries()) {
      if (now - ts > SCORE_RATE_LIMIT_MS * 2) scoreRateMap.delete(k);
    }
  }
  const pKey = 'pid:' + playerId;
  const iKey = ip ? 'ip:' + ip : null;
  const pLast = scoreRateMap.get(pKey) || 0;
  const iLast = iKey ? (scoreRateMap.get(iKey) || 0) : 0;
  if (now - pLast < SCORE_RATE_LIMIT_MS || (iKey && now - iLast < SCORE_RATE_LIMIT_MS)) {
    return true;
  }
  scoreRateMap.set(pKey, now);
  if (iKey) scoreRateMap.set(iKey, now);
  return false;
}

function generateRoomCode(existing) {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
    if (!existing.has(code)) return code;
  }
  return 'R' + String(100 + randomInt(900));
}

const ROBOTS_TXT = 'User-agent: *\nAllow: /\nDisallow: /api/\n';
const FAVICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0A0A0A"/><rect x="2" y="2" width="60" height="60" fill="none" stroke="#FFFFFF" stroke-opacity=".2" stroke-width="2"/><rect x="10" y="12" width="44" height="11" fill="#FF1744"/><rect x="26" y="23" width="12" height="29" fill="#FFFFFF"/></svg>';

// ==================== WORKER ENTRYPOINT ====================
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    // Health check
    if (pathname === '/healthz') {
      return new Response('ok', { status: 200, headers: { 'Content-Type': 'text/plain' } });
    }

    // Static crawler & favicon routes (cached at edge)
    if (pathname === '/robots.txt') {
      return new Response(ROBOTS_TXT, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' }
      });
    }
    if (pathname === '/favicon.svg' || pathname === '/favicon.ico') {
      return new Response(FAVICON_SVG, {
        status: 200,
        headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=604800' }
      });
    }

    // ---- D1 Global Leaderboard REST API ----
    if (pathname === '/api/leaderboard' && request.method === 'GET') {
      try {
        const { results } = await env.DB.prepare(
          'SELECT player_id, nickname, best_score, COALESCE(avatar_id, 0) AS avatar_id FROM leaderboard ORDER BY best_score DESC LIMIT 15'
        ).all();
        return json({ leaderboard: results || [] });
      } catch (e) {
        return json({ error: 'Database error' }, 500);
      }
    }

    if (pathname === '/api/score' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400); }
      const playerId = typeof body?.playerId === 'string' ? body.playerId.trim() : '';
      if (!PLAYER_ID_RE.test(playerId)) {
        return json({ error: 'Invalid playerId' }, 400);
      }
      const score = body?.score;
      if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE || score % 50 !== 0) {
        return json({ error: 'Invalid score' }, 400);
      }
      const clientIp = (request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '').split(',')[0].trim();
      if (isRateLimited(playerId, clientIp)) {
        return json({ error: 'Too many requests' }, 429);
      }
      const nickname = cleanNickname(body?.nickname, 16, 'PLAYER');
      const avatarId = cleanAvatarId(body?.avatarId);
      try {
        await env.DB.prepare(
          `INSERT INTO leaderboard (player_id, nickname, best_score, avatar_id, updated_at)
           VALUES (?1, ?2, ?3, ?4, datetime('now'))
           ON CONFLICT(player_id) DO UPDATE SET
             nickname = excluded.nickname,
             best_score = MAX(leaderboard.best_score, excluded.best_score),
             avatar_id = excluded.avatar_id,
             updated_at = excluded.updated_at`
        ).bind(playerId, nickname, score, avatarId).run();
        return json({ ok: true });
      } catch (e) {
        return json({ error: 'Database error' }, 500);
      }
    }

    // ---- Room Creation & Public Matchmaking ----
    if (pathname === '/api/room/create' && request.method === 'POST') {
      const mm = env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global'));
      return mm.fetch(new Request('https://matchmaker/create', { method: 'POST' }));
    }

    if (pathname === '/api/room/public' && request.method === 'POST') {
      const mm = env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global'));
      return mm.fetch(new Request('https://matchmaker/public', { method: 'POST' }));
    }

    // ---- WebSocket Upgrade -> GameRoom DO ----
    const wsMatch = pathname.match(/^\/ws\/([A-Za-z0-9]{4})$/);
    if (wsMatch) {
      const upgrade = request.headers.get('Upgrade');
      if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade', { status: 426 });
      }
      const roomCode = wsMatch[1].toUpperCase();
      const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(roomCode));
      return stub.fetch(request);
    }

    // ---- Static Assets Fallback ----
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  }
};

// ==================== MATCHMAKER DURABLE OBJECT ====================
export class Matchmaker {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rooms = new Map(); // roomCode -> { isPublic, playerCount, status, startsAt, updatedAt }
  }

  pruneStale() {
    const now = Date.now();
    for (const [code, info] of this.rooms.entries()) {
      if (now - info.updatedAt > STALE_ROOM_MS) {
        this.rooms.delete(code);
      }
    }
  }

  async initGameRoom(roomCode, isPublic) {
    const stub = this.env.GAME_ROOM.get(this.env.GAME_ROOM.idFromName(roomCode));
    await stub.fetch(new Request('https://gameroom/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomCode, isPublic })
    }));
  }

  async fetch(request) {
    const url = new URL(request.url);
    this.pruneStale();

    if (url.pathname === '/create' && request.method === 'POST') {
      const roomCode = generateRoomCode(this.rooms);
      this.rooms.set(roomCode, {
        isPublic: false,
        playerCount: 0,
        status: 'LOBBY',
        startsAt: null,
        updatedAt: Date.now()
      });
      await this.initGameRoom(roomCode, false);
      return json({ roomCode, isPublic: false });
    }

    if (url.pathname === '/public' && request.method === 'POST') {
      const now = Date.now();
      for (const [roomCode, info] of this.rooms.entries()) {
        const aboutToStart = info.startsAt && (info.startsAt - now < 1500);
        if (info.isPublic && info.status === 'LOBBY' && info.playerCount < MAX_PLAYERS && !aboutToStart) {
          info.updatedAt = now;
          return json({ roomCode, isPublic: true });
        }
      }
      const roomCode = generateRoomCode(this.rooms);
      this.rooms.set(roomCode, {
        isPublic: true,
        playerCount: 0,
        status: 'LOBBY',
        startsAt: null,
        updatedAt: now
      });
      await this.initGameRoom(roomCode, true);
      return json({ roomCode, isPublic: true });
    }

    if (url.pathname === '/update' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400); }
      const code = String(body?.roomCode || '').toUpperCase();
      if (!code) return json({ error: 'Missing roomCode' }, 400);
      if (body.status === 'EMPTY') {
        this.rooms.delete(code);
      } else {
        const prev = this.rooms.get(code) || { isPublic: !!body.isPublic };
        this.rooms.set(code, {
          isPublic: body.isPublic !== undefined ? !!body.isPublic : prev.isPublic,
          playerCount: Number(body.playerCount) || 0,
          status: body.status || prev.status || 'LOBBY',
          startsAt: body.startsAt ?? null,
          updatedAt: Date.now()
        });
      }
      return json({ ok: true });
    }

    return new Response('Not found', { status: 404 });
  }
}

// ==================== GAME ROOM DURABLE OBJECT (HIBERNATION API) ====================
export class GameRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.meta = null;
  }

  async loadMeta(fallbackCode = '') {
    if (!this.meta) {
      this.meta = (await this.ctx.storage.get('meta')) || {
        roomCode: fallbackCode,
        isPublic: false,
        status: 'LOBBY',
        hostId: null,
        seed: randomSeed(),
        startAt: 0,
        lobbyEndsAt: null,
        matchEndsAt: null,
        nextPlayerNum: 1,
        disconnected: []
      };
    }
    if (fallbackCode && !this.meta.roomCode) {
      this.meta.roomCode = fallbackCode;
    }
    return this.meta;
  }

  async saveMeta() {
    if (this.meta) await this.ctx.storage.put('meta', this.meta);
  }

  send(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch (e) {}
  }

  getSockets() {
    return this.ctx.getWebSockets();
  }

  getPlayer(ws) {
    try { return ws.deserializeAttachment() || null; } catch (e) { return null; }
  }

  setPlayer(ws, data) {
    ws.serializeAttachment(data);
  }

  async notifyMatchmaker() {
    if (!this.env.MATCHMAKER || !this.meta?.roomCode) return;
    const sockets = this.getSockets();
    const activeCount = sockets.filter(ws => {
      const p = this.getPlayer(ws);
      return p && (p.inLobby || p.playing);
    }).length;
    const status = sockets.length === 0 ? 'EMPTY' : this.meta.status;
    try {
      const mm = this.env.MATCHMAKER.get(this.env.MATCHMAKER.idFromName('global'));
      await mm.fetch(new Request('https://matchmaker/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomCode: this.meta.roomCode,
          isPublic: this.meta.isPublic,
          playerCount: activeCount,
          status,
          startsAt: this.meta.lobbyEndsAt
        })
      }));
    } catch (e) {}
  }

  buildRankings() {
    const list = [];
    for (const ws of this.getSockets()) {
      const p = this.getPlayer(ws);
      if (p && (p.playing || p.finished)) {
        list.push({
          id: p.id,
          nickname: p.nickname,
          avatarId: cleanAvatarId(p.avatarId),
          score: p.score,
          combo: p.combo,
          disconnected: false
        });
      }
    }
    for (const d of this.meta.disconnected || []) {
      list.push(d);
    }
    list.sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname));
    return list;
  }

  broadcastLeaderboard() {
    const msg = { type: 'LEADERBOARD_UPDATE', rankings: this.buildRankings() };
    for (const ws of this.getSockets()) {
      const p = this.getPlayer(ws);
      if (p && p.playing) this.send(ws, msg);
    }
  }

  async refreshLobby() {
    if (this.meta.status !== 'LOBBY') return;
    const inLobby = [];
    for (const ws of this.getSockets()) {
      const p = this.getPlayer(ws);
      if (p && p.inLobby) inLobby.push({ ws, p });
    }

    // Ensure host exists among connected lobby players
    if (inLobby.length && !inLobby.some(x => x.p.id === this.meta.hostId)) {
      this.meta.hostId = inLobby[0].p.id;
    } else if (!inLobby.length) {
      this.meta.hostId = null;
    }

    // Update isHost flag on attachments
    for (const { ws, p } of inLobby) {
      const isHost = p.id === this.meta.hostId;
      if (p.isHost !== isHost) {
        p.isHost = isHost;
        this.setPlayer(ws, p);
      }
    }

    // Public room 10s auto-start via Durable Object alarm
    if (this.meta.isPublic) {
      if (inLobby.length >= 2 && !this.meta.lobbyEndsAt) {
        this.meta.lobbyEndsAt = Date.now() + LOBBY_COUNTDOWN;
        await this.ctx.storage.setAlarm(this.meta.lobbyEndsAt);
      } else if (inLobby.length < 2 && this.meta.lobbyEndsAt) {
        this.meta.lobbyEndsAt = null;
        await this.ctx.storage.deleteAlarm();
      }
    }

    await this.saveMeta();
    await this.notifyMatchmaker();

    const msg = {
      type: 'LOBBY_STATE',
      roomCode: this.meta.roomCode,
      isPublic: this.meta.isPublic,
      hostId: this.meta.hostId,
      startsAt: this.meta.lobbyEndsAt,
      serverNow: Date.now(),
      players: inLobby.map(({ p }) => ({ id: p.id, nickname: p.nickname, avatarId: cleanAvatarId(p.avatarId), isHost: p.isHost }))
    };
    for (const { ws } of inLobby) this.send(ws, msg);
  }

  async startMatch() {
    if (this.meta.status !== 'LOBBY') return;
    const parts = [];
    for (const ws of this.getSockets()) {
      const p = this.getPlayer(ws);
      if (p && p.inLobby) parts.push({ ws, p });
    }
    if (!parts.length) return;

    this.meta.status = 'IN_PROGRESS';
    this.meta.lobbyEndsAt = null;
    this.meta.seed = randomSeed();
    this.meta.startAt = Date.now() + START_DELAY;
    this.meta.matchEndsAt = this.meta.startAt + MATCH_MS + END_GRACE;
    this.meta.disconnected = [];

    for (const { ws, p } of parts) {
      p.inLobby = false;
      p.playing = true;
      p.finished = false;
      p.score = 0;
      p.combo = 1;
      p.lastSabotage = 0;
      p.lastSyncAt = 0;
      this.setPlayer(ws, p);
    }

    await this.saveMeta();
    await this.ctx.storage.setAlarm(this.meta.matchEndsAt);
    await this.notifyMatchmaker();

    const msg = {
      type: 'MATCH_START',
      seed: this.meta.seed,
      startAt: this.meta.startAt,
      duration: MATCH_MS,
      serverNow: Date.now()
    };
    for (const { ws } of parts) this.send(ws, msg);
    this.broadcastLeaderboard();
  }

  async endMatch() {
    if (this.meta.status !== 'IN_PROGRESS') return;
    this.meta.status = 'ENDED';
    this.meta.matchEndsAt = null;

    const finishers = [];
    for (const ws of this.getSockets()) {
      const p = this.getPlayer(ws);
      if (p && p.playing) {
        p.finished = true;
        this.setPlayer(ws, p);
        finishers.push({ ws, p });
      }
    }

    const msg = { type: 'MATCH_END', rankings: this.buildRankings() };
    for (const { ws } of finishers) this.send(ws, msg);

    for (const { ws, p } of finishers) {
      p.playing = false;
      this.setPlayer(ws, p);
    }
    this.meta.disconnected = [];
    await this.saveMeta();
    await this.notifyMatchmaker();
  }

  async alarm() {
    await this.loadMeta();
    const now = Date.now();
    if (this.meta.status === 'LOBBY' && this.meta.isPublic && this.meta.lobbyEndsAt && now >= this.meta.lobbyEndsAt - 50) {
      await this.startMatch();
    } else if (this.meta.status === 'IN_PROGRESS' && this.meta.matchEndsAt && now >= this.meta.matchEndsAt - 50) {
      await this.endMatch();
    }
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === '/init' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400); }
      await this.loadMeta(String(body.roomCode || '').toUpperCase());
      this.meta.roomCode = String(body.roomCode || this.meta.roomCode).toUpperCase();
      this.meta.isPublic = !!body.isPublic;
      await this.saveMeta();
      return json({ ok: true });
    }

    const upgrade = request.headers.get('Upgrade');
    if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    const codeMatch = url.pathname.match(/\/ws\/([A-Za-z0-9]{4})$/);
    const code = codeMatch ? codeMatch[1].toUpperCase() : '';
    await this.loadMeta(code);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);

    const id = 'p' + (this.meta.nextPlayerNum++);
    await this.saveMeta();

    this.setPlayer(server, {
      id,
      nickname: 'AGENT',
      avatarId: 0,
      score: 0,
      combo: 1,
      isHost: false,
      inLobby: false,
      playing: false,
      finished: false,
      lastSabotage: 0,
      lastSyncAt: 0
    });

    this.send(server, { type: 'WELCOME', id, serverNow: Date.now() });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    await this.loadMeta();
    const p = this.getPlayer(ws);
    if (!p) return;

    let m;
    try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch (e) { return; }
    if (!m || typeof m.type !== 'string') return;
    const err = message => this.send(ws, { type: 'ERROR', message });

    switch (m.type) {
      case 'JOIN': {
        if (this.meta.status === 'ENDED') {
          this.meta.status = 'LOBBY';
        }
        if (this.meta.status !== 'LOBBY') return err('Match already in progress');
        const activeCount = this.getSockets().filter(s => {
          const sp = this.getPlayer(s);
          return sp && sp.inLobby;
        }).length;
        if (!p.inLobby && activeCount >= MAX_PLAYERS) return err('Room is full');
        p.nickname = cleanNickname(m.nickname, 16);
        p.avatarId = cleanAvatarId(m.avatarId);
        p.inLobby = true;
        p.playing = false;
        p.finished = false;
        p.score = 0;
        p.combo = 1;
        this.setPlayer(ws, p);
        if (!this.meta.hostId) this.meta.hostId = p.id;
        await this.refreshLobby();
        break;
      }

      case 'START_MATCH': {
        if (this.meta.status !== 'LOBBY') return;
        if (this.meta.isPublic || this.meta.hostId !== p.id) return err('Only the host can start');
        await this.startMatch();
        break;
      }

      case 'SYNC_STATE': {
        if (this.meta.status !== 'IN_PROGRESS' || !p.playing) return;
        const now = Date.now();
        if (now < this.meta.startAt - 200 || now > this.meta.startAt + MATCH_MS + END_GRACE) return;
        if (p.lastSyncAt && now - p.lastSyncAt < MIN_SYNC_INTERVAL_MS) return;
        const score = Number(m.score), combo = Number(m.combo);
        if (!Number.isInteger(score) || !Number.isInteger(combo)) return;
        if (score < 0 || score > MAX_SCORE || score % 50 !== 0) return;
        if (score - p.score > MAX_SYNC_DELTA) return;
        p.lastSyncAt = now;
        p.score = score;
        p.combo = Math.max(1, Math.min(8, combo));
        this.setPlayer(ws, p);
        this.broadcastLeaderboard();
        break;
      }

      case 'TRIGGER_SABOTAGE': {
        if (this.meta.status !== 'IN_PROGRESS' || !p.playing) return;
        const now = Date.now();
        if (p.combo < 8 || now - (p.lastSabotage || 0) < 2000) return;
        p.lastSabotage = now;
        this.setPlayer(ws, p);
        const msg = { type: 'FORCE_SHIFT', from: p.nickname };
        for (const other of this.getSockets()) {
          if (other === ws) continue;
          const op = this.getPlayer(other);
          if (op && op.playing) this.send(other, msg);
        }
        break;
      }

      case 'PLAY_AGAIN': {
        if (this.meta.status === 'ENDED') this.meta.status = 'LOBBY';
        if (this.meta.status !== 'LOBBY') return err('Match in progress');
        p.inLobby = true;
        p.finished = false;
        p.playing = false;
        p.score = 0;
        p.combo = 1;
        this.setPlayer(ws, p);
        await this.refreshLobby();
        break;
      }

      case 'LEAVE_ROOM': {
        await this.handleDisconnect(ws);
        try { ws.close(1000, 'Left room'); } catch (e) {}
        break;
      }
    }
  }

  async handleDisconnect(ws) {
    await this.loadMeta();
    const p = this.getPlayer(ws);
    if (!p) return;

    if (this.meta.status === 'IN_PROGRESS' && p.playing) {
      // Preserve player on standings as disconnected without terminating the room
      const already = (this.meta.disconnected || []).some(d => d.id === p.id);
      if (!already) {
        this.meta.disconnected = this.meta.disconnected || [];
        this.meta.disconnected.push({
          id: p.id,
          nickname: p.nickname,
          avatarId: cleanAvatarId(p.avatarId),
          score: p.score,
          combo: p.combo,
          disconnected: true
        });
      }
      p.playing = false;
      p.inLobby = false;
      this.setPlayer(ws, p);
      await this.saveMeta();
      this.broadcastLeaderboard();
      await this.notifyMatchmaker();
      return;
    }

    p.inLobby = false;
    p.playing = false;
    this.setPlayer(ws, p);
    if (this.meta.status === 'LOBBY') {
      await this.refreshLobby();
    } else {
      await this.notifyMatchmaker();
    }
  }

  async webSocketClose(ws) {
    await this.handleDisconnect(ws);
  }

  async webSocketError(ws) {
    await this.handleDisconnect(ws);
  }
}
