import { useEffect, useRef, useState } from 'react';
import { RadioPanel, SettingsSummary } from './RoomSettings.jsx';
import { onSoundChange, radioStatus, setRadioPaused } from '../sound.js';
import InviteActions from './Invite.jsx';

/* The Settings button in the top bar: a popup with the radio and, inside a room,
   the room's game settings (the Room Master can edit them from the lobby). */
export default function SettingsMenu({ ctx, onEditRoom, onLeave }) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(radioStatus); // is the radio playing on this phone, and which station
  useEffect(() => onSoundChange(() => setNow(radioStatus())), []);
  const playing = now.playing && now.station;
  const tuned = now.station; // a station is on for this phone (playing or paused)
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
      {/* the radio on this phone: a blue "88.1 FM" button that plays / pauses it */}
      {tuned && (
        <button type="button" className={'btn-secondary fm-pill' + (playing ? ' on' : '')} onClick={() => setRadioPaused(!!playing)}
          aria-pressed={!!playing} aria-label={(playing ? 'Pause' : 'Play') + ' the radio: ' + now.station.freq + ' FM, ' + now.station.name}
          title={playing ? 'Pause music' : 'Play music'}>
          <span className="fm-pill-icon" aria-hidden="true">
            {playing
              ? <svg viewBox="0 0 12 12" width="12" height="12"><rect x="2" y="1.5" width="3" height="9" rx="1" fill="currentColor" /><rect x="7" y="1.5" width="3" height="9" rx="1" fill="currentColor" /></svg>
              : <svg viewBox="0 0 12 12" width="12" height="12"><path d="M3 1.6v8.8a.7.7 0 0 0 1.05.6l7.2-4.4a.7.7 0 0 0 0-1.2L4.05 1A.7.7 0 0 0 3 1.6z" fill="currentColor" /></svg>}
          </span>
          <span className="fm-pill-label">{now.station.freq} FM</span>
        </button>
      )}
      <button ref={btnRef} type="button" className="btn-secondary settings-top" onClick={() => setOpen(true)}
        aria-haspopup="dialog" aria-expanded={open}>
        Settings
      </button>
      {open && (
        <div className="settings-overlay" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div ref={boxRef} tabIndex={-1} className="settings-pop card stack" role="dialog" aria-modal="true" aria-labelledby="pj-settings-title">
            <div className="settings-pop-head">
              <h2 id="pj-settings-title" style={{ fontSize: 24 }}>Settings</h2>
              <button type="button" className="btn-secondary" onClick={close}>Close</button>
            </div>
            {inRoom ? (
              <>
                <div className="settings-label">Invite friends</div>
                <div className="card stack center settings-invite" style={{ gap: 8 }}>
                  <div className="settings-invite-name ellipsis">{ctx.view.room.name}</div>
                  <div className="settings-invite-code" aria-label={'Room code ' + ctx.view.room.code.split('').join(' ')}>{ctx.view.room.code}</div>
                  <InviteActions ctx={ctx} />
                </div>
                <div className="settings-label" style={{ marginTop: 4 }}>Room radio</div>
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
