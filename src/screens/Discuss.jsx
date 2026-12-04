import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import Chat from '../components/Chat.jsx';
import { ClueLine } from '../components/Clues.jsx';

/* Everyone's clues, folded away by default so the chat stays in view with a big room. */
export function CluesPanel({ ctx, defaultOpen = false }) {
  const { players, cluesOf, labelOf } = ctx;
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="card stack" style={{ gap: 8, padding: '12px 12px' }}>
      <button type="button" className="clues-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>Everyone's clues <span className="caption">({players.length} players)</span></span>
        <span aria-hidden="true" className="clues-caret" style={{ transform: open ? 'rotate(180deg)' : 'none' }}>▾</span>
      </button>
      {open && players.map((p) => (
        <div key={p.id} className="row" style={{ background: 'var(--chip-idle)', padding: '8px 10px', alignItems: 'flex-start' }}>
          <Avatar config={p.avatar} size={30} label={p.name + "'s avatar"} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 14 }}>{labelOf(p.id)}</div>
            <ClueLine clues={cluesOf(p.id)} style={{ color: 'var(--muted)', marginTop: 2 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Discuss({ ctx }) {
  const { isHost, accent, act, error, busy } = ctx;
  return (
    <div className="fade stack">
      <div className="card stack center" style={{ padding: '20px 16px', gap: 10 }}>
        <div className="eyebrow">both rounds are done</div>
        <h2 style={{ fontSize: 32 }}>Final discussion</h2>
        <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>Talk it out in person or in the chat. Who sounded off? Then the Room Master opens voting.</p>
        {isHost
          ? <button onClick={() => act('vote:open')} disabled={busy} className="btn" style={{ background: accent }}>Open voting</button>
          : <div className="muted" style={{ fontSize: 14 }}>Waiting for the Room Master to open voting…</div>}
        {error && <div role="alert" className="error">{error}</div>}
      </div>
      <Chat ctx={ctx} prominent />
      <CluesPanel ctx={ctx} />
    </div>
  );
}
