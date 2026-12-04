import Avatar from './Avatar.jsx';

const secs = (ms) => (ms / 1000).toFixed(1) + 's';

/* Points for the night in this room, plus how fast everyone gave their clues this game. */
export default function Leaderboard({ ctx, awarded = {}, speeds = [], quickest = [] }) {
  const { players, me, view, accent } = ctx;
  const scores = view.scores || {};
  const rows = [...players].sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
  const top = rows.length ? scores[rows[0].id] || 0 : 0;
  const speedOf = Object.fromEntries(speeds.map((s) => [s.playerId, s.avgMs]));
  const slowestMs = speeds.length > 1 ? speeds[speeds.length - 1].avgMs : null;
  const isSlowest = (id) => slowestMs !== null && speedOf[id] === slowestMs && !quickest.includes(id);
  const label = (p) => (p.id === me.id ? 'Me' : p.name);

  return (
    <div className="card stack" style={{ gap: 8 }}>
      <div>
        <div style={{ fontWeight: 800, fontSize: 15 }}>Leaderboard</div>
        <div className="caption" style={{ marginTop: 2 }}>Catch the Undercover: +1 each · Undercover escapes: +3 · Quickest clues: +1</div>
      </div>
      {rows.map((p, i) => {
        const pts = scores[p.id] || 0;
        const gain = awarded[p.id] || 0;
        const lead = pts > 0 && pts === top;
        const ms = speedOf[p.id];
        return (
          <div key={p.id} className="row" style={{ background: 'var(--chip-idle)', padding: '7px 10px', border: '2px solid ' + (lead ? 'var(--yellow)' : 'transparent') }}>
            <div className="num" style={{ background: 'var(--card)' }}>{i + 1}</div>
            <Avatar config={p.avatar} size={28} label={p.name + "'s avatar"} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ellipsis" style={{ fontWeight: 800, fontSize: 14 }}>{label(p)}{lead ? ' 👑' : ''}</div>
              {ms !== undefined && (
                <div style={{ fontSize: 11, fontWeight: 700, color: quickest.includes(p.id) ? 'var(--yellow)' : 'var(--faint)' }}>
                  {quickest.includes(p.id) ? '⚡ ' : isSlowest(p.id) ? '🐢 ' : '⏱ '}{secs(ms)} per clue
                </div>
              )}
            </div>
            {gain > 0 && <span className="tag" style={{ background: 'var(--teal)' }}>+{gain}</span>}
            <span style={{ fontWeight: 800, fontSize: 15, color: accent, minWidth: 34, textAlign: 'right' }}>{pts} pt{pts === 1 ? '' : 's'}</span>
          </div>
        );
      })}
      {speeds.length > 0 && (
        <div className="stack" style={{ gap: 4, marginTop: 4 }}>
          <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Clue speed this game</div>
          {speeds.map((s, i) => {
            const p = players.find((x) => x.id === s.playerId);
            if (!p) return null;
            return (
              <div key={s.playerId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <span style={{ width: 22, textAlign: 'center' }}>{quickest.includes(s.playerId) ? '⚡' : isSlowest(s.playerId) ? '🐢' : i + 1}</span>
                <span className="ellipsis" style={{ flex: 1, fontWeight: 700 }}>{label(p)}</span>
                <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{secs(s.avgMs)}</span>
              </div>
            );
          })}
          <div className="caption">Average time from your turn starting to submitting your clue.</div>
        </div>
      )}
    </div>
  );
}
