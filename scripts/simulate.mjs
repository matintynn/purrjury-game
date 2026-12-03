/* End-to-end check: starts the server and plays full games with socket clients.
   Run: npm test */
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';
import { WORD_BANK } from '../server/wordBank.js';
import { resolveVotes } from '../server/game.js';

const PORT = 3999;
const URL = `http://localhost:${PORT}`;
const server = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), PURRJURY_GRACE_MS: '400' }, stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((res) => server.stdout.on('data', (d) => d.toString().includes('PURRJURY server') && res()));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const ok = (msg) => { passed += 1; console.log('  ✓', msg); };

function client(label, token = label + Math.random()) {
  const s = io(URL, { auth: { token }, forceNew: true });
  const c = { label, token, s, state: undefined, seen: [] };
  s.on('state', (st) => { c.state = st; c.seen.push(st); });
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
  assert.ok((await players[0].send('word:show')).ok);
  const blocked = await players[1].send('word:show');
  assert.match(blocked.error, /looking at their word/);
  ok('only one phone can show its word at a time');
  for (const p of players) {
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
  assert.match((await players[1].send('vote:open')).error, /Room Master/);
  assert.ok((await host.send('vote:open')).ok);
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'vote')));
  ok('host opens voting');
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

  // character pick: one per room
  const av = { preset: 'avatar-05', evil: '<script>' };
  assert.ok((await b.send('avatar:save', { avatar: av })).ok);
  await a.until((s) => s.room.players.find((p) => p.name === 'Bo').avatarDone);
  const bAv = a.state.room.players.find((p) => p.name === 'Bo').avatar;
  assert.equal(bAv.preset, 'avatar-05'); assert.equal(bAv.evil, undefined);
  ok('character saved, unknown keys dropped');
  assert.match((await c.send('avatar:set', { avatar: { preset: 'avatar-05' } })).error, /already picked/);
  assert.match((await c.send('avatar:save', { avatar: {} })).error, /Pick a character/);
  assert.match((await c.send('avatar:set', { avatar: { preset: 'avatar-99' } })) .ok ? 'ok' : '', /ok/);
  assert.equal(a.state.room.players.find((p) => p.name === 'Cy').avatar.preset, undefined);
  ok('a taken character is refused; unknown ids ignored; save needs a pick');
  assert.ok((await b.send('avatar:set', { avatar: { preset: 'avatar-06' } })).ok);
  assert.ok((await c.send('avatar:set', { avatar: { preset: 'avatar-05' } })).ok);
  ok('switching frees the old character for others');

  // full room
  assert.ok((await d.send('room:join', { code, name: 'Di', avatar: { preset: 'avatar-06' } })).ok);
  await a.until((s) => s.room.players.length === 4);
  assert.equal(a.state.room.players.find((p) => p.name === 'Di').avatar.preset, undefined);
  ok('a saved character that is already taken is dropped on join');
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
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'results')));
  const r = a.state.game.results;
  assert.equal(r.eliminatedId, id(b));
  assert.equal(r.outcome, r.undercoverId === id(b) ? 'majority' : 'undercover');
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
  await a.until((s) => s.screen === 'results');
  assert.notEqual(a.state.game.results.majority, firstPair);
  ok('second game used a different word pair');
  assert.ok((await a.send('game:lobby')).ok);
  await Promise.all(players.map((p) => p.until((s) => s.screen === 'lobby' && s.game === null)));
  ok('Return to lobby');

  console.log('Disconnects');
  b.s.disconnect();
  await a.until((s) => s.room.players.find((p) => p.name === 'Bo').connected === false);
  const b2 = client('B2', b.token);
  await b2.until((s) => s && s.room && s.room.code === code);
  ok('reload keeps the seat (same token)');
  b2.s.disconnect();
  await a.until((s) => s.room.players.length === 2, 3000);
  ok('seat freed after the grace period');
  a.s.disconnect(); c.s.disconnect(); e.s.disconnect(); d.s.disconnect();

  console.log('10-player game');
  const crowd = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10'].map((n) => client(n));
  await crowd[0].until((s) => s === null);
  assert.ok((await crowd[0].send('room:create', { name: 'P1' })).ok);
  await crowd[0].until((s) => s && s.room);
  const code8 = crowd[0].state.room.code;
  for (const p of crowd.slice(1)) assert.ok((await p.send('room:join', { code: code8, name: p.label })).ok);
  await crowd[0].until((s) => s.room.players.length === 10);
  for (const p of crowd) assert.ok((await p.send('player:ready')).ok);
  await crowd[0].until((s) => s.room.players.every((p) => p.ready));
  await playToVote(crowd);
  const target = crowd[1].state.me;
  for (const p of crowd) assert.ok((await p.send('vote:lock', { targetId: p === crowd[1] ? crowd[0].state.me : target })).ok);
  await Promise.all(crowd.map((p) => p.until((s) => s.screen === 'results')));
  assert.equal(crowd[0].state.game.results.eliminatedId, target);
  crowd.forEach(assertPrivate);
  const undercovers = new Set(crowd.map((p) => p.seen.find((st) => st && st.game && st.game.myWord)?.game.myWord));
  assert.equal(undercovers.size, 2);
  ok('10 players play a full game; exactly two different words dealt, each phone saw only its own');
  crowd.forEach((p) => p.s.disconnect());

  console.log('Vote resolution unit');
  const res = resolveVotes({ candidates: null, tieCount: 0, undercoverId: 'x' }, { x: 'y', y: 'x', z: 'x' }, [{ id: 'x' }, { id: 'y' }, { id: 'z' }]);
  assert.equal(res.screen, 'results'); assert.equal(res.game.outcome, 'majority');
  ok('majority catches the undercover');

  console.log(`\nAll ${passed} checks passed.`);
} catch (err) {
  console.error('\nFAILED:', err);
  process.exitCode = 1;
} finally {
  server.kill();
  setTimeout(() => process.exit(), 100);
}
