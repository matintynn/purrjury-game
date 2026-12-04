import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Chat, { useTyping } from './Chat.jsx';
import { play } from '../sound.js';

const EMPTY_TEXT = {
  reveal: 'No messages yet. Waiting on someone? Give them a nudge.',
  describe: "No messages yet. Don't give your word away!",
  discuss: 'No messages yet. Who sounded off?',
  vote: 'No messages yet. Who are you voting for?',
  tie: "It's a tie! Make your case.",
  lastchance: "Shh! Don't give the word away. React with emojis instead 🤐",
  results: 'No messages yet. GG? Rematch?',
};

/* The game chat, floating over the bottom of the screen. Open by default; closes to a bubble
   that still shows new messages and who is typing. */
export default function FloatingChat({ ctx, screen, yourMove = false }) {
  const [open, setOpen] = useState(true);
  // When it's your move (look at your word, give a clue, vote), fold the chat away so it
  // can't cover the button you need. Tap the bubble to bring it back.
  // It opens again afterwards, unless you closed it yourself.
  const autoClosed = useRef(false);
  useEffect(() => {
    if (yourMove) { if (open) autoClosed.current = true; setOpen(false); }
    else if (autoClosed.current) { autoClosed.current = false; setOpen(true); }
  }, [yourMove]); // eslint-disable-line react-hooks/exhaustive-deps
  const typingText = useTyping(ctx);
  const count = (ctx.g.chat || []).filter((m) => m.kind !== 'nudge' && m.playerId !== ctx.me.id).length;
  const seen = useRef(count);
  if (open || count < seen.current) seen.current = count; // new game resets the chat
  const unread = Math.max(0, count - seen.current);
  const heard = useRef(count);
  useEffect(() => { if (count > heard.current) play('message'); heard.current = count; }, [count]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !e.target.closest?.('input')) setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      {/* room at the bottom of the page so the chat never hides the last buttons */}
      <div className={open ? 'float-chat-spacer open' : 'float-chat-spacer'} aria-hidden="true" />
      {createPortal(
        open ? (
          <div className="float-chat-panel" role="dialog" aria-label="Chat">
            <Chat ctx={ctx} fill typingText={typingText} onClose={() => { autoClosed.current = false; setOpen(false); }} emptyText={EMPTY_TEXT[screen] || EMPTY_TEXT.discuss} />
          </div>
        ) : (
          <button type="button" className="float-chat-btn btn-secondary" onClick={() => { autoClosed.current = false; setOpen(true); }}
            aria-label={'Open chat' + (unread ? ', ' + unread + ' new' : '') + (typingText ? ', ' + typingText : '')}
            style={{ background: 'var(--teal)' }}>
            <span>💬 Chat</span>
            {typingText && (
              <span className="float-chat-typing"><span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>{typingText}</span>
            )}
            {unread > 0 && <span className="float-chat-badge">{unread}</span>}
          </button>
        ),
        document.body,
      )}
    </>
  );
}
