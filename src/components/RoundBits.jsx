import { useState } from 'react';
import Avatar from './Avatar.jsx';
import { ROUND_INFO } from './RoundTransition.jsx';
import { send } from '../socket.js';
import { REACTIONS } from './ClueReactions.jsx';
import useCountdown from '../useCountdown.js';

/* Pieces shared by the draw and question rounds. */

/* "Round 2 of 3 · 🎨 Draw", with the round's clock while everyone is working. */
export function RoundHeader({ ctx, title, sub, children }) {
  const { g } = ctx;
  const type = g.rounds[g.round - 1];
  const info = ROUND_INFO[type] || ROUND_INFO.describe;
  const answering = g.phase === 'answer';
  const { secs, frac } = useCountdown(g.msLeft || 0, g.round + ':' + g.phase, g.roundMs);
  return (
    <div className="card stack" style={{ gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div className="eyebrow">Round {g.round} of {g.rounds.length} · {info.icon} {info.name}</div>
        {answering && <div className={'pill round-clock' + (secs <= 10 ? ' hurry' : '')} aria-live="off">⏱ {secs}s</div>}
      </div>
      {answering && <div className="bar round-bar" aria-hidden="true"><div style={{ width: Math.round(frac * 100) + '%' }} /></div>}
      <h2 className="h-round">{title}</h2>
      {sub && <div className="muted" style={{ fontSize: 14, lineHeight: 1.45 }}>{sub}</div>}
      {children}
    </div>
  );
}

/* Who has handed in their drawing / answer (never what it is). */
export function DoneStrip({ ctx }) {
  const { g, players, labelOf } = ctx;
  const done = new Set(g.submittedIds || []);
  return (
    <div className="card stack" style={{ gap: 8, padding: '12px' }}>
      <div className="settings-label">{done.size} of {players.length} done</div>
      <div className="done-strip">
        {players.map((p) => (
          <div key={p.id} className={'done-chip' + (done.has(p.id) ? ' on' : '')} title={p.name}>
            <span className="done-av"><Avatar config={p.avatar} size={36} label={p.name + "'s avatar"} />{done.has(p.id) && <i aria-hidden="true">✓</i>}</span>
            <span className="done-name ellipsis">{labelOf(p.id)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Your word, folded away unless you peek (so nobody reads it over your shoulder). */
export function WordPeek({ ctx }) {
  const [peek, setPeek] = useState(false);
  return (
    <div className="word-peek">
      <button type="button" className="btn-secondary" onClick={() => setPeek((p) => !p)} aria-expanded={peek}>{peek ? 'Hide my word' : 'Peek at my word'}</button>
      {peek && <span className="word-peek-word hand">{ctx.g.myWord}</span>}
    </div>
  );
}

/* A row of reactions under one revealed drawing or answer: tap to react, tap again to take it back.
   🕵️ is "sus!". */
export function ReactionRow({ ctx, index, ownerId }) {
  const { g, me } = ctx;
  const r = (g.reactions || {})[index] || {};
  const mine = ownerId === me.id;
  return (
    <div className="reaction-row" role="group" aria-label="Reactions">
      {REACTIONS.map((e) => {
        const who = r[e] || [];
        const on = who.includes(me.id);
        return (
          <button key={e} type="button" className={'reaction-chip' + (on ? ' on' : '') + (e === '🕵️' ? ' sus' : '')} disabled={mine && !who.length}
            onClick={mine ? undefined : () => send('clue:react', { index, emoji: e })} aria-pressed={mine ? undefined : on}
            aria-label={(e === '🕵️' ? 'Sus' : 'React ' + e) + (who.length ? ', ' + who.length : '')}>
            <span aria-hidden="true">{e}</span>{e === '🕵️' && !who.length && <span className="reaction-label">sus?</span>}{who.length > 0 && <b>{who.length}</b>}
          </button>
        );
      })}
    </div>
  );
}

/* The Room Master moves on once everything is shown (anyone can if the Room Master is offline). */
export function NextRoundButton({ ctx }) {
  const { g, players, isHost, act, busy, accent, error } = ctx;
  const last = g.round >= g.rounds.length;
  const host = players.find((p) => p.host);
  const canGo = isHost || (host && !host.connected);
  const nextType = !last ? ROUND_INFO[g.rounds[g.round]] : null;
  return (
    <div className="card stack center" style={{ gap: 10 }}>
      {canGo
        ? <button type="button" className="btn" style={{ background: accent }} disabled={busy} onClick={() => act('round:next')}>
            {last ? 'On to the discussion' : 'Next round: ' + nextType.icon + ' ' + nextType.name}
          </button>
        : <div className="muted" style={{ fontSize: 14 }}>Take a good look! The Room Master moves on when everyone's ready.</div>}
      {error && <div role="alert" className="error">{error}</div>}
    </div>
  );
}
