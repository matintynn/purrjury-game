import BaseAvatar from '../../avatar/Avatar.jsx';

/* The 12 placeholder characters in public/placeholder-avatar/. */
export const PRESETS = [
  'Giraffe', 'Monkey', 'Bear', 'Bunny', 'Cat', 'Pig',
  'Koala', 'Lion', 'Panda', 'Cow', 'Fox', 'Chicken',
].map((name, i) => ({ id: 'avatar-' + String(i + 1).padStart(2, '0'), name }));

export const presetSrc = (id) => `/placeholder-avatar/${id}.png`;

/* Every player picture goes through here. A picked placeholder shows as a round image;
   otherwise it falls back to the drawn avatar (avatar/Avatar.jsx), so final art can be swapped in later. */
export default function Avatar({ config, size = 160, label = 'Player avatar', className, style }) {
  const preset = config && PRESETS.find((p) => p.id === config.preset);
  if (preset) {
    return (
      <img src={presetSrc(preset.id)} width={size} height={size} alt={label} className={className}
        draggable={false} style={{ display: 'block', flex: 'none', borderRadius: '50%', ...style }} />
    );
  }
  return <BaseAvatar config={config} size={size} label={label} className={className} style={style} />;
}
