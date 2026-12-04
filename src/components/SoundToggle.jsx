import { useEffect, useState } from 'react';
import { soundOn, setSoundOn, onSoundChange } from '../sound.js';

/* Speaker button in the top bar: sound effects on or off for this phone. */
export default function SoundToggle() {
  const [on, setOn] = useState(soundOn());
  useEffect(() => onSoundChange(setOn), []);
  return (
    <button type="button" className="sound-toggle" onClick={() => setSoundOn(!on)} aria-pressed={on}
      aria-label={on ? 'Sound effects on. Tap to mute.' : 'Sound effects off. Tap to turn on.'} title={on ? 'Mute sounds' : 'Turn sounds on'}>
      <span aria-hidden="true">{on ? '🔊' : '🔇'}</span>
    </button>
  );
}
