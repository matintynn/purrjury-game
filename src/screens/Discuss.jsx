import Avatar from '../components/Avatar.jsx';
import Chat from '../components/Chat.jsx';
import { ClueLine } from '../components/Clues.jsx';

export default function Discuss({ ctx }) {
  const { players, isHost, accent, act, error, busy, cluesOf } = ctx;
  return (
    <div className="fade stack">
    <div className="card stack center" style={{ padding: '24px 16px' }}>
      <div className="eyebrow">both rounds are done</div>
      <h2 style={{ fontSize: 34 }}>Final discussion</h2>
      <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>Talk it out, in person or on your call. Who sounded off? Then the Room Master opens voting.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {players.map((p) => (
          <span key={p.id} className="pill" style={{ fontSize: 13, textTransform: 'none', letterSpacing: 0, padding: '5px 10px 5px 5px', color: 'var(--cream)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Avatar config={p.avatar} size={26} label={p.name + "'s avatar"} />{p.name}
          </span>
        ))}
      </div>
      <div className="stack" style={{ gap: 6, width: '100%', textAlign: 'left' }}>
        <div style={{ fontWeight: 800, fontSize: 12, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Everyone's clues</div>
        {players.map((p) => (
          <div key={p.id} className="row" style={{ background: 'var(--chip-idle)', padding: '8px 10px', alignItems: 'flex-start' }}>
            <Avatar config={p.avatar} size={30} label={p.name + "'s avatar"} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>{p.name}</div>
              <ClueLine clues={cluesOf(p.id)} style={{ color: 'var(--muted)', marginTop: 2 }} />
            </div>
          </div>
        ))}
      </div>
      {isHost
        ? <button onClick={() => act('vote:open')} disabled={busy} className="btn" style={{ background: accent }}>Open voting</button>
        : <div className="muted" style={{ fontSize: 14 }}>Waiting for the Room Master to open voting…</div>}
      {error && <div role="alert" className="error">{error}</div>}
    </div>
    <Chat ctx={ctx} />
    </div>
  );
}
