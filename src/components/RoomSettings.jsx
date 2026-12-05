import { useEffect, useState } from 'react';
import { send } from '../socket.js';
import { play, soundOn, setSoundOn, onSoundChange, getVolume, setVolume, radioOn, setRadioOn, STATIONS, FUNNY } from '../sound.js';

/* The pieces of the Room Master's setup (players, words, radio) and the lobby summary. */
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

/* Step 2: word packs and, if the Room Master wants, their own pairs. */
export function WordsStep({ ctx, err, setErr }) {
  const { settings, packs, poolSize } = ctx.view.room;
  const [majority, setMajority] = useState('');
  const [undercover, setUndercover] = useState('');
  const [saved, setSaved] = useState(loadSaved);
  const update = async (patch) => setErr((await updateSettings(patch)).error || '');
  const [useOwn, setUseOwn] = useState(settings.useCustom); // flips straight away, the server catches up
  useEffect(() => setUseOwn(settings.useCustom), [settings.useCustom]);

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
    <div className="stack" style={{ gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <div className="settings-label">Word packs</div>
        <div className="caption" style={poolSize ? null : { color: 'var(--accent)' }}>{poolSize} pair{poolSize === 1 ? '' : 's'} in play</div>
      </div>
      <div className="pack-grid">
        {packs.map((p) => {
          const on = settings.packs.includes(p.id);
          return (
            <button key={p.id} type="button" className={'pack-card' + (on ? ' on' : '')} aria-pressed={on} onClick={() => togglePack(p.id)}>
              {on && <span className="pack-check" aria-hidden="true">✓</span>}
              <span className="pack-name">{p.name}</span>
              <span className="pack-desc">{p.desc}</span>
              <span className="pack-count">{p.size} pairs</span>
            </button>
          );
        })}
      </div>

      <label className="own-toggle">
        <input type="checkbox" checked={useOwn} onChange={(e) => { setUseOwn(e.target.checked); update({ useCustom: e.target.checked }); }} />
        <span>
          <b>My own pairs{settings.customPairs.length ? ' (' + settings.customPairs.length + ')' : ''}</b>
          <span className="caption" style={{ display: 'block' }}>Inside jokes welcome! Only you see these words.</span>
        </span>
      </label>
      {useOwn && (
        <div className="stack own-pairs" style={{ gap: 10 }}>
          <form onSubmit={addPair} className="pair-form">
            <input id="pj-pair-a" aria-label="Majority word" placeholder="Majority word" value={majority} maxLength={24}
              onChange={(e) => { setMajority(e.target.value); setErr(''); }} autoComplete="off" />
            <input aria-label="Undercover word" placeholder="Undercover word" value={undercover} maxLength={24}
              onChange={(e) => { setUndercover(e.target.value); setErr(''); }} autoComplete="off" />
            <button type="submit" className="btn-secondary pair-btn" style={{ background: 'var(--teal)' }} disabled={!majority.trim() || !undercover.trim()}>Add</button>
          </form>
          {settings.customPairs.length > 0 && (
            <div className="pair-list">
              {settings.customPairs.map((p, i) => (
                <div key={p.majority + '|' + p.undercover} className="pair-row">
                  <span className="ellipsis"><b>{p.majority}</b> <span className="caption">vs</span> <b style={{ color: 'var(--accent)' }}>{p.undercover}</b></span>
                  <button type="button" className="btn-secondary pair-btn" onClick={() => removePair(i)} aria-label={'Remove ' + p.majority + ' vs ' + p.undercover}>Remove</button>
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
      )}
      {err && <div role="alert" className="error" style={{ marginTop: -4 }}>{err}</div>}
    </div>
  );
}

const useSoundPrefs = () => {
  const [p, setP] = useState({ sfx: soundOn(), music: radioOn(), volume: getVolume() });
  useEffect(() => onSoundChange(setP), []);
  return p;
};

/* Step 3 (and the ⚙️ popup): the room's FM radio. The Room Master tunes it for everyone;
   each phone can listen or not, and sets its own volume. */
export function RadioPanel({ ctx, canTune }) {
  const prefs = useSoundPrefs();
  const radio = (ctx && ctx.view.room.radio) || { station: 'off' };
  const st = STATIONS.find((x) => x.id === radio.station);
  const [err, setErr] = useState('');
  const tune = async (id) => { const r = (await send('radio:set', { station: id })) || {}; setErr(r.error || ''); };
  const vol = Math.round(prefs.volume * 100);
  const live = !!st && prefs.music;
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="fm">
        <div className="fm-top">
          <span className="fm-brand">PURR FM</span>
          <span className={'fm-led' + (st ? ' on' : '')} aria-hidden="true" />
        </div>
        <div className="fm-display" aria-live="polite">
          <div className="fm-freq">{st ? st.freq : '--.-'}<small>FM</small></div>
          <div className="fm-name">{st ? st.name : 'Radio off'}</div>
          <div className="fm-desc">{st ? st.desc : canTune ? 'Pick a station below' : 'The Room Master can turn it on'}</div>
          <div className={'fm-eq' + (live ? ' live' : '')} aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} />)}</div>
        </div>
        <div className="fm-dial" aria-hidden="true">
          <span className="fm-needle" style={{ left: st ? 10 + STATIONS.indexOf(st) * 26.6 + '%' : '3%' }} />
        </div>
        {canTune ? (
          <div className="radio-presets" role="radiogroup" aria-label="Room radio station">
            {STATIONS.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={radio.station === x.id}
                className={'radio-preset' + (radio.station === x.id ? ' on' : '')} onClick={() => tune(x.id)}>
                <b>{x.freq}</b><span>{x.name}</span>
              </button>
            ))}
            <button type="button" role="radio" aria-checked={radio.station === 'off'}
              className={'radio-preset off' + (radio.station === 'off' ? ' on' : '')} onClick={() => tune('off')}>
              <b>OFF</b><span>No music</span>
            </button>
          </div>
        ) : (
          <div className="caption center">The Room Master picks the station for everyone.</div>
        )}
      </div>
      {err && <div role="alert" className="error">{err}</div>}

      <div className="setup-block">
        <label className="own-toggle" style={{ padding: 0, background: 'none' }}>
          <input type="checkbox" checked={prefs.music} onChange={(e) => setRadioOn(e.target.checked)} />
          <span><b>Play the radio on this phone</b><span className="caption" style={{ display: 'block' }}>Everyone in the room hears the same station.</span></span>
        </label>
        <div className={prefs.music ? '' : 'is-off'} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="pj-volume" className="setup-q" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Radio volume</span><span style={{ color: 'var(--yellow)' }}>{vol}%</span>
          </label>
          <input id="pj-volume" type="range" min="0" max="100" step="5" value={vol} disabled={!prefs.music} className="volume-slider"
            style={{ '--fill': vol + '%' }} onChange={(e) => setVolume(Number(e.target.value) / 100)} />
        </div>
      </div>
      <SfxRow />
    </div>
  );
}

/* Sound effects on this phone: taps, turns, the vote drama and the silly cartoon noises. */
export function SfxRow() {
  const prefs = useSoundPrefs();
  const [last, setLast] = useState('');
  const tryOne = () => {
    const pool = FUNNY.filter((n) => n !== last);
    const n = pool[Math.floor(Math.random() * pool.length)];
    setLast(n); play(n);
  };
  return (
    <div className="setup-block">
      <label className="own-toggle" style={{ padding: 0, background: 'none' }}>
        <input type="checkbox" checked={prefs.sfx} onChange={(e) => setSoundOn(e.target.checked)} />
        <span><b>Funny sound effects</b><span className="caption" style={{ display: 'block' }}>Boings, honks, vine booms… and a fart or two.</span></span>
      </label>
      <button type="button" className="btn-secondary" style={{ alignSelf: 'flex-start', background: 'var(--yellow)' }} disabled={!prefs.sfx} onClick={tryOne}>
        Try a sound{last ? ' (' + last + ')' : ''}
      </button>
    </div>
  );
}

const radioChip = (radio) => {
  const st = radio && STATIONS.find((x) => x.id === radio.station);
  return st ? <span className="chip">📻 {st.freq} {st.name}</span> : null;
};

/* The lobby card: what's set for this room. The Room Master can open the setup again. */
export function SettingsSummary({ ctx, onEdit }) {
  const { view, isHost } = ctx;
  const { settings, packs, poolSize, customCount } = view.room;
  const max = settings.maxPlayers || MAX_ROOM;
  const on = packs.filter((p) => settings.packs.includes(p.id));
  const custom = isHost ? settings.customPairs.length : customCount;
  return (
    <div className="settings-summary stack">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 17 }}>Game settings</div>
        {isHost && onEdit && (
          <button type="button" className="settings-btn settings-btn-edit" onClick={onEdit} aria-label="Edit settings" title="Edit settings">
            <span aria-hidden="true">⚙️</span>
          </button>
        )}
      </div>
      <div className="pack-summary">
        <span className="chip">👥 Up to {max} players</span>
        {settings.twoUndercovers && max >= TWO_FROM && <span className="chip">🕵️ Two Undercovers at {TWO_FROM}+</span>}
        {on.map((p) => <span key={p.id} className="chip">{p.name}</span>)}
        {settings.useCustom && custom > 0 && <span className="chip">✏️ {custom} custom pair{custom === 1 ? '' : 's'}</span>}
        {radioChip(view.room.radio)}
      </div>
      <div className="caption">{poolSize} word pairs in play.{isHost ? '' : ' The Room Master picks these.'}</div>
    </div>
  );
}
