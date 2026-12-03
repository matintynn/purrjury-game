import { ACCENT } from '../App.jsx';
import { Paw } from '../components/Cat.jsx';

export default function Home({ onCreate, onJoin }) {
  return (
    <div className="fade stack">
      <div style={{ textAlign: 'center', marginTop: 8 }}>
        <div className="hand home-eyebrow" style={{ color: ACCENT }}>everyone gets a secret word. almost everyone.</div>
        <h1 className="home-title" style={{ lineHeight: 1, margin: '4px 0 0' }}>
          Who is <span style={{ color: ACCENT }}>undercover?</span>
        </h1>
        <p className="muted home-lede" style={{ margin: '14px 0 0', lineHeight: 1.45 }}>
          Describe your word without saying it, then vote out the odd one out. 3 to 10 friends, one phone each.
        </p>
      </div>
      <div className="home-cards">
      <button onClick={onCreate} className="card" style={{ textAlign: 'left' }}>
        <div className="hand" style={{ fontSize: 21, color: ACCENT }}>new game?</div>
        <div style={{ fontSize: 24, fontWeight: 800 }}>Create a room</div>
        <div className="muted" style={{ marginTop: 6, fontSize: 15, lineHeight: 1.4 }}>You become the Room Master and get a code to share.</div>
      </button>
      <button onClick={onJoin} className="card" style={{ textAlign: 'left' }}>
        <div className="hand" style={{ fontSize: 21, color: 'var(--teal)' }}>got a code?</div>
        <div style={{ fontSize: 24, fontWeight: 800 }}>Join a room</div>
        <div className="muted" style={{ marginTop: 6, fontSize: 15, lineHeight: 1.4 }}>Type the room code your host shared.</div>
      </button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 10, opacity: 0.5 }} aria-hidden="true">
        <Paw size={14} color="var(--faint)" style={{ transform: 'rotate(-15deg)' }} />
        <Paw size={14} color="var(--faint)" style={{ transform: 'translateY(-6px) rotate(10deg)' }} />
        <Paw size={14} color="var(--faint)" style={{ transform: 'rotate(-15deg)' }} />
      </div>
    </div>
  );
}
