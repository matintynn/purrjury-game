import { useDrawing } from '../drawings.js';

/* The drawing pad's colours and brush sizes (in the 0–1000 drawing space).
   Keep in step with PALETTE_SIZE / BRUSH_SIZES in server/game.js. */
export const PALETTE = ['#1d1830', '#ff6b5b', '#ffc94d', '#3ecfb2', '#3d7bff', '#9b8cff', '#8b5a2b', '#fffaf0'];
export const PALETTE_NAMES = ['Ink', 'Coral', 'Yellow', 'Green', 'Blue', 'Violet', 'Brown', 'Eraser'];
export const BRUSHES = [8, 18, 40];
export const PAPER = '#fffaf0';

const pathOf = (pts) => {
  let d = 'M' + pts[0] + ' ' + pts[1];
  if (pts.length === 2) return d + 'l0.1 0'; // a single dot
  for (let i = 2; i < pts.length; i += 2) d += 'L' + pts[i] + ' ' + pts[i + 1];
  return d;
};

/* A drawing as crisp SVG, at any size. data: { s: [[colour, size, x0, y0, …], …] } */
export function DrawingSvg({ data, size, label = 'Drawing' }) {
  return (
    <svg viewBox="0 0 1000 1000" width={size} height={typeof size === 'number' ? size : undefined} role="img" aria-label={label} className="drawing-svg"
      style={{ background: PAPER, display: 'block', aspectRatio: '1' }}>
      {data && data.s.map((st, i) => {
        const [c, w, ...pts] = st;
        return <path key={i} d={pathOf(pts)} fill="none" stroke={PALETTE[c] || PALETTE[0]} strokeWidth={BRUSHES[w] || BRUSHES[1]} strokeLinecap="round" strokeLinejoin="round" />;
      })}
    </svg>
  );
}

/* A revealed drawing, fetched by id. */
export default function Drawing({ id, size, label, missed = false }) {
  const data = useDrawing(missed ? null : id);
  const box = { width: size, height: typeof size === 'number' ? size : undefined };
  if (missed) return <div className="drawing-missed" style={box}>no drawing ⏰</div>;
  if (!data) return <div className="drawing-loading" style={box} aria-label="Loading drawing" />;
  return <DrawingSvg data={data} size={size} label={label} />;
}
