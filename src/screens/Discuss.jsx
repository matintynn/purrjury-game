import Avatar from '../components/Avatar.jsx';

export default function Discuss({ ctx }) {
  const { players, isHost, accent, act, error, busy } = ctx;
  return (
    <div className="fade card stack center" style={{ padding: '24px 16px' }}>
      <div className="eyebrow">both rounds are done</div>
      <h2 style={{ fontSize: 34 }}>Final discussion</h2>
      <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>Talk it out in person. Who sounded off? Then the Room Master opens voting.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {players.map((p) => (
          <span key={p.id} className="pill" style={{ fontSize: 13, textTransform: 'none', letterSpacing: 0, padding: '5px 10px 5px 5px', color: 'var(--cream)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Avatar config={p.avatar} size={26} label={p.name + "'s avatar"} />{p.name}
          </span>
        ))}
      </div>
      {isHost
        ? <button onClick={() => act('vote:open')} disabled={busy} className="btn" style={{ background: accent }}>Open voting</button>
        : <div className="muted" style={{ fontSize: 14 }}>Waiting for the Room Master to open voting…</div>}
      {error && <div role="alert" className="error">{error}</div>}
    </div>
  );
}
