/* Shown during a game when someone's phone has dropped off. Their seat is kept;
   the Room Master can remove them if they aren't coming back. If the Room Master is the one
   who is gone, anyone still here can remove them. Everyone can always leave the game. */
export default function Offline({ ctx, onLeave }) {
  const { players, me, isHost, act, busy } = ctx;
  const away = players.filter((p) => !p.connected && p.id !== me.id);
  if (!away.length) return null;
  const host = players.find((p) => p.host);
  const hostAway = !!(host && !host.connected && host.id !== me.id);
  const canRemove = isHost || hostAway;
  return (
    <div role="status" className="card stack" style={{ gap: 8, padding: '12px 14px', marginBottom: 14, border: '2px solid var(--yellow)' }}>
      <div style={{ fontWeight: 800, fontSize: 14 }}>
        {away.map((p) => p.name).join(', ')} {away.length === 1 ? 'is' : 'are'} offline
      </div>
      <div className="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>
        {isHost
          ? "Their seat is saved, so they can rejoin by opening the game again. If they aren't coming back, remove them and the game goes on."
          : hostAway
            ? 'The Room Master is offline too. Their seats are saved; if they aren\'t coming back, anyone here can remove them, or leave the game.'
            : 'Their seat is saved. The game continues when they reconnect, or the Room Master can remove them.'}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {canRemove && away.map((p) => (
          <button key={p.id} onClick={() => act('player:remove', { playerId: p.id })} disabled={busy} className="btn-secondary">
            Remove {p.name}
          </button>
        ))}
        {onLeave && <button onClick={onLeave} disabled={busy} className="btn-secondary" style={{ background: 'var(--chip-idle)' }}>Leave game</button>}
      </div>
    </div>
  );
}
