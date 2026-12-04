import { useEffect, useState } from 'react';
import { send } from '../socket.js';

const SAVED_KEY = 'purrjury.customPairs'; // the Room Master's own pairs, kept on their phone for next time
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch { return []; } };

/* Word packs, custom pairs and rule options. The Room Master edits; everyone else sees a summary. */
export default function RoomSettings({ ctx }) {
  const { view, isHost } = ctx;
  const { settings, packs, poolSize, customCount } = view.room;
  const [err, setErr] = useState('');
  const [majority, setMajority] = useState('');
  const [undercover, setUndercover] = useState('');
  const [saved, setSaved] = useState(loadSaved);

  const update = async (patch) => {
    const res = (await send('settings:update', { patch })) || {};
    setErr(res.error || '');
  };
  // Keep the host's pairs on this phone so they're ready next game night.
  useEffect(() => {
    if (!isHost || !settings.customPairs.length) return;
    localStorage.setItem(SAVED_KEY, JSON.stringify(settings.customPairs));
    setSaved(settings.customPairs);
  }, [isHost, JSON.stringify(settings.customPairs)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isHost) {
    const on = packs.filter((p) => settings.packs.includes(p.id));
    return (
      <div className="card stack" style={{ gap: 8, padding: '14px 12px' }}>
        <div style={{ fontWeight: 800, fontSize: 15 }}>Game settings</div>
        <div className="pack-summary">
          {on.map((p) => <span key={p.id} className="chip">{p.emoji} {p.name}</span>)}
          {settings.useCustom && customCount > 0 && <span className="chip">✏️ {customCount} custom pair{customCount === 1 ? '' : 's'}</span>}
        </div>
        <div className="caption">
          {poolSize} word pairs in play{settings.twoUndercovers ? ' · two Undercovers with 7+ players' : ''}. The Room Master picks these.
        </div>
      </div>
    );
  }

  const togglePack = (id) => update({ packs: settings.packs.includes(id) ? settings.packs.filter((x) => x !== id) : [...settings.packs, id] });
  const addPair = async (e) => {
    e.preventDefault();
    const res = (await send('pair:add', { pair: { majority, undercover } })) || {};
    if (res.error) { setErr(res.error); return; }
    setErr(''); setMajority(''); setUndercover('');
    document.getElementById('pj-pair-a')?.focus();
  };
  const removePair = (i) => update({ customPairs: settings.customPairs.filter((_, j) => j !== i) });
  const canLoad = saved.length > 0 && JSON.stringify(saved) !== JSON.stringify(settings.customPairs);

  return (
    <div className="card stack" style={{ gap: 12, padding: '14px 12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 18 }}>Game settings</div>
        <div className="caption">{poolSize} pair{poolSize === 1 ? '' : 's'} in play</div>
      </div>

      <div className="settings-label">Word packs</div>
      <div className="pack-grid">
        {packs.map((p) => {
          const on = settings.packs.includes(p.id);
          return (
            <button key={p.id} type="button" className={'pack-card' + (on ? ' on' : '')} aria-pressed={on} onClick={() => togglePack(p.id)}>
              <span className="pack-emoji" aria-hidden="true">{p.emoji}</span>
              <span className="pack-name">{p.name}</span>
              <span className="pack-desc">{p.desc}</span>
              <span className="pack-count">{p.size} pairs {on ? '✓' : ''}</span>
            </button>
          );
        })}
      </div>

      <div className="settings-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span>My own pairs ({settings.customPairs.length})</span>
        <label className="switch">
          <input type="checkbox" checked={settings.useCustom} onChange={(e) => update({ useCustom: e.target.checked })} />
          <span>Use them</span>
        </label>
      </div>
      <div className="caption" style={{ marginTop: -6 }}>Inside jokes welcome! Only you can see these words, so you'll know them when you play.</div>
      <form onSubmit={addPair} className="pair-form">
        <input id="pj-pair-a" aria-label="Majority word" placeholder="Majority word" value={majority} maxLength={24}
          onChange={(e) => { setMajority(e.target.value); setErr(''); }} autoComplete="off" />
        <input aria-label="Undercover word" placeholder="Undercover word" value={undercover} maxLength={24}
          onChange={(e) => { setUndercover(e.target.value); setErr(''); }} autoComplete="off" />
        <button type="submit" className="btn-secondary" style={{ background: 'var(--teal)' }} disabled={!majority.trim() || !undercover.trim()}>Add</button>
      </form>
      {err && <div role="alert" className="error" style={{ marginTop: -4 }}>{err}</div>}
      {settings.customPairs.length > 0 && (
        <div className="pair-list">
          {settings.customPairs.map((p, i) => (
            <div key={p.majority + '|' + p.undercover} className="pair-row">
              <span className="ellipsis"><b>{p.majority}</b> <span className="caption">vs</span> <b style={{ color: 'var(--accent)' }}>{p.undercover}</b></span>
              <button type="button" className="pair-remove" onClick={() => removePair(i)} aria-label={'Remove ' + p.majority + ' vs ' + p.undercover}>Remove</button>
            </div>
          ))}
        </div>
      )}
      {canLoad && (
        <button type="button" className="btn-secondary" style={{ alignSelf: 'flex-start' }}
          onClick={() => update({ customPairs: [...settings.customPairs, ...saved], useCustom: true })}>
          Add my saved pairs ({saved.length})
        </button>
      )}

      <div className="settings-label">Rules</div>
      <label className="switch switch-row">
        <input type="checkbox" checked={settings.twoUndercovers} onChange={(e) => update({ twoUndercovers: e.target.checked })} />
        <span>
          <b>Two Undercovers with 7+ players</b>
          <span className="caption" style={{ display: 'block' }}>They both get the odd word and don't know about each other.</span>
        </span>
      </label>
    </div>
  );
}
