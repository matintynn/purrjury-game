import { useEffect, useRef, useState } from 'react';
import { RadioPanel, SettingsSummary } from './RoomSettings.jsx';
import { onSoundChange, radioStatus } from '../sound.js';

/* The Settings button in the top bar: a popup with the radio and, inside a room,
   the room's game settings (the Room Master can edit them from the lobby). */
export default function SettingsMenu({ ctx, onEditRoom, onLeave }) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(radioStatus); // is the radio playing on this phone, and which station
  useEffect(() => onSoundChange(() => setNow(radioStatus())), []);
  const playing = now.playing && now.station;
  const btnRef = useRef(null);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    boxRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const close = () => { setOpen(false); setSure(false); btnRef.current?.focus(); };
  const [sure, setSure] = useState(false); // "Leave room" asks once more during a game

  const inRoom = !!(ctx && ctx.me);
  const canEdit = inRoom && ctx.isHost && ctx.view.screen === 'lobby';

  return (
    <>
      <button ref={btnRef} type="button" className="btn-secondary settings-top" onClick={() => setOpen(true)}
        aria-haspopup="dialog" aria-expanded={open} aria-describedby={playing ? 'pj-now-playing' : undefined}>
        <span>Settings</span>
        {playing && <span className="settings-radio" aria-hidden="true">🔊</span>}
      </button>
      {playing && <span id="pj-now-playing" className="sr-only">Radio playing: {now.station.freq} FM, {now.station.name}</span>}
      {open && (
        <div className="settings-overlay" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div ref={boxRef} tabIndex={-1} className="settings-pop card stack" role="dialog" aria-modal="true" aria-labelledby="pj-settings-title">
            <div className="settings-pop-head">
              <h2 id="pj-settings-title" style={{ fontSize: 24 }}>Settings</h2>
              <button type="button" className="btn-secondary" onClick={close}>Close</button>
            </div>
            {inRoom ? (
              <>
                <div className="settings-label">Room radio</div>
                <RadioPanel ctx={ctx} canTune={ctx.isHost} />
                <div className="settings-label" style={{ marginTop: 4 }}>This room</div>
                <SettingsSummary ctx={ctx} editLabel="Change settings" onEdit={canEdit ? () => { setOpen(false); onEditRoom(); } : null} />
                {ctx.isHost && !canEdit && <div className="caption center">Room settings can be changed in the lobby, between games.</div>}
                {onLeave && (
                  <div className="settings-leave">
                    {sure ? (
                      <>
                        <div className="caption center">{ctx.g ? 'Leave this game? The others keep playing without you.' : 'Leave this room?'}</div>
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                          <button type="button" className="btn-secondary" onClick={() => setSure(false)}>Stay</button>
                          <button type="button" className="btn-secondary" style={{ background: 'var(--accent)' }} onClick={() => { setOpen(false); setSure(false); onLeave(); }}>Yes, leave</button>
                        </div>
                      </>
                    ) : (
                      <button type="button" className="btn-secondary" onClick={() => setSure(true)}>Leave room</button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="settings-label">Radio</div>
                <RadioPanel ctx={null} />
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
