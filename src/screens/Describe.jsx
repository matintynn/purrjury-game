import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import ClueReactions from '../components/ClueReactions.jsx';
import { NudgeButton } from '../components/Nudge.jsx';
import { clueLimitOn } from '../components/RoomSettings.jsx';

export default function Describe({ ctx }) {
  const { g, me, view, accent, act, error, busy, nameOf, avatarOf, labelOf } = ctx;
  const [peek, setPeek] = useState(false);
  const [clue, setClue] = useState('');
  // The room's clue length: 1 word, up to 2 words, or a short phrase (0)
  const most = clueLimitOn(view.game.rounds) ? view.room.settings.clueWords || 0 : 0;
  const words = clue.trim() ? clue.trim().split(/\s+/).length : 0;
  const tooLong = most > 0 && words > most;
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
      <div className="card stack" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div className="eyebrow">Round {g.round} of {(g.rounds || []).length || 2} · 💬 Describe</div>
          <div className="pill">{doneCount} of {perRound} done</div>
        </div>
        <div className="bar"><div style={{ width: Math.round((doneCount / perRound) * 100) + '%' }} /></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar config={avatarOf(speaker)} size={52} label={nameOf(speaker) + "'s avatar"} />
          <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>
            {isMyTurn ? "It's your turn! " + (most === 1 ? 'One word' : most === 2 ? 'Up to two words' : 'A short clue') + ' for your word.' : 'Waiting for ' + nameOf(speaker) + ' to describe.'}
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
                <ClueReactions ctx={ctx} playerId={id} dark={now} />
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
            aria-describedby="pj-clue-rule" aria-invalid={tooLong || undefined}
            placeholder={(most === 1 ? 'Just one word.' : most === 2 ? 'One or two words.' : 'One short clue.') + " Don't say your word!"} />
          <div id="pj-clue-rule" className={'caption' + (tooLong ? ' clue-rule-bad' : '')}>
            {most === 0 ? 'Any short clue in this room.' : tooLong ? (most === 1 ? 'Just one word in this room!' : 'Two words at most in this room!') : words + ' of ' + most + ' word' + (most === 1 ? '' : 's')}
          </div>
          <button type="submit" className="btn" style={{ background: accent }} disabled={busy || !clue.trim() || tooLong}>Submit clue</button>
        </form>
      )}
      {error && <div role="alert" className="error">{error}</div>}

      <div className="card stack" style={{ gap: 10 }}>
        <button onClick={() => setPeek(!peek)} className="btn-secondary" style={{ alignSelf: 'center' }}>{peek ? 'Hide my word' : 'Peek at my word'}</button>
        {peek && <div className="paper"><div className="hand" style={{ fontSize: 36, fontWeight: 700 }}>{g.myWord}</div></div>}
      </div>

    </div>
  );
}
