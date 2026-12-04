import { useEffect, useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import RoundTransition from '../components/RoundTransition.jsx';
import { ClueLine } from '../components/Clues.jsx';
import Chat from '../components/Chat.jsx';
import { NudgeButton } from '../components/Nudge.jsx';

export default function Describe({ ctx }) {
  const { g, me, accent, act, error, busy, nameOf, avatarOf, cluesOf, labelOf } = ctx;
  const [peek, setPeek] = useState(false);
  const [clue, setClue] = useState('');
  // Play the "Second Round" transition when round 1 ends while this screen is open
  // (not when someone reconnects in the middle of round 2).
  const [showRound2, setShowRound2] = useState(false);
  const lastRound = useRef(g.round);
  useEffect(() => {
    if (lastRound.current === 1 && g.round === 2) setShowRound2(true);
    lastRound.current = g.round;
  }, [g.round]);
  const submitClue = async (e) => {
    e.preventDefault();
    const res = await act('turn:done', { clue });
    if (!res.error) setClue('');
  };
  const speaker = g.sequence[g.turn];
  const isMyTurn = speaker === me.id;
  const doneCount = Object.keys(g.done).length;
  const perRound = g.sequence.length || 1;

  return (
    <div className="fade stack">
      {showRound2 && <RoundTransition onDone={() => setShowRound2(false)} />}
      <div className="card stack" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div className="eyebrow">Round {g.round} of 2</div>
          <div className="pill">{doneCount} of {perRound} done</div>
        </div>
        <div className="bar"><div style={{ width: Math.round((doneCount / perRound) * 100) + '%' }} /></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar config={avatarOf(speaker)} size={52} label={nameOf(speaker) + "'s avatar"} />
          <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>
            {isMyTurn ? "It's your turn! Type a short clue for your word." : 'Waiting for ' + nameOf(speaker) + ' to describe.'}
          </div>
        </div>
        {!isMyTurn && speaker && <NudgeButton targetId={speaker} name={nameOf(speaker)} />}
      </div>

      <div className="card stack" style={{ gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 12, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Turn order (counterclockwise)</div>
        {g.sequence.map((id, i) => {
          const now = i === g.turn;
          return (
            <div key={id} className="row" style={{ padding: '9px 10px', background: now ? accent : g.done[id] ? 'var(--chip-idle)' : '#221d3a', color: now ? 'var(--ink)' : 'var(--cream)' }}>
              <div className="num">{i + 1}</div>
              <Avatar config={avatarOf(id)} size={30} label={nameOf(id) + "'s avatar"} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="ellipsis" style={{ fontWeight: 800, fontSize: 15 }}>{labelOf(id)}</div>
                <ClueLine clues={cluesOf(id)} style={{ opacity: 0.85, marginTop: 2 }} />
              </div>
              <div style={{ fontWeight: 700, fontSize: 12, flex: 'none' }}>{g.done[id] ? 'Done ✓' : now ? 'Speaking' : 'Waiting'}</div>
            </div>
          );
        })}
      </div>

      {isMyTurn && (
        <form onSubmit={submitClue} className="card stack" style={{ gap: 10 }}>
          <label htmlFor="pj-clue" style={{ color: 'var(--cream)', fontWeight: 800 }}>Your clue</label>
          <input id="pj-clue" value={clue} onChange={(e) => setClue(e.target.value)} maxLength={60} autoComplete="off" autoFocus
            placeholder="One short clue. Don't say your word!" />
          <button type="submit" className="btn" style={{ background: accent }} disabled={busy || !clue.trim()}>Submit clue</button>
        </form>
      )}
      {error && <div role="alert" className="error">{error}</div>}

      <div className="card stack" style={{ gap: 10 }}>
        <button onClick={() => setPeek(!peek)} className="btn-secondary" style={{ alignSelf: 'center' }}>{peek ? 'Hide my word' : 'Peek at my word'}</button>
        {peek && <div className="paper"><div className="hand" style={{ fontSize: 36, fontWeight: 700 }}>{g.myWord}</div></div>}
      </div>

      <Chat ctx={ctx} emptyText="No messages yet. Don't give your word away!" />
    </div>
  );
}
