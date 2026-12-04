import { useEffect, useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';

/* The caught Undercover gets one guess at the majority word; a right guess steals +2. */
export default function LastChance({ ctx }) {
  const { g, me, act, error, busy, nameOf, avatarOf, accent } = ctx;
  const out = g.verdict.eliminatedId;
  const isMe = out === me.id;
  const guessMs = (g.guess && g.guess.guessMs) || 20000;
  const [guess, setGuess] = useState('');

  // Count down from when this state arrived (no need for the phone's clock to match the server's).
  const endAt = useRef(0);
  const deadline = g.guess ? g.guess.deadline : 0;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { endAt.current = Date.now() + (g.guess ? g.guess.msLeft : 0); }, [deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.min(guessMs, (endAt.current || now) - now));
  const secs = Math.ceil(left / 1000);
  const frac = left / guessMs;

  const submit = async (e) => {
    e.preventDefault();
    await act('guess:submit', { text: guess });
  };

  return (
    <div className="fade stack">
      <div className="card stack center lastchance-card" style={{ gap: 12, padding: '22px 16px' }}>
        <div className="eyebrow" style={{ color: 'var(--yellow)' }}>{isMe ? "you've been caught!" : 'caught!'}</div>
        <div className="lastchance-av">
          <Avatar config={avatarOf(out)} size={96} label={nameOf(out) + "'s avatar"} />
          <svg className="lastchance-ring" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="54" className="track" />
            <circle cx="60" cy="60" r="54" className="left" style={{ strokeDashoffset: 339.3 * (1 - frac), stroke: secs <= 5 ? 'var(--accent)' : 'var(--yellow)' }} />
          </svg>
        </div>
        <div className="lastchance-secs" aria-live="off">{secs}s</div>
        {isMe ? (
          <>
            <h2 style={{ fontSize: 26, margin: 0, lineHeight: 1.2 }}>You were the Undercover.<br />Last chance!</h2>
            <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>
              Guess everyone else's word to steal <b style={{ color: 'var(--yellow)' }}>+2 points</b>. Your word was <b style={{ color: 'var(--cream)' }}>{g.myWord}</b>.
            </p>
            <form onSubmit={submit} className="stack" style={{ gap: 10, width: '100%' }}>
              <input aria-label="Your guess" value={guess} onChange={(e) => setGuess(e.target.value)} maxLength={30} autoFocus autoComplete="off"
                placeholder="Their word is…" style={{ textAlign: 'center', fontSize: 20 }} />
              <button type="submit" className="btn btn-attention" style={{ background: 'var(--yellow)' }} disabled={busy || !guess.trim() || left <= 0}>Lock in my guess</button>
            </form>
          </>
        ) : (
          <>
            <h2 style={{ fontSize: 26, margin: 0, lineHeight: 1.2 }}><span style={{ color: accent }}>{nameOf(out)}</span> was an Undercover!</h2>
            <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>
              Now they get one guess at your word. If they get it right, they steal +2. 🤫 Don't say it out loud!
            </p>
          </>
        )}
        {error && <div role="alert" className="error">{error}</div>}
      </div>
    </div>
  );
}
