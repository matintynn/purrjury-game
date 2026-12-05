import { useEffect, useRef, useState } from 'react';
import { RadioPanel, SettingsSummary } from './RoomSettings.jsx';
import { onSoundChange, radioStatus } from '../sound.js';

/* The Settings button in the top bar: a popup with the radio and, inside a room,
   the room's game settings (the Room Master can edit them from the lobby). */
export default function SettingsMenu({ ctx, onEditRoom }) {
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
  const close = () => { setOpen(false); btnRef.current?.focus(); };

  const inRoom = !!(ctx && ctx.me);
  const canEdit = inRoom && ctx.isHost && ctx.view.screen === 'lobby';

  return (
    <>
      <button ref={btnRef} type="button" className={'btn-secondary settings-top' + (playing ? ' is-playing' : '')} onClick={() => setOpen(true)}
        aria-haspopup="dialog" aria-expanded={open} aria-describedby={playing ? 'pj-now-playing' : undefined}>
        {playing && <span className="mini-eq" aria-hidden="true"><i /><i /><i /><i /></span>}
        <span>Settings</span>
        {playing && <span className="settings-now" aria-hidden="true">{now.station.freq} {now.station.name}</span>}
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
