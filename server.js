'use strict';
// Cultural Shift multiplayer server: static files + WebSocket rooms. In-memory only.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const MATCH_MS = 45000, START_DELAY = 3000, LOBBY_COUNTDOWN = 10000, END_GRACE = 1500;
const MAX_PLAYERS = 20;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// ---- Static hosting (whitelist) ----
const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/game.js': ['game.js', 'text/javascript; charset=utf-8'],
  '/data.js': ['data.js', 'text/javascript; charset=utf-8'],
  '/data.json': ['data.json', 'application/json; charset=utf-8'],
  '/deck.js': ['deck.js', 'text/javascript; charset=utf-8'],
  '/i18n.js': ['i18n.js', 'text/javascript; charset=utf-8'],
  '/icons.js': ['icons.js', 'text/javascript; charset=utf-8']
};
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  const entry = STATIC[url];
  if (!entry) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, entry[0]), (err, buf) => {
    if (err) { res.writeHead(500); return res.end('Error'); }
    res.writeHead(200, { 'Content-Type': entry[1], 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

// ---- State ----
const rooms = new Map();   // code -> room
let nextId = 1;

const send = (p, obj) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(obj)); };
const connectedOf = room => [...room.players.values()].filter(p => p.connected);
const cleanName = n => {
  n = String(n == null ? '' : n).replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 12);
  return n || 'AGENT_' + crypto.randomInt(1000, 10000);
};
function genCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
}
const newSeed = () => crypto.randomInt(1, 2147483647);

function createRoom(isPublic) {
  const room = { code: genCode(), isPublic, hostId: null, status: 'LOBBY', players: new Map(), seed: newSeed(),
    startAt: 0, lobbyTimer: null, lobbyEndsAt: null, matchTimer: null };
  rooms.set(room.code, room);
  return room;
}
function destroyRoom(room) {
  clearTimeout(room.lobbyTimer); clearTimeout(room.matchTimer);
  rooms.delete(room.code);
}
function addPlayer(room, p) {
  p.room = room; p.inLobby = true; p.playing = false; p.score = 0; p.combo = 0; p.connected = true;
  room.players.set(p.id, p);
  if (!room.hostId) room.hostId = p.id;
}

function rankings(room) {
  return [...room.players.values()].filter(p => p.playing || p.finished)
    .sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname))
    .map(p => ({ id: p.id, nickname: p.nickname, score: p.score, combo: p.combo, disconnected: !p.connected }));
}
function broadcastLeaderboard(room) {
  const msg = { type: 'LEADERBOARD_UPDATE', rankings: rankings(room) };
  connectedOf(room).filter(p => p.playing).forEach(p => send(p, msg));
}

function refreshLobby(room) {
  if (room.status !== 'LOBBY') return;
  const inLobby = connectedOf(room).filter(p => p.inLobby);
  if (room.isPublic) {
    if (inLobby.length >= 2 && !room.lobbyTimer) {
      room.lobbyEndsAt = Date.now() + LOBBY_COUNTDOWN;
      room.lobbyTimer = setTimeout(() => startMatch(room), LOBBY_COUNTDOWN);
    } else if (inLobby.length < 2 && room.lobbyTimer) {
      clearTimeout(room.lobbyTimer); room.lobbyTimer = null; room.lobbyEndsAt = null;
    }
  }
  const msg = { type: 'LOBBY_STATE', roomCode: room.code, isPublic: room.isPublic, hostId: room.hostId,
    startsAt: room.lobbyEndsAt, serverNow: Date.now(),
    players: inLobby.map(p => ({ id: p.id, nickname: p.nickname, isHost: p.id === room.hostId })) };
  inLobby.forEach(p => send(p, msg));
}

function startMatch(room) {
  if (room.status !== 'LOBBY') return;
  clearTimeout(room.lobbyTimer); room.lobbyTimer = null; room.lobbyEndsAt = null;
  const parts = connectedOf(room).filter(p => p.inLobby);
  if (!parts.length) return;
  room.status = 'PLAYING';
  room.seed = newSeed();
  room.startAt = Date.now() + START_DELAY;
  room.players.forEach(p => { p.playing = false; p.finished = false; });
  parts.forEach(p => { p.playing = true; p.inLobby = false; p.score = 0; p.combo = 0; p.lastSabotage = 0; });
  const msg = { type: 'MATCH_START', seed: room.seed, startAt: room.startAt, duration: MATCH_MS, serverNow: Date.now() };
  parts.forEach(p => send(p, msg));
  broadcastLeaderboard(room);
  room.matchTimer = setTimeout(() => endMatch(room), START_DELAY + MATCH_MS + END_GRACE);
}

function endMatch(room) {
  if (room.status !== 'PLAYING') return;
  room.status = 'ENDED';
  room.players.forEach(p => { if (p.playing) { p.finished = true; } });
  const msg = { type: 'MATCH_END', rankings: rankings(room) };
  connectedOf(room).filter(p => p.finished).forEach(p => send(p, msg));
  room.players.forEach(p => { p.playing = false; });
  // drop players who disconnected mid-match; destroy the room if nobody is left
  room.players.forEach((p, id) => { if (!p.connected) room.players.delete(id); });
  if (!room.players.size) destroyRoom(room);
}

function leaveRoom(p) {
  const room = p.room;
  if (!room) return;
  p.room = null;
  if (room.status === 'PLAYING' && p.playing) {
    p.connected = false;            // keep in standings, room continues
    broadcastLeaderboard(room);
  } else {
    room.players.delete(p.id);
  }
  if (!connectedOf(room).length) return destroyRoom(room);
  if (room.hostId === p.id) {
    const next = connectedOf(room).find(q => q.inLobby) || connectedOf(room)[0];
    room.hostId = next.id;
  }
  refreshLobby(room);
}

function joinRoom(p, room) {
  leaveRoom(p);
  addPlayer(room, p);
  refreshLobby(room);
}

// ---- WebSocket ----
const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', ws => {
  const p = { id: 'p' + (nextId++), ws, nickname: 'AGENT', room: null, inLobby: false, playing: false, connected: true,
    score: 0, combo: 0, msgCount: 0, msgWindow: Date.now(), alive: true };
  ws.on('pong', () => { p.alive = true; });
  send(p, { type: 'WELCOME', id: p.id, serverNow: Date.now() });

  ws.on('message', raw => {
    const now = Date.now();
    if (now - p.msgWindow > 1000) { p.msgWindow = now; p.msgCount = 0; }
    if (++p.msgCount > 40) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.type !== 'string') return;
    const err = message => send(p, { type: 'ERROR', message });

    switch (m.type) {
      case 'CREATE_PRIVATE': {
        p.nickname = cleanName(m.nickname);
        joinRoom(p, createRoom(false));
        break;
      }
      case 'JOIN_PRIVATE': {
        p.nickname = cleanName(m.nickname);
        const room = rooms.get(String(m.roomCode || '').toUpperCase().trim());
        if (!room || room.isPublic) return err('Room not found');
        if (room.status !== 'LOBBY') return err('Match already in progress');
        if (room.players.size >= MAX_PLAYERS) return err('Room is full');
        joinRoom(p, room);
        break;
      }
      case 'JOIN_PUBLIC': {
        p.nickname = cleanName(m.nickname);
        let room = [...rooms.values()].find(r => r.isPublic && r.status === 'LOBBY' && r.players.size < MAX_PLAYERS &&
          !(r.lobbyEndsAt && r.lobbyEndsAt - Date.now() < 1500));
        if (!room) room = createRoom(true);
        joinRoom(p, room);
        break;
      }
      case 'START_MATCH': {
        const room = p.room;
        if (!room || room.status !== 'LOBBY') return;
        if (room.isPublic || room.hostId !== p.id) return err('Only the host can start');
        startMatch(room);
        break;
      }
      case 'PLAY_AGAIN': {
        const room = p.room;
        if (!room) return err('Not in a room');
        if (room.status === 'ENDED') room.status = 'LOBBY';
        if (room.status !== 'LOBBY') return err('Match in progress');
        p.inLobby = true; p.finished = false; p.score = 0; p.combo = 0;
        if (!connectedOf(room).some(q => q.id === room.hostId && q.inLobby)) room.hostId = p.id;
        refreshLobby(room);
        break;
      }
      case 'LEAVE_ROOM': leaveRoom(p); break;
      case 'SYNC_STATE': {
        const room = p.room;
        if (!room || room.status !== 'PLAYING' || !p.playing) return;
        const t = Date.now();
        if (t < room.startAt - 200 || t > room.startAt + MATCH_MS + END_GRACE) return;
        const score = Number(m.score), combo = Number(m.combo);
        if (!Number.isFinite(score) || !Number.isFinite(combo)) return;
        p.score = Math.max(0, Math.min(1e6, Math.floor(score)));
        p.combo = Math.max(1, Math.min(8, Math.floor(combo)));
        broadcastLeaderboard(room);
        break;
      }
      case 'TRIGGER_SABOTAGE': {
        const room = p.room;
        if (!room || room.status !== 'PLAYING' || !p.playing) return;
        const t = Date.now();
        if (p.combo < 8 || t - p.lastSabotage < 2000) return;
        p.lastSabotage = t;
        connectedOf(room).filter(q => q.playing && q.id !== p.id)
          .forEach(q => send(q, { type: 'FORCE_SHIFT', from: p.nickname }));
        break;
      }
    }
  });
  ws.on('close', () => { p.connected = false; leaveRoom(p); });
  ws.on('error', () => {});
});

setInterval(() => {
  wss.clients.forEach(ws => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false; ws.ping();
  });
}, 30000);
// reuse 'pong' to keep sockets alive
wss.on('connection', ws => { ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; }); });

server.listen(PORT, () => console.log('Cultural Shift server on http://localhost:' + PORT));
