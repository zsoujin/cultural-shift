// Protocol smoke test: node test-server.js (spawns server on port 3999)
const { spawn } = require('child_process');
const WebSocket = require('ws');
const srv = spawn(process.execPath, ['server.js'], { env: Object.assign({}, process.env, { PORT: '3999' }), stdio: 'ignore' });
const fail = m => { console.error('FAIL', m); srv.kill(); process.exit(1); };
const client = name => new Promise(res => {
  const ws = new WebSocket('ws://localhost:3999'); const c = { ws, log: [], name };
  ws.on('message', d => { const m = JSON.parse(d); c.log.push(m); if (m.type === 'WELCOME') c.id = m.id; });
  ws.on('open', () => res(c));
  c.send = (type, p) => ws.send(JSON.stringify(Object.assign({ type }, p)));
  c.last = t => [...c.log].reverse().find(m => m.type === t);
});
const wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(async () => {
  const a = await client('A'), b = await client('B'), c = await client('C');
  a.send('CREATE_PRIVATE', { nickname: 'Alice' }); await wait(150);
  const code = a.last('LOBBY_STATE').roomCode;
  if (!/^[A-Z0-9]{4}$/.test(code)) fail('code ' + code);
  b.send('JOIN_PRIVATE', { roomCode: code, nickname: 'Bob' }); await wait(150);
  c.send('JOIN_PRIVATE', { roomCode: 'ZZZZ', nickname: 'X' }); await wait(100);
  if (!c.last('ERROR')) fail('expected error');
  if (a.last('LOBBY_STATE').players.length !== 2) fail('lobby size');
  b.send('START_MATCH', { roomCode: code }); await wait(100);
  if (a.last('MATCH_START')) fail('non-host started');
  a.send('START_MATCH', { roomCode: code }); await wait(150);
  const ms = a.last('MATCH_START'), ms2 = b.last('MATCH_START');
  if (!ms || ms.seed !== ms2.seed || ms.duration !== 45000) fail('match start');
  await wait(3100);
  a.send('SYNC_STATE', { roomCode: code, score: 1200, combo: 8 });
  b.send('SYNC_STATE', { roomCode: code, score: 300, combo: 2 }); await wait(100);
  const lb = b.last('LEADERBOARD_UPDATE').rankings;
  if (lb[0].nickname !== 'Alice' || lb[0].score !== 1200) fail('leaderboard');
  a.send('TRIGGER_SABOTAGE', { roomCode: code }); await wait(100);
  if (!b.last('FORCE_SHIFT') || a.last('FORCE_SHIFT')) fail('sabotage');
  b.send('TRIGGER_SABOTAGE', { roomCode: code }); await wait(100);
  if (a.last('FORCE_SHIFT')) fail('sabotage w/o x8');
  // public matchmaking
  const p1 = await client('P1'), p2 = await client('P2');
  p1.send('JOIN_PUBLIC', { nickname: 'P1' }); p2.send('JOIN_PUBLIC', { nickname: 'P2' }); await wait(200);
  const ls = p2.last('LOBBY_STATE');
  if (!ls.isPublic || ls.players.length !== 2 || !ls.startsAt) fail('public lobby ' + JSON.stringify(ls));
  p2.ws.close(); await wait(200);
  if (p1.last('LOBBY_STATE').startsAt) fail('countdown not cancelled');
  console.log('ALL OK');
  srv.kill(); process.exit(0);
}, 800);
