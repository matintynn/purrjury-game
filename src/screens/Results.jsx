import Avatar from '../components/Avatar.jsx';
import Leaderboard from '../components/Leaderboard.jsx';
import { ClueLine } from '../components/Clues.jsx';
import NightRecap from '../components/NightRecap.jsx';
import Exhibition from '../components/Exhibition.jsx';

const votesText = (n = 0) => n + (n === 1 ? ' vote' : ' votes');

export default function Results({ ctx, onLeave }) {
  const { g, view, players, isHost, accent, act, error, busy, nameOf, avatarOf, cluesOf } = ctx;
  const r = g.results;
  const majorityWin = r.outcome === 'majority';
  const eliminatedName = nameOf(r.eliminatedId);
  const ucs = r.undercoverIds || [];
  const two = ucs.length > 1;
  const undercoverNames = ucs.map(nameOf).join(' & ');
  const guess = r.guess;

  return (
    <div className="fade stack">
      <div className="card" style={{ position: 'relative', overflow: 'hidden', textAlign: 'center', padding: '24px 14px',
        background: majorityWin ? 'linear-gradient(160deg,#3ecfb2,#ffc94d)' : 'linear-gradient(160deg,#ff6b5b,#9b8cff)' }}>
        <div className="hand" style={{ fontSize: 22, color: 'var(--cream)', opacity: 0.9 }}>the verdict</div>
        <h2 className="bob" style={{ margin: '4px 0 0', fontSize: 34, color: 'var(--ink)' }}>{majorityWin ? 'Majority team wins!' : 'Undercover wins!'}</h2>
        <p style={{ margin: '10px 0 0', fontSize: 14, color: 'var(--ink)', lineHeight: 1.45 }}>
          {majorityWin
            ? eliminatedName + (two ? ' was one of the two Undercovers. Nice catch!' : ' was the Undercover. Nice catch!')
            : eliminatedName + ' was innocent. ' + undercoverNames + (two ? ' hid in plain sight together.' : ' hid in plain sight.')}
        </p>
        {majorityWin && guess && (
          <div className={'guess-result ' + (guess.correct ? 'hit' : 'miss')}>
            {guess.correct
              ? '🎯 …but ' + eliminatedName + ' guessed “' + guess.text + '” and steals +2!'
              : guess.text ? '❌ ' + eliminatedName + ' guessed “' + guess.text + '”. Nope!' : '⏰ ' + eliminatedName + ' ran out of time to guess.'}
          </div>
        )}
      </div>


      {/* next steps right under the verdict, so nobody has to scroll */}
      <div className="card stack" style={{ gap: 10, padding: '14px 12px' }}>
        {view.notice && <div role="status" className="pill" style={{ textTransform: 'none', textAlign: 'center', color: 'var(--yellow)' }}>{view.notice}</div>}
        {isHost ? (
          <button onClick={() => act('game:again')} disabled={busy} className="btn" style={{ background: accent }}>Play again in this room</button>
        ) : (
          <div className="muted" style={{ fontSize: 14, textAlign: 'center' }}>Waiting for the Room Master to choose the next step…</div>
        )}
        <div className="results-actions">
          {isHost && <button onClick={() => act('game:lobby')} disabled={busy} className="btn-secondary" style={{ background: 'var(--violet)' }}>Return to lobby</button>}
          <button onClick={onLeave} className="btn-secondary">Leave room</button>
        </div>
        {error && <div role="alert" className="error">{error}</div>}
      </div>

      <div className="stack" style={{ gap: 14 }}>
        <div className="stack" style={{ gap: 6 }}>
          <div className="hand muted word-label">the majority word</div>
          <div className="paper" style={{ transform: 'rotate(1.5deg)' }}><div className="hand" style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.1 }}>{r.majority}</div></div>
        </div>
        <div className="stack" style={{ gap: 6 }}>
          <div className="hand word-label" style={{ color: 'var(--accent)' }}>the undercover word</div>
          <div className="paper paper-undercover" style={{ transform: 'rotate(-2deg)' }}>
            <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                {ucs.map((id) => <Avatar key={id} config={avatarOf(id)} size={64} label={nameOf(id) + "'s avatar"} />)}
              </div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{ucs.map(ctx.labelOf).join(' & ')} · {two ? 'the Undercovers' : 'the Undercover'}</div>
              <div className="hand" style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.1 }}>{r.undercover}</div>
            </div>
          </div>
        </div>
      </div>
      <div className="muted" style={{ textAlign: 'center', fontSize: 13 }}>
        Category: <b style={{ color: 'var(--cream)' }}>{r.category}</b>
      </div>
      {r.questions && r.questions.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 800, fontSize: 15 }}>❓ The question{r.questions.length > 1 ? 's' : ''}</div>
          {r.questions.map((q) => (
            <div key={q.round} className="stack" style={{ gap: 6 }}>
              {r.questions.length > 1 && <div className="caption">Round {q.round}</div>}
              <div className="question-card small"><span className="question-label">everyone else</span>{q.majority}</div>
              <div className="question-card small undercover"><span className="question-label">{two ? 'the Undercovers' : 'the Undercover'}</span>{q.undercover}</div>
            </div>
          ))}
        </div>
      )}

      <Leaderboard ctx={ctx} awarded={r.awarded} speeds={r.speeds} quickest={r.quickest} />
      <Exhibition ctx={ctx} />
      <NightRecap ctx={ctx} />

      <div className="card stack" style={{ gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 15 }}>Votes</div>
        {players.map((p) => {
          const voters = players.filter((v) => r.votes[v.id] === p.id).map((v) => v.name);
          return (
            <div key={p.id} className="row" style={{ background: 'var(--chip-idle)', padding: '8px 10px', fontSize: 13, alignItems: 'flex-start' }}>
              <Avatar config={p.avatar} size={30} label={p.name + "'s avatar"} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800 }}>{ctx.labelOf(p.id)}{ucs.includes(p.id) ? '  (undercover)' : ''}</div>
                <ClueLine clues={cluesOf(p.id)} style={{ marginTop: 3 }} />
                <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>Voted by: {voters.length ? voters.join(', ') : 'nobody'}</div>
              </div>
              <span style={{ fontWeight: 800, flex: 'none' }}>{votesText(g.counts[p.id])}</span>
            </div>
          );
        })}
      </div>

    </div>
  );
}
