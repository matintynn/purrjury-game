/* PURRJURY real-time server: Express + Socket.IO. Holds every room in memory. */
import express from 'express';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Server } from 'socket.io';
import * as G from './game.js';

const PORT = Number(process.env.PORT) || 3001;
const GRACE_MS = Number(process.env.PURRJURY_GRACE_MS) || 45_000; // time to reconnect before a seat is freed

const app = express();
const http = createServer(app);
const io = new Server(http, { cors: { origin: true } });

const rooms = new Map();     // code -> room
const sessions = new Map();  // token -> { code, playerId }
const sockets = new Map();   // playerId -> socket
const timers = new Map();    // playerId -> grace timeout

const newId = () => randomBytes(6).toString('hex');

function broadcast(room) {
  for (const p of room.players) {
    const s = sockets.get(p.id);
    if (s) s.emit('state', G.viewFor(room, p.id));
  }
}

function leave(token) {
  const sess = sessions.get(token);
  if (!sess) return;
  sessions.delete(token);
  clearTimeout(timers.get(sess.playerId));
  timers.delete(sess.playerId);
  const s = sockets.get(sess.playerId);
  sockets.delete(sess.playerId);
  if (s) s.emit('state', null);
  const room = rooms.get(sess.code);
  if (!room) return;
  if (G.removePlayer(room, sess.playerId)) rooms.delete(room.code);
  else broadcast(room);
}

io.on('connection', (socket) => {
  const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token.slice(0, 64) : '';
  if (!token) { socket.disconnect(true); return; }

  // Reconnect to an existing seat (page reload, phone sleep, network blip).
  const resumed = sessions.get(token);
  const resumedRoom = resumed && rooms.get(resumed.code);
  if (resumedRoom && resumedRoom.players.some((p) => p.id === resumed.playerId)) {
    clearTimeout(timers.get(resumed.playerId));
    timers.delete(resumed.playerId);
    const old = sockets.get(resumed.playerId);
    if (old && old.id !== socket.id) old.disconnect(true);
    sockets.set(resumed.playerId, socket);
    resumedRoom.players.find((p) => p.id === resumed.playerId).connected = true;
    broadcast(resumedRoom);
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
  act('game:start', (room, pid) => G.startGame(room, pid));
  act('word:show', (room, pid) => G.showWord(room, pid));
  act('word:hide', (room, pid) => G.hideWord(room, pid));
  act('turn:done', (room, pid, { clue }) => G.completeTurn(room, pid, clue));
  act('vote:open', (room, pid) => G.startVote(room, pid));
  act('vote:tie', (room, pid) => G.startTieVote(room, pid));
  act('vote:lock', (room, pid, { targetId }) => G.lockVote(room, pid, targetId));
  act('game:again', (room, pid) => G.playAgain(room, pid));
  act('game:lobby', (room, pid) => G.backToLobby(room, pid));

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
    timers.set(sess.playerId, setTimeout(() => leave(token), GRACE_MS));
  });
});

// Production: serve the built front end from the same port.
if (process.env.NODE_ENV === 'production') {
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

http.listen(PORT, () => console.log(`PURRJURY server on http://localhost:${PORT}`));
