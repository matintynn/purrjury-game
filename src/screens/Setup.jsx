import { useState } from 'react';
import { send } from '../socket.js';
import { PlayersStep, WordsStep, RadioPanel } from '../components/RoomSettings.jsx';

/* The Room Master's quick setup right after creating a room: players → words → radio.
   Only the Room Master sees this; everyone else just joins and picks a character.
   Every change is saved as it's made; "Done" just moves on. Reopened later from the lobby. */
const STEPS = [
  { id: 'players', label: 'Players', title: 'Who can join?', sub: 'Set the room size and how sneaky big games get.' },
  { id: 'words', label: 'Words', title: 'Pick your words', sub: 'Choose the packs to play, or add your own pairs.' },
  { id: 'radio', label: 'Radio', title: 'Tune the room radio', sub: 'Pick the music everyone hears while they play.' },
];

export default function Setup({ ctx, first, onDone }) {
  const { view, accent } = ctx;
  const [step, setStep] = useState(0);
  const [err, setErr] = useState('');
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  const noWords = view.room.poolSize === 0;

  const go = (n) => {
    if (n > step && step === 1 && noWords) { setErr('Pick at least one word pack or add your own pairs.'); return; }
    setErr(''); setStep(n); window.scrollTo(0, 0);
  };
  const finish = async () => {
    if (noWords) { setErr('Pick at least one word pack or add your own pairs.'); setStep(1); return; }
    if (first) await send('setup:done');
    onDone();
  };

  return (
    <div className="stack fade" style={{ gap: 14 }}>
      <div>
        <div className="eyebrow">{view.room.name} · room setup</div>
        <h2 className="h-screen" style={{ marginBottom: 4 }}>{s.title}</h2>
        <div className="muted" style={{ fontSize: 14, lineHeight: 1.4 }}>{s.sub}</div>
      </div>

      <ol className="wizard" aria-label={'Step ' + (step + 1) + ' of ' + STEPS.length}>
        {STEPS.map((x, i) => (
          <li key={x.id} className={'wizard-step' + (i === step ? ' now' : i < step ? ' done' : '')}>
            {i > 0 && <span className="wizard-line" aria-hidden="true"><i style={{ width: i <= step ? '100%' : '0%' }} /></span>}
            <button type="button" className="wizard-dot" onClick={() => go(i)} disabled={first && i > step}
              aria-current={i === step ? 'step' : undefined} aria-label={'Step ' + (i + 1) + ': ' + x.label + (i < step ? ', done' : '')}>
              {i < step ? '✓' : i + 1}
            </button>
            <span className="wizard-label" aria-hidden="true">{x.label}</span>
          </li>
        ))}
      </ol>

      <div className="card setup-card" key={s.id}>
        {s.id === 'players' && <PlayersStep ctx={ctx} setErr={setErr} />}
        {s.id === 'words' && <WordsStep ctx={ctx} err={err} setErr={setErr} />}
        {s.id === 'radio' && <RadioPanel ctx={ctx} canTune />}
      </div>

      {err && s.id !== 'words' && <div role="alert" className="error">{err}</div>}

      <div className="setup-nav">
        {step > 0
          ? <button type="button" className="btn btn-back" onClick={() => go(step - 1)}>← Back</button>
          : null}
        {last
          ? <button type="button" className="btn" style={{ background: accent }} onClick={finish}>{!first ? 'Save & back to lobby' : ctx.me.avatarDone ? 'Done! Open the lobby' : 'Done! Pick my character'}</button>
          : <button type="button" className="btn" style={{ background: accent }} onClick={() => go(step + 1)}>Next →</button>}
      </div>
      {!first && !last && <button type="button" className="btn-secondary" style={{ alignSelf: 'center' }} onClick={finish}>Back to lobby</button>}
    </div>
  );
}
