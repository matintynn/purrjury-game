import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { socket, send, getState, subscribe } from './socket.js';
import { DEFAULT_AVATAR } from '../avatar/avatarParts.js';
import { parseAvatar } from '../avatar/Avatar.jsx';
import { Paw, Whiskers } from './components/Cat.jsx';
import Home from './screens/Home.jsx';
import { Create, Join } from './screens/Entry.jsx';
import Picker, { AVATAR_KEY } from './screens/Picker.jsx'; // the full builder (screens/Character.jsx) is hidden for now
import Lobby from './screens/Lobby.jsx';
import Reveal from './screens/Reveal.jsx';
import Describe from './screens/Describe.jsx';
import Draw from './screens/Draw.jsx';
import Question from './screens/Question.jsx';
import RoundTransition from './components/RoundTransition.jsx';
import Discuss from './screens/Discuss.jsx';
import Vote from './screens/Vote.jsx';
import Tie from './screens/Tie.jsx';
import Results from './screens/Results.jsx';
import Offline from './components/Offline.jsx';
import { NudgeAlert } from './components/Nudge.jsx';
import FloatingChat from './components/FloatingChat.jsx';
import LastChance from './screens/LastChance.jsx';
import Setup from './screens/Setup.jsx';
import VoteReveal from './components/VoteReveal.jsx';
import SettingsMenu from './components/SettingsMenu.jsx';
import { SkipBanner, SkipButton, SKIP_SCREENS } from './components/SkipWords.jsx';
import { play } from './sound.js';
import useGameSounds from './useGameSounds.js';

const CHAT_SCREENS = ['lobby', 'reveal', 'describe', 'draw', 'question', 'discuss', 'vote', 'tie', 'lastchance', 'results'];

export const ACCENT = '#ff6b5b';

const loadSavedAvatar = () => {
  const raw = localStorage.getItem(AVATAR_KEY);
  return raw ? parseAvatar(raw) : { ...DEFAULT_AVATAR };
};

export default function App() {
  const [view, setView] = useState(getState);        // undefined = connecting, null = not in a room
  const [online, setOnline] = useState(socket.connected);
  const [page, setPage] = useState(() => (new URLSearchParams(location.search).get('room') ? 'join' : 'home'));
  const [draft, setDraft] = useState(() => ({
    name: localStorage.getItem('purrjury.name') || '',
    roomName: '',
    joinCode: (new URLSearchParams(location.search).get('room') || '').toUpperCase().slice(0, 6),
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const scrRef = useRef(null);
  useGameSounds(view);
  const [setupOpen, setSetupOpen] = useState(false); // Room Master reopened the setup from the lobby

  useEffect(() => {
    setView(getState());
    const unsubscribe = subscribe(setView);
    const onConnect = () => setOnline(true);
    const onDisconnect = () => setOnline(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    setOnline(socket.connected); // the connect event may have fired before this effect ran
    return () => {
      unsubscribe();
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  const act = useCallback(async (event, payload) => {
    setBusy(true);
    const res = await send(event, payload);
    setBusy(false);
    setError(res && res.error ? res.error : '');
    return res || {};
  }, []);

  const screen = view ? view.screen : page;
  const g = view && view.game;
  // Clear stale errors and scroll to top whenever the step changes.
  const picked = !!(view && view.room && (view.room.players.find((p) => p.id === view.me) || {}).avatarDone);
  const inSetup = !!(view && view.screen === 'lobby' && (view.room.players.find((p) => p.id === view.me) || {}).host && (!view.room.setupDone || setupOpen));
  const stepKey = view ? `${view.screen}:${g ? g.tieCount + ':' + g.round + ':' + g.phase : ''}:${picked}:${inSetup}` : page;
  useEffect(() => {
    setError('');
    scrRef.current?.scrollTo?.(0, 0);
    window.scrollTo(0, 0);
  }, [stepKey]);

  const ctx = useMemo(() => {
    if (!view) return null;
    const players = view.room.players;
    const me = players.find((p) => p.id === view.me);
    const find = (id) => players.find((p) => p.id === id);
    return {
      view, players, me, g: view.game, accent: ACCENT, busy, act, error, setError,
      // the chat shown right now: the lobby's between games, the game's own during a game
      chat: (view.game ? view.game.chat : view.room.chat) || [],
      isHost: !!(me && me.host),
      nameOf: (id) => (find(id) ? find(id).name : '?'),
      // Name for list rows next to an avatar: your own row says "Me" so you can spot yourself.
      labelOf: (id) => (id === view.me ? 'Me' : find(id) ? find(id).name : '?'),
      avatarOf: (id) => (find(id) ? find(id).avatar : DEFAULT_AVATAR),
      // A player's clues (typed clues, drawings and answers), in round order.
      cluesOf: (id) => ((view.game && view.game.clues) || []).filter((c) => c.playerId === id),
      // the same clues with their position in the game, for reactions
      clueEntriesOf: (id) => ((view.game && view.game.clues) || []).map((c, index) => ({ ...c, index })).filter((c) => c.playerId === id),
    };
  }, [view, busy, act, error]);

  // "Your turn" alert: buzz the phone (where supported) and flag the browser tab,
  // so remote players who switched apps notice when the game needs them.
  const needsMe = !!(ctx && ctx.me && ctx.g && (
    (view.screen === 'reveal' && ctx.g.revealTurn === ctx.me.id && !ctx.g.viewing) ||
    (view.screen === 'describe' && ctx.g.sequence[ctx.g.turn] === ctx.me.id) ||
    ((view.screen === 'draw' || view.screen === 'question') && ctx.g.phase === 'answer' && !(ctx.g.submittedIds || []).includes(ctx.me.id)) ||
    (view.screen === 'vote' && !ctx.g.votedIds.includes(ctx.me.id)) ||
    (view.screen === 'lastchance' && ctx.g.verdict && ctx.g.verdict.eliminatedId === ctx.me.id)
  ));
  useEffect(() => {
    if (!needsMe) { document.title = 'PURRJURY'; return undefined; }
    try { navigator.vibrate?.([120, 80, 120]); } catch { /* not supported */ }
    play('turn');
    document.title = '🐾 Your turn! · PURRJURY';
    return () => { document.title = 'PURRJURY'; };
  }, [needsMe, view && view.screen]);

  // A round card ("Second Round · Draw!") when the next round starts while this phone watches
  // (not when someone reconnects in the middle of a round).
  const [roundCard, setRoundCard] = useState(null);
  const lastRound = useRef(null);
  const roundNow = view && view.game ? view.game.round : null;
  useEffect(() => {
    const before = lastRound.current;
    lastRound.current = roundNow;
    if (before && roundNow && roundNow > before && view.game.rounds) {
      setRoundCard({ round: roundNow, type: view.game.rounds[roundNow - 1], key: Date.now() });
    }
    if (!roundNow) setRoundCard(null);
  }, [roundNow]); // eslint-disable-line react-hooks/exhaustive-deps

  // The verdict gets its dramatic reveal when the last vote comes in (not when reconnecting later).
  const [reveal, setReveal] = useState(null);
  const prevScreen = useRef(view && view.screen);
  useEffect(() => {
    const now = view ? view.screen : null;
    const before = prevScreen.current;
    prevScreen.current = now;
    if (!view || !view.game) { setReveal(null); return; }
    if (before === 'vote' && (now === 'lastchance' || now === 'results') && view.game.verdict) {
      setReveal({ ...view.game.verdict, key: Date.now() });
    }
    if (before === 'lastchance' && now === 'results' && view.game.results && view.game.results.guess) {
      play(view.game.results.guess.correct ? 'ding' : 'scratch');
    }
  }, [view && view.screen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Leaving the room: back to Home.
  const leaveRoom = async () => {
    await act('room:leave');
    setPage('home');
    setView(null);
  };

  let body;
  if (view === undefined) {
    body = <div className="stack center fade" style={{ marginTop: 60 }}><div className="hand" style={{ fontSize: 28, color: ACCENT }}>stretching paws…</div><div className="muted">Connecting to the server.</div></div>;
  } else if (!view) {
    const update = (patch) => { setDraft((d) => ({ ...d, ...patch })); setError(''); };
    const create = async () => {
      if (!draft.name.trim()) { setError('Type your player name first.'); return; }
      localStorage.setItem('purrjury.name', draft.name.trim());
      await act('room:create', { roomName: draft.roomName, name: draft.name, avatar: loadSavedAvatar() });
    };
    const join = async () => {
      if (draft.name.trim()) localStorage.setItem('purrjury.name', draft.name.trim());
      await act('room:join', { code: draft.joinCode, name: draft.name, avatar: loadSavedAvatar() });
    };
    const go = (p) => { setPage(p); setError(''); };
    if (page === 'create') body = <Create draft={draft} update={update} onSubmit={create} onBack={() => go('home')} error={error} busy={busy} />;
    else if (page === 'join') body = <Join draft={draft} update={update} onSubmit={join} onBack={() => go('home')} error={error} busy={busy} />;
    else body = <Home onCreate={() => go('create')} onJoin={() => go('join')} />;
  } else if (!ctx.me) {
    body = null;
  } else {
    const editing = view.screen === 'lobby' && !ctx.me.avatarDone;
    if (inSetup) body = <Setup ctx={ctx} first={!view.room.setupDone} onDone={() => setSetupOpen(false)} />;
    else if (editing) body = <Picker ctx={ctx} onDone={() => {}} />;
    else if (view.screen === 'lobby') body = <Lobby ctx={ctx} onLeave={leaveRoom} />;
    else if (view.screen === 'reveal') body = <Reveal ctx={ctx} />;
    else if (view.screen === 'describe') body = <Describe ctx={ctx} />;
    else if (view.screen === 'draw') body = <Draw ctx={ctx} />;
    else if (view.screen === 'question') body = <Question ctx={ctx} />;
    else if (view.screen === 'discuss') body = <Discuss ctx={ctx} />;
    else if (view.screen === 'vote') body = <Vote ctx={ctx} />;
    else if (view.screen === 'tie') body = <Tie ctx={ctx} />;
    else if (view.screen === 'lastchance') body = <LastChance ctx={ctx} />;
    else if (view.screen === 'results') body = <Results ctx={ctx} onLeave={leaveRoom} />;
    const skippable = !inSetup && !editing && SKIP_SCREENS.includes(view.screen);
    if (view.screen !== 'lobby') body = <>{<Offline ctx={ctx} onLeave={leaveRoom} />}{view.notice && view.screen !== 'results' && <div role="status" className="pill" style={{ display: 'block', textTransform: 'none', textAlign: 'center', color: 'var(--yellow)', marginBottom: 14 }}>{view.notice}</div>}{skippable && <SkipBanner ctx={ctx} />}{body}{skippable && <SkipButton key={view.screen} ctx={ctx} />}</>;
  }

  return (
    <div className="shell">
      <main className="scr" ref={scrRef} data-screen={screen}>
        <div className="page">
          <div className="topbar">
            <div className="logo-wrap">
              <div className="logo" aria-label="PURRJURY">
                <Paw size={20} color={ACCENT} />
                <span>PURR<span style={{ color: ACCENT }}>JURY</span></span>
              </div>
              {/* during a game: the room's name, quietly under the logo (code and invites are in Settings) */}
              {view && view.room && view.game && <div className="logo-room ellipsis">{view.room.name}</div>}
            </div>
            <div className="topbar-right">
              {!(view && view.room) && <span style={{ display: 'inline-flex', gap: 2 }}><Whiskers width={26} /><Whiskers width={26} flip /></span>}
              <SettingsMenu ctx={ctx && ctx.me ? ctx : null} onEditRoom={() => setSetupOpen(true)} onLeave={leaveRoom} />
            </div>
          </div>
          {view !== undefined && !online && (
            <div role="status" className="pill" style={{ display: 'block', textAlign: 'center', marginBottom: 12, color: 'var(--yellow)', textTransform: 'none' }}>
              Reconnecting…
            </div>
          )}
          {body}
          {ctx && ctx.me && CHAT_SCREENS.includes(view.screen) && (ctx.g || (!inSetup && ctx.me.avatarDone)) && <FloatingChat key={view.room.code + (ctx.g ? ':game' : ':lobby')} ctx={ctx} screen={view.screen} yourMove={needsMe || (view.screen === 'reveal' && ctx.g.viewing === ctx.me.id)} />}
        </div>
      </main>
      {ctx && <NudgeAlert nameOf={ctx.nameOf} />}
      {ctx && roundCard && <RoundTransition key={roundCard.key} round={roundCard.round} type={roundCard.type} onDone={() => setRoundCard(null)} />}
      {ctx && reveal && <VoteReveal key={reveal.key} ctx={ctx} verdict={reveal} onDone={() => setReveal(null)} />}
    </div>
  );
}
