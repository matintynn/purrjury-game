import Avatar from './Avatar.jsx';

/* Points for the night in this room. */
export default function Leaderboard({ ctx, awarded = {} }) {
  const { players, me, view, accent } = ctx;
  const scores = view.scores || {};
  const rows = [...players].sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
  const top = rows.length ? scores[rows[0].id] || 0 : 0;
  return (
    <div className="card stack" style={{ gap: 8 }}>
      <div>
        <div style={{ fontWeight: 800, fontSize: 15 }}>Leaderboard</div>
        <div className="caption" style={{ marginTop: 2 }}>Catch the Undercover: +1 each · Undercover escapes: +3</div>
      </div>
      {rows.map((p, i) => {
        const pts = scores[p.id] || 0;
        const gain = awarded[p.id] || 0;
        const lead = pts > 0 && pts === top;
        return (
          <div key={p.id} className="row" style={{ background: 'var(--chip-idle)', padding: '7px 10px', border: '2px solid ' + (lead ? 'var(--yellow)' : 'transparent') }}>
            <div className="num" style={{ background: 'var(--card)' }}>{i + 1}</div>
            <Avatar config={p.avatar} size={28} label={p.name + "'s avatar"} />
            <div className="ellipsis" style={{ flex: 1, fontWeight: 800, fontSize: 14 }}>{p.name}{p.id === me.id ? ' (you)' : ''}{lead ? ' 👑' : ''}</div>
            {gain > 0 && <span className="tag" style={{ background: 'var(--teal)' }}>+{gain}</span>}
            <span style={{ fontWeight: 800, fontSize: 15, color: accent, minWidth: 34, textAlign: 'right' }}>{pts} pt{pts === 1 ? '' : 's'}</span>
          </div>
        );
      })}
    </div>
  );
}
