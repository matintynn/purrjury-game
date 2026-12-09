import { ACCENT } from '../App.jsx';

const submit = (fn) => (e) => { e.preventDefault(); fn(); };

export function Create({ draft, update, onSubmit, onBack, error, busy }) {
  return (
    <form onSubmit={submit(onSubmit)} className="stack fade">
      <div className="eyebrow">step one</div>
      <h2 className="h-big">Create a room</h2>
      <label htmlFor="pj-room-name">Room name</label>
      <input id="pj-room-name" value={draft.roomName} onChange={(e) => update({ roomName: e.target.value })}
        placeholder="Game night" maxLength={24} autoComplete="off" />
      <label htmlFor="pj-create-name">Your player name</label>
      <input id="pj-create-name" value={draft.name} onChange={(e) => update({ name: e.target.value })}
        placeholder="Your name" maxLength={16} autoComplete="off" />
      {error && <div role="alert" className="error">{error}</div>}
      <button type="submit" className="btn" style={{ background: ACCENT }} disabled={busy}>Create room</button>
      <button type="button" onClick={onBack} className="btn-secondary" style={{ alignSelf: 'center' }}>Back</button>
    </form>
  );
}

export function Join({ draft, update, onSubmit, onBack, error, busy }) {
  return (
    <form onSubmit={submit(onSubmit)} className="stack fade">
      <div className="hand" style={{ fontSize: 24, color: 'var(--teal)' }}>got a code?</div>
      <h2 className="h-big">Join a room</h2>
      <label htmlFor="pj-join-code">Room code</label>
      {/* Kept as typed (shown in capitals): rewriting each keystroke garbles some phone keyboards,
          and autocorrect could turn a code into a word. The server tidies it up. */}
      <input id="pj-join-code" value={draft.joinCode} onChange={(e) => update({ joinCode: e.target.value.replace(/\s+/g, '') })}
        placeholder="Code from the Room Master" maxLength={8} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
        enterKeyHint="go" style={{ letterSpacing: '.12em', textTransform: 'uppercase' }} />
      <label htmlFor="pj-join-name">Your player name</label>
      <input id="pj-join-name" value={draft.name} onChange={(e) => update({ name: e.target.value })}
        placeholder="Your name" maxLength={16} autoComplete="off" />
      {error && <div role="alert" className="error">{error}</div>}
      <button type="submit" className="btn" style={{ background: 'var(--teal)' }} disabled={busy}>Join room</button>
      <button type="button" onClick={onBack} className="btn-secondary" style={{ alignSelf: 'center' }}>Back</button>
    </form>
  );
}
