import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar.jsx';
import { socket, send as sendToServer } from '../socket.js';

const TYPING_SHOW_MS = 3000;  // how long "Bo is typing…" stays after the last keystroke
const TYPING_SEND_MS = 1500;  // send at most one typing ping this often

/* Who is typing right now ("Bo is typing…"). Lives in the floating chat so it keeps
   working while the chat is closed. */
export function useTyping(ctx) {
  const { me, nameOf } = ctx;
  const [typing, setTyping] = useState({}); // playerId -> time last seen typing
  const messages = ctx.chat || [];
  useEffect(() => {
    const onTyping = ({ playerId } = {}) => {
      if (!playerId || playerId === me.id) return;
      setTyping((t) => ({ ...t, [playerId]: Date.now() }));
    };
    socket.on('chat:typing', onTyping);
    const tick = setInterval(() => {
      setTyping((t) => {
        const now = Date.now();
        const kept = Object.fromEntries(Object.entries(t).filter(([, at]) => now - at < TYPING_SHOW_MS));
        return Object.keys(kept).length === Object.keys(t).length ? t : kept;
      });
    }, 500);
    return () => { socket.off('chat:typing', onTyping); clearInterval(tick); };
  }, [me.id]);

  // A message from someone ends their typing state.
  const lastMsg = messages[messages.length - 1];
  useEffect(() => {
    if (!lastMsg) return;
    setTyping((t) => {
      if (!(lastMsg.playerId in t)) return t;
      const { [lastMsg.playerId]: _gone, ...rest } = t;
      return rest;
    });
  }, [lastMsg && lastMsg.id]);

  const typers = Object.keys(typing).map(nameOf);
  return typers.length === 0 ? ''
    : typers.length === 1 ? typers[0] + ' is typing…'
    : typers.length === 2 ? typers[0] + ' and ' + typers[1] + ' are typing…'
    : typers.length + ' people are typing…';
}

/* Discussion chat, so players who aren't in the room can join the debate. */
export default function Chat({ ctx, headerProps, typingText = '', prominent = false, fill = false, onClose, emptyText = 'No messages yet. Who sounded off?' }) {
  const { me, nameOf, avatarOf, labelOf } = ctx;
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const listRef = useRef(null);
  const lastPing = useRef(0);
  const messages = ctx.chat || [];

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const onChange = (e) => {
    setText(e.target.value);
    setErr('');
    const now = Date.now();
    if (e.target.value.trim() && now - lastPing.current > TYPING_SEND_MS) {
      lastPing.current = now;
      socket.emit('chat:typing');
    }
  };

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    const res = (await sendToServer('chat:send', { text })) || {};
    setSending(false);
    if (res.error) setErr(res.error); else { setText(''); setErr(''); lastPing.current = 0; }
  };

  return (
    <div className={'card stack' + (prominent ? ' chat-prominent' : '') + (fill ? ' chat-fill' : '')} style={{ gap: 10, padding: '14px 12px' }}>
      <div {...headerProps} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: prominent ? 21 : 15 }}>💬 Chat</div>
        <div className="caption">{(() => { const n = messages.filter((m) => m.kind !== 'nudge').length; return n ? n + ' message' + (n === 1 ? '' : 's') : 'for everyone, near or far'; })()}</div>
        {onClose && <button type="button" onClick={onClose} className="btn-secondary" style={{ flex: 'none', padding: '6px 14px 8px' }}>Close</button>}
      </div>
      <div ref={listRef} className="stack" aria-live="polite"
        style={{ gap: 8, maxHeight: fill ? 'none' : prominent ? 'min(52vh, 420px)' : 260, minHeight: prominent ? 140 : 0, flex: fill ? 1 : undefined, overflowY: 'auto', padding: '2px 2px 4px' }}>
        {messages.length === 0 && <div className="muted" style={{ fontSize: 13 }}>{emptyText}</div>}
        {messages.map((m) => {
          if (m.kind === 'nudge') {
            return <div key={m.id} className="nudge-line">👋 {labelOf(m.playerId)} nudged {m.targetId === me.id ? 'you' : nameOf(m.targetId)}</div>;
          }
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
      <div className="typing-line" aria-live="polite">
        {typingText && <><span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>{typingText}</>}
      </div>
      <form onSubmit={send} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input aria-label="Chat message" value={text} onChange={onChange}
          maxLength={140} autoComplete="off" placeholder="Say something…" style={{ flex: 1, minWidth: 0 }} />
        <button type="submit" className="btn-secondary" disabled={sending || !text.trim()}
          style={{ background: 'var(--teal)', flex: 'none' }}>Send</button>
      </form>
      {err && <div role="alert" className="error" style={{ fontSize: 13 }}>{err}</div>}
    </div>
  );
}
