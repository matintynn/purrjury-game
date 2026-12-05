import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar.jsx';
import { play } from '../sound.js';

/* The verdict, with drama: ballots flip one at a time, a drumroll, the pick, then whether they
   were the Undercover. Timing (550ms per ballot + ~4.3s) matches the server's guess grace time. */
const STEP_MS = 550;
const DRUM_MS = 1300;
const PICK_MS = 1200;
const VERDICT_MS = 1800;

export default function VoteReveal({ ctx, verdict, onDone }) {
  const { players, nameOf, avatarOf, labelOf } = ctx;
  const ballots = players.filter((p) => verdict.votes[p.id]).map((p) => ({ voter: p.id, target: verdict.votes[p.id] }));
  const [shown, setShown] = useState(0);
  const [phase, setPhase] = useState('votes'); // votes → drum → pick → verdict
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    ballots.forEach((_, i) => at(300 + i * STEP_MS, () => { setShown(i + 1); play('tick'); }));
    const t1 = 300 + ballots.length * STEP_MS;
    at(t1, () => { setPhase('drum'); play('drumroll'); });
    at(t1 + DRUM_MS, () => { setPhase('pick'); play('cymbal'); });
    at(t1 + DRUM_MS + PICK_MS, () => { setPhase('verdict'); if (verdict.caught) { play('fanfare'); setTimeout(() => play('airhorn'), 450); } else { play('sad'); setTimeout(() => play('fart'), 1300); } });
    at(t1 + DRUM_MS + PICK_MS + VERDICT_MS, () => done.current());
    return () => timers.forEach(clearTimeout);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tally = {};
  ballots.slice(0, shown).forEach((b) => { tally[b.target] = (tally[b.target] || 0) + 1; });
  const targets = [...new Set(ballots.map((b) => b.target))];
  const out = verdict.eliminatedId;

  return (
    <div className="reveal-overlay" role="dialog" aria-modal="true" aria-label="Vote reveal">
      <div className="reveal-box">
        {phase === 'votes' && (
          <>
            <div className="reveal-eyebrow">the votes are in…</div>
            <div className="reveal-tally">
              {targets.map((t) => (
                <div key={t} className={'reveal-target' + (tally[t] ? ' has' : '')}>
                  <Avatar config={avatarOf(t)} size={48} label={nameOf(t) + "'s avatar"} />
                  <span className="reveal-target-name">{labelOf(t)}</span>
                  <span className="reveal-target-count" key={tally[t] || 0}>{tally[t] || 0}</span>
                </div>
              ))}
            </div>
            <div className="reveal-ballots">
              {ballots.slice(0, shown).map((b) => (
                <div key={b.voter} className="reveal-ballot">
                  <Avatar config={avatarOf(b.voter)} size={24} label="" />
                  <span>{labelOf(b.voter)}</span>
                  <span aria-hidden="true">→</span>
                  <Avatar config={avatarOf(b.target)} size={24} label="" />
                  <b>{labelOf(b.target)}</b>
                </div>
              ))}
            </div>
          </>
        )}
        {phase === 'drum' && (
          <div className="reveal-drum">
            <div className="reveal-eyebrow">and the jury picks…</div>
            <div className="reveal-drum-emoji" aria-hidden="true">🥁</div>
          </div>
        )}
        {(phase === 'pick' || phase === 'verdict') && (
          <div className="reveal-pick">
            <div className="reveal-pick-av"><Avatar config={avatarOf(out)} size={132} label={nameOf(out) + "'s avatar"} /></div>
            <div className="reveal-pick-name">{nameOf(out)}</div>
            {phase === 'pick' && <div className="reveal-eyebrow">was…</div>}
            {phase === 'verdict' && (
              <div className={'reveal-verdict ' + (verdict.caught ? 'caught' : 'innocent')}>
                {verdict.caught ? 'the Undercover! 🎯' : 'innocent! 😱'}
              </div>
            )}
          </div>
        )}
        <button type="button" className="btn-secondary reveal-skip" onClick={() => done.current()}>Skip ▶</button>
      </div>
    </div>
  );
}
