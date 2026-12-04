import { useEffect } from 'react';
import Avatar from '../components/Avatar.jsx';
import { play } from '../sound.js';
import { NudgeButton } from '../components/Nudge.jsx';

/* Two cartoon eyes that look around and blink. */
function PeekEyes() {
  return (
    <div className="peek-eyes" aria-hidden="true">
      <span className="peek-eye"><i /></span>
      <span className="peek-eye"><i /></span>
    </div>
  );
}

/* Each phone sees only its own word. Players look one at a time, in join order (host first). */
export default function Reveal({ ctx }) {
  const { g, me, players, accent, act, error, busy, nameOf, avatarOf, labelOf } = ctx;
  const revealedCount = Object.keys(g.revealed).length;
  const done = !!g.revealed[me.id];
  const shown = !done && g.viewing === me.id && g.myWord;
  const turn = g.revealTurn;
  const myTurn = turn === me.id && !g.viewing;
  const othersTurn = turn && turn !== me.id;
  const lookingNow = othersTurn && g.viewing === turn;
  // my place in line: players before me who still haven't looked
  const line = players.filter((p) => !g.revealed[p.id]);
  const ahead = Math.max(0, line.findIndex((p) => p.id === me.id));
  useEffect(() => { if (shown) play('whoosh'); }, [!!shown]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="fade stack">
      <div className="card stack" style={{ gap: 10, padding: '14px 12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <div style={{ fontWeight: 800, fontSize: 15 }}>Reveal order</div>
          <div className="caption">{revealedCount} of {players.length} seen</div>
        </div>
        <div className="reveal-order" role="list">
          {players.map((p, i) => {
            const isDone = !!g.revealed[p.id];
            const now = p.id === turn;
            return (
              <div key={p.id} role="listitem" className={'reveal-step' + (now ? ' now' : '') + (isDone ? ' done' : '')}
                aria-label={(i + 1) + '. ' + p.name + (isDone ? ', done' : now ? ', looking now' : ', waiting')}>
                <div className="reveal-step-av">
                  <Avatar config={p.avatar} size={40} label="" />
                  <span className="reveal-step-badge">{isDone ? '✓' : i + 1}</span>
                </div>
                <div className="reveal-step-name" style={p.id === me.id ? { color: accent } : null}>{labelOf(p.id)}</div>
              </div>
            );
          })}
        </div>
      </div>

      {othersTurn && (
        <div className="card stack center peek-card" role="status" aria-live="polite">
          <div className="peek-avatar">
            <Avatar config={avatarOf(turn)} size={84} label={nameOf(turn) + "'s avatar"} />
            {lookingNow && <PeekEyes />}
          </div>
          {lookingNow ? (
            <>
              <div className="peek-title"><b>{nameOf(turn)}</b> is peeking at their word</div>
              <div className="peek-shh">🤫 Shh! Eyes off {nameOf(turn)}'s screen.</div>
            </>
          ) : (
            <>
              <div className="peek-title"><b>{nameOf(turn)}</b>'s turn to look</div>
              <div className="peek-shh">Waiting for them to tap Reveal…</div>
            </>
          )}
          <NudgeButton targetId={turn} name={nameOf(turn)} />
        </div>
      )}

      <div className="card stack center" style={{ padding: '24px 16px', gap: 16 }}>
        {!shown && <Avatar config={me.avatar} size={96} label="Your avatar" />}

        {!done && !shown && (
          <div className="stack center" style={{ gap: 12, width: '100%' }}>
            {myTurn ? (
              <>
                <div className="eyebrow">it's your turn!</div>
                <div className="muted" style={{ fontSize: 15 }}>Make sure nobody else can see your screen, then look at your secret word.</div>
                <button onClick={() => act('word:show')} disabled={busy} className="btn bob" style={{ background: accent }}>Reveal my word</button>
              </>
            ) : (
              <>
                <div className="eyebrow">your secret word</div>
                <div className="wait-turn">
                  ⏳ Wait for your turn. {ahead === 1 ? '1 player goes' : ahead + ' players go'} before you.
                </div>
                <button disabled className="btn" style={{ background: accent }}>Wait for your turn</button>
              </>
            )}
          </div>
        )}

        {shown && (
          <div className="stack center" style={{ gap: 18, width: '100%' }}>
            <div className="peek-me-banner"><PeekEyes /> Only you can see this. Cover your screen!</div>
            <div className="paper">
              <div className="hand" style={{ fontSize: 18, color: 'var(--paper-note)' }}>psst, this is yours:</div>
              <div className="hand" style={{ fontSize: 46, fontWeight: 700, lineHeight: 1.1, marginTop: 6, wordBreak: 'break-word' }}>{g.myWord}</div>
            </div>
            <div className="caption" style={{ textAlign: 'center' }}>Everyone is waiting on you. Memorise it, then:</div>
            <button onClick={() => act('word:hide')} disabled={busy} className="btn btn-attention" style={{ background: 'var(--yellow)' }}>Hide word &amp; done</button>
          </div>
        )}

        {done && (
          <div className="stack center" style={{ gap: 10 }}>
            <div className="hand" style={{ fontSize: 30, color: 'var(--teal)' }}>got it!</div>
            <div className="muted" style={{ fontSize: 15 }}>Your word is hidden. Waiting for everyone else to look at theirs.</div>
          </div>
        )}
        {error && <div role="alert" className="error">{error}</div>}
      </div>

    </div>
  );
}
