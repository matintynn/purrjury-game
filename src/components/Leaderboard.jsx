import Avatar from './Avatar.jsx';

const secs = (ms) => (ms / 1000).toFixed(1) + 's';

/* One ranking for the night: by points (ties go to the faster clue-giver), showing clue speed this game. */
export default function Leaderboard({ ctx, awarded = {}, speeds = [], quickest = [] }) {
  const { players, me, view, accent } = ctx;
  const scores = view.scores || {};
  const speedOf = Object.fromEntries(speeds.map((s) => [s.playerId, s.avgMs]));
  const slowestMs = speeds.length > 1 ? speeds[speeds.length - 1].avgMs : null;
  const rows = [...players].sort((a, b) =>
    (scores[b.id] || 0) - (scores[a.id] || 0) || (speedOf[a.id] ?? Infinity) - (speedOf[b.id] ?? Infinity));

  return (
    <div className="card stack" style={{ gap: 8 }}>
      <div style={{ fontWeight: 800, fontSize: 15 }}>Leaderboard</div>
      {rows.map((p, i) => {
        const gain = awarded[p.id] || 0;
        const first = i === 0;
        const mine = p.id === me.id;
        const ms = speedOf[p.id];
        const fast = quickest.includes(p.id);
        const slow = !fast && slowestMs !== null && ms === slowestMs;
        return (
          <div key={p.id} className="row" style={{ background: 'var(--chip-idle)', padding: '7px 10px', border: '2px solid ' + (first ? 'var(--yellow)' : mine ? accent : 'transparent') }}>
            <div className="num" style={{ background: first ? 'var(--yellow)' : 'var(--card)', color: first ? 'var(--ink)' : undefined }}>{i + 1}</div>
            <Avatar config={p.avatar} size={28} label={p.name + "'s avatar"} />
            <div className="ellipsis" style={{ flex: 1, fontWeight: 800, fontSize: 14, color: mine ? accent : undefined }}>
              {p.name}{first ? ' 👑' : ''}
            </div>
            {gain > 0 && <span className="tag" style={{ background: 'var(--teal)' }}>+{gain}</span>}
            <span title="Average time per clue" style={{ fontWeight: 800, fontSize: 14, minWidth: 64, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: fast ? 'var(--yellow)' : 'var(--cream)' }}>
              {ms === undefined ? '–' : (fast ? '⚡ ' : slow ? '🐢 ' : '⏱ ') + secs(ms)}
            </span>
          </div>
        );
      })}
      <div className="caption" style={{ marginTop: 4 }}>
        How to score: catch the Undercover +1 each · Undercover escapes +3 · caught Undercover guesses the word +2 · quickest clues +1. Times are the average per clue.
      </div>
    </div>
  );
}
