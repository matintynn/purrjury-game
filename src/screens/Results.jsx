import Avatar from '../components/Avatar.jsx';
import Leaderboard from '../components/Leaderboard.jsx';
import FloatingChat from '../components/FloatingChat.jsx';
import { ClueLine } from '../components/Clues.jsx';

const votesText = (n = 0) => n + (n === 1 ? ' vote' : ' votes');

export default function Results({ ctx, onLeave }) {
  const { g, view, players, isHost, accent, act, error, busy, nameOf, avatarOf, cluesOf } = ctx;
  const r = g.results;
  const majorityWin = r.outcome === 'majority';
  const eliminatedName = nameOf(r.eliminatedId);
  const undercoverName = nameOf(r.undercoverId);

  return (
    <div className="fade stack">
      <div className="card" style={{ position: 'relative', overflow: 'hidden', textAlign: 'center', padding: '24px 14px',
        background: majorityWin ? 'linear-gradient(160deg,#3ecfb2,#ffc94d)' : 'linear-gradient(160deg,#ff6b5b,#9b8cff)' }}>
        <div className="hand" style={{ fontSize: 22, color: 'var(--cream)', opacity: 0.9 }}>the verdict</div>
        <h2 className="bob" style={{ margin: '4px 0 0', fontSize: 34, color: 'var(--ink)' }}>{majorityWin ? 'Majority team wins!' : 'Undercover wins!'}</h2>
        <p style={{ margin: '10px 0 0', fontSize: 14, color: 'var(--ink)', lineHeight: 1.45 }}>
          {majorityWin
            ? eliminatedName + ' was the undercover. Nice catch!'
            : eliminatedName + ' was innocent. ' + undercoverName + ' hid in plain sight.'}
        </p>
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
              <Avatar config={avatarOf(r.undercoverId)} size={64} label={undercoverName + "'s avatar"} />
              <div style={{ fontWeight: 800, fontSize: 15 }}>{ctx.labelOf(r.undercoverId)} · the Undercover</div>
              <div className="hand" style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.1 }}>{r.undercover}</div>
            </div>
          </div>
        </div>
      </div>
      <div className="muted" style={{ textAlign: 'center', fontSize: 13 }}>
        Category: <b style={{ color: 'var(--cream)' }}>{r.category}</b>
      </div>

      <Leaderboard ctx={ctx} awarded={r.awarded} speeds={r.speeds} quickest={r.quickest} />

      <div className="card stack" style={{ gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 15 }}>Votes</div>
        {players.map((p) => {
          const voters = players.filter((v) => r.votes[v.id] === p.id).map((v) => v.name);
          return (
            <div key={p.id} className="row" style={{ background: 'var(--chip-idle)', padding: '8px 10px', fontSize: 13, alignItems: 'flex-start' }}>
              <Avatar config={p.avatar} size={30} label={p.name + "'s avatar"} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800 }}>{ctx.labelOf(p.id)}{p.id === r.undercoverId ? '  (undercover)' : ''}</div>
                <ClueLine clues={cluesOf(p.id)} style={{ marginTop: 3 }} />
                <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>Voted by: {voters.length ? voters.join(', ') : 'nobody'}</div>
              </div>
              <span style={{ fontWeight: 800, flex: 'none' }}>{votesText(g.counts[p.id])}</span>
            </div>
          );
        })}
      </div>

      {view.notice && <div role="status" className="pill" style={{ textTransform: 'none', textAlign: 'center', color: 'var(--yellow)' }}>{view.notice}</div>}
      {error && <div role="alert" className="error">{error}</div>}

      {isHost ? (
        <div className="stack" style={{ gap: 8 }}>
          <button onClick={() => act('game:again')} disabled={busy} className="btn" style={{ background: accent }}>Play again in this room</button>
          <button onClick={() => act('game:lobby')} disabled={busy} className="btn-secondary" style={{ background: 'var(--cream)', alignSelf: 'center' }}>Return to lobby</button>
        </div>
      ) : (
        <div className="muted" style={{ fontSize: 14, textAlign: 'center' }}>Waiting for the Room Master to choose the next step…</div>
      )}
      <button onClick={onLeave} className="btn-secondary" style={{ alignSelf: 'center' }}>Leave room</button>
      <div style={{ height: 64 }} aria-hidden="true" />
      <FloatingChat ctx={ctx} />
    </div>
  );
}
