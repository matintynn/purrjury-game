import { buildAvatarLayers, DEFAULT_AVATAR } from './avatarParts.js';

// Usage: <Avatar config={player.avatar} size={42} />
// config is a plain object such as DEFAULT_AVATAR; missing keys fall back to defaults.
export default function Avatar({ config = DEFAULT_AVATAR, size = 160, label = 'Player avatar', className, style }) {
  const layers = buildAvatarLayers(config);
  return (
    <svg
      viewBox="0 -30 200 260"
      width={size}
      height={size * 1.3}
      role="img"
      aria-label={label}
      className={className}
      style={{ display: 'block', ...style }}
    >
      {layers.map((l, i) => (
        <path
          key={i}
          d={l.d}
          fill={l.fill}
          stroke={l.stroke}
          strokeWidth={l.width}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

// Save and load a character as JSON (e.g. localStorage or your backend).
export const serializeAvatar = (config) => JSON.stringify({ ...DEFAULT_AVATAR, ...config });
export const parseAvatar = (json) => {
  try { return { ...DEFAULT_AVATAR, ...JSON.parse(json) }; } catch { return { ...DEFAULT_AVATAR }; }
};
