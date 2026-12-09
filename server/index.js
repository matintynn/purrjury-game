/* PURRJURY real-time server: Express + Socket.IO. Holds every room in memory. */
import express from 'express';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Server } from 'socket.io';
import * as G from './game.js';
import { createStore } from './store.js';

const PORT = Number(process.env.PORT) || 3001;
// Players keep their seat while offline (phone locked, app switched). A room is only cleared
// once every player in it has been offline this long.
const ROOM_IDLE_MS = Number(process.env.PURRJURY_ROOM_IDLE_MS) || 30 * 60_000;
// Render's free plan sleeps after ~15 min without incoming requests, which wipes every room.
// While a room is open, the server requests its own public URL to stay awake.
const KEEP_AWAKE_URL = process.env.RENDER_EXTERNAL_URL;
const KEEP_AWAKE_MS = 10 * 60_000;

const app = express();
const http = createServer(app);
const io = new Server(http, { cors: { origin: true } });

const rooms = new Map();     // code -> room
const sessions = new Map();  // token -> { code, playerId }
const sockets = new Map();   // playerId -> socket
const idleTimers = new Map(); // room code -> cleanup timeout (set when nobody in the room is connected)

const guessTimers = new Map(); // room code -> timeout that ends the last-chance guess
const roundTimers = new Map(); // room code -> timeout that ends a draw / question round

const newId = () => randomBytes(6).toString('hex');

/* ---------- saving rooms (survive restarts and redeploys) ---------- */
const store = createStore();
const pendingSaves = new Map(); // room code -> timeout (changes are batched for a moment)
const SAVE_DELAY_MS = 250;

const entryFor = (room) => ({
  room,
  sessions: Object.fromEntries([...sessions].filter(([, s]) => s.code === room.code).map(([t, s]) => [t, s.playerId])),
});
function persist(room) {
  if (!store || pendingSaves.has(room.code)) return;
  pendingSaves.set(room.code, setTimeout(() => {
    pendingSaves.delete(room.code);
    if (rooms.get(room.code) !== room) return;
    store.save(room.code, entryFor(room)).catch((e) => console.error('Save failed:', e.message));
  }, SAVE_DELAY_MS));
}
async function saveAllNow() {
  if (!store) return;
  for (const t of pendingSaves.values()) clearTimeout(t);
  pendingSaves.clear();
  await Promise.all([...rooms.values()].map((r) => store.save(r.code, entryFor(r)).catch(() => {})));
}

/* The caught Undercover has a few seconds to guess; the server ends it when time runs out. */
function scheduleGuess(room) {
  const old = guessTimers.get(room.code);
  const deadline = room.screen === 'lastchance' && room.game && room.game.guess ? room.game.guess.deadline : null;
  if (old && old.deadline === deadline) return; // already counting down for this guess
  if (old) clearTimeout(old.timer);
  guessTimers.delete(room.code);
  if (!deadline) return;
  const timer = setTimeout(() => {
    guessTimers.delete(room.code);
    const r = rooms.get(room.code);
    if (r && G.expireGuess(r)) broadcast(r);
  }, Math.max(0, deadline - Date.now()) + 50);
  guessTimers.set(room.code, { deadline, timer });
}

/* Draw and question rounds run on a clock; when it runs out, everything handed in is shown. */
function scheduleRound(room) {
  const old = roundTimers.get(room.code);
  const g = room.game;
  const deadline = g && (room.screen === 'draw' || room.screen === 'question') && g.phase === 'answer' ? g.deadline : null;
  if (old && old.deadline === deadline) return;
  if (old) clearTimeout(old.timer);
  roundTimers.delete(room.code);
  if (!deadline) return;
  const timer = setTimeout(() => {
    roundTimers.delete(room.code);
    const r = rooms.get(room.code);
    if (r && G.expireRound(r)) broadcast(r);
  }, Math.max(0, deadline - Date.now()) + 50);
  roundTimers.set(room.code, { deadline, timer });
}

function broadcast(room) {
  for (const p of room.players) {
    const s = sockets.get(p.id);
    if (s) s.emit('state', G.viewFor(room, p.id));
  }
  scheduleGuess(room);
  scheduleRound(room);
  persist(room);
}

const tokenOf = (playerId) => {
  for (const [token, sess] of sessions) if (sess.playerId === playerId) return token;
  return null;
};

/* Take a player out of their room (left, removed by the host, or room cleanup). */
function dropPlayer(playerId) {
  const token = tokenOf(playerId);
  const sess = token && sessions.get(token);
  if (!sess) return;
  sessions.delete(token);
  const s = sockets.get(playerId);
  sockets.delete(playerId);
  if (s) s.emit('state', null);
  const room = rooms.get(sess.code);
  if (!room) return;
  if (G.removePlayer(room, playerId)) closeRoom(room.code);
  else { broadcast(room); checkIdle(room); }
}

function closeRoom(code) {
  clearTimeout(idleTimers.get(code));
  idleTimers.delete(code);
  clearTimeout(guessTimers.get(code)?.timer);
  guessTimers.delete(code);
  clearTimeout(roundTimers.get(code)?.timer);
  roundTimers.delete(code);
  clearTimeout(pendingSaves.get(code));
  pendingSaves.delete(code);
  if (store) store.remove(code).catch(() => {});
  rooms.delete(code);
  for (const [token, sess] of sessions) if (sess.code === code) sessions.delete(token);
}

/* Start the cleanup clock when nobody in the room is connected; stop it when someone is back. */
function checkIdle(room) {
  const anyoneHere = room.players.some((p) => p.connected);
  clearTimeout(idleTimers.get(room.code));
  idleTimers.delete(room.code);
  if (!anyoneHere) {
    idleTimers.set(room.code, setTimeout(() => {
      const r = rooms.get(room.code);
      if (r && !r.players.some((p) => p.connected)) closeRoom(room.code);
    }, ROOM_IDLE_MS));
  }
}

const leave = (token) => { const sess = sessions.get(token); if (sess) dropPlayer(sess.playerId); };

io.on('connection', (socket) => {
  const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token.slice(0, 64) : '';
  if (!token) { socket.disconnect(true); return; }

  // Reconnect to an existing seat (page reload, phone sleep, network blip).
  const resumed = sessions.get(token);
  const resumedRoom = resumed && rooms.get(resumed.code);
  if (resumedRoom && resumedRoom.players.some((p) => p.id === resumed.playerId)) {
    const old = sockets.get(resumed.playerId);
    if (old && old.id !== socket.id) old.disconnect(true);
    sockets.set(resumed.playerId, socket);
    resumedRoom.players.find((p) => p.id === resumed.playerId).connected = true;
    checkIdle(resumedRoom);
    broadcast(resumedRoom);
    persist(resumedRoom);
  } else {
    if (resumed) sessions.delete(token);
    socket.emit('state', null);
  }

  const current = () => {
    const sess = sessions.get(token);
    const room = sess && rooms.get(sess.code);
    if (!room) throw new G.GameError('That room is closed.');
    return { room, pid: sess.playerId };
  };

  // Every action replies through an ack: { ok: true } or { error }.
  const on = (event, handler) => socket.on(event, (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      handler(payload || {});
      reply({ ok: true });
    } catch (err) {
      if (err instanceof G.GameError) reply({ error: err.message });
      else { console.error(err); reply({ error: 'Something went wrong. Try again.' }); }
    }
  });

  const act = (event, fn) => on(event, (payload) => {
    const { room, pid } = current();
    fn(room, pid, payload);
    broadcast(room);
  });

  on('room:create', ({ roomName, name, avatar }) => {
    if (sessions.has(token)) leave(token);
    const playerId = newId();
    const room = G.createRoom({ code: G.makeRoomCode(new Set(rooms.keys())), roomName, name, playerId, avatar });
    rooms.set(room.code, room);
    sessions.set(token, { code: room.code, playerId });
    sockets.set(playerId, socket);
    broadcast(room);
  });

  on('room:join', ({ code, name, avatar }) => {
    const c = typeof code === 'string' ? code.trim().toUpperCase() : '';
    const room = rooms.get(c);
    const playerId = newId();
    G.joinRoom(room, { code: c, name, playerId, avatar });
    if (sessions.has(token)) leave(token);
    sessions.set(token, { code: room.code, playerId });
    sockets.set(playerId, socket);
    broadcast(room);
  });

  on('room:leave', () => leave(token));

  act('avatar:set', (room, pid, { avatar }) => G.setAvatar(room, pid, avatar));
  act('avatar:save', (room, pid, { avatar }) => G.saveAvatar(room, pid, avatar));
  act('player:ready', (room, pid) => G.toggleReady(room, pid));
  act('setup:done', (room, pid) => G.finishSetup(room, pid));
  act('game:start', (room, pid) => G.startGame(room, pid));
  act('word:show', (room, pid) => G.showWord(room, pid));
  act('word:hide', (room, pid) => G.hideWord(room, pid));
  act('turn:done', (room, pid, { clue }) => G.completeTurn(room, pid, clue));
  act('chat:send', (room, pid, { text }) => G.sendChat(room, pid, text));
  act('clue:react', (room, pid, { index, emoji }) => G.reactToClue(room, pid, index, emoji));
  act('draw:submit', (room, pid, { drawing }) => G.submitDrawing(room, pid, drawing));
  act('answer:submit', (room, pid, { text }) => G.submitAnswer(room, pid, text));
  act('round:next', (room, pid) => G.nextRound(room, pid));
  act('skip:ask', (room, pid) => G.askSkip(room, pid));
  act('words:skip', (room, pid) => G.skipWords(room, pid));
  act('words:keep', (room, pid) => G.keepWords(room, pid));

  // Drawings are sent on request (not in every state update): only ones already revealed.
  socket.on('drawings:get', (payload, ack) => {
    if (typeof ack !== 'function') return;
    const sess = sessions.get(token);
    const room = sess && rooms.get(sess.code);
    ack({ drawings: room ? G.revealedDrawings(room, payload && payload.ids) : {} });
  });
  act('guess:submit', (room, pid, { text }) => G.submitGuess(room, pid, text));
  act('settings:update', (room, pid, { patch }) => G.updateSettings(room, pid, patch));
  act('radio:set', (room, pid, { station }) => G.setRadio(room, pid, station));
  act('pair:add', (room, pid, { pair }) => G.addCustomPair(room, pid, pair));

  // "Bo is typing…": passed straight to the other players, never stored.
  socket.on('chat:typing', () => {
    const sess = sessions.get(token);
    const room = sess && rooms.get(sess.code);
    if (!room || !G.CHAT_SCREENS.includes(room.screen)) return;
    for (const p of room.players) {
      if (p.id === sess.playerId) continue;
      const s = sockets.get(p.id);
      if (s) s.emit('chat:typing', { playerId: sess.playerId });
    }
  });
  // Nudge: the waited-on player's phone buzzes and shows a banner; everyone sees it in the chat.
  act('player:nudge', (room, pid, { targetId }) => {
    const target = G.nudge(room, pid, targetId);
    const s = sockets.get(target);
    if (s) s.emit('nudge', { from: pid, screen: room.screen });
  });
  act('vote:open', (room, pid) => G.startVote(room, pid));
  act('vote:tie', (room, pid) => G.startTieVote(room, pid));
  act('vote:lock', (room, pid, { targetId }) => G.lockVote(room, pid, targetId));
  act('game:again', (room, pid) => G.playAgain(room, pid));
  act('game:lobby', (room, pid) => G.backToLobby(room, pid));

  // Room Master removes an offline player. Handled outside act() because it also ends their session.
  on('player:remove', ({ playerId }) => {
    const { room, pid } = current();
    G.assertCanRemove(room, pid, playerId);
    dropPlayer(playerId);
  });

  socket.on('disconnect', () => {
    const sess = sessions.get(token);
    if (!sess || sockets.get(sess.playerId) !== socket) return;
    sockets.delete(sess.playerId);
    const room = rooms.get(sess.code);
    if (!room) return;
    const p = room.players.find((x) => x.id === sess.playerId);
    if (p) p.connected = false;
    G.releaseViewing(room, sess.playerId);
    broadcast(room);
    checkIdle(room); // the seat stays; only an all-offline room gets cleaned up later
  });
});

app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: rooms.size }));

if (KEEP_AWAKE_URL) {
  setInterval(() => {
    if (rooms.size === 0) return; // nobody playing: let the free server sleep
    fetch(KEEP_AWAKE_URL + '/healthz').catch(() => {});
  }, KEEP_AWAKE_MS).unref();
}

// Production: serve the built front end from the same port.
if (process.env.NODE_ENV === 'production') {
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

/* Load saved rooms, then open the doors. Everyone starts offline until their phone reconnects. */
async function restore() {
  if (!store) return;
  try {
    // Don't keep players waiting if storage is down: start empty after 5 seconds.
    const entries = await Promise.race([
      store.loadAll(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('storage did not answer in 5s')), 5000).unref()),
    ]);
    for (const { room, sessions: saved } of entries) {
      if (!room || !room.code || !Array.isArray(room.players) || !room.players.length) continue;
      G.upgradeRoom(room);
      room.players.forEach((p) => { p.connected = false; });
      if (room.game) room.game.viewing = null;
      rooms.set(room.code, room);
      for (const [token, playerId] of Object.entries(saved || {})) {
        if (room.players.some((p) => p.id === playerId)) sessions.set(token, { code: room.code, playerId });
      }
      checkIdle(room);
      scheduleGuess(room);
      scheduleRound(room);
    }
    console.log(`Restored ${rooms.size} room(s) from ${store.kind} storage`);
  } catch (e) {
    console.error('Could not load saved rooms:', e.message);
  }
}

// Render stops the old server on every deploy: save everything first.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    await saveAllNow();
    if (store) await store.close();
    process.exit(0);
  });
}

await restore();
http.listen(PORT, () => console.log(`PURRJURY server on http://localhost:${PORT}` + (store ? ` (saving rooms to ${store.kind})` : '')));
