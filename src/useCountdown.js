import { useEffect, useRef, useState } from 'react';

/* Counts down from msLeft, measured from when that number arrived (so the phone's clock doesn't
   need to match the server's). key: anything that changes when a new countdown starts. */
export default function useCountdown(msLeft, key, total) {
  const endAt = useRef(Date.now() + msLeft);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { endAt.current = Date.now() + msLeft; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const left = Math.max(0, endAt.current - now);
  return { left, secs: Math.ceil(left / 1000), frac: total ? Math.min(1, left / total) : 0 };
}
