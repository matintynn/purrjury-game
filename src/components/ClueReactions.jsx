import { useEffect, useRef, useState } from 'react';
import { send } from '../socket.js';
import Drawing from './Drawing.jsx';

// 🕵️ is "sus!" (keep in step with REACTIONS in server/game.js)
export const REACTIONS = ['🕵️', '😂', '🤔', '🔥', '💨'];

/* What a clue looks like inside a bubble: a typed clue, a little drawing or a ❓ answer. */
export function ClueContent({ c, size = 48 }) {
  if (c.kind === 'draw') return <Drawing id={c.drawId} missed={c.missed} size={size} label="Drawing" />;
  if (c.missed) return <span className="clue-missed">no answer</span>;
  return <>{c.kind === 'answer' ? '❓ ' : ''}“{c.text}”</>;
}

/* A player's clues as bubbles. Tap someone else's clue to react: 🕵️ sus, 😂 🤔 🔥 💨 (tap again to take it back). */
export default function ClueReactions({ ctx, playerId, dark = false }) {
  const { g, me } = ctx;
  const clues = ctx.clueEntriesOf(playerId);
  const [open, setOpen] = useState(null); // index of the clue showing its picker
  const ref = useRef(null);
  useEffect(() => {
    if (open === null) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(null); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  if (!clues.length) return null;
  const mine = playerId === me.id;

  const react = async (index, emoji) => {
    setOpen(null);
    await send('clue:react', { index, emoji });
  };

  return (
    <div ref={ref} className={'clue-bubbles' + (dark ? ' dark' : '')}>
      {clues.map((c) => {
        const r = (g.reactions || {})[c.index] || {};
        const counts = REACTIONS.filter((e) => (r[e] || []).length);
        return (
          <div key={c.index} className="clue-bubble-wrap">
            <button type="button" className={'clue-bubble' + (c.kind === 'draw' ? ' is-drawing' : '')} disabled={mine}
              onClick={() => setOpen(open === c.index ? null : c.index)}
              aria-label={(c.kind === 'draw' ? 'Drawing' : c.kind === 'answer' ? 'Answer “' + c.text + '”' : 'Clue “' + c.text + '”') + (mine ? '' : '. Tap to react')} aria-expanded={mine ? undefined : open === c.index}>
              <ClueContent c={c} />
            </button>
            {counts.length > 0 && (
              <span className="clue-counts">
                {counts.map((e) => (
                  <span key={e} className={'clue-count' + (r[e].includes(me.id) ? ' mine' : '')}>{e}{r[e].length > 1 ? r[e].length : ''}</span>
                ))}
              </span>
            )}
            {open === c.index && (
              <span className="clue-picker" role="menu">
                {REACTIONS.map((e) => (
                  <button key={e} type="button" role="menuitem" className={(r[e] || []).includes(me.id) ? 'picked' : ''}
                    onClick={() => react(c.index, e)} aria-label={'React ' + e}>{e}</button>
                ))}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
