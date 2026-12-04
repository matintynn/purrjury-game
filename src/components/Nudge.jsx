import { useEffect, useRef, useState } from 'react';
import { socket, send } from '../socket.js';

const COOLDOWN_MS = 8000; // matches the server's NUDGE_COOLDOWN_MS

/* "Nudge Bo": buzzes the player everyone is waiting on. */
export function NudgeButton({ targetId, name }) {
  const [state, setState] = useState('idle'); // idle | sent | error
  const [msg, setMsg] = useState('');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { setState('idle'); setMsg(''); }, [targetId]);

  const nudge = async () => {
    const res = (await send('player:nudge', { targetId })) || {};
    clearTimeout(timer.current);
    if (res.error) { setState('error'); setMsg(res.error); timer.current = setTimeout(() => setState('idle'), 2500); return; }
    setState('sent'); setMsg('');
    timer.current = setTimeout(() => setState('idle'), COOLDOWN_MS);
  };

  return (
    <div className="stack center" style={{ gap: 6 }}>
      <button type="button" onClick={nudge} disabled={state === 'sent'} className="btn-secondary nudge-btn"
        style={{ background: 'var(--yellow)' }}>
        {state === 'sent' ? 'Nudged! 👋' : '👋 Nudge ' + name}
      </button>
      {state === 'error' && <div role="status" className="caption">{msg}</div>}
    </div>
  );
}

/* A short beep, where the browser allows sound. */
function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ac = new Ctx();
    [0, 0.18].forEach((t) => {
      const o = ac.createOscillator(); const gn = ac.createGain();
      o.type = 'triangle'; o.frequency.value = 880;
      gn.gain.setValueAtTime(0.0001, ac.currentTime + t);
      gn.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02);
      gn.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.14);
      o.connect(gn).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.15);
    });
    setTimeout(() => ac.close(), 600);
  } catch { /* no sound, that's fine */ }
}

/* What the nudged player sees: a shaking banner on top of whatever screen they're on. */
export function NudgeAlert({ nameOf }) {
  const [alert, setAlert] = useState(null); // { from, screen, key }
  useEffect(() => {
    let hide;
    const onNudge = ({ from, screen } = {}) => {
      setAlert({ from, screen, key: Date.now() });
      try { navigator.vibrate?.([250, 120, 250, 120, 250]); } catch { /* not supported */ }
      beep();
      clearTimeout(hide);
      hide = setTimeout(() => setAlert(null), 5000);
    };
    socket.on('nudge', onNudge);
    return () => { socket.off('nudge', onNudge); clearTimeout(hide); };
  }, []);
  if (!alert) return null;
  const hint = alert.screen === 'reveal' ? 'Memorise your word, then tap Hide word & done.' : "It's your turn: type your clue and submit.";
  return (
    <button type="button" key={alert.key} className="nudge-alert" role="alert" onClick={() => setAlert(null)}>
      <span className="nudge-alert-emoji" aria-hidden="true">👋</span>
      <span>
        <b>{nameOf(alert.from)} is nudging you!</b>
        <span className="nudge-alert-hint">{hint}</span>
      </span>
    </button>
  );
}
