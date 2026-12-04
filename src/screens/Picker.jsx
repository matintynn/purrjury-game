import { useState } from 'react';
import { serializeAvatar } from '../../avatar/Avatar.jsx';
import Avatar, { PRESETS, presetSrc } from '../components/Avatar.jsx';

export const AVATAR_KEY = 'purrjury.avatar';

/* Quick character pick (replaces the builder for now). Tapping claims the character
   on the server straight away, so it greys out for everyone else. */
export default function Picker({ ctx, onDone }) {
  const { accent, me, players, view, act, error, busy } = ctx;
  const [pending, setPending] = useState(null);
  const mine = me.avatar.preset || null;
  const takenBy = {};
  players.forEach((p) => { if (p.id !== me.id && p.avatar.preset) takenBy[p.avatar.preset] = p.name; });

  const pick = async (id) => {
    if (takenBy[id] || id === mine) return;
    setPending(id);
    await act('avatar:set', { avatar: { ...me.avatar, preset: id } });
    setPending(null);
  };

  const save = async () => {
    localStorage.setItem(AVATAR_KEY, serializeAvatar(me.avatar));
    const res = await act('avatar:save', { avatar: me.avatar });
    if (!res.error) onDone();
  };

  const chosen = PRESETS.find((p) => p.id === mine);

  return (
    <div className="stack fade" style={{ gap: 12 }}>
      <div className="eyebrow">{view.room.name}</div>
      <h2 className="h-screen">Pick your character</h2>
      <div className="muted" style={{ fontSize: 14, lineHeight: 1.4 }}>We picked one for you. Keep it, or tap another. Each character can only be picked once.</div>

      <div className="card" style={{ background: 'var(--cream)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, color: 'var(--ink)' }}>
        <Avatar config={me.avatar} size={96} label="Your character" />
        <div style={{ fontWeight: 800, fontSize: 20 }}>{chosen ? chosen.name : 'Tap a character'}</div>
      </div>

      <div className="card picker-grid" role="radiogroup" aria-label="Characters">
        {PRESETS.map((p) => {
          const taken = !!takenBy[p.id];
          const sel = p.id === mine;
          return (
            <button key={p.id} role="radio" aria-checked={sel} disabled={taken || busy}
              aria-label={p.name + (taken ? ', taken by ' + takenBy[p.id] : '')}
              onClick={() => pick(p.id)}
              style={{
                position: 'relative', padding: 4, borderRadius: '50%', aspectRatio: '1', background: 'transparent',
                border: '3px solid ' + (sel ? accent : 'transparent'),
                opacity: taken ? 0.35 : pending === p.id ? 0.7 : 1,
                filter: taken ? 'grayscale(1)' : 'none',
              }}>
              <img src={presetSrc(p.id)} alt="" draggable={false} style={{ width: '100%', height: '100%', display: 'block', borderRadius: '50%' }} />
              {sel && <span aria-hidden="true" style={{ position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: '50%', background: accent, color: 'var(--ink)', fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--cream)' }}>✓</span>}
              {taken && <span style={{ position: 'absolute', left: '50%', bottom: -4, transform: 'translateX(-50%)', maxWidth: '110%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', background: 'var(--chip-idle)', color: 'var(--cream)', fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 999 }}>{takenBy[p.id]}</span>}
            </button>
          );
        })}
      </div>

      {error && <div role="alert" className="error">{error}</div>}
      <button onClick={save} className="btn" style={{ background: accent }} disabled={busy || !mine}>Looks good, save</button>
    </div>
  );
}
