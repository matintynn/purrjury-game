import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';

export default function Describe({ ctx }) {
  const { g, me, accent, act, error, busy, nameOf, avatarOf } = ctx;
  const [peek, setPeek] = useState(false);
  const speaker = g.sequence[g.turn];
  const isMyTurn = speaker === me.id;
  const doneCount = Object.keys(g.done).length;
  const perRound = g.sequence.length || 1;

  return (
    <div className="fade stack">
      <div className="card stack" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div className="eyebrow">Round {g.round} of 2</div>
          <div className="pill">{doneCount} of {perRound} done</div>
        </div>
        <div className="bar"><div style={{ width: Math.round((doneCount / perRound) * 100) + '%' }} /></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar config={avatarOf(speaker)} size={52} label={nameOf(speaker) + "'s avatar"} />
          <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>
            {isMyTurn ? "It's your turn! Describe your word out loud." : 'Waiting for ' + nameOf(speaker) + ' to describe.'}
          </div>
        </div>
      </div>

      <div className="card stack" style={{ gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 12, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Turn order (counterclockwise)</div>
        {g.sequence.map((id, i) => {
          const now = i === g.turn;
          return (
            <div key={id} className="row" style={{ padding: '9px 10px', background: now ? accent : g.done[id] ? 'var(--chip-idle)' : '#221d3a', color: now ? 'var(--ink)' : 'var(--cream)' }}>
              <div className="num">{i + 1}</div>
              <Avatar config={avatarOf(id)} size={30} label={nameOf(id) + "'s avatar"} />
              <div className="ellipsis" style={{ flex: 1, fontWeight: 800, fontSize: 15 }}>{nameOf(id)}{id === me.id ? ' (you)' : ''}</div>
              <div style={{ fontWeight: 700, fontSize: 12, flex: 'none' }}>{g.done[id] ? 'Done ✓' : now ? 'Speaking' : 'Waiting'}</div>
            </div>
          );
        })}
      </div>

      {isMyTurn && <button onClick={() => act('turn:done')} disabled={busy} className="btn" style={{ background: accent }}>Done, next player</button>}
      {error && <div role="alert" className="error">{error}</div>}

      <div className="card stack" style={{ gap: 10 }}>
        <button onClick={() => setPeek(!peek)} className="btn-secondary" style={{ alignSelf: 'center' }}>{peek ? 'Hide my word' : 'Peek at my word'}</button>
        {peek && <div className="paper"><div className="hand" style={{ fontSize: 36, fontWeight: 700 }}>{g.myWord}</div></div>}
      </div>
    </div>
  );
}
