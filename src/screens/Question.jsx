import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import { RoundHeader, DoneStrip, WordPeek, ReactionRow, NextRoundButton } from '../components/RoundBits.jsx';

/* Question round: everyone answers a question about their own word at once (the Undercover's
   question is a sneaky twin). Then every answer is shown together. */
export default function Question({ ctx }) {
  const { g, me, act, busy, error, labelOf, avatarOf } = ctx;
  const [answer, setAnswer] = useState('');
  const done = (g.submittedIds || []).includes(me.id);

  if (g.phase === 'show') {
    const shown = g.clues.map((c, index) => ({ ...c, index })).filter((c) => c.round === g.round && c.kind === 'answer');
    return (
      <div className="fade stack">
        <RoundHeader ctx={ctx} title="The answers are in!" sub="Everyone answered their question. Did someone get a different one? Tag it 🕵️ sus!">
          <div className="question-card small"><span className="question-label">your question</span>{g.myQuestion}</div>
        </RoundHeader>
        <div className="card stack" style={{ gap: 8 }}>
          {shown.map((c) => (
            <div key={c.index} className={'answer-row' + (c.playerId === me.id ? ' mine' : '')}>
              <Avatar config={avatarOf(c.playerId)} size={36} label="" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="answer-name">{labelOf(c.playerId)}</div>
                <div className={'answer-text' + (c.missed ? ' missed' : '')}>{c.missed ? 'no answer ⏰' : '“' + c.text + '”'}</div>
                <ReactionRow ctx={ctx} index={c.index} ownerId={c.playerId} />
              </div>
            </div>
          ))}
        </div>
        <NextRoundButton ctx={ctx} />
      </div>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    const res = await act('answer:submit', { text: answer });
    if (!res.error) setAnswer('');
  };
  return (
    <div className="fade stack">
      <RoundHeader ctx={ctx} title={done ? 'Answer sent! ❓' : 'Answer about your word'}
        sub={done ? 'Waiting for the others to answer…' : "Everyone answers at once. Don't say your word!"}>
        <div className="question-card"><span className="question-label">your question</span>{g.myQuestion}</div>
        {!done && <WordPeek ctx={ctx} />}
      </RoundHeader>
      {!done && (
        <form onSubmit={submit} className="card stack" style={{ gap: 10 }}>
          <label htmlFor="pj-answer" style={{ fontWeight: 800 }}>Your answer</label>
          <input id="pj-answer" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={50} autoComplete="off" autoFocus
            placeholder="Keep it short and sneaky" />
          <button type="submit" className="btn" style={{ background: 'var(--teal)' }} disabled={busy || !answer.trim()}>Send answer</button>
          {error && <div role="alert" className="error">{error}</div>}
        </form>
      )}
      <DoneStrip ctx={ctx} />
    </div>
  );
}
