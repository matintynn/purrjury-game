import Avatar from '../components/Avatar.jsx';

/* Each phone sees only its own word. The server lets one phone show its word at a time. */
export default function Reveal({ ctx }) {
  const { g, me, players, accent, act, error, busy, nameOf } = ctx;
  const revealedCount = Object.keys(g.revealed).length;
  const done = !!g.revealed[me.id];
  const shown = !done && g.viewing === me.id && g.myWord;
  const someoneElse = g.viewing && g.viewing !== me.id;

  return (
    <div className="fade card stack center" style={{ padding: '24px 16px', gap: 16 }}>
      <div style={{ fontWeight: 800, color: 'var(--muted)', letterSpacing: '.06em', textTransform: 'uppercase', fontSize: 12 }}>
        Secret words · {revealedCount} of {players.length} seen
      </div>
      <Avatar config={me.avatar} size={96} label="Your avatar" />

      {!done && !shown && (
        <div className="stack center" style={{ gap: 12, width: '100%' }}>
          <div className="eyebrow">your secret word</div>
          <div className="muted" style={{ fontSize: 15 }}>Nobody else should see this screen right now.</div>
          {someoneElse && <div className="muted" style={{ fontSize: 14 }}>{nameOf(g.viewing)} is looking at their word…</div>}
          <button onClick={() => act('word:show')} disabled={busy || someoneElse} className="btn bob" style={{ background: accent }}>Reveal my word</button>
        </div>
      )}

      {shown && (
        <div className="stack center" style={{ gap: 18, width: '100%' }}>
          <div className="paper">
            <div className="hand" style={{ fontSize: 18, color: 'var(--paper-note)' }}>psst, this is yours:</div>
            <div className="hand" style={{ fontSize: 46, fontWeight: 700, lineHeight: 1.1, marginTop: 6, wordBreak: 'break-word' }}>{g.myWord}</div>
          </div>
          <button onClick={() => act('word:hide')} disabled={busy} className="btn" style={{ background: 'var(--cream)' }}>Hide word &amp; done</button>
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
  );
}
