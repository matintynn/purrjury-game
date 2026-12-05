import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import { SettingsSummary } from '../components/RoomSettings.jsx';
import NightRecap from '../components/NightRecap.jsx';

const MIN_PLAYERS = 3;

export default function Lobby({ ctx, onLeave }) {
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
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;

  // Copy that also works where the Clipboard API is blocked (plain http on a home network, older phones).
  const copyText = async (value) => {
    try { await navigator.clipboard.writeText(value); return true; } catch { /* fall back below */ }
    const ta = document.createElement('textarea');
    ta.value = value; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let done = false;
    try { done = document.execCommand('copy'); } catch { done = false; }
    ta.remove();
    return done;
  };
  const copy = async (what) => {
    const ok = await copyText(what === 'link' ? inviteUrl : view.room.code);
    if (!ok) { setError('Copy was blocked here. Read the code out loud!'); return; }
    setCopied(what);
    setTimeout(() => setCopied((c) => (c === what ? false : c)), 1600);
  };
  const shareInvite = async () => {
    const text = 'Join my PURRJURY game "' + view.room.name + '" (room ' + view.room.code + ')';
    try { await navigator.share({ title: 'PURRJURY', text, url: inviteUrl }); }
    catch (e) { if (!e || e.name !== 'AbortError') copy('link'); }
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
        <div className="room-actions">
          <button onClick={() => copy('link')} className="btn-secondary" style={{ background: 'var(--teal)' }}>{copied === 'link' ? 'Link copied ✓' : 'Copy link'}</button>
          <button onClick={() => copy('code')} className="btn-secondary" style={{ background: 'var(--yellow)' }}>{copied === 'code' ? 'Code copied ✓' : 'Copy code'}</button>
          {canShare && <button onClick={shareInvite} className="btn-secondary">Share…</button>}
        </div>
        <div className="caption" style={{ overflowWrap: 'anywhere', userSelect: 'all' }}>{inviteUrl}</div>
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
        {players.map((p) => {
          const mine = p.id === me.id;
          const note = [!p.avatarDone && 'making character…', !p.connected && 'offline, seat saved'].filter(Boolean).join(' · ');
          return (
            <div key={p.id} className="row" style={{ background: 'var(--chip-idle)', padding: 8, gap: 8, border: '2px solid ' + (p.ready ? 'var(--teal)' : 'transparent') }}>
              <Avatar config={p.avatar} size={40} label={p.name + "'s avatar"} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="ellipsis" style={{ fontWeight: 800, fontSize: 16 }}>{mine ? 'Me' : p.name}</div>
                {(p.host || note) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 3 }}>
                    {p.host && <span className="tag" style={{ background: accent }}>👑 Host</span>}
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

      {/* The Room Master changes settings from the Settings button at the top; players see what's set. */}
      {!isHost && <SettingsSummary ctx={ctx} />}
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
