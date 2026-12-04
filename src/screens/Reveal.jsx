import Avatar from '../components/Avatar.jsx';
import Chat from '../components/Chat.jsx';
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

/* Each phone sees only its own word. The server lets one phone show its word at a time. */
export default function Reveal({ ctx }) {
  const { g, me, players, accent, act, error, busy, nameOf, avatarOf } = ctx;
  const revealedCount = Object.keys(g.revealed).length;
  const done = !!g.revealed[me.id];
  const shown = !done && g.viewing === me.id && g.myWord;
  const someoneElse = g.viewing && g.viewing !== me.id;

  return (
    <div className="fade stack">
      {someoneElse && (
        <div className="card stack center peek-card" role="status" aria-live="polite">
          <div className="peek-avatar">
            <Avatar config={avatarOf(g.viewing)} size={84} label={nameOf(g.viewing) + "'s avatar"} />
            <PeekEyes />
          </div>
          <div className="peek-title"><b>{nameOf(g.viewing)}</b> is peeking at their word</div>
          <div className="peek-shh">🤫 Shh! Eyes off {nameOf(g.viewing)}'s screen.</div>
          <NudgeButton targetId={g.viewing} name={nameOf(g.viewing)} />
        </div>
      )}

      <div className="card stack center" style={{ padding: '24px 16px', gap: 16 }}>
        <div style={{ fontWeight: 800, color: 'var(--muted)', letterSpacing: '.06em', textTransform: 'uppercase', fontSize: 12 }}>
          Secret words · {revealedCount} of {players.length} seen
        </div>
        {!shown && <Avatar config={me.avatar} size={96} label="Your avatar" />}

        {!done && !shown && (
          <div className="stack center" style={{ gap: 12, width: '100%' }}>
            <div className="eyebrow">your secret word</div>
            <div className="muted" style={{ fontSize: 15 }}>
              {someoneElse ? 'Your turn to look comes next. Wait for ' + nameOf(g.viewing) + ' to finish.' : 'Make sure nobody else can see your screen.'}
            </div>
            <button onClick={() => act('word:show')} disabled={busy || someoneElse} className={'btn' + (someoneElse ? '' : ' bob')} style={{ background: accent }}>Reveal my word</button>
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

      <Chat ctx={ctx} emptyText="No messages yet. Waiting on someone? Give them a nudge." />
    </div>
  );
}
