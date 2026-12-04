/* Little sound effects, made on the fly with Web Audio (no files to download).
   Each phone can turn them off; the choice is remembered. */
const KEY = 'purrjury.sound';
let enabled = localStorage.getItem(KEY) !== 'off';
const listeners = new Set();
let ac = null;

export const soundOn = () => enabled;
export function setSoundOn(on) {
  enabled = !!on;
  localStorage.setItem(KEY, enabled ? 'on' : 'off');
  listeners.forEach((fn) => fn(enabled));
  if (enabled) play('pop');
}
export const onSoundChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

// Volume from 0 to 1 (0.8 is the normal level), remembered per phone.
const VOL_KEY = 'purrjury.volume';
let volume = (() => { const v = parseFloat(localStorage.getItem(VOL_KEY)); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8; })();
let master = null;
export const getVolume = () => volume;
export function setVolume(v) {
  volume = Math.min(1, Math.max(0, Number(v) || 0));
  localStorage.setItem(VOL_KEY, String(volume));
  if (master) master.gain.value = volume * 1.25;
}
const out = (a) => {
  if (!master) { master = a.createGain(); master.gain.value = volume * 1.25; master.connect(a.destination); }
  return master;
};

function ctx() {
  if (!ac) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    ac = new Ctx();
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
// Browsers only allow sound after the first tap: unlock on the first interaction.
if (typeof window !== 'undefined') {
  const unlock = () => { if (enabled) ctx(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

function tone(a, { freq, type = 'triangle', at = 0, dur = 0.15, vol = 0.22, slideTo }) {
  const t = a.currentTime + at;
  const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out(a));
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(a, { at = 0, dur = 0.3, vol = 0.18, from = 400, to = 4000 }) {
  const t = a.currentTime + at;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out(a));
  src.start(t); src.stop(t + dur + 0.02);
}

const SOUNDS = {
  pop: (a) => tone(a, { freq: 660, slideTo: 990, dur: 0.09, vol: 0.15 }),
  whoosh: (a) => noise(a, { dur: 0.45, from: 300, to: 3500, vol: 0.2 }),
  boop: (a) => { tone(a, { freq: 880, dur: 0.12 }); tone(a, { freq: 660, at: 0.14, dur: 0.14 }); },
  turn: (a) => { tone(a, { freq: 523, dur: 0.1 }); tone(a, { freq: 784, at: 0.1, dur: 0.16 }); },
  tick: (a) => tone(a, { freq: 1200, type: 'square', dur: 0.04, vol: 0.06 }),
  drumroll: (a) => { for (let i = 0; i < 22; i++) noise(a, { at: i * 0.055, dur: 0.05, from: 180, to: 260, vol: 0.06 + i * 0.006 }); },
  cymbal: (a) => noise(a, { dur: 0.9, from: 6000, to: 9000, vol: 0.14 }),
  fanfare: (a) => [523, 659, 784, 1047].forEach((f, i) => tone(a, { freq: f, at: i * 0.11, dur: i === 3 ? 0.45 : 0.14, vol: 0.2 })),
  sad: (a) => [392, 370, 349, 262].forEach((f, i) => tone(a, { freq: f, type: 'sawtooth', at: i * 0.22, dur: i === 3 ? 0.6 : 0.2, vol: 0.08 })),
  ding: (a) => { tone(a, { freq: 1319, dur: 0.5, vol: 0.18 }); tone(a, { freq: 1760, at: 0.08, dur: 0.6, vol: 0.12 }); },
  buzz: (a) => tone(a, { freq: 140, type: 'square', dur: 0.4, vol: 0.08 }),
  message: (a) => tone(a, { freq: 880, slideTo: 1320, dur: 0.08, vol: 0.08 }),
};

export function play(name) {
  if (!enabled || !SOUNDS[name]) return;
  try { const a = ctx(); if (a) SOUNDS[name](a); } catch { /* sound is optional */ }
}
