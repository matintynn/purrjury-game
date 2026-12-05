import { useState } from 'react';

/* Copy that also works where the Clipboard API is blocked (plain http on a home network, older phones). */
async function copyText(value) {
  try { await navigator.clipboard.writeText(value); return true; } catch { /* fall back below */ }
  const ta = document.createElement('textarea');
  ta.value = value; ta.setAttribute('readonly', '');
  ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let done = false;
  try { done = document.execCommand('copy'); } catch { done = false; }
  ta.remove();
  return done;
}

/* Copy link / Copy code / Share… for inviting more players. Used on the lobby card and in Settings. */
export default function InviteActions({ ctx, showLink = true }) {
  const { view, setError } = ctx;
  const [copied, setCopied] = useState(false);
  // Invite link opens the Join screen with the code filled in.
  const inviteUrl = location.origin + '/?room=' + view.room.code;
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;

  const copy = async (what) => {
    const ok = await copyText(what === 'link' ? inviteUrl : view.room.code);
    if (!ok) { setError('Copy was blocked here. Read the code out loud!'); return; }
    setCopied(what);
    setTimeout(() => setCopied((c) => (c === what ? false : c)), 1600);
  };
  const share = async () => {
    const text = 'Join my PURRJURY game "' + view.room.name + '" (room ' + view.room.code + ')';
    try { await navigator.share({ title: 'PURRJURY', text, url: inviteUrl }); }
    catch (e) { if (!e || e.name !== 'AbortError') copy('link'); }
  };

  return (
    <>
      <div className="room-actions">
        <button type="button" onClick={() => copy('link')} className="btn-secondary" style={{ background: 'var(--teal)' }}>{copied === 'link' ? 'Link copied ✓' : 'Copy link'}</button>
        <button type="button" onClick={() => copy('code')} className="btn-secondary" style={{ background: 'var(--yellow)' }}>{copied === 'code' ? 'Code copied ✓' : 'Copy code'}</button>
        {canShare && <button type="button" onClick={share} className="btn-secondary">Share…</button>}
      </div>
      {showLink && <div className="caption" style={{ overflowWrap: 'anywhere', userSelect: 'all' }}>{inviteUrl}</div>}
    </>
  );
}
