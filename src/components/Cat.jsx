/* Small cat motifs: a paw print and whiskers. Decorative only. */
export function Paw({ size = 18, color = 'currentColor', style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={{ display: 'inline-block', flex: 'none', ...style }}>
      <g fill={color}>
        <ellipse cx="16" cy="21" rx="7" ry="6" />
        <ellipse cx="7" cy="13" rx="3" ry="4" />
        <ellipse cx="12.5" cy="7.5" rx="3" ry="4" />
        <ellipse cx="19.5" cy="7.5" rx="3" ry="4" />
        <ellipse cx="25" cy="13" rx="3" ry="4" />
      </g>
    </svg>
  );
}

export function Whiskers({ width = 34, flip = false }) {
  return (
    <svg className="whiskers" width={width} height={width * 0.5} viewBox="0 0 40 20" aria-hidden="true"
      style={{ transform: flip ? 'scaleX(-1)' : undefined, flex: 'none' }}>
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none">
        <path d="M2 4Q20 8 38 10" />
        <path d="M2 10H38" />
        <path d="M2 16Q20 12 38 10" />
      </g>
    </svg>
  );
}
