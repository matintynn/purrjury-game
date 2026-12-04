/* PURRJURY game rules. Mirrors reference/Table.dc.html (room, game, screen).
   The server is authoritative: every action here runs on the server only. */
import { WORD_BANK } from './wordBank.js';
import {
  DEFAULT_AVATAR, COLORS, FACES, EYES, BROWS, NOSE, MOUTH, HAIR, HATS,
} from '../avatar/avatarParts.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
const ROOM_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export class GameError extends Error {}
const fail = (msg) => { throw new GameError(msg); };

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

export function makeRoomCode(taken = new Set()) {
  for (;;) {
    let s = '';
    for (let i = 0; i < 3; i++) s += ROOM_LETTERS[Math.floor(Math.random() * ROOM_LETTERS.length)];
    for (let i = 0; i < 3; i++) s += Math.floor(Math.random() * 10);
    if (!taken.has(s)) return s;
  }
}

const EMPTY_GAME = {
  category: '', majority: '', undercover: '', undercoverId: null, sequence: [],
  round: 1, turn: 0, done: {}, revealed: {}, viewing: null, votes: {}, counts: {},
  clues: [], // [{ round, playerId, text }] public: everyone sees them, so remote players can follow
  chat: [],  // [{ id, playerId, text }] discussion chat for this game
  turnStartedAt: 0, // when the current speaker's turn began (hidden clue timer)
  awarded: null, // playerId -> points won this game, set once when results arrive
  candidates: null, tieCount: 0, eliminatedId: null, outcome: null,
};

/* ---------- avatar validation (only known parts are stored) ---------- */
const AVATAR_OPTIONS = {
  face: FACES, skin: COLORS.skin, eyes: EYES, brows: BROWS, nose: NOSE,
  mouth: MOUTH, hair: HAIR, hairColor: COLORS.hair, accessory: HATS,
};
/* Placeholder characters (public/placeholder-avatar/avatar-01..12.png). One per player per room. */
export const PRESETS = Array.from({ length: 12 }, (_, i) => 'avatar-' + String(i + 1).padStart(2, '0'));

export function cleanAvatar(input) {
  const out = { ...DEFAULT_AVATAR };
  if (!input || typeof input !== 'object') return out;
  if (PRESETS.includes(input.preset)) out.preset = input.preset;
  for (const key of Object.keys(AVATAR_OPTIONS)) {
    const v = input[key];
    if (typeof v === 'string' && Object.prototype.hasOwnProperty.call(AVATAR_OPTIONS[key], v)) out[key] = v;
  }
  return out;
}

/* Every player always has a placeholder character: their saved one if it's free, otherwise a random free one. */
function assignAvatar(avatar, takenPlayers) {
  const av = cleanAvatar(avatar);
  const taken = new Set(takenPlayers.map((p) => p.avatar.preset));
  if (!av.preset || taken.has(av.preset)) {
    const free = PRESETS.filter((id) => !taken.has(id));
    av.preset = pickOne(free.length ? free : PRESETS);
  }
  return av;
}

const cleanText = (s, max) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/* ---------- room + lobby ---------- */
export function createRoom({ code, roomName, name, playerId, avatar }) {
  const n = cleanText(name, 16);
  if (!n) fail('Type your player name first.');
  return {
    code,
    name: cleanText(roomName, 24) || 'Game night',
    players: [{ id: playerId, name: n, host: true, ready: false, avatar: assignAvatar(avatar, []), avatarDone: false, connected: true }],
    game: null,
    screen: 'lobby',
    notice: '',
    lastPair: null,
    usedPairs: [], // word pairs already played in this room, so none repeat until all 40 are used
    scores: {},    // playerId -> points for the night
  };
}

export function joinRoom(room, { code, name, playerId, avatar }) {
  const n = cleanText(name, 16);
  const c = cleanText(code, 6).toUpperCase();
  if (!n) fail('Enter your player name so everyone knows who you are.');
  if (!c) fail('Enter the room code from the Room Master.');
  if (!room) fail('No room called ' + c + ' is open. Check the code.');
  if (room.game) fail('A game is already running. Wait for the next lobby.');
  if (room.players.length >= MAX_PLAYERS) fail('That room is full.');
  if (room.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) fail('Someone already has that name.');
  const av = assignAvatar(avatar, room.players);
  room.players.push({ id: playerId, name: n, host: false, ready: false, avatar: av, avatarDone: false, connected: true });
  room.notice = '';
}

/* Removes a player (they left, or the host removed them while offline).
   The game keeps going without them when it can. Returns true when the room is now empty. */
export function removePlayer(room, playerId) {
  const leaving = room.players.find((p) => p.id === playerId);
  if (!leaving) return room.players.length === 0;
  room.players = room.players.filter((p) => p.id !== playerId);
  if (room.players.length === 0) return true;
  if (leaving.host) room.players[0].host = true;
  delete room.scores[playerId];
  const g = room.game;
  if (g && room.screen !== 'results') {
    if (playerId === g.undercoverId || room.players.length < MIN_PLAYERS) {
      // Without the Undercover (or with under 3 players) the round can't finish.
      room.game = null;
      room.screen = 'lobby';
      room.players.forEach((p) => { p.ready = false; });
      room.notice = leaving.name + ' left, so the round ended.';
      return false;
    }
    continueWithout(room, playerId);
    room.notice = leaving.name + ' left. The game goes on without them.';
    return false;
  }
  room.notice = leaving.name + ' left the room.';
  return false;
}

/* Points, awarded once per game:
   - majority catch the Undercover: every majority player +1
   - Undercover escapes: Undercover +3
   - quickest clues (lowest average clue time, from the hidden turn timer): +1 */
export const POINTS = { majorityCatch: 1, undercoverEscape: 3, quickest: 1 };

/* Average clue time per player still in the room, fastest first. */
export function clueSpeeds(g, players) {
  return players
    .map((p) => {
      const times = g.clues.filter((c) => c.playerId === p.id && typeof c.ms === 'number').map((c) => c.ms);
      return times.length ? { playerId: p.id, avgMs: Math.round(times.reduce((a, b) => a + b, 0) / times.length) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.avgMs - b.avgMs);
}

function settle(room) {
  const g = room.game;
  if (!g || room.screen !== 'results' || g.awarded) return;
  const awarded = {};
  const add = (id, pts) => { awarded[id] = (awarded[id] || 0) + pts; };
  if (g.outcome === 'majority') {
    room.players.forEach((p) => { if (p.id !== g.undercoverId) add(p.id, POINTS.majorityCatch); });
  } else if (room.players.some((p) => p.id === g.undercoverId)) {
    add(g.undercoverId, POINTS.undercoverEscape);
  }
  const speeds = clueSpeeds(g, room.players);
  const quickest = speeds.length ? speeds.filter((x) => x.avgMs === speeds[0].avgMs).map((x) => x.playerId) : [];
  quickest.forEach((id) => add(id, POINTS.quickest));
  for (const [id, pts] of Object.entries(awarded)) room.scores[id] = (room.scores[id] || 0) + pts;
  g.awarded = awarded;
  g.speeds = speeds;
  g.quickest = quickest;
}

function eliminate(room, eliminatedId) {
  const g = room.game;
  g.eliminatedId = eliminatedId;
  g.outcome = eliminatedId === g.undercoverId ? 'majority' : 'undercover';
  room.screen = 'results';
  settle(room);
}

/* Takes a removed player out of the running round and moves the game on if they were holding it up. */
function continueWithout(room, id) {
  const g = room.game;
  const strip = (o) => { const c = { ...o }; delete c[id]; return c; };
  const idx = g.sequence.indexOf(id);
  g.sequence = g.sequence.filter((x) => x !== id);
  g.done = strip(g.done);
  g.revealed = strip(g.revealed);
  if (g.viewing === id) g.viewing = null;

  if (room.screen === 'reveal' && room.players.every((p) => g.revealed[p.id])) {
    g.turn = 0; g.round = 1; g.done = {};
    g.turnStartedAt = Date.now();
    room.screen = 'describe';
  }
  if (room.screen === 'describe') {
    if (idx !== -1 && idx < g.turn) g.turn -= 1;
    if (g.turn >= g.sequence.length) { // they were the last speaker of the round
      if (g.round === 1) { g.round = 2; g.turn = 0; g.done = {}; g.turnStartedAt = Date.now() + ROUND2_GRACE_MS; } else room.screen = 'discuss';
    } else if (idx === g.turn) g.turnStartedAt = Date.now(); // the next speaker's clock starts now
  }
  if (room.screen === 'vote' || room.screen === 'tie') {
    if (g.candidates) g.candidates = g.candidates.filter((x) => x !== id);
    if (g.candidates && g.candidates.length === 1) { eliminate(room, g.candidates[0]); return; }
    // Ballots cast by them, or for them, no longer count; those voters vote again.
    const votes = {};
    for (const [voter, target] of Object.entries(g.votes)) if (voter !== id && target !== id) votes[voter] = target;
    g.votes = votes;
    if (room.screen === 'vote') {
      const next = resolveVotes(g, votes, room.players);
      room.game = next.game;
      room.screen = next.screen;
      settle(room);
    }
  }
}

/* Room Master may remove someone who has gone offline and isn't coming back.
   Throws if not allowed; the server then removes them with removePlayer. */
export function assertCanRemove(room, hostId, targetId) {
  requireHost(room, hostId);
  const target = room.players.find((p) => p.id === targetId) || fail('That player already left.');
  if (target.id === hostId) fail("You can't remove yourself. Use Leave room.");
  if (target.connected) fail('You can only remove players who are offline.');
}

const player = (room, id) => room.players.find((p) => p.id === id) || fail('You are not in this room.');
const requireHost = (room, id) => { if (!player(room, id).host) fail('Only the Room Master can do that.'); };
const requireScreen = (room, ...screens) => { if (!screens.includes(room.screen)) fail('That step is over.'); };

export function setAvatar(room, id, avatar) {
  requireScreen(room, 'lobby');
  if (room.game) fail('A game is already running.');
  if (player(room, id).avatarDone) fail('Your character is locked in for this room.');
  const av = cleanAvatar(avatar);
  if (!av.preset) av.preset = player(room, id).avatar.preset; // never drop back to no character
  if (room.players.some((p) => p.id !== id && p.avatar.preset === av.preset)) {
    fail('Someone already picked that character. Choose another one.');
  }
  player(room, id).avatar = av;
}

export function saveAvatar(room, id, avatar) {
  setAvatar(room, id, avatar);
  if (!player(room, id).avatar.preset) fail('Pick a character first.');
  player(room, id).avatarDone = true;
}

export function toggleReady(room, id) {
  if (room.game) fail('A game is already running.');
  const p = player(room, id);
  p.ready = !p.ready;
  room.notice = '';
}

export function startGame(room, id) {
  requireHost(room, id);
  if (room.screen !== 'lobby' && room.screen !== 'results') fail('A game is already running.');
  if (room.players.length < MIN_PLAYERS) fail('You need at least ' + MIN_PLAYERS + ' players.');
  if (room.screen === 'lobby' && !room.players.every((p) => p.ready)) fail('Everyone has to tap Ready first.');

  // New pair every game, no repeats until every pair has been played (then start over).
  let choices = WORD_BANK.filter((w) => !room.usedPairs.includes(w));
  if (!choices.length) { room.usedPairs = []; choices = WORD_BANK.filter((w) => w !== room.lastPair); }
  const pair = pickOne(choices);
  room.usedPairs.push(pair);
  const ids = room.players.map((p) => p.id);
  const undercoverId = pickOne(ids);
  const start = Math.floor(Math.random() * ids.length);
  const sequence = ids.slice(start).concat(ids.slice(0, start));
  room.lastPair = pair;
  room.notice = '';
  room.game = {
    ...EMPTY_GAME,
    category: pair.category, majority: pair.majority, undercover: pair.undercover,
    undercoverId, sequence,
  };
  room.screen = 'reveal';
}

/* ---------- secret words: players look one at a time, in join order (host first) ---------- */
/* Whose turn it is to look: whoever is looking now, else the next player who hasn't looked.
   Offline players are skipped so one locked phone can't hold up the table; they get their
   turn as soon as they're back. */
export function revealTurn(room) {
  const g = room.game;
  if (!g || room.screen !== 'reveal') return null;
  if (g.viewing) return g.viewing;
  const waiting = room.players.filter((p) => !g.revealed[p.id]);
  const next = waiting.find((p) => p.connected) || waiting[0];
  return next ? next.id : null;
}

export function showWord(room, id) {
  requireScreen(room, 'reveal');
  const g = room.game;
  if (g.revealed[id]) fail('You already saw your word.');
  if (g.viewing && g.viewing !== id) {
    fail(player(room, g.viewing).name + ' is looking at their word. Wait a moment.');
  }
  const turn = revealTurn(room);
  if (turn !== id) fail("Wait for your turn: it's " + player(room, turn).name + "'s turn to look.");
  g.viewing = id;
}

export function hideWord(room, id) {
  requireScreen(room, 'reveal');
  const g = room.game;
  if (g.viewing !== id) fail('Tap Reveal my word first.');
  g.viewing = null;
  g.revealed = { ...g.revealed, [id]: true };
  if (room.players.every((p) => g.revealed[p.id])) {
    g.turn = 0; g.round = 1; g.done = {};
    g.turnStartedAt = Date.now();
    room.screen = 'describe';
  }
}

/* Frees the word lock if the viewer drops off. */
export function releaseViewing(room, id) {
  if (room.game && room.game.viewing === id) room.game.viewing = null;
}

/* ---------- description rounds ---------- */
export const CLUE_MAX = 60;
// The "Second Round" card shows for ~3s; the first speaker's clock starts after it.
const ROUND2_GRACE_MS = 3000;
const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

/* Only the player's own word is checked, so an error can't leak anything about the other word. */
const saysOwnWord = (g, id, text) => norm(text).includes(norm(g.undercoverId === id ? g.undercover : g.majority));

export function completeTurn(room, id, clue) {
  requireScreen(room, 'describe');
  const g = room.game;
  if (g.sequence[g.turn] !== id) fail("It's not your turn.");
  const text = cleanText(clue, CLUE_MAX);
  if (!text) fail('Type a short clue first.');
  if (saysOwnWord(g, id, text)) fail("Your clue can't contain your word!");
  const now = Date.now();
  const ms = Math.max(0, now - (g.turnStartedAt || now)); // hidden timer: how long this clue took
  g.clues = [...g.clues, { round: g.round, playerId: id, text, ms }];
  const done = { ...g.done, [id]: true };
  const next = g.turn + 1;
  if (next < g.sequence.length) { g.done = done; g.turn = next; g.turnStartedAt = now; return; }
  if (g.round === 1) { g.done = {}; g.turn = 0; g.round = 2; g.turnStartedAt = now + ROUND2_GRACE_MS; return; }
  g.done = done; g.turn = next;
  room.screen = 'discuss';
}

/* ---------- discussion chat (for players who aren't in the room) ---------- */
export const CHAT_MAX = 140;
const CHAT_KEEP = 200;
const lastChat = new Map(); // playerId -> time of last message (simple flood guard)
export const CHAT_SCREENS = ['reveal', 'describe', 'discuss', 'vote', 'tie', 'results'];
export const NUDGE_COOLDOWN_MS = 8000;
const lastNudge = new Map(); // sender id -> time of their last nudge

export function sendChat(room, id, message) {
  requireScreen(room, ...CHAT_SCREENS);
  player(room, id);
  const g = room.game;
  const text = cleanText(message, CHAT_MAX);
  if (!text) fail('Type a message first.');
  if (saysOwnWord(g, id, text)) fail("Careful, that message contains your word!");
  const now = Date.now();
  if (now - (lastChat.get(id) || 0) < 600) fail('Slow down a little.');
  lastChat.set(id, now);
  g.chat = [...g.chat, { id: now.toString(36) + Math.random().toString(36).slice(2, 6), playerId: id, text }].slice(-CHAT_KEEP);
}

/* Poke the player everyone is waiting on: whoever is looking at their word, or whose turn it is.
   Returns the id of the nudged player. The nudge also shows up in the chat. */
export function nudge(room, id, targetId) {
  requireScreen(room, 'reveal', 'describe');
  player(room, id);
  const g = room.game;
  const waitingOn = room.screen === 'reveal' ? revealTurn(room) : g.sequence[g.turn];
  if (!waitingOn || waitingOn !== targetId) fail("You can only nudge the player everyone is waiting on.");
  if (targetId === id) fail("You can't nudge yourself.");
  const now = Date.now();
  if (now - (lastNudge.get(id) || 0) < NUDGE_COOLDOWN_MS) fail('Nudge sent! Give them a few seconds.');
  lastNudge.set(id, now);
  g.chat = [...g.chat, { id: now.toString(36) + Math.random().toString(36).slice(2, 6), playerId: id, kind: 'nudge', targetId, text: '' }].slice(-CHAT_KEEP);
  return targetId;
}

/* ---------- voting ---------- */
export function startVote(room, id) {
  requireHost(room, id);
  requireScreen(room, 'discuss');
  Object.assign(room.game, { votes: {}, counts: {}, candidates: null, tieCount: 0 });
  room.screen = 'vote';
}

export function startTieVote(room, id) {
  requireHost(room, id);
  requireScreen(room, 'tie');
  room.game.votes = {};
  room.screen = 'vote';
}

/* Pure vote resolution, same as the prototype. */
export function resolveVotes(g, votes, players) {
  if (Object.keys(votes).length < players.length) return { game: { ...g, votes }, screen: 'vote' };
  const pool = g.candidates || players.map((p) => p.id);
  const counts = {};
  pool.forEach((pid) => { counts[pid] = 0; });
  Object.keys(votes).forEach((voterId) => {
    const target = votes[voterId];
    if (counts[target] !== undefined) counts[target] += 1;
  });
  const max = Math.max(...pool.map((pid) => counts[pid]));
  const top = pool.filter((pid) => counts[pid] === max);
  if (top.length === 1) {
    const eliminatedId = top[0];
    const outcome = eliminatedId === g.undercoverId ? 'majority' : 'undercover';
    return { game: { ...g, votes, counts, eliminatedId, outcome }, screen: 'results' };
  }
  return { game: { ...g, votes, counts, candidates: top, tieCount: g.tieCount + 1 }, screen: 'tie' };
}

export function lockVote(room, id, targetId) {
  requireScreen(room, 'vote');
  const g = room.game;
  player(room, id);
  if (g.votes[id]) fail('Your vote is already locked in.');
  const pool = g.candidates || room.players.map((p) => p.id);
  if (targetId === id) fail("You can't vote for yourself.");
  if (!pool.includes(targetId)) fail('Pick someone on the ballot.');
  const next = resolveVotes(g, { ...g.votes, [id]: targetId }, room.players);
  room.game = next.game;
  room.screen = next.screen;
  settle(room);
}

/* ---------- replay ---------- */
export function playAgain(room, id) {
  requireHost(room, id);
  requireScreen(room, 'results');
  startGame(room, id);
}

export function backToLobby(room, id) {
  requireHost(room, id);
  requireScreen(room, 'results');
  room.game = null;
  room.screen = 'lobby';
}

/* ---------- what one player is allowed to see ---------- */
export function viewFor(room, pid) {
  const g = room.game;
  const screen = room.screen;
  let game = null;
  if (g) {
    const showsWord = screen === 'reveal' ? g.viewing === pid && !g.revealed[pid] : true;
    game = {
      sequence: g.sequence,
      round: g.round,
      turn: g.turn,
      done: g.done,
      revealed: g.revealed,
      viewing: g.viewing,
      revealTurn: revealTurn(room),
      votedIds: Object.keys(g.votes),
      myVote: g.votes[pid] || null,
      candidates: g.candidates,
      tieCount: g.tieCount,
      clues: g.clues,
      chat: g.chat,
      counts: screen === 'tie' || screen === 'results' ? g.counts : {},
      // Only this player's own word, never the other word.
      myWord: showsWord ? (g.undercoverId === pid ? g.undercover : g.majority) : null,
      results: screen === 'results' ? {
        category: g.category,
        majority: g.majority,
        undercover: g.undercover,
        undercoverId: g.undercoverId,
        eliminatedId: g.eliminatedId,
        outcome: g.outcome,
        votes: g.votes,
        awarded: g.awarded || {},
        speeds: g.speeds || [],
        quickest: g.quickest || [],
      } : null,
    };
  }
  return {
    me: pid,
    room: {
      code: room.code,
      name: room.name,
      players: room.players.map(({ id, name, host, ready, avatar, avatarDone, connected }) => ({ id, name, host, ready, avatar, avatarDone, connected })),
    },
    screen,
    scores: room.scores,
    notice: room.notice,
    game,
  };
}
