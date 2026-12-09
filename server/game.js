/* PURRJURY game rules. Mirrors reference/Table.dc.html (room, game, screen).
   The server is authoritative: every action here runs on the server only.
   Rooms are plain JSON, so they can be saved and loaded again after a restart. */
import { WORD_BANK, PACKS, DEFAULT_PACKS, packSize } from './wordBank.js';
import { QUESTION_PAIRS } from './questions.js';

/* Pack names and sizes for the settings screen (never the words themselves). */
const PACK_INFO = PACKS.map((p) => ({ ...p, size: packSize(p.id) }));
import {
  DEFAULT_AVATAR, COLORS, FACES, EYES, BROWS, NOSE, MOUTH, HAIR, HATS,
} from '../avatar/avatarParts.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;
export const TWO_UNDERCOVERS_FROM = 7; // rooms this big get two Undercovers (when the setting is on)
export const GUESS_MS = Number(process.env.PURRJURY_GUESS_MS) || 20_000; // the caught Undercover's last-chance guess
/* Phones play the vote reveal (one ballot every 550ms, then ~4.3s of drama) before the guess,
   so the guess clock starts after it. Keep in step with src/components/VoteReveal.jsx. */
const REVEAL_GRACE = process.env.PURRJURY_REVEAL_GRACE_MS;
export const revealGraceMs = (ballots) => (REVEAL_GRACE !== undefined && REVEAL_GRACE !== '' ? Number(REVEAL_GRACE) : 4500 + 550 * ballots);
const ROOM_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/* Round types. Describe: one at a time, a short typed clue. Draw: everyone draws their word at the
   same time, then the drawings are shown together. Question: everyone answers a question about their
   word at the same time (the Undercover's question is a sneaky twin), then the answers are shown. */
export const ROUND_TYPES = ['describe', 'draw', 'question'];
export const GAME_STYLES = {
  classic: ['describe', 'describe'],
  doodle: ['draw', 'draw'],
  questions: ['question', 'question'],
  mix: ['describe', 'draw'],
  qadoodle: ['question', 'draw'],
  triple: ['describe', 'draw', 'question'],
};
export const DRAW_MS = Number(process.env.PURRJURY_DRAW_MS) || 75_000;
export const ANSWER_MS = Number(process.env.PURRJURY_ANSWER_MS) || 45_000;
export const ANSWER_MAX = 50;
// The round card ("Round 2: Draw!") shows for ~3s; the round's clock starts after it.
const ROUND_GRACE_MS = Number(process.env.PURRJURY_ROUND_GRACE_MS ?? 3000);

export class GameError extends Error {}
const fail = (msg) => { throw new GameError(msg); };

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export function makeRoomCode(taken = new Set()) {
  for (;;) {
    let s = '';
    for (let i = 0; i < 3; i++) s += ROOM_LETTERS[Math.floor(Math.random() * ROOM_LETTERS.length)];
    for (let i = 0; i < 3; i++) s += Math.floor(Math.random() * 10);
    if (!taken.has(s)) return s;
  }
}

const EMPTY_GAME = {
  pairId: '', category: '', majority: '', undercover: '', undercoverIds: [], sequence: [],
  round: 1, turn: 0, done: {}, revealed: {}, viewing: null, votes: {}, counts: {},
  rounds: ['describe', 'describe'], // the round types of this game, in order
  phase: null,   // draw / question rounds: 'answer' (everyone working) then 'show' (all revealed)
  deadline: 0,   // draw / question rounds: when time runs out
  pending: {},   // draw / question rounds: playerId -> { text } or { drawId }, secret until 'show'
  drawings: {},  // drawId -> { s: strokes }; sent to phones on request, once revealed
  questions: [], // one { round, majority, undercover } per question round
  skipAsks: [],  // players who told the Room Master they've played these words before
  clues: [],     // [{ round, kind, playerId, text | drawId, ms }] public once revealed
  reactions: {}, // clue index -> { emoji: [playerIds] }
  chat: [],      // [{ id, playerId, text }] chat for this game
  turnStartedAt: 0, // when the current speaker's turn began (hidden clue timer)
  guess: null,   // the caught Undercover's last chance: { deadline, text, correct }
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
const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

/* ---------- room settings (Room Master, between games) ---------- */
export const CUSTOM_MAX = 60;  // custom pairs per room
export const WORD_MAX = 24;    // characters per custom word
// clueWords: most words in a describe clue (1, 2, or 0 for a short phrase)
export const CLUE_WORDS = [1, 2, 0];
export const DEFAULT_SETTINGS = {
  packs: DEFAULT_PACKS, customPairs: [], useCustom: false, twoUndercovers: true, maxPlayers: MAX_PLAYERS,
  rounds: GAME_STYLES.classic, clueWords: 0,
};

const cleanPair = (p) => {
  if (!p || typeof p !== 'object') return null;
  const majority = cleanText(p.majority, WORD_MAX);
  const undercover = cleanText(p.undercover, WORD_MAX);
  if (!majority || !undercover || norm(majority) === norm(undercover) || !norm(majority) || !norm(undercover)) return null;
  return { majority, undercover };
};

export function updateSettings(room, id, patch) {
  requireHost(room, id);
  if (room.game && room.screen !== 'results') fail('Change settings between games.');
  if (!patch || typeof patch !== 'object') fail('Nothing to change.');
  const s = { ...room.settings };
  if (Array.isArray(patch.packs)) {
    s.packs = PACKS.map((p) => p.id).filter((pid) => patch.packs.includes(pid));
  }
  if (Array.isArray(patch.customPairs)) {
    const seen = new Set();
    const pairs = [];
    for (const raw of patch.customPairs.slice(0, CUSTOM_MAX * 2)) {
      const p = cleanPair(raw);
      if (!p) continue;
      const key = norm(p.majority) + '|' + norm(p.undercover);
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push(p);
    }
    if (pairs.length > CUSTOM_MAX) fail('Up to ' + CUSTOM_MAX + ' custom pairs per room.');
    s.customPairs = pairs;
  }
  if (typeof patch.useCustom === 'boolean') s.useCustom = patch.useCustom;
  if (typeof patch.twoUndercovers === 'boolean') s.twoUndercovers = patch.twoUndercovers;
  if (patch.rounds !== undefined) {
    const r = Array.isArray(patch.rounds) ? patch.rounds : [];
    if (!r.length || r.length > 3 || !r.every((t) => ROUND_TYPES.includes(t))) fail('Pick one to three rounds.');
    s.rounds = [...r];
  }
  if (patch.clueWords !== undefined) {
    if (!CLUE_WORDS.includes(patch.clueWords)) fail('Pick 1 word, 2 words or a short phrase.');
    s.clueWords = patch.clueWords;
  }
  if (patch.maxPlayers !== undefined) {
    const n = Math.round(Number(patch.maxPlayers));
    if (!Number.isFinite(n) || n < MIN_PLAYERS || n > MAX_PLAYERS) fail('Pick between ' + MIN_PLAYERS + ' and ' + MAX_PLAYERS + ' players.');
    if (n < room.players.length) fail('There are already ' + room.players.length + ' players in the room.');
    s.maxPlayers = n;
  }
  room.settings = s;
}

/* Adds one custom pair (with a helpful error when it isn't valid). */
export function addCustomPair(room, id, pair) {
  requireHost(room, id);
  const majority = cleanText(pair && pair.majority, WORD_MAX);
  const undercover = cleanText(pair && pair.undercover, WORD_MAX);
  if (!majority || !undercover) fail('Type both words.');
  if (norm(majority) === norm(undercover)) fail('The two words need to be different.');
  const key = norm(majority) + '|' + norm(undercover);
  if (room.settings.customPairs.some((p) => norm(p.majority) + '|' + norm(p.undercover) === key)) fail('You already added that pair.');
  if (room.settings.customPairs.length >= CUSTOM_MAX) fail('Up to ' + CUSTOM_MAX + ' custom pairs per room.');
  updateSettings(room, id, { customPairs: [...room.settings.customPairs, { majority, undercover }], useCustom: true });
}

/* All pairs the next game can draw from. Custom pairs get ids too, so they don't repeat either. */
export function wordPool(settings) {
  const fromPacks = WORD_BANK.filter((w) => w.packs.some((p) => settings.packs.includes(p)));
  const custom = settings.useCustom ? settings.customPairs.map((p) => ({
    id: 'custom:' + norm(p.majority) + '|' + norm(p.undercover), category: 'Custom', majority: p.majority, undercover: p.undercover,
  })) : [];
  return [...fromPacks, ...custom];
}

/* ---------- room + lobby ---------- */
const newStats = () => ({ games: 0, undercover: 0, escapes: 0, sherlock: 0, suspected: 0, guessHits: 0, clueMs: 0, clues: 0, laughs: 0 });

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
    lastPair: null,      // id of the last pair played
    usedPairs: [],       // ids of pairs already played here, so none repeat until the pool runs out
    scores: {},          // playerId -> points for the night
    stats: { [playerId]: newStats() }, // playerId -> numbers behind the end-of-night awards
    gamesPlayed: 0,
    settings: { ...DEFAULT_SETTINGS, packs: [...DEFAULT_SETTINGS.packs] },
    setupDone: false,    // the Room Master's first-time setup (players, words, radio)
    radio: { station: 'lofi', since: Date.now() }, // the room's music, played on every phone
    chat: [],            // lobby chat, between games
  };
}

/* Room radio: the Room Master tunes it any time; every phone plays the same station in step. */
export const STATIONS = ['off', 'lofi', 'chip', 'jazz', 'bounce'];
export function setRadio(room, id, station) {
  requireHost(room, id);
  if (!STATIONS.includes(station)) fail('Pick one of the stations.');
  if (room.radio && room.radio.station === station) return;
  room.radio = { station, since: Date.now() };
}

/* The Room Master finished the setup steps after creating the room. */
export function finishSetup(room, id) {
  requireHost(room, id);
  room.setupDone = true;
}

/* Room codes are 3 letters then 3 digits. Typed codes are forgiving: case, spaces and dashes don't
   matter, and an O, I or L in the number part counts as 0 or 1. */
export function normalizeCode(code) {
  const raw = (typeof code === 'string' ? code : '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return raw.slice(0, 3) + raw.slice(3).replace(/O/g, '0').replace(/[IL]/g, '1');
}

export function joinRoom(room, { code, name, playerId, avatar }) {
  const n = cleanText(name, 16);
  const c = normalizeCode(code);
  if (!n) fail('Enter your player name so everyone knows who you are.');
  if (!c) fail('Enter the room code from the Room Master.');
  if (!room) fail('No room called ' + c + ' is open. Check the code.');
  if (room.game) fail('A game is already running. Wait for the next lobby.');
  if (room.players.length >= (room.settings.maxPlayers || MAX_PLAYERS)) fail('That room is full.');
  if (room.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) fail('Someone already has that name.');
  const av = assignAvatar(avatar, room.players);
  room.players.push({ id: playerId, name: n, host: false, ready: false, avatar: av, avatarDone: false, connected: true });
  room.stats[playerId] = newStats();
  room.notice = '';
}

const isUndercover = (g, id) => g.undercoverIds.includes(id);

/* Removes a player (they left, or the host removed them while offline).
   The game keeps going without them when it can. Returns true when the room is now empty. */
export function removePlayer(room, playerId) {
  const leaving = room.players.find((p) => p.id === playerId);
  if (!leaving) return room.players.length === 0;
  room.players = room.players.filter((p) => p.id !== playerId);
  if (room.players.length === 0) return true;
  // a new Room Master: someone who is still here if possible
  if (leaving.host) (room.players.find((p) => p.connected) || room.players[0]).host = true;
  delete room.scores[playerId];
  delete room.stats[playerId];
  const g = room.game;
  if (g && room.screen !== 'results') {
    if (room.screen === 'lastchance' && playerId === g.eliminatedId) {
      // the caught Undercover left before guessing: no steal
      g.guess = { ...g.guess, text: '', correct: false };
      room.screen = 'results';
      settle(room);
      room.notice = leaving.name + ' left before guessing.';
      return false;
    }
    const lastUndercover = isUndercover(g, playerId) && g.undercoverIds.length === 1;
    if (lastUndercover || room.players.length < MIN_PLAYERS) {
      // Without an Undercover (or with under 3 players) the round can't finish.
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
   - majority catch an Undercover: every majority player +1
   - Undercovers escape (an innocent player is voted out): each Undercover +3
   - the caught Undercover guesses the majority word: +2
   - quickest clues (lowest average clue time, from the hidden turn timer): +1 */
export const POINTS = { majorityCatch: 1, undercoverEscape: 3, lastChance: 2, quickest: 1 };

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
  const here = (id) => room.players.some((p) => p.id === id);
  const awarded = {};
  const add = (id, pts) => { awarded[id] = (awarded[id] || 0) + pts; };
  if (g.outcome === 'majority') {
    room.players.forEach((p) => { if (!isUndercover(g, p.id)) add(p.id, POINTS.majorityCatch); });
    if (g.guess && g.guess.correct && here(g.eliminatedId)) add(g.eliminatedId, POINTS.lastChance);
  } else {
    g.undercoverIds.filter(here).forEach((id) => add(id, POINTS.undercoverEscape));
  }
  const speeds = clueSpeeds(g, room.players);
  const quickest = speeds.length ? speeds.filter((x) => x.avgMs === speeds[0].avgMs).map((x) => x.playerId) : [];
  quickest.forEach((id) => add(id, POINTS.quickest));
  for (const [id, pts] of Object.entries(awarded)) room.scores[id] = (room.scores[id] || 0) + pts;
  g.awarded = awarded;
  g.speeds = speeds;
  g.quickest = quickest;

  // numbers for the end-of-night awards
  room.gamesPlayed = (room.gamesPlayed || 0) + 1;
  for (const p of room.players) {
    const s = room.stats[p.id] || (room.stats[p.id] = newStats());
    s.games += 1;
    if (isUndercover(g, p.id)) {
      s.undercover += 1;
      if (g.outcome === 'undercover') s.escapes += 1;
    }
    const target = g.votes[p.id];
    if (target && isUndercover(g, target)) s.sherlock += 1;
    if (!isUndercover(g, p.id)) s.suspected += Object.values(g.votes).filter((t) => t === p.id).length;
    for (const c of g.clues) if (c.playerId === p.id && typeof c.ms === 'number') { s.clueMs += c.ms; s.clues += 1; }
    g.clues.forEach((c, i) => { if (c.playerId === p.id) s.laughs += ((g.reactions[i] || {})['😂'] || []).length; });
  }
  if (g.guess && g.guess.correct && room.stats[g.eliminatedId]) room.stats[g.eliminatedId].guessHits += 1;
}

/* After the votes pick someone: an Undercover gets a last-chance guess, an innocent ends the game. */
function eliminate(room, eliminatedId) {
  const g = room.game;
  g.eliminatedId = eliminatedId;
  if (isUndercover(g, eliminatedId)) {
    g.outcome = 'majority';
    g.guess = { deadline: Date.now() + revealGraceMs(Object.keys(g.votes).length) + GUESS_MS, text: null, correct: null };
    room.screen = 'lastchance';
  } else {
    g.outcome = 'undercover';
    room.screen = 'results';
    settle(room);
  }
}

/* Applies a vote result: still voting, a tie, or someone is out. */
function applyVotes(room, next) {
  room.game = next.game;
  if (next.screen === 'results') eliminate(room, next.game.eliminatedId);
  else room.screen = next.screen;
}

/* Takes a removed player out of the running round and moves the game on if they were holding it up. */
function continueWithout(room, id) {
  const g = room.game;
  const strip = (o) => { const c = { ...o }; delete c[id]; return c; };
  const idx = g.sequence.indexOf(id);
  g.sequence = g.sequence.filter((x) => x !== id);
  g.undercoverIds = g.undercoverIds.filter((x) => x !== id);
  g.done = strip(g.done);
  g.revealed = strip(g.revealed);
  if (g.viewing === id) g.viewing = null;

  if (room.screen === 'reveal' && room.players.every((p) => g.revealed[p.id])) { beginRound(room, 1); return; }
  if (room.screen === 'describe') {
    if (idx !== -1 && idx < g.turn) g.turn -= 1;
    if (g.turn >= g.sequence.length) nextRoundOrDiscuss(room); // they were the last speaker of the round
    else if (idx === g.turn) g.turnStartedAt = Date.now(); // the next speaker's clock starts now
  }
  if ((room.screen === 'draw' || room.screen === 'question') && g.phase === 'answer') {
    g.pending = strip(g.pending);
    if (room.players.every((p) => g.pending[p.id])) showAnswers(room);
  }
  if (room.screen === 'vote' || room.screen === 'tie') {
    if (g.candidates) g.candidates = g.candidates.filter((x) => x !== id);
    if (g.candidates && g.candidates.length === 1) { eliminate(room, g.candidates[0]); return; }
    // Ballots cast by them, or for them, no longer count; those voters vote again.
    const votes = {};
    for (const [voter, target] of Object.entries(g.votes)) if (voter !== id && target !== id) votes[voter] = target;
    g.votes = votes;
    if (room.screen === 'vote') applyVotes(room, resolveVotes(g, votes, room.players));
  }
}

/* Room Master may remove someone who has gone offline and isn't coming back.
   If the Room Master is offline too, any player still here may do it, so nobody gets stuck.
   Throws if not allowed; the server then removes them with removePlayer. */
export function assertCanRemove(room, hostId, targetId) {
  const host = room.players.find((p) => p.host);
  if (host && host.connected) requireHost(room, hostId);
  else player(room, hostId);
  const target = room.players.find((p) => p.id === targetId) || fail('That player already left.');
  if (target.id === hostId) fail("You can't remove yourself. Use Leave room.");
  if (target.connected) fail('You can only remove players who are offline.');
}

const player = (room, id) => room.players.find((p) => p.id === id) || fail('You are not in this room.');
const isHostId = (room, id) => !!room.players.find((p) => p.id === id && p.host);
const requireHost = (room, id) => { if (!player(room, id).host) fail('Only the Room Master can do that.'); };
const requireHostOrHostAway = (room, id) => {
  const host = room.players.find((p) => p.host);
  if (host && host.connected) requireHost(room, id); else player(room, id);
};
const requireScreen = (room, ...screens) => { if (!screens.includes(room.screen)) fail('That step is over.'); };

export function setAvatar(room, id, avatar) {
  requireScreen(room, 'lobby');
  if (room.game) fail('A game is already running.');
  if (player(room, id).avatarDone) fail('Your character is locked in for this room.');
  const av = cleanAvatar(avatar);
  if (!av.preset) av.preset = player(room, id).avatar.preset; // never drop back to no character
  // Characters are one per player while there are free ones; past 12 players they can be shared.
  const takenByOthers = new Set(room.players.filter((p) => p.id !== id).map((p) => p.avatar.preset));
  const anyFree = PRESETS.some((pr) => !takenByOthers.has(pr));
  if (anyFree && takenByOthers.has(av.preset)) {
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

  dealGame(room);
}

/* Fresh words, Undercover(s), turn order and questions. Used to start a game and to skip words. */
function dealGame(room, keep = {}) {
  // New pair every game, no repeats until every pair in the pool has been played (then start over).
  const pool = wordPool(room.settings);
  if (!pool.length) fail('Pick at least one word pack or add your own pairs.');
  let choices = pool.filter((w) => !room.usedPairs.includes(w.id));
  if (!choices.length) {
    room.usedPairs = [];
    choices = pool.length > 1 ? pool.filter((w) => w.id !== room.lastPair) : pool;
  }
  const pair = pickOne(choices);
  room.usedPairs.push(pair.id);
  const ids = room.players.map((p) => p.id);
  const howMany = room.settings.twoUndercovers && ids.length >= TWO_UNDERCOVERS_FROM ? 2 : 1;
  const undercoverIds = shuffle(ids).slice(0, howMany);
  const start = Math.floor(Math.random() * ids.length);
  const sequence = ids.slice(start).concat(ids.slice(0, start));
  room.lastPair = pair.id;
  room.notice = '';
  const rounds = [...(room.settings.rounds || GAME_STYLES.classic)];
  room.game = {
    ...EMPTY_GAME,
    pairId: pair.id, category: pair.category, majority: pair.majority, undercover: pair.undercover,
    undercoverIds, sequence, rounds,
    pending: {}, drawings: {},
    gid: Math.random().toString(36).slice(2, 8), // tags this game's drawings
    questions: pickQuestions(rounds),
    ...keep,
  };
  room.screen = 'reveal';
}

/* A different question pair for each question round. */
function pickQuestions(rounds) {
  const left = shuffle(QUESTION_PAIRS);
  const out = [];
  rounds.forEach((type, i) => { if (type === 'question') out.push({ round: i + 1, ...(left.pop() || pickOne(QUESTION_PAIRS)) }); });
  return out;
}
const questionFor = (g, round) => (g.questions || []).find((q) => q.round === round) || null;

/* ---------- skipping words someone has played before ---------- */
const SKIP_SCREENS = ['reveal', 'describe', 'draw', 'question', 'discuss'];

/* Anyone tells the Room Master "we've played these words before". */
export function askSkip(room, id) {
  if (!room.game || !SKIP_SCREENS.includes(room.screen)) fail('You can only skip words before the vote.');
  player(room, id);
  const g = room.game;
  if (g.skipAsks.includes(id)) fail('The Room Master already knows. Hang tight!');
  g.skipAsks = [...g.skipAsks, id];
}

/* The Room Master (or anyone, if the Room Master is offline) deals new words and starts over. */
export function skipWords(room, id) {
  requireHostOrHostAway(room, id);
  if (!room.game || !SKIP_SCREENS.includes(room.screen)) fail('You can only skip words before the vote.');
  dealGame(room, { chat: room.game.chat });
  room.notice = 'New words! ' + player(room, id).name + ' skipped the old ones. Everyone look again.';
}

/* The Room Master keeps the words anyway. */
export function keepWords(room, id) {
  requireHostOrHostAway(room, id);
  if (!room.game) fail('No game is running.');
  room.game.skipAsks = [];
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
  if (room.players.every((p) => g.revealed[p.id])) beginRound(room, 1);
}

/* Frees the word lock if the viewer drops off. */
export function releaseViewing(room, id) {
  if (room.game && room.game.viewing === id) room.game.viewing = null;
}

/* ---------- rounds ---------- */
export const CLUE_MAX = 60;

/* Starts round n (1-based) of the game's rounds. Every round after the first gets a short grace
   period while phones show the round card. */
function beginRound(room, n) {
  const g = room.game;
  const now = Date.now();
  const grace = n > 1 ? ROUND_GRACE_MS : 0;
  const type = g.rounds[n - 1] || 'describe';
  g.round = n; g.turn = 0; g.done = {};
  g.pending = {}; g.phase = null; g.deadline = 0;
  if (n === 1) room.notice = '';
  if (type === 'describe') {
    g.turnStartedAt = now + grace;
  } else {
    g.phase = 'answer';
    g.deadline = now + grace + (type === 'draw' ? DRAW_MS : ANSWER_MS);
  }
  room.screen = type;
}
function nextRoundOrDiscuss(room) {
  const g = room.game;
  if (g.round < g.rounds.length) beginRound(room, g.round + 1);
  else { g.phase = null; g.deadline = 0; room.screen = 'discuss'; }
}

/* Only the player's own word is checked, so an error can't leak anything about the other word. */
const wordOf = (g, id) => (isUndercover(g, id) ? g.undercover : g.majority);
const saysOwnWord = (g, id, text) => norm(text).includes(norm(wordOf(g, id)));

/* The room's clue length applies to described clues and question answers alike. */
function checkLength(room, text) {
  const most = room.settings.clueWords || 0;
  if (most && text.split(' ').length > most) fail(most === 1 ? 'Just one word in this room!' : 'Two words at most in this room!');
}

export function completeTurn(room, id, clue) {
  requireScreen(room, 'describe');
  const g = room.game;
  if (g.sequence[g.turn] !== id) fail("It's not your turn.");
  const text = cleanText(clue, CLUE_MAX);
  if (!text) fail('Type a short clue first.');
  if (saysOwnWord(g, id, text)) fail("Your clue can't contain your word!");
  checkLength(room, text);
  const now = Date.now();
  const ms = Math.max(0, now - (g.turnStartedAt || now)); // hidden timer: how long this clue took
  g.clues = [...g.clues, { round: g.round, kind: 'describe', playerId: id, text, ms }];
  const next = g.turn + 1;
  if (next < g.sequence.length) { g.done = { ...g.done, [id]: true }; g.turn = next; g.turnStartedAt = now; return; }
  nextRoundOrDiscuss(room);
}

/* ---------- draw and question rounds: everyone at once, then all revealed together ---------- */
export const PALETTE_SIZE = 8;   // colours on the drawing pad (keep in step with src/components/DrawPad.jsx)
export const BRUSH_SIZES = 3;
const MAX_STROKES = 400;
const MAX_COORDS = 12_000;       // numbers per drawing (x and y each count)

/* A drawing is { s: [[colour, size, x0, y0, x1, y1, …], …] } with x, y from 0 to 1000. */
export function cleanDrawing(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.s)) fail('That drawing could not be read.');
  if (d.s.length > MAX_STROKES) fail('That drawing has too many lines.');
  let total = 0;
  const strokes = [];
  for (const st of d.s) {
    if (!Array.isArray(st) || st.length < 4 || st.length % 2) continue;
    const [c, w, ...pts] = st;
    if (!Number.isInteger(c) || c < 0 || c >= PALETTE_SIZE || !Number.isInteger(w) || w < 0 || w >= BRUSH_SIZES) continue;
    if (!pts.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000)) continue;
    total += pts.length;
    if (total > MAX_COORDS) fail('That drawing has too much ink.');
    strokes.push([c, w, ...pts]);
  }
  if (!strokes.length) fail('Draw something first!');
  return { s: strokes };
}

function requireAnswering(room, type) {
  requireScreen(room, type);
  if (room.game.phase !== 'answer') fail('Time is up for this round.');
}

export function submitDrawing(room, id, drawing) {
  requireAnswering(room, 'draw');
  player(room, id);
  const g = room.game;
  if (g.pending[id]) fail('Your drawing is already in.');
  const clean = cleanDrawing(drawing);
  // unique per game, so phones never show a cached drawing from an earlier game
  const drawId = (g.gid || 'g') + '-' + g.round + '-' + id;
  g.drawings = { ...g.drawings, [drawId]: clean };
  g.pending = { ...g.pending, [id]: { drawId } };
  if (room.players.every((p) => g.pending[p.id])) showAnswers(room);
}

export function submitAnswer(room, id, answer) {
  requireAnswering(room, 'question');
  player(room, id);
  const g = room.game;
  if (g.pending[id]) fail('Your answer is already in.');
  const text = cleanText(answer, ANSWER_MAX);
  if (!text) fail('Type an answer first.');
  if (saysOwnWord(g, id, text)) fail("Your answer can't contain your word!");
  checkLength(room, text);
  g.pending = { ...g.pending, [id]: { text } };
  if (room.players.every((p) => g.pending[p.id])) showAnswers(room);
}

/* Everyone is in (or time ran out): reveal every drawing or answer together, in turn order. */
function showAnswers(room) {
  const g = room.game;
  const kind = room.screen === 'draw' ? 'draw' : 'answer';
  const added = g.sequence.map((pid) => {
    const got = g.pending[pid];
    if (!got) return { round: g.round, kind, playerId: pid, missed: true, text: '' };
    return kind === 'draw' ? { round: g.round, kind, playerId: pid, drawId: got.drawId } : { round: g.round, kind, playerId: pid, text: got.text };
  });
  g.clues = [...g.clues, ...added];
  g.pending = {};
  g.phase = 'show';
  g.deadline = 0;
}

/* Time's up (the server calls this when the deadline passes). Returns true if it moved the round on. */
export function expireRound(room, now = Date.now()) {
  const g = room.game;
  if (!g || (room.screen !== 'draw' && room.screen !== 'question') || g.phase !== 'answer' || now < g.deadline) return false;
  showAnswers(room);
  return true;
}

/* The Room Master moves on from the gallery (anyone may, if the Room Master is offline). */
export function nextRound(room, id) {
  requireHostOrHostAway(room, id);
  requireScreen(room, 'draw', 'question');
  if (room.game.phase !== 'show') fail('Wait until everyone is done.');
  nextRoundOrDiscuss(room);
}

/* Drawings a phone asks for: only ones already revealed in this game. */
export function revealedDrawings(room, ids) {
  const g = room.game;
  if (!g || !Array.isArray(ids)) return {};
  const shown = new Set(g.clues.filter((c) => c.drawId).map((c) => c.drawId));
  const out = {};
  for (const did of ids.slice(0, 80)) if (typeof did === 'string' && shown.has(did) && g.drawings[did]) out[did] = g.drawings[did];
  return out;
}

/* ---------- reactions on clues ---------- */
// 🕵️ is "sus!": tag a clue, drawing or answer that sounds off, live, for everyone to see
export const REACTIONS = ['🕵️', '😂', '🤔', '🔥', '💨'];
export function reactToClue(room, id, index, emoji) {
  requireScreen(room, 'describe', 'draw', 'question', 'discuss', 'vote', 'tie');
  player(room, id);
  const g = room.game;
  const clue = Number.isInteger(index) ? g.clues[index] : null;
  if (!clue) fail('That clue is gone.');
  if (!REACTIONS.includes(emoji)) fail('Pick one of the reactions.');
  if (clue.playerId === id) fail("You can't react to your own clue.");
  const forClue = { ...(g.reactions[index] || {}) };
  const who = forClue[emoji] || [];
  forClue[emoji] = who.includes(id) ? who.filter((x) => x !== id) : [...who, id]; // tap again to take it back
  if (!forClue[emoji].length) delete forClue[emoji];
  g.reactions = { ...g.reactions, [index]: forClue };
}

/* ---------- chat ---------- */
export const CHAT_MAX = 140;
const CHAT_KEEP = 200;
const lastChat = new Map(); // playerId -> time of last message (simple flood guard)
export const CHAT_SCREENS = ['lobby', 'reveal', 'describe', 'draw', 'question', 'discuss', 'vote', 'tie', 'lastchance', 'results'];
export const NUDGE_COOLDOWN_MS = 8000;
const lastNudge = new Map(); // sender id -> time of their last nudge

export function sendChat(room, id, message) {
  requireScreen(room, ...CHAT_SCREENS);
  player(room, id);
  const g = room.game;
  const text = cleanText(message, CHAT_MAX);
  if (!text) fail('Type a message first.');
  if (g && room.screen !== 'results' && saysOwnWord(g, id, text)) fail("Careful, that message contains your word!");
  if (room.screen === 'lastchance' && norm(text).includes(norm(g.majority))) fail("Shh! Don't give the word away now.");
  const now = Date.now();
  if (now - (lastChat.get(id) || 0) < 600) fail('Slow down a little.');
  lastChat.set(id, now);
  const msg = { id: now.toString(36) + Math.random().toString(36).slice(2, 6), playerId: id, text };
  // the lobby has its own chat (between games); each game has a fresh one
  if (room.screen === 'lobby') room.chat = [...(room.chat || []), msg].slice(-CHAT_KEEP);
  else g.chat = [...g.chat, msg].slice(-CHAT_KEEP);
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

/* Pure vote resolution, same as the prototype. 'results' here means someone was picked. */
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
    const outcome = (g.undercoverIds || []).includes(eliminatedId) ? 'majority' : 'undercover';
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
  applyVotes(room, resolveVotes(g, { ...g.votes, [id]: targetId }, room.players));
}

/* ---------- last chance: the caught Undercover guesses the majority word ---------- */
const editDistance = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length][b.length];
};
/* Forgiving match: case, accents, spaces and punctuation don't matter; a plural or one typo is fine. */
export function guessMatches(guess, word) {
  const a = norm(guess); const b = norm(word);
  if (!a) return false;
  if (a === b || a === b + 's' || a + 's' === b || a === b + 'es') return true;
  return b.length >= 5 && editDistance(a, b) <= 1;
}

export function submitGuess(room, id, text) {
  requireScreen(room, 'lastchance');
  const g = room.game;
  if (g.eliminatedId !== id) fail('Only the caught Undercover can guess.');
  const guess = cleanText(text, WORD_MAX + 6);
  if (!guess) fail('Type your guess first.');
  g.guess = { ...g.guess, text: guess, correct: guessMatches(guess, g.majority) };
  room.screen = 'results';
  settle(room);
}

/* Time's up (the server calls this when the deadline passes). Returns true if it ended the guess. */
export function expireGuess(room, now = Date.now()) {
  const g = room.game;
  if (room.screen !== 'lastchance' || !g || !g.guess || now < g.guess.deadline) return false;
  g.guess = { ...g.guess, text: '', correct: false };
  room.screen = 'results';
  settle(room);
  return true;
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

/* ---------- end-of-night awards ---------- */
const AWARDS = [
  { id: 'disguise', emoji: '🎭', title: 'Master of Disguise', desc: 'Escaped as the Undercover the most', score: (s) => s.escapes },
  { id: 'sherlock', emoji: '🔍', title: 'Sherlock', desc: 'Voted for an Undercover the most', score: (s) => s.sherlock },
  { id: 'speed', emoji: '⚡', title: 'Speed Demon', desc: 'Fastest clues of the night', score: (s) => (s.clues >= 2 ? -s.clueMs / s.clues : null) },
  { id: 'mindreader', emoji: '🎯', title: 'Mind Reader', desc: 'Guessed the word after getting caught', score: (s) => s.guessHits },
  { id: 'sus', emoji: '🤨', title: 'Most Sus Innocent', desc: 'Got the most votes without being the Undercover', score: (s) => s.suspected },
  { id: 'clown', emoji: '😂', title: 'Class Clown', desc: 'Most 😂 on their clues', score: (s) => s.laughs },
];

export function nightAwards(room) {
  const out = [];
  for (const a of AWARDS) {
    let best = null; let ids = [];
    for (const p of room.players) {
      const s = room.stats[p.id];
      if (!s) continue;
      const v = a.score(s);
      if (v === null || v === undefined || (a.id !== 'speed' && v <= 0)) continue;
      if (best === null || v > best) { best = v; ids = [p.id]; } else if (v === best) ids.push(p.id);
    }
    if (ids.length) {
      const value = a.id === 'speed' ? Math.round(-best) : best;
      out.push({ id: a.id, emoji: a.emoji, title: a.title, desc: a.desc, playerIds: ids, value });
    }
  }
  return out;
}

/* ---------- what one player is allowed to see ---------- */
export function viewFor(room, pid) {
  const g = room.game;
  const screen = room.screen;
  let game = null;
  if (g) {
    const showsWord = screen === 'reveal' ? g.viewing === pid && !g.revealed[pid] : true;
    const decided = screen === 'lastchance' || screen === 'results';
    // your own question for this question round (never the other one)
    const q = screen === 'question' ? questionFor(g, g.round) : null;
    const host = isHostId(room, pid);
    game = {
      rounds: g.rounds,
      phase: g.phase,
      msLeft: g.phase === 'answer' ? Math.max(0, g.deadline - Date.now()) : 0,
      roundMs: screen === 'draw' ? DRAW_MS : ANSWER_MS,
      submittedIds: g.phase === 'answer' ? Object.keys(g.pending) : [],
      myQuestion: q ? (isUndercover(g, pid) ? q.undercover : q.majority) : null,
      // The Room Master sees who asked to skip; everyone sees whether they asked.
      skipAsks: host ? g.skipAsks : [],
      skipAsked: g.skipAsks.includes(pid),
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
      reactions: g.reactions,
      chat: g.chat,
      undercoverCount: g.undercoverIds.length,
      counts: screen === 'tie' || decided ? g.counts : {},
      // Only this player's own word, never the other word.
      myWord: showsWord ? wordOf(g, pid) : null,
      // Last chance: everyone knows who was caught; only the final results show the words.
      verdict: decided ? { eliminatedId: g.eliminatedId, caught: g.outcome === 'majority', votes: g.votes } : null,
      guess: screen === 'lastchance' ? { deadline: g.guess.deadline, msLeft: Math.max(0, g.guess.deadline - Date.now()), guessMs: GUESS_MS } : null,
      results: screen === 'results' ? {
        category: g.category,
        majority: g.majority,
        undercover: g.undercover,
        undercoverIds: g.undercoverIds,
        eliminatedId: g.eliminatedId,
        outcome: g.outcome,
        votes: g.votes,
        guess: g.guess ? { text: g.guess.text, correct: !!g.guess.correct } : null,
        awarded: g.awarded || {},
        speeds: g.speeds || [],
        quickest: g.quickest || [],
        questions: g.questions || [],
      } : null,
    };
  }
  return {
    me: pid,
    room: {
      code: room.code,
      name: room.name,
      players: room.players.map(({ id, name, host, ready, avatar, avatarDone, connected }) => ({ id, name, host, ready, avatar, avatarDone, connected })),
      // Custom pairs are secret words: only the Room Master gets them back.
      settings: isHostId(room, pid) ? room.settings : { ...room.settings, customPairs: [] },
      customCount: room.settings.customPairs.length,
      poolSize: wordPool(room.settings).length,
      packs: PACK_INFO,
      gamesPlayed: room.gamesPlayed || 0,
      setupDone: room.setupDone !== false,
      radio: room.radio,
      chat: room.chat || [],
    },
    serverNow: Date.now(),
    screen,
    scores: room.scores,
    awards: room.gamesPlayed ? nightAwards(room) : [],
    notice: room.notice,
    game,
  };
}

/* Rooms saved before a feature existed get its defaults when loaded. */
export function upgradeRoom(room) {
  room.settings = { ...DEFAULT_SETTINGS, packs: [...DEFAULT_SETTINGS.packs], ...(room.settings || {}) };
  room.stats = room.stats || {};
  room.players.forEach((p) => { if (!room.stats[p.id]) room.stats[p.id] = newStats(); });
  room.gamesPlayed = room.gamesPlayed || 0;
  room.chat = room.chat || [];
  if (room.setupDone === undefined) room.setupDone = true;
  if (!room.radio) room.radio = { station: 'lofi', since: Date.now() };
  room.usedPairs = (room.usedPairs || []).filter((x) => typeof x === 'string');
  if (room.lastPair && typeof room.lastPair !== 'string') room.lastPair = null;
  if (room.game) {
    const g = room.game;
    if (!g.undercoverIds) g.undercoverIds = g.undercoverId ? [g.undercoverId] : [];
    delete g.undercoverId;
    g.reactions = g.reactions || {};
    delete g.sus;
    g.chat = g.chat || [];
    g.clues = g.clues || [];
    g.rounds = g.rounds || ['describe', 'describe'];
    g.pending = g.pending || {};
    g.drawings = g.drawings || {};
    if (!Array.isArray(g.questions)) {
      const qAt = g.rounds.indexOf('question') + 1;
      g.questions = g.questions && qAt ? [{ round: qAt, ...g.questions }] : [];
    }
    g.skipAsks = g.skipAsks || [];
  }
  return room;
}
