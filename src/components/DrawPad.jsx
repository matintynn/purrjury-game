import { useEffect, useRef, useState } from 'react';
import { PALETTE, PALETTE_NAMES, BRUSHES, PAPER } from './Drawing.jsx';

const MAX_COORDS = 11_000;  // a little under the server's limit
const MIN_STEP = 6;         // skip points closer than this (in the 0–1000 space) to keep drawings small

/* A square drawing pad for fingers and mice. Strokes are kept in a 0–1000 space so every phone
   shows the drawing the same, whatever its screen size. */
export default function DrawPad({ onSubmit, busy }) {
  const canvasRef = useRef(null);
  const strokes = useRef([]);   // [[colour, size, x0, y0, …], …]
  const current = useRef(null);
  const [color, setColor] = useState(0);
  const [brush, setBrush] = useState(1);
  const [count, setCount] = useState(0); // strokes so far (re-renders Undo / Done)
  const [full, setFull] = useState(false);
  const coords = () => strokes.current.reduce((n, s) => n + s.length - 2, 0);

  const paint = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const k = cv.width / 1000;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [c, w, ...pts] of strokes.current) {
      ctx.strokeStyle = PALETTE[c]; ctx.lineWidth = BRUSHES[w] * k;
      ctx.beginPath();
      ctx.moveTo(pts[0] * k, pts[1] * k);
      if (pts.length === 2) ctx.lineTo(pts[0] * k + 0.1, pts[1] * k);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i] * k, pts[i + 1] * k);
      ctx.stroke();
    }
  };

  // Keep the canvas sharp at its on-screen size.
  useEffect(() => {
    const cv = canvasRef.current;
    const fit = () => {
      const px = Math.round(cv.getBoundingClientRect().width * Math.min(2, window.devicePixelRatio || 1));
      if (px && cv.width !== px) { cv.width = px; cv.height = px; }
      paint();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    const clamp = (v) => Math.max(0, Math.min(1000, Math.round(v)));
    return [clamp(((e.clientX - r.left) / r.width) * 1000), clamp(((e.clientY - r.top) / r.height) * 1000)];
  };
  const down = (e) => {
    if (busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (coords() >= MAX_COORDS) { setFull(true); return; }
    e.preventDefault();
    canvasRef.current.setPointerCapture(e.pointerId);
    const [x, y] = at(e);
    current.current = [color, brush, x, y];
    strokes.current.push(current.current);
    paint();
  };
  const move = (e) => {
    const st = current.current;
    if (!st) return;
    const [x, y] = at(e);
    const lx = st[st.length - 2]; const ly = st[st.length - 1];
    if (Math.hypot(x - lx, y - ly) < MIN_STEP) return;
    if (coords() >= MAX_COORDS) { setFull(true); return; }
    st.push(x, y);
    paint();
  };
  const up = () => { if (current.current) { current.current = null; setCount(strokes.current.length); } };

  const undo = () => { strokes.current.pop(); setFull(false); setCount(strokes.current.length); paint(); };
  const clear = () => { strokes.current = []; setFull(false); setCount(0); paint(); };

  return (
    <div className="stack drawpad" style={{ gap: 10 }}>
      <canvas ref={canvasRef} className="drawpad-canvas" aria-label="Drawing pad: draw with your finger or mouse"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} />
      <div className="drawpad-tools">
        <div className="drawpad-colors" role="radiogroup" aria-label="Colour">
          {PALETTE.map((c, i) => (
            <button key={c} type="button" role="radio" aria-checked={color === i} aria-label={PALETTE_NAMES[i]}
              className={'drawpad-color' + (color === i ? ' on' : '') + (i === PALETTE.length - 1 ? ' eraser' : '')}
              style={{ background: c }} onClick={() => setColor(i)}>{i === PALETTE.length - 1 ? '⌫' : ''}</button>
          ))}
        </div>
        <div className="drawpad-row">
          <div className="drawpad-sizes" role="radiogroup" aria-label="Brush size">
            {BRUSHES.map((w, i) => (
              <button key={w} type="button" role="radio" aria-checked={brush === i} aria-label={['Thin', 'Medium', 'Thick'][i] + ' brush'}
                className={'drawpad-size' + (brush === i ? ' on' : '')} onClick={() => setBrush(i)}>
                <i style={{ width: 6 + i * 6, height: 6 + i * 6, background: PALETTE[color === PALETTE.length - 1 ? 0 : color] }} />
              </button>
            ))}
          </div>
          <button type="button" className="btn-secondary" onClick={undo} disabled={!count || busy}>Undo</button>
          <button type="button" className="btn-secondary" onClick={clear} disabled={!count || busy}>Clear</button>
        </div>
      </div>
      {full && <div className="caption center" role="status">That's a lot of ink! Undo a line to keep drawing.</div>}
      <button type="button" className="btn" style={{ background: 'var(--teal)' }} disabled={!count || busy}
        onClick={() => onSubmit({ s: strokes.current })}>Done drawing</button>
    </div>
  );
}
