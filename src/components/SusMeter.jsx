import Avatar from './Avatar.jsx';
import { send } from '../socket.js';
import { play } from '../sound.js';

/* Live "who's sus?" board for the discussion: tap the player you suspect; everyone sees the totals
   (never who picked whom). Tap them again to take it back. */
export default function SusMeter({ ctx, interactive = true }) {
  const { g, me, players, labelOf, nameOf } = ctx;
  const counts = g.susCounts || {};
  const most = Math.max(0, ...Object.values(counts));
  const voters = Math.max(1, players.length - 1);
  const pick = async (id) => { play('tick'); await send('sus:set', { targetId: id }); };
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="card stack" style={{ gap: 10, padding: '14px 12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 18 }}>🕵️ Sus meter</div>
        <div className="caption">{total} of {players.length} picked</div>
      </div>
      {interactive && <div className="caption" style={{ marginTop: -6 }}>Tap who you suspect. Everyone sees the totals, not who picked whom.</div>}
      <div className="sus-grid">
        {players.map((p) => {
          const n = counts[p.id] || 0;
          const isMe = p.id === me.id;
          const mine = g.mySus === p.id;
          const hot = n > 0 && n === most;
          return (
            <button key={p.id} type="button" className={'sus-tile' + (mine ? ' mine' : '') + (hot ? ' hot' : '')}
              disabled={!interactive || isMe} onClick={() => pick(p.id)} aria-pressed={interactive && !isMe ? mine : undefined}
              aria-label={nameOf(p.id) + ': ' + n + ' suspect' + (n === 1 ? '' : 's') + (mine ? ' (your pick)' : '')}>
              <span className="sus-av">
                <Avatar config={p.avatar} size={44} label="" />
                {mine && <span className="sus-badge" aria-hidden="true">🕵️</span>}
              </span>
              <span className="sus-name">{labelOf(p.id)}</span>
              <span className="sus-bar" aria-hidden="true"><i style={{ width: Math.round((n / voters) * 100) + '%' }} /></span>
              <span className="sus-count">{n ? n + ' sus' : '—'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
