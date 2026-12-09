import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Chat, { useTyping } from './Chat.jsx';
import { play } from '../sound.js';

const EMPTY_TEXT = {
  lobby: 'No messages yet. Say hi while everyone joins!',
  reveal: 'No messages yet. Waiting on someone? Give them a nudge.',
  describe: "No messages yet. Don't give your word away!",
  discuss: 'No messages yet. Who sounded off?',
  vote: 'No messages yet. Who are you voting for?',
  tie: "It's a tie! Make your case.",
  lastchance: "Shh! Don't give the word away. React with emojis instead 🤐",
  results: 'No messages yet. GG? Rematch?',
};

/* Chat size the player dragged to, kept on this device. Clamped to the window so it always fits. */
const SIZE_KEY = 'purrjury.chatBox';
const MIN_W = 260, MIN_H = 200, EDGE = 8;
const fitBox = (b) => {
  if (!b) return null;
  const vw = window.innerWidth, vh = window.innerHeight;
  const width = Math.min(Math.max(b.width, MIN_W), vw - EDGE * 2);
  const left = Math.min(Math.max(b.left, EDGE), vw - EDGE - width);
  const height = Math.min(Math.max(b.height, MIN_H), vh - EDGE * 2);
  const bottom = Math.min(Math.max(b.bottom, EDGE), vh - EDGE - height);
  return { left, width, bottom, height };
};
const loadBox = () => { try { return fitBox(JSON.parse(localStorage.getItem(SIZE_KEY))); } catch { return null; } };

/* Drag the header to move the chat anywhere; drag the top, left or right edge (or top corners) to resize. */
function useResizableBox(panelRef) {
  const [box, setBox] = useState(loadBox);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const onResize = () => setBox((b) => fitBox(b));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const start = (edges) => (e) => {
    const el = panelRef.current;
    if (!el || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (edges === 'move' && e.target.closest('button, input, a')) return; // Close still works
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY;
    const bottom = window.innerHeight - r.bottom;
    let latest = null;
    setDragging(true);
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (edges === 'move') {
        latest = fitBox({ left: r.left + dx, width: r.width, bottom: bottom - dy, height: r.height });
        setBox(latest);
        return;
      }
      let left = r.left, right = r.right, top = Math.max(r.top, EDGE);
      if (edges.includes('l')) left = Math.min(r.left + dx, r.right - MIN_W);
      if (edges.includes('r')) right = Math.max(r.right + dx, r.left + MIN_W);
      if (edges.includes('t')) top = Math.max(EDGE, Math.min(r.top + dy, r.bottom - MIN_H));
      latest = fitBox({ left, width: right - left, bottom, height: r.bottom - top });
      setBox(latest);
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setDragging(false);
      if (latest) try { localStorage.setItem(SIZE_KEY, JSON.stringify(latest)); } catch { /* private mode */ }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  // double-click a handle to go back to the normal size
  const reset = () => { setBox(null); try { localStorage.removeItem(SIZE_KEY); } catch { /* ignore */ } };
  return { box, dragging, start, reset };
}

/* The game chat, floating over the bottom of the screen. Open by default; closes to a bubble
   that still shows new messages and who is typing. */
export default function FloatingChat({ ctx, screen, yourMove = false }) {
  const [open, setOpen] = useState(false); // closed until a player taps the chat button
  // When it's your move (look at your word, give a clue, vote), fold the chat away so it
  // can't cover the button you need. Tap the bubble to bring it back.
  // It opens again afterwards, unless you closed it yourself.
  const autoClosed = useRef(false);
  useEffect(() => {
    if (yourMove) { if (open) autoClosed.current = true; setOpen(false); }
    else if (autoClosed.current) { autoClosed.current = false; setOpen(true); }
  }, [yourMove]); // eslint-disable-line react-hooks/exhaustive-deps
  const panelRef = useRef(null);
  const { box, dragging, start, reset } = useResizableBox(panelRef);
  const typingText = useTyping(ctx);
  const count = (ctx.chat || []).filter((m) => m.kind !== 'nudge' && m.playerId !== ctx.me.id).length;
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
      <div className={open ? 'float-chat-spacer open' : 'float-chat-spacer'} aria-hidden="true"
        style={open && box ? { '--chat-h': Math.round(box.height) + 'px' } : undefined} />
      {createPortal(
        open ? (
          <div ref={panelRef} role="dialog" aria-label="Chat"
            className={'float-chat-panel' + (box ? ' sized' : '') + (dragging ? ' resizing' : '')}
            style={box ? { left: box.left, width: box.width, bottom: box.bottom, height: box.height, top: 'auto', right: 'auto' } : undefined}>
            {[['top', 't'], ['left', 'l'], ['right', 'r'], ['tl', 'tl'], ['tr', 'tr']].map(([name, edges]) => (
              <div key={name} className={'chat-grip chat-grip-' + name} aria-hidden="true" title="Drag to resize · double-click to reset"
                onPointerDown={start(edges)} onDoubleClick={reset} />
            ))}
            <Chat ctx={ctx} fill headerProps={{ className: 'chat-drag', onPointerDown: start('move'), onDoubleClick: reset, title: 'Drag to move' }} typingText={typingText} onClose={() => { autoClosed.current = false; setOpen(false); }} emptyText={EMPTY_TEXT[screen] || EMPTY_TEXT.discuss} />
          </div>
        ) : (
          <button type="button" className="float-chat-btn btn-secondary" onClick={() => { autoClosed.current = false; setOpen(true); }}
            aria-label={'Open chat' + (unread ? ', ' + unread + ' new' : '') + (typingText ? ', ' + typingText : '')}
            style={{ background: 'var(--chat)' }}>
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
