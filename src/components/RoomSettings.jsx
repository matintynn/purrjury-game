import { useEffect, useState } from 'react';
import { send } from '../socket.js';
import { play, soundOn, setSoundOn, onSoundChange, getVolume, setVolume } from '../sound.js';

/* The pieces of the Room Master's setup (players, words, sound) and the lobby summary. */
const SAVED_KEY = 'purrjury.customPairs'; // the Room Master's own pairs, kept on their phone for next time
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch { return []; } };
export const MIN_ROOM = 3;
export const MAX_ROOM = 10;
export const TWO_FROM = 7;

export const updateSettings = async (patch) => (await send('settings:update', { patch })) || {};

/* Step 1: how many can join, and whether big rooms get two Undercovers. */
export function PlayersStep({ ctx, setErr }) {
  const { settings } = ctx.view.room;
  const inRoom = ctx.players.length;
  const max = settings.maxPlayers || MAX_ROOM;
  const lowest = Math.max(MIN_ROOM, inRoom);
  const update = async (patch) => setErr((await updateSettings(patch)).error || '');
  const canTwo = max >= TWO_FROM;
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="setup-block">
        <div className="setup-q">How many players can join?</div>
        <div className="stepper" role="group" aria-label="Most players in the room">
          <button type="button" className="stepper-btn" onClick={() => update({ maxPlayers: max - 1 })} disabled={max <= lowest} aria-label="Fewer players">−</button>
          <div className="stepper-value" aria-live="polite"><b>{max}</b><span>players max</span></div>
          <button type="button" className="stepper-btn" onClick={() => update({ maxPlayers: max + 1 })} disabled={max >= MAX_ROOM} aria-label="More players">+</button>
        </div>
        <div className="caption center">{MIN_ROOM} to {MAX_ROOM} players. Once the room is full, nobody else can join. {inRoom > 1 ? inRoom + ' in the room now.' : ''}</div>
      </div>
      <label className={'switch switch-row' + (canTwo ? '' : ' is-off')}>
        <input type="checkbox" checked={settings.twoUndercovers && canTwo} disabled={!canTwo} onChange={(e) => update({ twoUndercovers: e.target.checked })} />
        <span>
          <b>Allow two Undercovers</b>
          <span className="caption" style={{ display: 'block' }}>
            {canTwo
              ? 'When ' + TWO_FROM + ' or more players join, two of them get the odd word. They don\'t know about each other.'
              : 'Needs room for at least ' + TWO_FROM + ' players.'}
          </span>
        </span>
      </label>
    </div>
  );
}

/* Step 2: word packs and the Room Master's own pairs. */
export function WordsStep({ ctx, err, setErr }) {
  const { settings, packs, poolSize } = ctx.view.room;
  const [majority, setMajority] = useState('');
  const [undercover, setUndercover] = useState('');
  const [saved, setSaved] = useState(loadSaved);
  const update = async (patch) => setErr((await updateSettings(patch)).error || '');

  // Keep the host's pairs on this phone so they're ready next game night.
  useEffect(() => {
    if (!settings.customPairs.length) return;
    localStorage.setItem(SAVED_KEY, JSON.stringify(settings.customPairs));
    setSaved(settings.customPairs);
  }, [JSON.stringify(settings.customPairs)]); // eslint-disable-line react-hooks/exhaustive-deps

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
    <div className="stack" style={{ gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <div className="settings-label">Word packs</div>
        <div className="caption" style={poolSize ? null : { color: 'var(--accent)' }}>{poolSize} pair{poolSize === 1 ? '' : 's'} in play</div>
      </div>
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

      <div className="settings-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 4 }}>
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
    </div>
  );
}

/* Step 3: sound effects on this phone. */
export function SoundStep({ hint = true }) {
  const [on, setOn] = useState(soundOn());
  const [vol, setVol] = useState(Math.round(getVolume() * 100));
  useEffect(() => onSoundChange(setOn), []);
  const pick = (value) => { if (value !== on) setSoundOn(value); };
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="sound-choice" role="radiogroup" aria-label="Sound effects">
        <button type="button" role="radio" aria-checked={on} className={'sound-card' + (on ? ' on' : '')} onClick={() => pick(true)}>
          <span className="sound-card-emoji" aria-hidden="true">🔊</span><b>Sounds on</b>
          <span className="caption">Drumrolls, dings and your-turn alerts</span>
        </button>
        <button type="button" role="radio" aria-checked={!on} className={'sound-card' + (!on ? ' on' : '')} onClick={() => pick(false)}>
          <span className="sound-card-emoji" aria-hidden="true">🔇</span><b>Silent</b>
          <span className="caption">No sounds on this phone</span>
        </button>
      </div>
      <div className={'setup-block' + (on ? '' : ' is-off')}>
        <label htmlFor="pj-volume" className="setup-q" style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Volume</span><span style={{ color: 'var(--yellow)' }}>{vol}%</span>
        </label>
        <input id="pj-volume" type="range" min="0" max="100" step="5" value={vol} disabled={!on} className="volume-slider"
          style={{ '--fill': vol + '%' }}
          onChange={(e) => { const v = Number(e.target.value); setVol(v); setVolume(v / 100); }}
          onPointerUp={() => play('ding')} onKeyUp={() => play('pop')} />
        <button type="button" className="btn-secondary" style={{ alignSelf: 'center', background: 'var(--yellow)' }} disabled={!on} onClick={() => play('fanfare')}>
          🎺 Test sound
        </button>
      </div>
      {hint && <div className="caption center">Just for your phone. You can change this any time with the ⚙️ button at the top.</div>}
    </div>
  );
}

/* The lobby card: what's set for this room. The Room Master can open the setup again. */
export function SettingsSummary({ ctx, onEdit }) {
  const { view, isHost } = ctx;
  const { settings, packs, poolSize, customCount } = view.room;
  const max = settings.maxPlayers || MAX_ROOM;
  const on = packs.filter((p) => settings.packs.includes(p.id));
  const custom = isHost ? settings.customPairs.length : customCount;
  return (
    <div className="card stack" style={{ gap: 10, padding: '14px 12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 17 }}>Game settings</div>
        {isHost && onEdit && <button type="button" className="btn-secondary" onClick={onEdit} style={{ background: 'var(--yellow)', flex: 'none' }}>⚙️ Edit settings</button>}
      </div>
      <div className="pack-summary">
        <span className="chip">👥 Up to {max} players</span>
        {settings.twoUndercovers && max >= TWO_FROM && <span className="chip">🕵️ Two Undercovers at {TWO_FROM}+</span>}
        {on.map((p) => <span key={p.id} className="chip">{p.emoji} {p.name}</span>)}
        {settings.useCustom && custom > 0 && <span className="chip">✏️ {custom} custom pair{custom === 1 ? '' : 's'}</span>}
      </div>
      <div className="caption">{poolSize} word pairs in play.{isHost ? '' : ' The Room Master picks these.'}</div>
    </div>
  );
}
