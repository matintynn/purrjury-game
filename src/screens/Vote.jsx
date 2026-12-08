import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import { ClueLine } from '../components/Clues.jsx';

/* 🕵️ sus! tags on a player's clues, drawings and answers, added up. */
export const susOf = (g, id) => g.clues.reduce((n, c, i) => n + (c.playerId === id ? ((g.reactions[i] || {})['🕵️'] || []).length : 0), 0);

/* Secret ballot: the pick stays on this phone until it is locked in. */
export default function Vote({ ctx }) {
  const { g, me, players, accent, act, error, busy, nameOf, avatarOf, cluesOf, labelOf } = ctx;
  const [ballot, setBallot] = useState(null);
  const total = players.length;
  const votesIn = g.votedIds.length;
  const hasVoted = g.votedIds.includes(me.id);
  const pool = (g.candidates || players.map((p) => p.id)).filter((id) => id !== me.id);
  const left = total - votesIn;

  return (
    <div className="fade stack">
    <div className="card stack" style={{ padding: '18px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div className="eyebrow">{g.candidates ? 'Tie-breaker vote' : 'Secret vote'}</div>
        <div className="pill">{votesIn} of {total} voted</div>
      </div>
      <div className="muted" style={{ fontSize: 13 }}>
        {g.candidates
          ? "Only the tied players are on the ballot. You can't vote for yourself."
          : 'Pick one player you think is undercover. Nobody sees votes until all are in.'}
      </div>

      {!hasVoted && (
        <div className="vote-todo" role="status">
          <span className="vote-todo-dot" aria-hidden="true" />
          <span><b>You haven't voted yet.</b> Pick a player below, then lock it in.</span>
        </div>
      )}

      {/* who has voted so far (never for whom) */}
      <div className="voted-strip" aria-label={votesIn + ' of ' + total + ' voted'}>
        {players.map((p) => {
          const did = g.votedIds.includes(p.id);
          return (
            <div key={p.id} className={'voted-chip' + (did ? ' on' : '') + (p.id === me.id ? ' me' : '')}>
              <span className="done-av"><Avatar config={p.avatar} size={30} label={p.name + "'s avatar"} />{did && <i aria-hidden="true">✓</i>}</span>
              <span className="voted-name ellipsis">{labelOf(p.id)}</span>
              <span className="voted-state">{did ? 'voted' : p.id === me.id ? 'your vote!' : 'thinking…'}</span>
            </div>
          );
        })}
      </div>

      {!hasVoted ? (
        <div className="stack" style={{ gap: 8 }}>
          <div style={{ fontSize: 17, fontWeight: 800 }}>Who is undercover?</div>
          {pool.map((id) => (
            <button key={id} onClick={() => setBallot(id)} className="row" aria-pressed={ballot === id}
              style={{ textAlign: 'left', color: 'var(--ink)', background: ballot === id ? accent : '#fffaf0', fontSize: 16, fontWeight: 800, boxShadow: '0 3px 0 var(--card-shadow)' }}>
              <Avatar config={avatarOf(id)} size={34} label={nameOf(id) + "'s avatar"} />
              <span style={{ flex: 1, minWidth: 0 }}>
                {nameOf(id)}
                {susOf(g, id) > 0 && <span className="sus-tally" title="sus! tags on their clues">🕵️ {susOf(g, id)}</span>}
                <ClueLine clues={cluesOf(id)} style={{ opacity: 0.75, marginTop: 2 }} />
              </span>
              <span style={{ fontSize: 15 }}>{ballot === id ? '✓' : ''}</span>
            </button>
          ))}
          <button onClick={() => act('vote:lock', { targetId: ballot })} disabled={!ballot || busy} className="btn" style={{ background: 'var(--teal)', marginTop: 4 }}>Lock in my vote</button>
        </div>
      ) : (
        <div className="stack center" style={{ gap: 8, padding: '12px 0' }}>
          <div className="hand" style={{ fontSize: 28, color: 'var(--teal)' }}>vote locked</div>
          <div className="muted" style={{ fontSize: 15 }}>Waiting for {left} more vote{left === 1 ? '' : 's'}…</div>
        </div>
      )}
      {error && <div role="alert" className="error">{error}</div>}
    </div>
    </div>
  );
}
