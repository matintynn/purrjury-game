import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Chat from './Chat.jsx';

/* A chat bubble in the corner; tap to open the chat over the bottom of the screen. */
export default function FloatingChat({ ctx }) {
  const [open, setOpen] = useState(false);
  const count = (ctx.g.chat || []).filter((m) => m.kind !== 'nudge' && m.playerId !== ctx.me.id).length;
  const seen = useRef(count);
  if (open) seen.current = count;
  const unread = Math.max(0, count - seen.current);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Rendered into <body> so the screen's slide-in animation can't move it.
  return createPortal(
    <>
      {open && (
        <div className="float-chat-panel" role="dialog" aria-label="Chat">
          <Chat ctx={ctx} fill onClose={() => setOpen(false)} emptyText="No messages yet. GG? Rematch?" />
        </div>
      )}
      {!open && (
        <button type="button" className="float-chat-btn btn-secondary" onClick={() => setOpen(true)}
          aria-label={'Open chat' + (unread ? ', ' + unread + ' new' : '')} style={{ background: 'var(--teal)' }}>
          💬 Chat
          {unread > 0 && <span className="float-chat-badge">{unread}</span>}
        </button>
      )}
    </>,
    document.body,
  );
}
