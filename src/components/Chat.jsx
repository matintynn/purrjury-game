import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar.jsx';
import { send as sendToServer } from '../socket.js';

/* Discussion chat, so players who aren't in the room can join the debate. */
export default function Chat({ ctx }) {
  const { g, me, nameOf, avatarOf } = ctx;
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const listRef = useRef(null);
  const messages = g.chat || [];

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    const res = (await sendToServer('chat:send', { text })) || {};
    setSending(false);
    if (res.error) setErr(res.error); else { setText(''); setErr(''); }
  };

  return (
    <div className="card stack" style={{ gap: 10, padding: '14px 12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontWeight: 800, fontSize: 15 }}>Chat</div>
        <div className="caption">for anyone not in the room</div>
      </div>
      <div ref={listRef} className="stack" aria-live="polite"
        style={{ gap: 8, maxHeight: 260, overflowY: 'auto', padding: '2px 2px 4px' }}>
        {messages.length === 0 && <div className="muted" style={{ fontSize: 13 }}>No messages yet. Who sounded off?</div>}
        {messages.map((m) => {
          const mine = m.playerId === me.id;
          return (
            <div key={m.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexDirection: mine ? 'row-reverse' : 'row' }}>
              <Avatar config={avatarOf(m.playerId)} size={26} label={nameOf(m.playerId) + "'s avatar"} />
              <div style={{
                background: mine ? 'var(--accent)' : 'var(--chip-idle)', color: mine ? 'var(--ink)' : 'var(--cream)',
                borderRadius: 14, padding: '6px 10px', maxWidth: '78%', overflowWrap: 'anywhere',
              }}>
                {!mine && <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>{nameOf(m.playerId)}</div>}
                <div style={{ fontSize: 14, fontWeight: 600 }}>{m.text}</div>
              </div>
            </div>
          );
        })}
      </div>
      <form onSubmit={send} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input aria-label="Chat message" value={text} onChange={(e) => { setText(e.target.value); setErr(''); }}
          maxLength={140} autoComplete="off" placeholder="Say something…" style={{ flex: 1, minWidth: 0 }} />
        <button type="submit" className="btn-secondary" disabled={sending || !text.trim()}
          style={{ background: 'var(--teal)', flex: 'none' }}>Send</button>
      </form>
      {err && <div role="alert" className="error" style={{ fontSize: 13 }}>{err}</div>}
    </div>
  );
}
