/* End-to-end check: starts the server and plays full games with socket clients.
   Run: npm test */
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { startFakeRedis } from './fake-redis.mjs';
import { WORD_BANK } from '../server/wordBank.js';
import {
  resolveVotes, createRoom, startGame, joinRoom, revealTurn, showWord, hideWord, wordPool, guessMatches, updateSettings, nightAwards, normalizeCode,
} from '../server/game.js';

const PORT = 3999;
const URL = `http://localhost:${PORT}`;
/* Starts a game server on its own port. extra: env overrides (storage settings). */
async function startServer(port, extra = {}) {
  const proc = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(port), PURRJURY_ROOM_IDLE_MS: '1500', PURRJURY_GUESS_MS: '1200', PURRJURY_REVEAL_GRACE_MS: '0', PURRJURY_ROUND_GRACE_MS: '0', PURRJURY_DRAW_MS: '2500', PURRJURY_ANSWER_MS: '4000', REDIS_URL: '', PURRJURY_STORE_FILE: '', ...extra },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let out = '';
  await new Promise((res) => proc.stdout.on('data', (d) => { out += d; if (out.includes('PURRJURY server')) res(); }));
  proc.output = () => out;
  return proc;
}
const stopServer = (proc) => new Promise((res) => { proc.once('exit', res); proc.kill('SIGTERM'); });
const server = await startServer(PORT);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
let chatTested = false;
let nudgeTested = false;
const ok = (msg) => { passed += 1; console.log('  ✓', msg); };

function client(label, token = label + Math.random(), url = URL) {
  const s = io(url, { auth: { token }, forceNew: true });
  const c = { label, token, s, state: undefined, seen: [] };
  s.on('state', (st) => { c.state = st; c.seen.push(st); });
  c.nudges = [];
  s.on('nudge', (n) => c.nudges.push(n));
  c.send = (ev, p = {}) => new Promise((r) => s.emit(ev, p, r));
  c.until = async (fn, ms = 2000) => {
    const t0 = Date.now();
    while (!fn(c.state)) { if (Date.now() - t0 > ms) throw new Error(label + ': timed out'); await wait(10); }
    return c.state;
  };
  return c;
}

const allWords = new Set(WORD_BANK.flatMap((w) => [w.majority, w.undercover]));
/* Privacy: before results, a player's state must never contain the other word or the undercover id. */
function assertPrivate(c) {
  for (const st of c.seen) {
    if (!st || !st.game || st.screen === 'results') continue;
    const json = JSON.stringify(st);
    assert.ok(!json.includes('undercoverId'), c.label + ' saw undercoverId');
    const words = [...allWords].filter((w) => json.includes('"' + w + '"'));
    assert.ok(words.length <= 1, c.label + ' saw more than one word: ' + words);
    if (words.length) assert.equal(words[0], st.game.myWord);
  }
}

async function playToVote(players, start = true) {
  const host = players[0];
  if (start) assert.ok((await host.send('game:start')).ok);
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'reveal')));
  ok('game starts on reveal');
  assert.equal(players[1].state.game.myWord, null, 'word hidden before reveal');

  // only one phone at a time
  // players look in join order, one at a time
  const order = host.state.room.players.map((p) => p.id);
  assert.equal(host.state.game.revealTurn, order[0]);
  const first = players.find((p) => p.state.me === order[0]);
  const notYet = players.find((p) => p.state.me === order[1]);
  assert.match((await notYet.send('word:show')).error, /Wait for your turn/);
  ok('words are revealed in turn: everyone sees whose turn it is; others must wait');
  if (first !== players[0]) { players = [first, ...players.filter((p) => p !== first)]; }
  assert.ok((await players[0].send('word:show')).ok);
  const blocked = await players[1].send('word:show');
  assert.match(blocked.error, /looking at their word/);
  ok('only one phone can show its word at a time');
  if (!nudgeTested) {
    const [viewer, p1, p2] = players;
    await p1.until((s) => s.game.viewing === viewer.state.me);
    assert.ok((await p1.send('chat:send', { text: 'hurry up!' })).ok);
    assert.ok((await p1.send('player:nudge', { targetId: viewer.state.me })).ok);
    await wait(50);
    assert.equal(viewer.nudges.length, 1);
    assert.equal(viewer.nudges[0].from, p1.state.me);
    assert.equal(viewer.nudges[0].screen, 'reveal');
    assert.match((await p1.send('player:nudge', { targetId: viewer.state.me })).error, /few seconds/);
    assert.match((await p2.send('player:nudge', { targetId: p1.state.me })).error, /waiting on/);
    assert.match((await viewer.send('player:nudge', { targetId: viewer.state.me })).error, /yourself/);
    await viewer.until((s) => s.game.chat.some((m) => m.kind === 'nudge' && m.targetId === viewer.state.me));
    ok('reveal: chat open; nudging the player who is looking buzzes only them and shows in chat');
  }
  for (const id of order) {
    const p = players.find((x) => x.state.me === id);
    await p.until((s) => s.game.revealTurn === id);
    if (p !== players[0]) assert.ok((await p.send('word:show')).ok, 'show');
    await p.until((s) => s.game.myWord);
    assert.ok((await p.send('word:hide')).ok);
  }
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'describe')));
  ok('all words seen → describe');

  for (let round = 1; round <= 2; round++) {
    const seq = host.state.game.sequence;
    for (let i = 0; i < seq.length; i++) {
      const speaker = players.find((p) => p.state.me === seq[i]);
      const other = players.find((p) => p !== speaker);
      assert.match((await other.send('turn:done', { clue: 'sneaky' })).error, /not your turn/);
      if (round === 1 && i === 0 && !nudgeTested) {
        nudgeTested = true;
        const nudger = players.find((p) => p !== speaker && p !== players[1]) || other;
        const before = speaker.nudges.length;
        assert.ok((await nudger.send('player:nudge', { targetId: speaker.state.me })).ok);
        await wait(50);
        assert.equal(speaker.nudges.length, before + 1);
        assert.equal(speaker.nudges[before].screen, 'describe');
        assert.ok((await nudger.send('chat:send', { text: 'your go!' })).ok);
        ok('describe: chat open; the current speaker can be nudged');
      }
      if (round === 1 && i === 0) {
        assert.match((await speaker.send('turn:done', { clue: '   ' })).error, /Type a short clue/);
        const word = speaker.state.game.myWord;
        assert.match((await speaker.send('turn:done', { clue: 'totally ' + word.toUpperCase() + '!!' })).error, /can't contain your word/);
      }
      assert.ok((await speaker.send('turn:done', { clue: 'clue ' + round + '-' + i })).ok);
      await wait(20);
    }
    if (round === 1) assert.equal(host.state.game.round, 2);
  }
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'discuss')));
  ok('two describe rounds → discuss');
  for (const p of players) assert.equal(p.state.game.clues.length, players.length * 2);
  ok('each turn needs a clue (not empty, not your own word); every phone sees all clues');
  assert.ok(host.state.game.clues.every((c) => Number.isFinite(c.ms) && c.ms >= 0));
  if (!chatTested) {
    chatTested = true;
    const [p0, p1] = players;
    const before = p0.state.game.chat.length;
    await wait(650); // p0 may have chatted during the clue round (flood guard)
    assert.ok((await p0.send('chat:send', { text: 'who said late night??' })).ok);
    await Promise.all(players.map((p) => p.until((s) => s.game.chat.length === before + 1)));
    assert.equal(p1.state.game.chat[before].text, 'who said late night??');
    assert.match((await p0.send('chat:send', { text: 'again' })).error, /Slow down/);
    assert.match((await p1.send('chat:send', { text: 'mine is ' + p1.state.game.myWord })).error, /contains your word/);
    assert.match((await p1.send('chat:send', { text: '  ' })).error, /Type a message/);
    ok('chat: everyone sees messages; own word blocked; flood guard');
  }
  assert.match((await players[1].send('vote:open')).error, /Room Master/);
  assert.ok((await host.send('vote:open')).ok);
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'vote')));
  ok('host opens voting');
}

/* After the last vote: if an Undercover was caught they get a last-chance guess.
   guess: a word to type, or null to let the timer run out. Returns the results. */
async function finish(players, guess = null) {
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'results' || s.screen === 'lastchance')));
  const host = players[0];
  if (host.state.screen === 'lastchance') {
    const caught = players.find((p) => p.state.me === host.state.game.verdict.eliminatedId);
    assert.ok(host.state.game.verdict.caught);
    if (guess !== null) assert.ok((await caught.send('guess:submit', { text: guess })).ok);
  }
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'results', 4000)));
  return host.state.game.results;
}

try {
  console.log('Lobby rules');
  const a = client('A'); const b = client('B'); const c = client('C'); const d = client('D'); const e = client('E');
  await a.until((s) => s === null);
  assert.ok((await a.send('room:create', { roomName: '', name: 'Ana' })).ok);
  await a.until((s) => s && s.room);
  const code = a.state.room.code;
  assert.match(code, /^[A-HJ-NP-Z]{3}\d{3}$/);
  assert.equal(a.state.room.name, 'Game night');
  ok('room code format ' + code + ', default name "Game night"');

  assert.match((await b.send('room:join', { code: 'ZZZ000', name: 'Bo' })).error, /No room called ZZZ000/);
  assert.ok((await b.send('room:join', { code: code.toLowerCase(), name: 'Bo' })).ok);
  assert.match((await c.send('room:join', { code, name: 'bo' })).error, /already has that name/);
  assert.ok((await c.send('room:join', { code, name: 'Cy' })).ok);
  await a.until((s) => s.room.players.length === 3);
  ok('join, bad code, duplicate name');

  assert.match((await a.send('game:start')).error, /tap Ready/);
  for (const p of [a, b, c]) assert.ok((await p.send('player:ready')).ok);
  assert.match((await b.send('game:start')).error, /Room Master/);
  ok('start blocked until everyone is ready; only host can start');

  // characters: everyone gets a random free one; one per room
  const presetOf = (name) => a.state.room.players.find((p) => p.name === name).avatar.preset;
  await a.until((s) => s.room.players.every((p) => p.avatar.preset));
  const given = ['Ana', 'Bo', 'Cy'].map(presetOf);
  assert.equal(new Set(given).size, 3);
  ok('every player gets a random character on join, no duplicates, no face builder');
  const free = (n) => Array.from({ length: 12 }, (_, i) => 'avatar-' + String(i + 1).padStart(2, '0'))
    .filter((id) => !a.state.room.players.some((p) => p.avatar.preset === id)).slice(0, n);
  const [f1, f2] = free(2);
  assert.ok((await b.send('avatar:save', { avatar: { preset: f1, evil: '<script>' } })).ok);
  await a.until((s) => presetOf('Bo') === f1 && s.room.players.find((p) => p.name === 'Bo').avatarDone);
  assert.equal(a.state.room.players.find((p) => p.name === 'Bo').avatar.evil, undefined);
  ok('character saved, unknown keys dropped');
  assert.match((await c.send('avatar:set', { avatar: { preset: f1 } })).error, /already picked/);
  const cyBefore = presetOf('Cy');
  assert.ok((await c.send('avatar:set', { avatar: { preset: 'avatar-99' } })).ok);
  await a.until(() => true);
  assert.equal(presetOf('Cy'), cyBefore);
  ok('a taken character is refused; unknown ids keep your current one');
  const anaBefore = presetOf('Ana');
  assert.ok((await a.send('avatar:set', { avatar: { preset: f2 } })).ok);
  assert.ok((await c.send('avatar:set', { avatar: { preset: anaBefore } })).ok);
  assert.ok((await c.send('avatar:save', { avatar: { preset: anaBefore } })).ok);
  ok('switching frees the old character for others');
  assert.match((await b.send('avatar:set', { avatar: { preset: free(1)[0] } })).error, /locked in/);
  assert.match((await c.send('avatar:save', { avatar: { preset: free(1)[0] } })).error, /locked in/);
  ok('once saved, a character is locked in for the room');

  // full room
  assert.ok((await d.send('room:join', { code, name: 'Di', avatar: { preset: f2 } })).ok);
  await a.until((s) => s.room.players.length === 4);
  assert.ok(presetOf('Di') && presetOf('Di') !== f2);
  ok('a saved character that is already taken is swapped for a random free one on join');
  assert.ok((await a.send('settings:update', { patch: { maxPlayers: 10 } })).ok);
  const extras = ['Ev', 'Fy', 'Gu', 'Hal', 'Ivy', 'Jo'].map((n) => client(n));
  for (const x of extras) assert.ok((await x.send('room:join', { code, name: x.label })).ok);
  await a.until((s) => s.room.players.length === 10);
  assert.match((await e.send('room:join', { code, name: 'Ed' })).error, /That room is full/);
  ok('10 players fit; the 11th sees "That room is full."');
  for (const x of [d, ...extras]) { assert.ok((await x.send('room:leave')).ok); await x.until((s) => s === null); x.s.disconnect(); }
  await a.until((s) => s.room.players.length === 3);
  ok('leave room from lobby');

  console.log('Game 1 (forced tie)');
  const players = [a, b, c];
  await playToVote(players);
  const id = (p) => p.state.me;
  assert.match((await a.send('vote:lock', { targetId: id(a) })).error, /yourself/);
  // A→B, B→C, C→A : three-way tie
  await a.send('vote:lock', { targetId: id(b) });
  await b.send('vote:lock', { targetId: id(c) });
  await c.until((s) => s.game.votedIds.length === 2);
  assert.ok(!JSON.stringify(c.state).includes(id(b) + '"}'), 'votes hidden');
  await c.send('vote:lock', { targetId: id(a) });
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'tie')));
  assert.equal(a.state.game.candidates.length, 3);
  ok('three-way split → "It\'s a tie!"');
  assert.ok((await a.send('vote:tie')).ok);
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'vote' && s.game.candidates)));
  await a.send('vote:lock', { targetId: id(b) });
  await b.send('vote:lock', { targetId: id(c) });
  await c.send('vote:lock', { targetId: id(b) });
  // if Bo was the Undercover, Bo gets a last chance and guesses the majority word (a's or c's word)
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'results' || s.screen === 'lastchance')));
  const lastChance = a.state.screen === 'lastchance';
  if (lastChance) {
    assert.equal(b.state.game.verdict.eliminatedId, id(b));
    assert.equal(b.state.game.results, null);
    assert.match((await a.send('guess:submit', { text: 'x' })).error, /Only the caught Undercover/);
    ok('Undercover caught → last-chance screen; only they can guess, no words shown yet');
  }
  const r = await finish(players, lastChance ? a.state.game.myWord.toUpperCase() + '!' : null);
  {
    const uc = r.undercoverIds[0];
    const expect = {};
    if (r.outcome === 'majority') players.forEach((p) => { if (id(p) !== uc) expect[id(p)] = 1; });
    else expect[uc] = 3;
    if (lastChance) { assert.equal(r.guess.correct, true); expect[uc] = (expect[uc] || 0) + 2; }
    // Hidden clue timer: speeds sorted fastest first, the quickest player(s) get +1.
    assert.equal(r.speeds.length, players.length);
    for (let i = 1; i < r.speeds.length; i++) assert.ok(r.speeds[i - 1].avgMs <= r.speeds[i].avgMs);
    assert.ok(r.quickest.length >= 1 && r.quickest.includes(r.speeds[0].playerId));
    assert.ok(r.quickest.every((q) => r.speeds.find((s) => s.playerId === q).avgMs === r.speeds[0].avgMs));
    r.quickest.forEach((q) => { expect[q] = (expect[q] || 0) + 1; });
    assert.deepEqual(r.awarded, expect);
    for (const p of players) assert.equal(a.state.scores[id(p)] || 0, expect[id(p)] || 0);
    ok('scores: catch +1 each, Undercover escapes +3, last-chance guess +2, quickest clues +1');
  }
  assert.equal(r.eliminatedId, id(b));
  assert.equal(r.outcome, r.undercoverIds.includes(id(b)) ? 'majority' : 'undercover');
  ok('tie-breaker resolves → results (' + r.outcome + ' wins, ' + r.category + ')');
  players.forEach(assertPrivate);
  ok('no player ever received the other word or the undercover id before results');

  console.log('Replay');
  const firstPair = r.majority;
  assert.ok((await a.send('game:again')).ok);
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'reveal')));
  assert.equal(Object.keys(a.state.game.revealed).length, 0);
  ok('Play again → new game in the same room');
  await playToVote(players, false);
  await a.send('vote:lock', { targetId: id(b) });
  await b.send('vote:lock', { targetId: id(a) });
  await c.send('vote:lock', { targetId: id(b) });
  const r2 = await finish(players, null); // a caught Undercover lets the clock run out this time
  assert.notEqual(r2.majority, firstPair);
  if (r2.guess) { assert.equal(r2.guess.correct, false); ok('last chance: when time runs out there is no steal'); }
  {
    const total = Object.values(a.state.scores).reduce((x, y) => x + y, 0);
    const sum1 = Object.values(r.awarded).reduce((x, y) => x + y, 0) + Object.values(r2.awarded).reduce((x, y) => x + y, 0);
    assert.equal(total, sum1);
    ok('scores add up across games in the same room');
  }
  ok('second game used a different word pair');
  assert.ok((await a.send('game:lobby')).ok);
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'lobby' && s.game === null)));
  ok('Return to lobby');

  console.log('Disconnects (phones sleeping, switching apps)');
  b.s.disconnect();
  await a.until((s) => s.room.players.find((p) => p.name === 'Bo').connected === false);
  await wait(1000); // longer than the old 45s rule, scaled down
  assert.equal(a.state.room.players.length, 3);
  ok('an offline player keeps their seat in the lobby');
  assert.match((await c.send('player:remove', { playerId: b.state.me })).error, /Room Master/);
  assert.match((await a.send('player:remove', { playerId: c.state.me })).error, /offline/);
  ok('only the host can remove, and only offline players');
  const b2 = client('B2', b.token);
  await b2.until((s) => s && s.room && s.room.code === code);
  await a.until((s) => s.room.players.find((p) => p.name === 'Bo').connected);
  ok('coming back (same token) reclaims the seat');
  // host steps away (e.g. to share the code) and comes back
  a.s.disconnect();
  await wait(1000);
  const a2 = client('A2', a.token);
  await a2.until((s) => s && s.room && s.room.players.find((p) => p.host).name === 'Ana');
  ok('the host keeps their room and host role after stepping away');
  a2.s.disconnect(); b2.s.disconnect(); c.s.disconnect(); e.s.disconnect(); d.s.disconnect();

  /* A fresh ready room of n players (first one is host). */
  async function readyRoom(names) {
    const ps = names.map((n) => client(n));
    await ps[0].until((s) => s === null);
    assert.ok((await ps[0].send('room:create', { name: names[0] })).ok);
    await ps[0].until((s) => s && s.room);
    const rc = ps[0].state.room.code;
    for (const p of ps.slice(1)) assert.ok((await p.send('room:join', { code: rc, name: p.label })).ok);
    await ps[0].until((s) => s.room.players.length === names.length);
    for (const p of ps) assert.ok((await p.send('player:ready')).ok);
    await ps[0].until((s) => s.room.players.every((p) => p.ready));
    return ps;
  }
  const undercoverOf = (ps) => {
    const words = ps.map((p) => p.state.game.myWord);
    return ps.find((p, i) => words.filter((w) => w === words[i]).length === 1);
  };
  const revealAll = async (ps) => {
    for (const id of ps[0].state.room.players.map((p) => p.id)) { const p = ps.find((x) => x.state.me === id); if (!p) continue; await p.until((s) => s.game.revealTurn === id); assert.ok((await p.send('word:show')).ok); await p.until((s) => s.game.myWord); assert.ok((await p.send('word:hide')).ok); }
  };

  console.log('Mid-game drop-outs');
  {
    const ps = await readyRoom(['H1', 'X2', 'X3', 'X4', 'X5']);
    assert.ok((await ps[0].send('game:start')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal')));
    // everyone's phone locks during the game, then wakes up
    for (const p of ps) p.s.disconnect();
    await wait(800);
    const back = ps.map((p) => client(p.label + "'", p.token));
    await Promise.all(back.map((p) => p.until((s) => s && s.screen === 'reveal')));
    await back[0].until((s) => s.room.players.every((p) => p.connected));
    ok('every phone locks mid-game and comes back: same room, same game');
    await revealAll(back);
    await Promise.all(back.map((p) => p.until((s) => s.screen === 'describe')));
    const uc = undercoverOf(back);
    // an innocent player whose turn it is goes away for good
    const seq = back[0].state.game.sequence;
    const gone = back.find((p) => p !== back[0] && p !== uc && p.state.me === seq[back[0].state.game.turn])
      || back.find((p) => p !== back[0] && p !== uc);
    gone.s.disconnect();
    await back[0].until((s) => s.room.players.find((p) => p.id === gone.state.me).connected === false);
    assert.ok((await back[0].send('player:remove', { playerId: gone.state.me })).ok);
    const rest = back.filter((p) => p !== gone);
    await Promise.all(rest.map((p) => p.until((s) => s.room.players.length === 4 && s.screen === 'describe')));
    assert.match(rest[0].state.notice, /goes on without them/);
    ok('host removes an offline innocent player: the round continues');
    for (let round = 1; round <= 2; round++) {
      for (let i = 0; i < 4; i++) {
        const who = rest.find((p) => p.state.me === rest[0].state.game.sequence[rest[0].state.game.turn]);
        assert.ok((await who.send('turn:done', { clue: 'c' + round + i })).ok);
        await wait(20);
      }
    }
    await Promise.all(rest.map((p) => p.until((s) => s.screen === 'discuss')));
    assert.ok((await rest[0].send('vote:open')).ok);
    await Promise.all(rest.map((p) => p.until((s) => s.screen === 'vote')));
    // three vote, then the last voter's phone dies and the host removes them: the vote resolves
    const voters = rest.filter((p) => p !== uc).slice(0, 2).concat(uc);
    const last = rest.find((p) => !voters.includes(p));
    for (const v of voters) assert.ok((await v.send('vote:lock', { targetId: v === uc ? voters[0].state.me : uc.state.me })).ok);
    if (last === rest[0]) {
      ok('(skipped vote-removal check: host was last voter)');
    } else {
      last.s.disconnect();
      await rest[0].until((s) => s.room.players.find((p) => p.id === last.state.me).connected === false);
      assert.ok((await rest[0].send('player:remove', { playerId: last.state.me })).ok);
      await rest[0].until((s) => s.screen === 'results' || s.screen === 'lastchance' || s.screen === 'tie' || (s.screen === 'vote' && s.game.votedIds.length < 3));
      ok('removing the last missing voter lets the vote finish (screen: ' + rest[0].state.screen + ')');
    }
    rest.forEach((p) => p.s.disconnect());
  }
  {
    const ps = await readyRoom(['H1', 'Y2', 'Y3', 'Y4']);
    assert.ok((await ps[0].send('game:start')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal')));
    await revealAll(ps);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'describe')));
    const uc = undercoverOf(ps);
    if (uc === ps[0]) ok('(skipped: host was the Undercover this time)');
    else {
      uc.s.disconnect();
      await ps[0].until((s) => s.room.players.find((p) => p.id === uc.state.me).connected === false);
      assert.ok((await ps[0].send('player:remove', { playerId: uc.state.me })).ok);
      await ps[0].until((s) => s.screen === 'lobby' && s.game === null);
      ok('removing the Undercover ends the round, room stays open');
    }
    ps.forEach((p) => p.s.disconnect());
  }

  console.log('Clue length');
  {
    const ps = await readyRoom(['CL1', 'CL2', 'CL3']);
    const [h] = ps;
    assert.match((await h.send('settings:update', { patch: { clueWords: 5 } })).error, /1 word, 2 words/);
    assert.ok((await h.send('settings:update', { patch: { clueWords: 1 } })).ok);
    await h.until((s) => s.room.settings.clueWords === 1);
    assert.ok((await h.send('game:start')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal')));
    await revealAll(ps);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'describe')));
    const sp = ps.find((p) => p.state.me === h.state.game.sequence[0]);
    assert.match((await sp.send('turn:done', { clue: 'two words' })).error, /one word/);
    assert.ok((await sp.send('turn:done', { clue: 'single' })).ok);
    ok('1-word rooms refuse longer clues');
    ps.forEach((p) => p.s.disconnect());
  }

  console.log('Draw rounds');
  {
    const ps = await readyRoom(['D1', 'D2', 'D3']);
    const [h, a, b] = ps;
    assert.match((await h.send('settings:update', { patch: { rounds: ['draw', 'sing'] } })).error, /one to three rounds/);
    assert.ok((await h.send('settings:update', { patch: { rounds: ['draw', 'draw'] } })).ok);
    assert.ok((await h.send('game:start')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal')));
    await revealAll(ps);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'draw' && s.game.phase === 'answer')));
    assert.ok(h.state.game.msLeft > 0);
    ok('doodle game: after the words, everyone draws at once on a clock');
    const pic = { s: [[0, 1, 100, 100, 500, 500, 900, 120], [3, 2, 10, 990, 990, 10]] };
    assert.match((await a.send('draw:submit', { drawing: { s: [] } })).error, /Draw something/);
    assert.match((await a.send('draw:submit', { drawing: { s: [[0, 1, 5000, 1]] } })).error, /Draw something/);
    assert.ok((await a.send('draw:submit', { drawing: pic })).ok);
    assert.match((await a.send('draw:submit', { drawing: pic })).error, /already in/);
    await b.until((s) => s.game.submittedIds.includes(a.state.me));
    assert.ok(!JSON.stringify(b.state).includes('900,120') && !JSON.stringify(b.state).includes('"s":'));
    const early = await new Promise((r) => b.s.emit('drawings:get', { ids: ['1-' + a.state.me] }, r));
    assert.deepEqual(early.drawings, {});
    ok('drawings stay secret until everyone is done (only who has finished shows)');
    assert.match((await h.send('round:next')).error, /everyone is done/);
    assert.ok((await b.send('draw:submit', { drawing: pic })).ok);
    assert.ok((await h.send('draw:submit', { drawing: pic })).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.game.phase === 'show')));
    const shown = h.state.game.clues.filter((c) => c.kind === 'draw');
    assert.equal(shown.length, 3);
    const got = await new Promise((r) => b.s.emit('drawings:get', { ids: shown.map((c) => c.drawId) }, r));
    assert.equal(Object.keys(got.drawings).length, 3);
    assert.deepEqual(got.drawings[shown.find((c) => c.playerId === a.state.me).drawId], pic);
    ok('everyone done → gallery: all drawings shown together, phones fetch them on request');
    const notMine = h.state.game.clues.findIndex((c) => c.playerId !== a.state.me);
    assert.ok((await a.send('clue:react', { index: notMine, emoji: '🕵️' })).ok);
    ok('drawings can be tagged 🕵️ sus! in the gallery');
    assert.match((await a.send('round:next')).error, /Room Master/);
    assert.ok((await h.send('round:next')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'draw' && s.game.round === 2 && s.game.phase === 'answer')));
    // nobody finishes: the clock runs out and the round is shown anyway
    assert.ok((await a.send('draw:submit', { drawing: pic })).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.game.phase === 'show', 6000)));
    const r2 = h.state.game.clues.filter((c) => c.round === 2);
    assert.equal(r2.filter((c) => c.missed).length, 2);
    ok('when time runs out, the round is shown with whatever was drawn');
    assert.ok((await h.send('round:next')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'discuss')));
    ok('after the last round → discussion');
    const ids = h.state.game.clues.filter((c) => c.drawId).map((c) => c.drawId);
    assert.ok(ids.every((d) => /^[a-z0-9]+-\d-/.test(d)) && new Set(ids.map((d) => d.split('-')[0])).size === 1);
    ok('drawing ids carry a per-game tag, so phones never show an earlier game\'s drawing');
    ps.forEach((p) => p.s.disconnect());
  }

  console.log('Question rounds');
  {
    const ps = await readyRoom(['Q1', 'Q2', 'Q3', 'Q4']);
    const [h] = ps;
    assert.ok((await h.send('settings:update', { patch: { rounds: ['question', 'question'], clueWords: 2 } })).ok);
    assert.ok((await h.send('game:start')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal')));
    assert.ok(ps.every((p) => p.state.game.myQuestion === null));
    await revealAll(ps);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'question' && s.game.myQuestion)));
    const uc = undercoverOf(ps);
    const others = ps.filter((p) => p !== uc);
    assert.ok(others.every((p) => p.state.game.myQuestion === others[0].state.game.myQuestion));
    assert.notEqual(uc.state.game.myQuestion, others[0].state.game.myQuestion);
    assert.ok(ps.every((p) => !JSON.stringify(p.state).includes(p === uc ? others[0].state.game.myQuestion : uc.state.game.myQuestion)));
    ok('question round: everyone gets the same question, the Undercover a twin, nobody sees the other one');
    assert.match((await uc.send('answer:submit', { text: 'it ' + uc.state.game.myWord })).error, /can't contain your word/);
    assert.match((await uc.send('answer:submit', { text: 'three whole words' })).error, /Two words at most/);
    ok('the room\'s clue length applies to answers too');
    for (const p of ps) assert.ok((await p.send('answer:submit', { text: 'from ' + p.label })).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.game.phase === 'show')));
    assert.equal(h.state.game.clues.filter((c) => c.kind === 'answer').length, 4);
    ok('answers are revealed together once everyone has answered');
    const q1 = others[0].state.game.myQuestion;
    assert.ok((await h.send('round:next')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'question' && s.game.round === 2 && s.game.myQuestion)));
    assert.notEqual(others[0].state.game.myQuestion, q1);
    assert.notEqual(uc.state.game.myQuestion, others[0].state.game.myQuestion);
    ok('Questions style: round 2 asks a different question (the Undercover still gets a twin)');
    for (const p of ps) assert.ok((await p.send('answer:submit', { text: 'again ' + p.label })).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.game.phase === 'show')));
    assert.ok((await h.send('round:next')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'discuss')));
    assert.ok(ps.every((p) => p.state.game.myQuestion === null));
    assert.ok((await h.send('vote:open')).ok);
    for (const p of ps) assert.ok((await p.send('vote:lock', { targetId: p === others[0] ? others[1].state.me : others[0].state.me })).ok);
    const res = await finish(ps);
    assert.equal(res.questions.length, 2);
    assert.ok(res.questions.every((q) => q.majority && q.undercover));
    ok('results show both questions of each round');
    ps.forEach((p) => p.s.disconnect());
  }

  console.log('Skipping words');
  {
    const ps = await readyRoom(['SK1', 'SK2', 'SK3']);
    const [h, a, b] = ps;
    assert.ok((await h.send('game:start')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal')));
    await revealAll(ps);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'describe')));
    const sp = ps.find((p) => p.state.me === h.state.game.sequence[0]);
    assert.ok((await sp.send('turn:done', { clue: 'hmm' })).ok);
    assert.ok((await a.send('chat:send', { text: 'played this one!' })).ok);
    assert.match((await a.send('words:skip')).error, /Room Master/);
    assert.ok((await a.send('skip:ask')).ok);
    assert.match((await a.send('skip:ask')).error, /already knows/);
    await h.until((s) => s.game.skipAsks.includes(a.state.me));
    await a.until((s) => s.game.skipAsked);
    assert.deepEqual(b.state.game.skipAsks, []);
    ok('any player can tell the Room Master they\'ve played these words; only the Room Master sees who');
    assert.ok((await h.send('words:keep')).ok);
    await h.until((s) => s.game.skipAsks.length === 0);
    ok('the Room Master can keep the words anyway');
    const oldWords = new Set(ps.map((p) => p.state.game.myWord));
    assert.ok((await b.send('skip:ask')).ok);
    assert.ok((await h.send('words:skip')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal' && s.game.clues.length === 0)));
    assert.ok(ps.every((p) => Object.keys(p.state.game.revealed).length === 0 && p.state.game.skipAsks.length === 0));
    assert.ok(h.state.game.chat.some((m) => m.text === 'played this one!'));
    assert.match(h.state.notice, /New words/);
    await revealAll(ps);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'describe' && s.game.myWord)));
    const newWords = new Set(ps.map((p) => p.state.game.myWord));
    assert.notDeepEqual([...newWords].sort(), [...oldWords].sort());
    assert.ok(!h.state.notice);
    ok('skipping deals a new pair: everyone looks again, clues reset, chat kept');
    ps.forEach((p) => p.s.disconnect());
  }

  console.log('Word packs');
  {
    const { PACKS, packSize } = await import('../server/wordBank.js');
    assert.ok(PACKS.some((p) => p.id === 'body'));
    for (const p of PACKS) assert.ok(packSize(p.id) >= 100, p.id + ' has ' + packSize(p.id) + ' pairs');
    ok('every word pack (Body Parts too) has at least 100 pairs');
  }

  console.log('Room Master gone mid-game');
  {
    const ps = await readyRoom(['M1', 'M2', 'M3']);
    assert.ok((await ps[1].send('chat:send', { text: 'hi all' })).ok);
    await ps[2].until((s) => s.room.chat.some((m) => m.text === 'hi all'));
    ok('lobby chat: messages reach everyone before the game');
    assert.ok((await ps[0].send('game:start')).ok);
    await ps[0].until((s) => s.screen === 'reveal');
    assert.equal(ps[0].state.game.chat.length, 0);
    ok('the game starts with its own empty chat');
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal')));
    const [host, stayer, other] = ps;
    host.s.disconnect();
    other.s.disconnect();
    await stayer.until((s) => s.room.players.filter((p) => !p.connected).length === 2);
    assert.ok((await stayer.send('player:remove', { playerId: host.state.me })).ok);
    await stayer.until((s) => s.room.players.length === 2 && s.screen === 'lobby');
    assert.ok(stayer.state.room.players.find((p) => p.id === stayer.state.me).host);
    ok('Room Master and another player close the browser: the one left can remove them and becomes Room Master');
    assert.ok((await stayer.send('room:leave')).ok);
    await stayer.until((s) => s === null);
    ok('the last player can always leave the room');
    stayer.s.disconnect();
  }

  console.log('Room cleanup');
  {
    const ps = await readyRoom(['Z1', 'Z2', 'Z3']);
    const rc = ps[0].state.room.code;
    ps.forEach((p) => p.s.disconnect());
    await wait(2000); // longer than PURRJURY_ROOM_IDLE_MS in this test
    const late = client('late');
    await late.until((s) => s === null);
    assert.match((await late.send('room:join', { code: rc, name: 'Late' })).error, /No room called/);
    ok('a room is cleared only after everyone in it has been offline for the idle time');
    late.s.disconnect();
  }

  console.log('10-player game');
  const crowd = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10'].map((n) => client(n));
  await crowd[0].until((s) => s === null);
  assert.ok((await crowd[0].send('room:create', { name: 'P1' })).ok);
  await crowd[0].until((s) => s && s.room);
  const code8 = crowd[0].state.room.code;
  for (const p of crowd.slice(1)) assert.ok((await p.send('room:join', { code: code8, name: p.label })).ok);
  await crowd[0].until((s) => s.room.players.length === 10);
  assert.equal(new Set(crowd[0].state.room.players.map((p) => p.avatar.preset)).size, 10);
  ok('10 players all get different characters');
  for (const p of crowd) assert.ok((await p.send('player:ready')).ok);
  await crowd[0].until((s) => s.room.players.every((p) => p.ready));
  await playToVote(crowd);
  const target = crowd[1].state.me;
  for (const p of crowd) assert.ok((await p.send('vote:lock', { targetId: p === crowd[1] ? crowd[0].state.me : target })).ok);
  const r10 = await finish(crowd, 'nope');
  assert.equal(r10.eliminatedId, target);
  assert.equal(r10.undercoverIds.length, 2);
  ok('7+ players: two Undercovers, both with the undercover word');
  crowd.forEach(assertPrivate);
  const undercovers = new Set(crowd.map((p) => p.seen.find((st) => st && st.game && st.game.myWord)?.game.myWord));
  assert.equal(undercovers.size, 2);
  ok('10 players play a full game; exactly two different words dealt, each phone saw only its own');
  crowd.forEach((p) => p.s.disconnect());

  console.log('20-player room');
  {
    const big = Array.from({ length: 21 }, (_, i) => client('B' + (i + 1)));
    await big[0].until((s) => s === null);
    assert.ok((await big[0].send('room:create', { name: 'B1' })).ok);
    await big[0].until((s) => s && s.room);
    const bc = big[0].state.room.code;
    for (const p of big.slice(1, 20)) assert.ok((await p.send('room:join', { code: bc, name: p.label })).ok);
    await big[0].until((s) => s.room.players.length === 20);
    assert.match((await big[20].send('room:join', { code: bc, name: 'B21' })).error, /That room is full/);
    ok('20 players fit; the 21st sees "That room is full."');
    for (const p of big.slice(0, 20)) assert.ok((await p.send('avatar:save', { avatar: p.state.room.players.find((x) => x.id === p.state.me).avatar })).ok, p.label + ' save');
    await big[0].until((s) => s.room.players.every((p) => p.avatarDone));
    assert.equal(new Set(big[0].state.room.players.slice(0, 12).map((p) => p.avatar.preset)).size, 12);
    ok('past 12 players characters are shared; the first 12 are all different');
    big.forEach((p) => p.s.disconnect());
  }

  console.log('Word pairs');
  {
    const room = createRoom({ code: 'TST000', name: 'H', playerId: 'h' });
    room.players.push({ id: 'x', name: 'X', avatar: {}, ready: true }, { id: 'y', name: 'Y', avatar: {}, ready: true });
    room.players[0].ready = true;
    const pool = wordPool(room.settings);
    const seen = [];
    for (let i = 0; i < pool.length; i++) { startGame(room, 'h'); seen.push(room.game.majority); room.screen = 'results'; }
    assert.equal(new Set(seen).size, pool.length);
    startGame(room, 'h');
    assert.notEqual(room.game.majority, seen[seen.length - 1]);
    ok('no word pair repeats until all ' + pool.length + ' in the chosen packs are played, then it starts over');
    assert.equal(new Set(WORD_BANK.map((w) => w.id)).size, WORD_BANK.length);
    ok('every pair in the bank (' + WORD_BANK.length + ') has its own id');
  }

  console.log('Vote resolution unit');
  const res = resolveVotes({ candidates: null, tieCount: 0, undercoverIds: ['x'] }, { x: 'y', y: 'x', z: 'x' }, [{ id: 'x' }, { id: 'y' }, { id: 'z' }]);
  assert.equal(res.screen, 'results'); assert.equal(res.game.outcome, 'majority');
  ok('majority catches the undercover');

  console.log('Reveal turn unit');
  {
    const room = createRoom({ code: 'TST111', roomName: 'u', name: 'Ann', playerId: 'p1' });
    joinRoom(room, { code: 'TST111', name: 'Ben', playerId: 'p2' });
    joinRoom(room, { code: 'TST111', name: 'Cat', playerId: 'p3' });
    room.players.forEach((p) => { p.ready = true; });
    startGame(room, 'p1');
    assert.equal(revealTurn(room), 'p1');
    room.players[0].connected = false;           // host's phone locks before looking
    assert.equal(revealTurn(room), 'p2');        // skipped, the table keeps going
    showWord(room, 'p2'); hideWord(room, 'p2');
    room.players[0].connected = true;            // back: their turn comes next
    assert.equal(revealTurn(room), 'p1');
    assert.throws(() => showWord(room, 'p3'), /Wait for your turn/);
  }
  ok("an offline player's reveal turn is skipped and comes back when they return");

  console.log('Room settings and word packs');
  {
    const ps = await readyRoom(['S1', 'S2', 'S3']);
    const [h, x] = ps;
    assert.deepEqual(h.state.room.settings.packs, ['classic', 'genz', 'food']);
    assert.match((await x.send('settings:update', { patch: { packs: ['kids'] } })).error, /Room Master/);
    assert.ok((await h.send('settings:update', { patch: { packs: ['kids', 'nope'], twoUndercovers: false } })).ok);
    await h.until((s) => s.room.settings.packs.length === 1);
    assert.deepEqual(h.state.room.settings.packs, ['kids']);
    assert.equal(h.state.room.settings.twoUndercovers, false);
    ok('only the Room Master changes settings; unknown packs are ignored');
    assert.equal(h.state.room.setupDone, false);
    assert.match((await x.send('setup:done')).error, /Room Master/);
    assert.ok((await h.send('setup:done')).ok);
    await x.until((s) => s.room.setupDone === true);
    ok('the first-time setup is marked done by the Room Master only');
    assert.equal(h.state.room.radio.station, 'lofi');
    assert.match((await x.send('radio:set', { station: 'chip' })).error, /Room Master/);
    assert.match((await h.send('radio:set', { station: 'polka' })).error, /stations/);
    assert.ok((await h.send('radio:set', { station: 'jazz' })).ok);
    await x.until((s) => s.room.radio.station === 'jazz');
    assert.ok(typeof x.state.serverNow === 'number' && x.state.room.radio.since <= x.state.serverNow);
    ok('the Room Master tunes the room radio; everyone gets the station and when it started');
    assert.match((await h.send('settings:update', { patch: { maxPlayers: 2 } })).error, /between 3 and 20/);
    assert.ok((await h.send('settings:update', { patch: { maxPlayers: 3 } })).ok);
    await h.until((s) => s.room.settings.maxPlayers === 3);
    const late = client('Late');
    assert.match((await late.send('room:join', { code: h.state.room.code, name: 'Late' })).error, /That room is full/);
    assert.ok((await h.send('settings:update', { patch: { maxPlayers: 4 } })).ok);
    assert.ok((await late.send('room:join', { code: h.state.room.code, name: 'Late' })).ok);
    await h.until((s) => s.room.players.length === 4);
    assert.match((await h.send('settings:update', { patch: { maxPlayers: 3 } })).error, /already 4 players/);
    assert.ok((await late.send('room:leave')).ok); late.s.disconnect();
    await h.until((s) => s.room.players.length === 3);
    ok('the Room Master caps the room size; it never drops below who is already in');
    assert.match((await h.send('pair:add', { pair: { majority: 'Taco', undercover: '' } })).error, /both words/);
    assert.match((await h.send('pair:add', { pair: { majority: 'Taco', undercover: 'taco!' } })).error, /different/);
    assert.ok((await h.send('pair:add', { pair: { majority: '  Grandma  ', undercover: 'Grandpa' } })).ok);
    assert.match((await h.send('pair:add', { pair: { majority: 'grandma', undercover: 'GRANDPA' } })).error, /already added/);
    await h.until((s) => s.room.settings.customPairs.length === 1);
    assert.deepEqual(h.state.room.settings.customPairs[0], { majority: 'Grandma', undercover: 'Grandpa' });
    await x.until((s) => s.room.customCount === 1);
    assert.equal(x.state.room.settings.customPairs.length, 0);
    assert.ok(!JSON.stringify(x.state).includes('Grandpa'));
    ok('only the Room Master sees the custom words; players see how many there are');
    ok('custom pairs: both words needed, must differ, no duplicates, trimmed');
    assert.ok((await h.send('settings:update', { patch: { packs: [] } })).ok);
    assert.ok((await h.send('settings:update', { patch: { useCustom: false } })).ok);
    assert.match((await h.send('game:start')).error, /at least one word pack/);
    assert.ok((await h.send('settings:update', { patch: { useCustom: true } })).ok);
    ok('starting with no packs and no custom pairs is refused');

    // only custom pairs on: the game uses the custom pair
    assert.ok((await h.send('game:start')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal')));
    await revealAll(ps);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'describe')));
    assert.ok(['Grandma', 'Grandpa'].includes(h.state.game.myWord));
    assert.equal(h.state.game.undercoverCount, 1);
    ok('custom-only room deals the custom pair');
    assert.match((await h.send('settings:update', { patch: { packs: ['food'] } })).error, /between games/);
    ok('settings are locked while a game is running');

    // reactions on clues
    const turnOf = () => ps.find((p) => p.state.me === h.state.game.sequence[h.state.game.turn]);
    const first = turnOf();
    assert.ok((await first.send('turn:done', { clue: 'knits sweaters' })).ok);
    const fan = ps.find((p) => p !== first);
    await fan.until((s) => s.game.clues.length === 1);
    assert.match((await first.send('clue:react', { index: 0, emoji: '😂' })).error, /own clue/);
    assert.match((await fan.send('clue:react', { index: 0, emoji: '💩' })).error, /Pick one/);
    assert.ok((await fan.send('clue:react', { index: 0, emoji: '😂' })).ok);
    await h.until((s) => (s.game.reactions[0] || {})['😂']?.length === 1);
    assert.ok((await fan.send('clue:react', { index: 0, emoji: '😂' })).ok);
    await h.until((s) => !(s.game.reactions[0] || {})['😂']);
    assert.ok((await fan.send('clue:react', { index: 0, emoji: '😂' })).ok);
    ok('reactions on clues: everyone sees them, tap again to take back, not on your own clue');

    // "sus!" is a live reaction on a clue
    const tagger = ps.find((p) => p !== first && p !== fan);
    assert.ok((await tagger.send('clue:react', { index: 0, emoji: '🕵️' })).ok);
    await h.until((s) => (s.game.reactions[0] || {})['🕵️']?.length === 1);
    ok('🕵️ sus! tags a clue live, for everyone to see');
    // finish the clue rounds
    for (let i = 0; i < 5; i++) { const t = turnOf(); assert.ok((await t.send('turn:done', { clue: 'clue ' + i })).ok); await wait(20); }
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'discuss')));
    assert.ok(!('susCounts' in h.state.game) && !('mySus' in h.state.game));
    ok('no more sus meter: the old vote-like board is gone');
    assert.ok((await h.send('vote:open')).ok);
    await h.until((s) => s.screen === 'vote');
    // everyone votes for the player with the 😂 clue
    for (const p of ps) assert.ok((await p.send('vote:lock', { targetId: p === first ? fan.state.me : first.state.me })).ok);
    const rr = await finish(ps, 'nope');
    if (rr.guess) assert.equal(rr.guess.correct, false);
    await h.until((s) => s.awards.length > 0);
    const clown = h.state.awards.find((a) => a.id === 'clown');
    assert.ok(clown && clown.playerIds.includes(first.state.me));
    assert.ok(h.state.awards.find((a) => a.id === 'speed'));
    ok('end-of-night awards come from the night\'s stats (Class Clown, Speed Demon, …)');
    assert.ok((await h.send('settings:update', { patch: { packs: ['food'] } })).ok);
    ok('settings can change again on the results screen');
    ps.forEach((p) => p.s.disconnect());
  }

  console.log('Rules units');
  {
    assert.equal(normalizeCode(' gug 993 '), 'GUG993');
    assert.equal(normalizeCode('gug-99o'), 'GUG990');
    assert.equal(normalizeCode('ABC1l2'), 'ABC112');
    assert.equal(normalizeCode(null), '');
    ok('typed room codes are forgiving: case, spaces, dashes, O/0 and I/L/1 in the numbers');
    {
      const room = createRoom({ code: 'GID123', roomName: 'x', name: 'A', playerId: 'a' });
      joinRoom(room, { code: 'gid 123', name: 'B', playerId: 'b' });
      joinRoom(room, { code: 'GID123', name: 'C', playerId: 'c' });
      room.players.forEach((p) => { p.ready = true; });
      startGame(room, 'a'); const first = room.game.gid;
      room.game = null; room.screen = 'lobby';
      startGame(room, 'a');
      assert.ok(first && room.game.gid && first !== room.game.gid);
      ok('each game gets its own drawing tag');
    }
    assert.ok(guessMatches('pizza', 'Pizza'));
    assert.ok(guessMatches('PIZZAS!', 'Pizza'));
    assert.ok(guessMatches('swiming pool', 'Swimming Pool'));
    assert.ok(guessMatches('açai bowl', 'Açaí bowl'));
    assert.ok(!guessMatches('burger', 'Pizza'));
    assert.ok(!guessMatches('', 'Pizza'));
    assert.ok(!guessMatches('ta', 'Tea'));
    ok('last-chance guesses forgive case, accents, spaces, plurals and one typo');
    const seven = createRoom({ code: 'TST222', name: 'A', playerId: 'a' });
    for (const n of 'bcdefg') joinRoom(seven, { code: 'TST222', name: n.toUpperCase(), playerId: n });
    seven.players.forEach((p) => { p.ready = true; });
    startGame(seven, 'a');
    assert.equal(seven.game.undercoverIds.length, 2);
    seven.screen = 'results';
    updateSettings(seven, 'a', { twoUndercovers: false });
    startGame(seven, 'a');
    assert.equal(seven.game.undercoverIds.length, 1);
    const six = createRoom({ code: 'TST333', name: 'A', playerId: 'a' });
    for (const n of 'bcdef') joinRoom(six, { code: 'TST333', name: n.toUpperCase(), playerId: n });
    six.players.forEach((p) => { p.ready = true; });
    startGame(six, 'a');
    assert.equal(six.game.undercoverIds.length, 1);
    ok('two Undercovers from 7 players (setting on), one below 7 or with the setting off');
    assert.deepEqual(nightAwards(six), []);
    ok('no awards before any game is finished');
  }

  /* Rooms survive a restart: play a bit, stop the server, start a new one, reconnect. */
  async function restartCheck(label, port, extra) {
    let srv = await startServer(port, extra);
    const url = 'http://localhost:' + port;
    const names = ['R1', 'R2', 'R3'];
    const ps = names.map((n) => client(n, n + Math.random(), url));
    await ps[0].until((s) => s === null);
    assert.ok((await ps[0].send('room:create', { roomName: 'Saved night', name: 'R1' })).ok);
    await ps[0].until((s) => s && s.room);
    const rc = ps[0].state.room.code;
    for (const p of ps.slice(1)) assert.ok((await p.send('room:join', { code: rc, name: p.label })).ok);
    for (const p of ps) assert.ok((await p.send('player:ready')).ok);
    await ps[0].until((s) => s.room.players.every((p) => p.ready));
    assert.ok((await ps[0].send('pair:add', { pair: { majority: 'Moon', undercover: 'Sun' } })).ok);
    assert.ok((await ps[0].send('game:start')).ok);
    await Promise.all(ps.map((p) => p.until((s) => s.screen === 'reveal')));
    const firstLooker = ps.find((p) => p.state.me === ps[0].state.game.revealTurn);
    assert.ok((await firstLooker.send('word:show')).ok);
    await firstLooker.until((s) => s.game.myWord);
    const word = firstLooker.state.game.myWord;
    assert.ok((await firstLooker.send('word:hide')).ok);
    await ps[0].until((s) => Object.keys(s.game.revealed).length === 1);
    await wait(400); // let the save land
    ps.forEach((p) => p.s.disconnect());
    await stopServer(srv);

    srv = await startServer(port, extra);
    assert.match(srv.output(), /Restored 1 room/);
    const back = ps.map((p) => client(p.label + "'", p.token, url));
    await Promise.all(back.map((p) => p.until((s) => s && s.room && s.room.code === rc)));
    const st = back[0].state;
    assert.equal(st.screen, 'reveal');
    assert.equal(st.room.name, 'Saved night');
    assert.equal(Object.keys(st.game.revealed).length, 1);
    assert.equal(st.room.settings.customPairs.length, 1);
    assert.ok(st.room.players.find((p) => p.host).name === 'R1');
    // the game carries on: the next player can look at their word (same pair as before the restart)
    const next = back.find((p) => p.state.me === back[0].state.game.revealTurn);
    assert.ok((await next.send('word:show')).ok);
    await next.until((s) => s.game.myWord);
    const both = [word, next.state.game.myWord];
    assert.ok(both.every((w) => typeof w === 'string' && w.length > 0));
    ok(label + ': after a restart everyone reconnects to the same room, game, settings and host');
    back.forEach((p) => p.s.disconnect());
    await stopServer(srv);
  }

  console.log('Saving rooms (restarts and redeploys)');
  {
    const file = path.join(os.tmpdir(), 'purrjury-test-' + process.pid + '.json');
    try { await restartCheck('file storage', 3998, { PURRJURY_STORE_FILE: file }); } finally { fs.rmSync(file, { force: true }); }
    const redis = await startFakeRedis();
    try {
      await restartCheck('Redis storage', 3997, { REDIS_URL: 'redis://127.0.0.1:' + redis.port });
      assert.ok([...redis.keys()].some((k) => k.startsWith('purrjury:room:')));
      assert.ok(redis.ttl([...redis.keys()][0]) > 0);
      ok('Redis entries are keyed per room and expire on their own');
    } finally { await redis.close(); }
  }

  console.log(`\nAll ${passed} checks passed.`);
} catch (err) {
  console.error('\nFAILED:', err);
  process.exitCode = 1;
} finally {
  server.kill();
  setTimeout(() => process.exit(), 100);
}
