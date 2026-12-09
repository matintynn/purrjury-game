import { useState } from 'react';

/* Screens where the words can still be swapped (before the vote). */
export const SKIP_SCREENS = ['reveal', 'describe', 'draw', 'question', 'discuss'];

/* Someone has played these words before? Players tell the Room Master; the Room Master (or anyone,
   if the Room Master is offline) deals new words and everyone looks again. */
function canSkip(ctx) {
  const host = ctx.players.find((p) => p.host);
  return ctx.isHost || !host || !host.connected;
}

/* The Room Master's banner when players have asked to skip. Shown at the top of the screen. */
export function SkipBanner({ ctx }) {
  const { g, act, busy, nameOf } = ctx;
  const asks = (g && g.skipAsks) || [];
  if (!ctx.isHost || !asks.length) return null;
  const names = asks.map(nameOf);
  const who = names.length === 1 ? names[0] + ' says' : names.length === 2 ? names[0] + ' and ' + names[1] + ' say' : names.length + ' players say';
  return (
    <div role="alert" className="skip-banner">
      <div className="skip-banner-text"><span aria-hidden="true">🔁</span> <b>{who}</b> they've played these words before.</div>
      <div className="skip-banner-actions">
        <button type="button" className="btn-secondary skip-yes" disabled={busy} onClick={() => act('words:skip')}>Skip to new words</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => act('words:keep')}>Keep playing</button>
      </div>
    </div>
  );
}

/* A small button at the bottom of each screen before the vote. */
export function SkipButton({ ctx }) {
  const { g, act, busy } = ctx;
  const [confirm, setConfirm] = useState(false);
  if (!g) return null;
  if (canSkip(ctx)) {
    if (!confirm) {
      return <button type="button" className="skip-link" onClick={() => setConfirm(true)}>🔁 Played these words before? Skip them</button>;
    }
    return (
      <div className="skip-confirm card stack" role="group" aria-label="Skip the words">
        <div style={{ fontWeight: 800 }}>Skip to new words?</div>
        <div className="caption">Everyone gets a fresh pair (and maybe a new Undercover), then looks again. Clues so far are cleared.</div>
        <div className="skip-banner-actions">
          <button type="button" className="btn-secondary skip-yes" disabled={busy} onClick={async () => { const r = await act('words:skip'); if (!r.error) setConfirm(false); }}>Yes, new words</button>
          <button type="button" className="btn-secondary" onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      </div>
    );
  }
  if (g.skipAsked) return <div className="skip-link done" role="status">✓ The Room Master knows you've played these words</div>;
  return <button type="button" className="skip-link" disabled={busy} onClick={() => act('skip:ask')}>🔁 Played these words before? Tell the Room Master</button>;
}
