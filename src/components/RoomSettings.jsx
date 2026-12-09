import { useEffect, useState } from 'react';
import { send } from '../socket.js';
import { onSoundChange, getVolume, setVolume, getMyStation, setMyStation, STATIONS } from '../sound.js';

/* The pieces of the Room Master's setup (players, words, radio) and the lobby summary. */
const SAVED_KEY = 'purrjury.customPairs'; // the Room Master's own pairs, kept on their phone for next time
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch { return []; } };
export const MIN_ROOM = 3;
export const MAX_ROOM = 20;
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
      <label className={'check-row' + (canTwo ? '' : ' is-off')}>
        <input type="checkbox" className="check" checked={settings.twoUndercovers && canTwo} disabled={!canTwo} onChange={(e) => update({ twoUndercovers: e.target.checked })} />
        <span className="check-text">
          <b>Allow two Undercovers</b>
          <span className="caption">
            {canTwo
              ? 'When ' + TWO_FROM + ' or more players join, two of them get the odd word. They don\'t know about each other.'
              : 'Needs room for at least ' + TWO_FROM + ' players.'}
          </span>
        </span>
      </label>
    </div>
  );
}

/* Game styles: which rounds a game has (keep in step with GAME_STYLES in server/game.js). */
export const GAME_STYLES = [
  { id: 'classic', name: 'Classic', rounds: ['describe', 'describe'], desc: 'Two rounds of short clues, one player at a time.' },
  { id: 'doodle', name: 'Doodle', rounds: ['draw', 'draw'], desc: 'Everyone draws their word, twice. No letters allowed!' },
  { id: 'questions', name: 'Questions', rounds: ['question', 'question'], desc: 'Two questions about your word. The Undercover gets sneaky twins.' },
  { id: 'mix', name: 'Classic & Doodle', rounds: ['describe', 'draw'], desc: 'A clue first, then a drawing.' },
  { id: 'qadoodle', name: 'Questions & Doodle', rounds: ['question', 'draw'], desc: 'Answer a question, then draw your word.' },
  { id: 'triple', name: 'Triple Threat', rounds: ['describe', 'draw', 'question'], desc: 'Describe, draw, then answer. The full party.' },
];
/* Clue length belongs to the talking rounds (Classic's describe, Questions' answers), so it shows for
   every style that has one of them: all but Doodle. */
export const clueLimitOn = (rounds) => (rounds || []).some((r) => r === 'describe' || r === 'question');
const ROUND_ICON = { describe: '💬', draw: '🎨', question: '❓' };
export const styleOf = (rounds) => GAME_STYLES.find((s) => s.rounds.join() === (rounds || []).join()) || null;
export const CLUE_LENGTHS = [
  { value: 1, label: '1 word', desc: 'Hard mode' },
  { value: 2, label: 'Up to 2 words', desc: 'Tricky' },
  { value: 0, label: 'Short phrase', desc: 'Relaxed' },
];

/* Step 2: the kind of game (rounds) and how long describe clues can be. */
export function GameStep({ ctx, setErr }) {
  const { settings } = ctx.view.room;
  const update = async (patch) => setErr((await updateSettings(patch)).error || '');
  const current = styleOf(settings.rounds);
  const showLength = clueLimitOn(settings.rounds);
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="stack" style={{ gap: 8 }}>
        <div className="settings-label">Game style</div>
        <div className="style-grid" role="radiogroup" aria-label="Game style">
          {GAME_STYLES.map((st) => {
            const on = current && current.id === st.id;
            return (
              <button key={st.id} type="button" role="radio" aria-checked={!!on} className={'pack-card style-card' + (on ? ' on' : '')}
                onClick={() => update({ rounds: st.rounds })}>
                {on && <span className="pack-check" aria-hidden="true">✓</span>}
                <span className="style-icons" aria-hidden="true">{st.rounds.map((r, i) => <span key={i}>{ROUND_ICON[r]}</span>)}</span>
                <span className="pack-name">{st.name}</span>
                <span className="pack-desc">{st.desc}</span>
              </button>
            );
          })}
        </div>
      </div>
      {showLength && <div className="stack clue-length" style={{ gap: 8 }}>
        <div className="settings-label">{current && current.id === 'questions' ? 'Answer length' : (settings.rounds || []).includes('question') ? 'Clue & answer length' : 'Clue length'}</div>
        <div className="segmented" role="radiogroup" aria-label="How long a clue can be">
          {CLUE_LENGTHS.map((c) => {
            const on = (settings.clueWords || 0) === c.value;
            return (
              <button key={c.value} type="button" role="radio" aria-checked={on} className={'segmented-btn' + (on ? ' on' : '')}
                onClick={() => update({ clueWords: c.value })}>
                <b>{c.label}</b><span>{c.desc}</span>
              </button>
            );
          })}
        </div>
      </div>}
    </div>
  );
}

/* Step 3: word packs and, if the Room Master wants, their own pairs. */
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

      <label className="check-row">
        <input type="checkbox" className="check" checked={useOwn} onChange={(e) => { setUseOwn(e.target.checked); update({ useCustom: e.target.checked }); }} />
        <span className="check-text">
          <b>My own pairs{settings.customPairs.length ? ' (' + settings.customPairs.length + ')' : ''}</b>
          <span className="caption">Inside jokes welcome! Only you see these words.</span>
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
  const [p, setP] = useState({ volume: getVolume() });
  useEffect(() => onSoundChange(setP), []);
  return p;
};

/* PURR FM. The Room Master tunes the room's station (canTune); everyone hears it unless they pick
   their own station on their phone, which only changes what that phone plays. Each phone has its
   own volume. Outside a room (ctx null) it's just this phone's radio. */
export function RadioPanel({ ctx, canTune }) {
  const prefs = useSoundPrefs();
  const code = ctx ? ctx.view.room.code : '';
  const room = ctx ? (ctx.view.room.radio || { station: 'off' }) : null;
  const mine = getMyStation(code);
  const hearing = mine || (room ? room.station : 'off');
  const st = STATIONS.find((x) => x.id === hearing);
  const roomSt = room && STATIONS.find((x) => x.id === room.station);
  const [err, setErr] = useState('');
  const pick = async (id) => {
    if (canTune) { // the Room Master changes the station for the whole room
      setMyStation(code, null);
      const r = (await send('radio:set', { station: id })) || {};
      setErr(r.error || '');
      return;
    }
    setMyStation(code, room && id === room.station ? null : id); // picking the room's station = follow the room again
  };
  const vol = Math.round(prefs.volume * 100);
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
          <div className="fm-desc">{st ? st.desc : 'Pick a station below'}</div>
          <div className={'fm-eq' + (st && vol > 0 ? ' live' : '')} aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} />)}</div>
        </div>
        <div className="fm-dial" aria-hidden="true">
          <span className="fm-needle" style={{ left: st ? 10 + STATIONS.indexOf(st) * 26.6 + '%' : '3%' }} />
        </div>
        <div className="radio-presets" role="radiogroup" aria-label={canTune ? 'Room radio station' : 'Station on this phone'}>
          {[...STATIONS, { id: 'off', freq: 'OFF', name: canTune ? 'No music' : 'Silence' }].map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={hearing === x.id}
              className={'radio-preset' + (x.id === 'off' ? ' off' : '') + (hearing === x.id ? ' on' : '')} onClick={() => pick(x.id)}>
              <b>{x.freq}</b><span>{x.name}</span>
              {room && !canTune && room.station === x.id && <i className="radio-room-tag">ROOM</i>}
            </button>
          ))}
        </div>
        {ctx && (
          canTune
            ? <div className="caption center">You pick the station for the whole room. Players can switch their own phone.</div>
            : mine
              ? (
                <div className="fm-own">
                  <span className="caption">Only your phone. The room is on {roomSt ? roomSt.freq + ' ' + roomSt.name : 'no music'}.</span>
                  <button type="button" className="btn-secondary" onClick={() => setMyStation(code, null)}>Back to room station</button>
                </div>
              )
              : <div className="caption center">You're on the Room Master's station. Pick another to play your own.</div>
        )}
      </div>
      {err && <div role="alert" className="error">{err}</div>}

      <div className="setup-block">
        <label htmlFor="pj-volume" className="setup-q" style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Radio volume on this phone</span><span style={{ color: 'var(--yellow)' }}>{vol}%</span>
        </label>
        <input id="pj-volume" type="range" min="0" max="100" step="5" value={vol} className="volume-slider"
          style={{ '--fill': vol + '%' }} onChange={(e) => setVolume(Number(e.target.value) / 100)} />
      </div>
    </div>
  );
}

const radioChip = (radio) => {
  const st = radio && STATIONS.find((x) => x.id === radio.station);
  return st ? <span className="chip">📻 {st.freq} {st.name}</span> : null;
};

/* The lobby card: what's set for this room. The Room Master can open the setup again. */
export function SettingsSummary({ ctx, onEdit, editLabel = 'Settings' }) {
  const { view, isHost } = ctx;
  const { settings, packs, poolSize, customCount } = view.room;
  const max = settings.maxPlayers || MAX_ROOM;
  const on = packs.filter((p) => settings.packs.includes(p.id));
  const custom = isHost ? settings.customPairs.length : customCount;
  return (
    <div className="settings-summary stack">
      <div style={{ fontWeight: 800, fontSize: 17 }}>Game settings</div>
      <div className="pack-summary">
        <span className="chip">👥 Up to {max} players</span>
        <span className="chip">🎮 {(styleOf(settings.rounds) || { name: 'Custom' }).name}</span>
        {clueLimitOn(settings.rounds) && settings.clueWords > 0 && <span className="chip">✏️ {settings.clueWords === 1 ? '1-word clues' : 'Clues up to 2 words'}</span>}
        {settings.twoUndercovers && max >= TWO_FROM && <span className="chip">🕵️ Two Undercovers at {TWO_FROM}+</span>}
        {on.map((p) => <span key={p.id} className="chip">{p.name}</span>)}
        {settings.useCustom && custom > 0 && <span className="chip">✏️ {custom} custom pair{custom === 1 ? '' : 's'}</span>}
        {radioChip(view.room.radio)}
      </div>
      <div className="caption">{poolSize} word pairs in play.{isHost ? '' : ' The Room Master picks these.'}</div>
      {isHost && onEdit && (
        <button type="button" className="btn-secondary settings-edit" onClick={onEdit} aria-label="Edit game settings">{editLabel}</button>
      )}
    </div>
  );
}
