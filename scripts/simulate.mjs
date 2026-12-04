/* End-to-end check: starts the server and plays full games with socket clients.
   Run: npm test */
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';
import { WORD_BANK } from '../server/wordBank.js';
import { resolveVotes, createRoom, startGame, joinRoom, revealTurn, showWord, hideWord } from '../server/game.js';

const PORT = 3999;
const URL = `http://localhost:${PORT}`;
const server = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), PURRJURY_ROOM_IDLE_MS: '1500' }, stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((res) => server.stdout.on('data', (d) => d.toString().includes('PURRJURY server') && res()));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
let chatTested = false;
let nudgeTested = false;
const ok = (msg) => { passed += 1; console.log('  ✓', msg); };

function client(label, token = label + Math.random()) {
  const s = io(URL, { auth: { token }, forceNew: true });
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
  {
    const uc = r.undercoverId;
    const expect = {};
    if (r.outcome === 'majority') players.forEach((p) => { if (id(p) !== uc) expect[id(p)] = 1; });
    else expect[uc] = 3;
    // Hidden clue timer: speeds sorted fastest first, the quickest player(s) get +1.
    assert.equal(r.speeds.length, players.length);
    for (let i = 1; i < r.speeds.length; i++) assert.ok(r.speeds[i - 1].avgMs <= r.speeds[i].avgMs);
    assert.ok(r.quickest.length >= 1 && r.quickest.includes(r.speeds[0].playerId));
    assert.ok(r.quickest.every((q) => r.speeds.find((s) => s.playerId === q).avgMs === r.speeds[0].avgMs));
    r.quickest.forEach((q) => { expect[q] = (expect[q] || 0) + 1; });
    assert.deepEqual(r.awarded, expect);
    for (const p of players) assert.equal(a.state.scores[id(p)] || 0, expect[id(p)] || 0);
    ok('scores: catch the Undercover +1 each, Undercover escapes +3, quickest clues +1 (timed on the server)');
  }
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
  {
    const r2 = a.state.game.results;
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
      await rest[0].until((s) => s.screen === 'results' || s.screen === 'tie' || (s.screen === 'vote' && s.game.votedIds.length < 3));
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
  await Promise.all(crowd.map((p) => p.until((s) => s.screen === 'results')));
  assert.equal(crowd[0].state.game.results.eliminatedId, target);
  crowd.forEach(assertPrivate);
  const undercovers = new Set(crowd.map((p) => p.seen.find((st) => st && st.game && st.game.myWord)?.game.myWord));
  assert.equal(undercovers.size, 2);
  ok('10 players play a full game; exactly two different words dealt, each phone saw only its own');
  crowd.forEach((p) => p.s.disconnect());

  console.log('Word pairs');
  {
    const room = createRoom({ code: 'TST000', name: 'H', playerId: 'h' });
    room.players.push({ id: 'x', name: 'X', avatar: {}, ready: true }, { id: 'y', name: 'Y', avatar: {}, ready: true });
    room.players[0].ready = true;
    const seen = [];
    for (let i = 0; i < WORD_BANK.length; i++) { startGame(room, 'h'); seen.push(room.game.majority); room.screen = 'results'; }
    assert.equal(new Set(seen).size, WORD_BANK.length);
    startGame(room, 'h');
    assert.notEqual(room.game.majority, seen[seen.length - 1]);
    ok('no word pair repeats until all ' + WORD_BANK.length + ' are played, then it starts over');
  }

  console.log('Vote resolution unit');
  const res = resolveVotes({ candidates: null, tieCount: 0, undercoverId: 'x' }, { x: 'y', y: 'x', z: 'x' }, [{ id: 'x' }, { id: 'y' }, { id: 'z' }]);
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

  console.log(`\nAll ${passed} checks passed.`);
} catch (err) {
  console.error('\nFAILED:', err);
  process.exitCode = 1;
} finally {
  server.kill();
  setTimeout(() => process.exit(), 100);
}
