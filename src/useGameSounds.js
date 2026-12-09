import { useEffect, useRef } from 'react';
import { play, tuneRadio, getMyStation, onSoundChange } from './sound.js';
import { useState } from 'react';

/* Sounds for what happens in the room, worked out from each new state so every phone hears them:
   someone joins (meow), gets ready (boing), the game starts (slide whistle), a clue lands (blip),
   a vote is locked (bonk), a drawing or answer is handed in (blip) and clue reactions
   (🕵️ sus! is a vine boom, 💨 is a fart, of course).
   Also keeps this phone tuned to the room radio, and gives every button tap a little pop. */
const REACTION_SOUNDS = { '🕵️': 'vineboom', '😂': 'honk', '🤔': 'boing', '🤨': 'vineboom', '🔥': 'whoosh', '💨': 'fart' };

const snapshot = (view) => {
  if (!view || !view.room) return null;
  const g = view.game;
  const reactions = {};
  if (g && g.reactions) Object.values(g.reactions).forEach((byEmoji) => Object.entries(byEmoji).forEach(([e, ids]) => { reactions[e] = (reactions[e] || 0) + ids.length; }));
  return {
    code: view.room.code,
    screen: view.screen,
    players: view.room.players.length,
    ready: view.room.players.filter((p) => p.ready).length,
    clues: g && g.clues ? g.clues.length : 0,
    votes: g && g.votedIds ? g.votedIds.length : 0,
    handedIn: g && g.submittedIds ? g.submittedIds.length : 0,
    reactions,
  };
};

export default function useGameSounds(view) {
  const prev = useRef(null);
  useEffect(() => {
    const now = snapshot(view);
    const before = prev.current;
    prev.current = now;
    if (!now || !before || before.code !== now.code) return;
    if (now.screen === 'lobby' && now.players > before.players) play('meow');
    else if (now.screen === 'lobby' && now.ready > before.ready) play('boing');
    if (before.screen === 'lobby' && now.screen === 'reveal') play('slide');
    if (now.screen === before.screen) {
      if (now.clues > before.clues) play('blip');
      if (now.votes > before.votes) play('bonk');
      if (now.handedIn > before.handedIn) play('blip');
    }
    for (const [e, n] of Object.entries(now.reactions)) if (n > (before.reactions[e] || 0) && REACTION_SOUNDS[e]) { play(REACTION_SOUNDS[e]); break; }
  }, [view]);

  // the room radio: the Room Master's station, in step on every phone, unless this phone picked its own
  const code = view && view.room ? view.room.code : '';
  const [, bump] = useState(0);
  useEffect(() => onSoundChange(() => bump((n) => n + 1)), []);
  const roomRadio = view && view.room && view.room.radio;
  const own = view === undefined ? null : getMyStation(code);
  const station = own || (roomRadio ? roomRadio.station : null);
  const since = roomRadio ? roomRadio.since : 0;
  const offset = useRef(0);
  if (view && view.serverNow) offset.current = view.serverNow - Date.now();
  useEffect(() => {
    tuneRadio(station ? { station, since, offset: offset.current } : null);
  }, [station, since]);
  useEffect(() => () => tuneRadio(null), []);

  // a soft pop on every candy button tap
  useEffect(() => {
    const onClick = (e) => {
      const b = e.target.closest && e.target.closest('.btn, .btn-secondary, .pack-card, .segmented-btn, .stepper-btn, .radio-preset, .clue-picker button');
      if (b && !b.disabled) play('pop');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
}
