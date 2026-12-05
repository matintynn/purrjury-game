import { useEffect, useRef, useState } from 'react';
import { RadioPanel, SettingsSummary } from './RoomSettings.jsx';

/* The Settings button in the top bar: a popup with the radio and, inside a room,
   the room's game settings (the Room Master can edit them from the lobby). */
export default function SettingsMenu({ ctx, onEditRoom }) {
  const [open, setOpen] = useState(false);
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
