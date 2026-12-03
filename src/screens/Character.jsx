import { useState } from 'react';
import Avatar, { serializeAvatar } from '../../avatar/Avatar.jsx';
import { COLORS } from '../../avatar/avatarParts.js';
import { send } from '../socket.js';

export const AVATAR_KEY = 'purrjury.avatar';

/* Same tabs and options as reference/Character.dc.html. */
export const GROUPS = [
  { key: 'face', title: 'Face shape', ids: ['circle', 'oval', 'square', 'rectangle', 'triangle'] },
  { key: 'skin', title: 'Skin tone', ids: ['peach', 'tan', 'brown', 'deep'], swatch: COLORS.skin },
  { key: 'eyes', title: 'Eyes', ids: ['big', 'dots', 'sleepy', 'happy', 'wink'] },
  { key: 'brows', title: 'Eyebrows', ids: ['soft', 'angry'] },
  { key: 'nose', title: 'Nose', ids: ['button', 'pig', 'point', 'hook', 'none'] },
  { key: 'mouth', title: 'Lips', ids: ['smile', 'grin', 'pout', 'tongue', 'wavy', 'cat'] },
  { key: 'hair', title: 'Hair style', ids: ['bald', 'curly', 'bob', 'buns'] },
  { key: 'hairColor', title: 'Hair color', ids: ['brown', 'black', 'ginger', 'red'], swatch: COLORS.hair },
  { key: 'accessory', title: 'Hat / animal', ids: ['none', 'chick', 'koala', 'panda', 'bunny', 'lion', 'cat', 'tiger', 'giraffe', 'pig', 'bear', 'elephant', 'penguin'] },
];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Character({ ctx, onDone }) {
  const { accent, me, view, act, error, busy } = ctx;
  const [config, setConfig] = useState(() => ({ ...me.avatar }));
  const [tab, setTab] = useState('face');

  // Hair color only applies once a hairstyle other than bald is chosen.
  const visible = GROUPS.filter((g) => g.key !== 'hairColor' || config.hair !== 'bald');
  const current = visible.find((g) => g.key === tab) ?? visible[0];

  const setPart = (key, value) => {
    const next = { ...config, [key]: value };
    setConfig(next);
    send('avatar:set', { avatar: next }); // others see the character take shape live
  };

  const save = async () => {
    localStorage.setItem(AVATAR_KEY, serializeAvatar(config));
    const res = await act('avatar:save', { avatar: config });
    if (!res.error) onDone();
  };

  return (
    <div className="stack fade" style={{ gap: 12 }}>
      <div className="eyebrow">{view.room.name}</div>
      <h2 className="h-screen">Make your character</h2>
      <div className="muted" style={{ fontSize: 14, lineHeight: 1.4 }}>Other players see this next to your name.</div>

      <div className="card" style={{ background: 'var(--cream)', display: 'flex', justifyContent: 'center' }}>
        <Avatar config={config} size={150} label="Your character preview" />
      </div>

      <div className="pills" role="tablist" aria-label="Character parts">
        {visible.map((g) => {
          const on = g.key === current.key;
          return (
            <button key={g.key} role="tab" aria-selected={on} onClick={() => setTab(g.key)} className="chip"
              style={{ background: on ? accent : 'var(--chip-idle)', color: on ? 'var(--ink)' : 'var(--cream)', borderColor: on ? 'var(--cream)' : 'transparent' }}>
              {g.title}
            </button>
          );
        })}
      </div>

      <div className="card stack" style={{ gap: 10 }} role="tabpanel">
        <div style={{ fontWeight: 800, fontSize: 14 }}>{current.title}</div>
        <div className="pills">
          {current.ids.map((id) => {
            const sel = config[current.key] === id;
            const swatch = current.swatch ? current.swatch[id] : null;
            return (
              <button key={id} onClick={() => setPart(current.key, id)} className="chip" aria-pressed={sel}
                style={{
                  background: swatch || (sel ? accent : 'var(--chip-idle)'),
                  color: swatch ? 'var(--cream)' : (sel ? 'var(--ink)' : 'var(--cream)'),
                  borderColor: sel ? 'var(--cream)' : 'transparent',
                }}>
                {cap(id)}
              </button>
            );
          })}
        </div>
      </div>

      {error && <div role="alert" className="error">{error}</div>}
      <button onClick={save} className="btn" style={{ background: accent }} disabled={busy}>Looks good, save</button>
    </div>
  );
}
