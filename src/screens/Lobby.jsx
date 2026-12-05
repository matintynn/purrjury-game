import { useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import NightRecap from '../components/NightRecap.jsx';
import InviteActions from '../components/Invite.jsx';

const MIN_PLAYERS = 3;

export default function Lobby({ ctx, onLeave }) {
  const { view, players, me, isHost, accent, act, error, busy } = ctx;
  const total = players.length;
  const readyCount = players.filter((p) => p.ready).length;
  const canStart = total >= MIN_PLAYERS && readyCount === total;
  const startHint = total < MIN_PLAYERS
    ? 'Need at least ' + MIN_PLAYERS + ' players to start'
    : readyCount < total ? 'Waiting for everyone to tap Ready'
    : 'Everyone is ready. Start the game!';

  // Anyone may remove an offline player when the Room Master is offline too.
  const hostAway = players.some((p) => p.host && !p.connected && p.id !== me.id);
  const canRemove = isHost || hostAway;
  const renderPlayer = (p, i) => {
    const mine = p.id === me.id;
    const note = [!p.avatarDone && 'making character…', !p.connected && 'offline, seat saved'].filter(Boolean).join(' · ');
    return (
      <div key={p.id} className="row player-tile" style={{ border: '2px solid ' + (p.ready ? 'var(--teal)' : 'transparent'), animationDelay: Math.min(i, 8) * 45 + 'ms' }}>
        <Avatar config={p.avatar} size={40} label={p.name + "'s avatar"} />
        <div className="player-tile-info">
          <div className="ellipsis player-tile-name">{mine ? 'Me' : p.name}</div>
          {(p.host || note) && (
            <div className="player-tile-tags">
              {p.host && <span className="tag" style={{ background: accent }}>👑 Host</span>}
              {note && <span style={{ fontSize: 11, color: 'var(--faint)' }}>{note}</span>}
            </div>
          )}
        </div>
        <div className="player-tile-action">
          {!mine && !p.connected ? (
            canRemove
              ? <button onClick={() => act('player:remove', { playerId: p.id })} disabled={busy} className="btn-secondary">Remove</button>
              : <span className="status-chip" style={{ background: 'var(--card)', color: 'var(--faint)' }}>Offline</span>
          ) : mine ? (
            <button onClick={() => act('player:ready')} disabled={busy} className="btn-secondary" aria-pressed={p.ready}
              style={{ background: p.ready ? 'var(--teal)' : accent }}>
              {p.ready ? 'Ready ✓' : 'Ready?'}
            </button>
          ) : p.ready ? (
            <span className="status-chip" style={{ background: 'var(--teal)', color: 'var(--ink)' }}>✓ Ready</span>
          ) : (
            <span className="status-chip" style={{ background: 'var(--card)', color: 'var(--faint)' }}>Waiting</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="stack fade lobby-grid">
      <div className="card stack center room-hero" style={{ gap: 10 }}>
        <div className="room-hero-eyebrow">welcome to</div>
        <h1 className="room-hero-name">{view.room.name}</h1>
        <div className="room-hero-label">Room code</div>
        <div className="room-code-tiles" aria-label={'Room code ' + view.room.code.split('').join(' ')} role="img">
          {view.room.code.split('').map((ch, i) => <span key={i} aria-hidden="true" className="room-code-tile">{ch}</span>)}
        </div>
        <InviteActions ctx={ctx} />
      </div>

      {/* Wide screens: the room card stays on the left, players and Start game sit together on the right. */}
      <div className="stack lobby-side">
      {view.notice && <div role="status" className="pill" style={{ textTransform: 'none', textAlign: 'center', color: 'var(--yellow)' }}>{view.notice}</div>}

      <div className="card stack lobby-players" style={{ gap: 10, padding: '14px 10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '0 4px' }}>
          <div style={{ fontSize: 21, fontWeight: 800 }}>Players</div>
          <div className="pill" style={{ background: accent, color: 'var(--ink)' }}>{readyCount + '/' + total + ' ready'}</div>
        </div>
        <div className="bar" style={{ margin: '0 4px' }}><div style={{ width: (total ? Math.round((readyCount / total) * 100) : 0) + '%' }} /></div>
        <PlayerPages players={players} renderPlayer={renderPlayer} />
      </div>

      {/* Settings live behind the Settings button at the top, for everyone. */}
      {view.room.gamesPlayed > 0 && <NightRecap ctx={ctx} />}

      {error && <div role="alert" className="error lobby-error">{error}</div>}

      <div className="card stack center lobby-start" style={{ gap: 12 }}>
        {isHost ? (
          <>
            <div className="muted" style={{ fontSize: 15 }}>{startHint}</div>
            <button onClick={() => act('game:start')} disabled={!canStart || busy} className="btn bob" style={{ background: accent }}>Start game</button>
          </>
        ) : (
          <div className="muted" style={{ fontSize: 15 }}>Tap Ready when you're set. The Room Master starts the game.</div>
        )}
        <button onClick={onLeave} className="btn-secondary" style={{ alignSelf: 'center' }}>Leave room</button>
      </div>
      </div>
    </div>
  );
}

/* Players in pages of 12: one column on phones, a grid on tablets (2–3 across) and desktop (4 across).
   More than 12 players: swipe sideways between pages, with dots to show where you are. */
const PAGE_SIZE = 12;
function PlayerPages({ players, renderPlayer }) {
  const pages = [];
  for (let i = 0; i < players.length; i += PAGE_SIZE) pages.push(players.slice(i, i + PAGE_SIZE));
  const [page, setPage] = useState(0);
  const scroller = useRef(null);
  // a lone Room Master gets a half-width card, not one stretched across the whole row
  if (pages.length <= 1) return <div className={'player-grid' + (players.length === 1 ? ' solo' : '')}>{players.map(renderPlayer)}</div>;
  const current = Math.min(page, pages.length - 1);
  const goTo = (i) => {
    const el = scroller.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };
  const onScroll = (e) => {
    const el = e.currentTarget;
    const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    if (i !== page) setPage(i);
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div ref={scroller} className="player-pages" onScroll={onScroll} tabIndex={0} aria-label={'Players, page ' + (current + 1) + ' of ' + pages.length}>
        {pages.map((ps, i) => (
          <div key={i} className="player-grid player-page" aria-hidden={i !== current}>{ps.map(renderPlayer)}</div>
        ))}
      </div>
      <div className="page-dots" role="group" aria-label="Player pages">
        {pages.map((_, i) => (
          <button key={i} type="button" className={'page-dot' + (i === current ? ' on' : '')} onClick={() => goTo(i)}
            aria-label={'Page ' + (i + 1)} aria-current={i === current ? 'true' : undefined} />
        ))}
        <span className="caption" style={{ marginLeft: 6 }}>swipe for more</span>
      </div>
    </div>
  );
}
