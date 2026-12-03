/* Shown during a game when someone's phone has dropped off. Their seat is kept;
   the Room Master can remove them if they aren't coming back. */
export default function Offline({ ctx }) {
  const { players, me, isHost, act, busy } = ctx;
  const away = players.filter((p) => !p.connected && p.id !== me.id);
  if (!away.length) return null;
  return (
    <div role="status" className="card stack" style={{ gap: 8, padding: '12px 14px', marginBottom: 14, border: '2px solid var(--yellow)' }}>
      <div style={{ fontWeight: 800, fontSize: 14 }}>
        {away.map((p) => p.name).join(', ')} {away.length === 1 ? 'is' : 'are'} offline
      </div>
      <div className="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>
        {isHost
          ? "Their seat is saved, so they can rejoin by opening the game again. If they aren't coming back, remove them and the game goes on."
          : 'Their seat is saved. The game continues when they reconnect, or the Room Master can remove them.'}
      </div>
      {isHost && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {away.map((p) => (
            <button key={p.id} onClick={() => act('player:remove', { playerId: p.id })} disabled={busy} className="btn-secondary">
              Remove {p.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
