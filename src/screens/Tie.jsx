import Avatar from '../components/Avatar.jsx';
import Chat from '../components/Chat.jsx';
import { ClueLine } from '../components/Clues.jsx';

const votesText = (n = 0) => n + (n === 1 ? ' vote' : ' votes');

export default function Tie({ ctx }) {
  const { g, isHost, accent, act, error, busy, nameOf, avatarOf, cluesOf } = ctx;
  return (
    <div className="fade stack">
    <div className="card stack center" style={{ padding: '24px 16px' }}>
      <div className="eyebrow">Tie {g.tieCount || 1}</div>
      <h2 style={{ fontSize: 34 }}>It's a tie!</h2>
      <div className="stack" style={{ gap: 8, width: '100%' }}>
        {(g.candidates || []).map((id) => (
          <div key={id} className="row" style={{ background: 'var(--chip-idle)', justifyContent: 'space-between' }}>
            <Avatar config={avatarOf(id)} size={34} label={nameOf(id) + "'s avatar"} />
            <span style={{ flex: 1, minWidth: 0, fontWeight: 800, fontSize: 16, textAlign: 'left' }}>
              {nameOf(id)}
              <ClueLine clues={cluesOf(id)} style={{ color: 'var(--muted)', marginTop: 2 }} />
            </span>
            <span style={{ color: accent, fontWeight: 800 }}>{votesText(g.counts[id])}</span>
          </div>
        ))}
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Discuss again. Then one more vote, only among the tied players.</p>
      {isHost
        ? <button onClick={() => act('vote:tie')} disabled={busy} className="btn" style={{ background: accent }}>Start tie-breaker vote</button>
        : <div className="muted" style={{ fontSize: 14 }}>Waiting for the Room Master to open the tie-breaker…</div>}
      {error && <div role="alert" className="error">{error}</div>}
    </div>
    <Chat ctx={ctx} />
    </div>
  );
}
