import { useEffect, useRef, useState } from 'react';
import { Paw } from './Cat.jsx';

const SHOW_MS = 2600;
const LEAVE_MS = 350;
const ORDINAL = ['First', 'Second', 'Third'];
const EYEBROW = ['', "round one's in the bag!", 'one more to go!'];
export const ROUND_INFO = {
  describe: { name: 'Describe', icon: '💬', sub: 'One at a time: a short clue for your word.' },
  draw: { name: 'Draw', icon: '🎨', sub: 'Everyone draws their word at the same time. No letters!' },
  question: { name: 'Question', icon: '❓', sub: 'Everyone answers a question about their word.' },
};

/* Full-screen round card in the candy button style ("Second Round · Draw!"). Closes by itself, or on tap. */
export default function RoundTransition({ round, type, onDone }) {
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
  const info = ROUND_INFO[type] || ROUND_INFO.describe;

  return (
    <div className={'round-overlay' + (leaving ? ' leaving' : '')} role="status" aria-live="assertive"
      onClick={() => setLeaving(true)}>
      <div className="round-eyebrow">{EYEBROW[round - 1] || 'next up!'}</div>
      <div className="candy-badge">{(ORDINAL[round - 1] || 'Next') + ' Round'}</div>
      <div className="round-type">{info.icon} {info.name}!</div>
      <div className="round-paws" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <Paw key={i} size={22} color="var(--accent)" style={{ transform: `rotate(${i % 2 ? 12 : -12}deg)` }} />
        ))}
      </div>
      <div className="round-sub">{info.sub}</div>
    </div>
  );
}
