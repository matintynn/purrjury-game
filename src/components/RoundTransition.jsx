import { useEffect, useRef, useState } from 'react';
import { Paw } from './Cat.jsx';

const SHOW_MS = 2600;
const LEAVE_MS = 350;

/* Full-screen "Second Round" card in the candy button style. Closes by itself, or on tap. */
export default function RoundTransition({ onDone }) {
  const [leaving, setLeaving] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => setLeaving(true), SHOW_MS);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(() => done.current(), LEAVE_MS);
    return () => clearTimeout(t);
  }, [leaving]);

  return (
    <div className={'round-overlay' + (leaving ? ' leaving' : '')} role="status" aria-live="assertive"
      onClick={() => setLeaving(true)}>
      <div className="round-eyebrow">round one's in the bag!</div>
      <div className="candy-badge">Second Round</div>
      <div className="round-paws" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <Paw key={i} size={22} color="var(--accent)" style={{ transform: `rotate(${i % 2 ? 12 : -12}deg)` }} />
        ))}
      </div>
      <div className="round-sub">Everyone gives one more clue.</div>
    </div>
  );
}
