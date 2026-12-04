import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';

const MIN_PLAYERS = 3;

export default function Lobby({ ctx, onEditAvatar, onLeave }) {
  const { view, players, me, isHost, accent, act, error, setError, busy } = ctx;
  const [copied, setCopied] = useState(false);
  const total = players.length;
  const readyCount = players.filter((p) => p.ready).length;
  const canStart = total >= MIN_PLAYERS && readyCount === total;
  const startHint = total < MIN_PLAYERS
    ? 'Need at least ' + MIN_PLAYERS + ' players to start'
    : readyCount < total ? 'Waiting for everyone to tap Ready'
    : 'Everyone is ready. Start the game!';

  // Invite link opens the Join screen with the code filled in.
  const inviteUrl = location.origin + '/?room=' + view.room.code;
  const shareInvite = async () => {
    const text = 'Join my PURRJURY game "' + view.room.name + '" (room ' + view.room.code + ')';
    if (navigator.share) {
      try { await navigator.share({ title: 'PURRJURY', text, url: inviteUrl }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; } // closed the share sheet
    }
    if (!navigator.clipboard) { setError('Sharing is not available here. Read the code out loud!'); return; }
    navigator.clipboard.writeText(inviteUrl)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); })
      .catch(() => setError('Copy was blocked here. Read the code out loud!'));
  };

  return (
    <div className="stack fade">
      <div className="card stack center" style={{ gap: 8 }}>
        <div className="eyebrow">{view.room.name}</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.08em' }}>Room code</div>
        <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '.12em', lineHeight: 1.1 }}>{view.room.code}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button onClick={shareInvite} className="btn-secondary">{copied ? 'Link copied!' : 'Share invite'}</button>
          <button onClick={onEditAvatar} className="btn-secondary">Edit my character</button>
        </div>
      </div>

      {view.notice && <div role="status" className="pill" style={{ textTransform: 'none', textAlign: 'center', color: 'var(--yellow)' }}>{view.notice}</div>}

      <div className="card stack" style={{ gap: 10, padding: '14px 10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '0 4px' }}>
          <div style={{ fontSize: 21, fontWeight: 800 }}>Players</div>
          <div className="pill" style={{ background: accent, color: 'var(--ink)' }}>{readyCount + '/' + total + ' ready'}</div>
        </div>
        <div className="bar" style={{ margin: '0 4px' }}><div style={{ width: (total ? Math.round((readyCount / total) * 100) : 0) + '%' }} /></div>
        {players.map((p) => {
          const mine = p.id === me.id;
          const note = [!p.avatarDone && 'making character…', !p.connected && 'offline, seat saved'].filter(Boolean).join(' · ');
          return (
            <div key={p.id} className="row" style={{ background: 'var(--chip-idle)', padding: 8, gap: 8, border: '2px solid ' + (p.ready ? 'var(--teal)' : 'transparent') }}>
              <Avatar config={p.avatar} size={40} label={p.name + "'s avatar"} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="ellipsis" style={{ fontWeight: 800, fontSize: 16 }}>{p.name}</div>
                {(p.host || mine || note) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 3 }}>
                    {p.host && <span className="tag" style={{ background: accent }}>👑 Host</span>}
                    {mine && <span className="tag" style={{ background: 'var(--violet)' }}>You</span>}
                    {note && <span style={{ fontSize: 11, color: 'var(--faint)' }}>{note}</span>}
                  </div>
                )}
              </div>
              {!mine && !p.connected ? (
                isHost
                  ? <button onClick={() => act('player:remove', { playerId: p.id })} disabled={busy} className="btn-secondary" style={{ flex: 'none' }}>Remove</button>
                  : <span className="status-chip" style={{ background: 'var(--card)', color: 'var(--faint)' }}>Offline</span>
              ) : mine ? (
                <button onClick={() => act('player:ready')} disabled={busy} className="btn-secondary" aria-pressed={p.ready}
                  style={{ background: p.ready ? 'var(--teal)' : accent, flex: 'none' }}>
                  {p.ready ? 'Ready ✓' : 'Ready?'}
                </button>
              ) : p.ready ? (
                <span className="status-chip" style={{ background: 'var(--teal)', color: 'var(--ink)' }}>✓ Ready</span>
              ) : (
                <span className="status-chip" style={{ background: 'var(--card)', color: 'var(--faint)' }}>Waiting</span>
              )}
            </div>
          );
        })}
      </div>

      {error && <div role="alert" className="error">{error}</div>}

      <div className="card stack center" style={{ gap: 12 }}>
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
  );
}
