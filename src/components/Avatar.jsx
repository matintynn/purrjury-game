import { Paw } from './Cat.jsx';

/* The 12 placeholder characters in public/placeholder-avatar/. */
export const PRESETS = [
  'Giraffe', 'Monkey', 'Bear', 'Bunny', 'Cat', 'Pig',
  'Koala', 'Lion', 'Panda', 'Cow', 'Fox', 'Chicken',
].map((name, i) => ({ id: 'avatar-' + String(i + 1).padStart(2, '0'), name }));

export const presetSrc = (id) => `/placeholder-avatar/${id}.png`;

/* Every player picture goes through here, so final art can be swapped in later with no screen changes.
   The server always assigns a character; the paw circle only shows for a moment before it arrives.
   (The drawn face builder, avatar/Avatar.jsx + screens/Character.jsx, is hidden for now.) */
export default function Avatar({ config, size = 160, label = 'Player avatar', className, style }) {
  const preset = config && PRESETS.find((p) => p.id === config.preset);
  if (preset) {
    return (
      <img src={presetSrc(preset.id)} width={size} height={size} alt={label} className={className}
        draggable={false} style={{ display: 'block', flex: 'none', borderRadius: '50%', ...style }} />
    );
  }
  return (
    <div role="img" aria-label={label} className={className}
      style={{ width: size, height: size, borderRadius: '50%', background: 'var(--chip-idle)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', ...style }}>
      <Paw size={Math.round(size * 0.45)} color="var(--faint)" />
    </div>
  );
}
