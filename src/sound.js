/* Everything you hear, made on the fly with Web Audio (no files to download):
   - sound effects (taps, turns, the vote drama and silly cartoon noises), on or off per phone
   - the room radio: little music loops the Room Master picks. Every phone plays the same
     station in step (timed from the server's clock); each phone has its own on/off and volume. */

const VOL_KEY = 'purrjury.volume';
const PAUSE_KEY = 'purrjury.radioPaused'; // this phone paused the radio (the FM button)
const MINE_KEY = 'purrjury.myStation'; // { code, station }: this phone's own station for a room ('' = no room)
const readVol = () => { const v = parseFloat(localStorage.getItem(VOL_KEY)); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5; };

const sfxOn = true;  // sound effects are part of the game: always on
const musicOn = true; // the radio is turned off with its OFF preset or the volume
let volume = readVol();
let paused = localStorage.getItem(PAUSE_KEY) === '1';
let mine = (() => { try { return JSON.parse(localStorage.getItem(MINE_KEY)) || null; } catch { return null; } })();
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn({ volume, mine, ...radioStatus() }));
export const onSoundChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/* This phone's own station: players can listen to something other than the Room Master's pick.
   null = follow the room. Kept per room code, so a new room starts on the room's station. */
export const getMyStation = (code) => (mine && mine.code === (code || '') ? mine.station : null);
export function setMyStation(code, station) {
  mine = station ? { code: code || '', station } : null;
  if (mine) localStorage.setItem(MINE_KEY, JSON.stringify(mine)); else localStorage.removeItem(MINE_KEY);
  if (paused && station && station !== 'off') { setRadioPaused(false); return; } // picking a station plays it
  emit();
}
/* Pause / play the radio on this phone only. Playing again picks the station up in step with the room. */
export function setRadioPaused(p) {
  paused = !!p;
  localStorage.setItem(PAUSE_KEY, paused ? '1' : '0');
  if (paused) stopRadio();
  else {
    ctx(); // this is a tap, so audio may start now
    if (volume === 0) setVolume(0.5);
    startRadioIfWaiting();
  }
  emit();
}
export const getVolume = () => volume;
export function setVolume(v) {
  volume = Math.min(1, Math.max(0, Number(v) || 0));
  localStorage.setItem(VOL_KEY, String(volume));
  applyMusicGain();
  emit();
}

/* ---------- the audio graph ---------- */
let ac = null;
let sfxBus = null;
let musicBus = null;
const debug = { played: [] }; // lets the browser checks see what played
if (typeof window !== 'undefined') window.__pjAudio = debug;

function ctx() {
  if (!ac) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    ac = new Ctx();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 4;
    comp.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.gain.value = 1; sfxBus.connect(comp);
    musicBus = ac.createGain(); musicBus.connect(comp);
    applyMusicGain();
    debug.ctx = ac; debug.sfxBus = sfxBus; debug.musicBus = musicBus;
    ac.onstatechange = () => { startRadioIfWaiting(); emit(); };
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
function applyMusicGain() {
  if (!musicBus) return;
  const target = musicOn ? volume * 0.6 : 0;
  musicBus.gain.setTargetAtTime(target, ac.currentTime, 0.08);
}

/* Browsers only allow sound after a tap. Every tap makes sure audio is running; on iPhones the
   silent loop below also lets sound play when the ringer switch is on silent. */
let silentEl = null;
function silentWav() {
  const n = 800; const buf = new ArrayBuffer(44 + n * 2); const d = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, 8000, true); d.setUint32(28, 16000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
  w(36, 'data'); d.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function unlock() {
  const a = ctx();
  if (!a) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* Safari only */ }
  if (!silentEl) {
    try {
      silentEl = new Audio(silentWav());
      silentEl.loop = true; silentEl.setAttribute('playsinline', '');
      silentEl.play().catch(() => { silentEl = null; });
    } catch { silentEl = null; }
  }
  const b = a.createBuffer(1, 1, 22050); const s = a.createBufferSource(); s.buffer = b; s.connect(a.destination); s.start(0);
  startRadioIfWaiting();
}
if (typeof window !== 'undefined') {
  ['pointerdown', 'touchend', 'keydown'].forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));
}

/* ---------- building blocks ---------- */
function tone(a, { freq, type = 'triangle', at = 0, dur = 0.15, vol = 0.3, slideTo, out = sfxBus, attack = 0.012, vibrato }) {
  const t = a.currentTime + at;
  const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  if (vibrato) {
    const l = a.createOscillator(); const lg = a.createGain();
    l.frequency.value = vibrato.rate; lg.gain.value = vibrato.depth;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.05);
  return o;
}
let noiseBuf = null;
function noiseBuffer(a) {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
function noise(a, { at = 0, dur = 0.3, vol = 0.25, from = 400, to = 4000, type = 'bandpass', q = 1.2, out = sfxBus, attackFrac = 0.3 }) {
  const t = a.currentTime + at;
  const src = a.createBufferSource(); src.buffer = noiseBuffer(a);
  const f = a.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.max(0.003, dur * attackFrac)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

/* ---------- sound effects ---------- */
const SOUNDS = {
  pop: (a) => tone(a, { freq: 520, slideTo: 1100, dur: 0.08, vol: 0.28, type: 'sine' }),
  blip: (a) => tone(a, { freq: 990, slideTo: 1480, dur: 0.07, vol: 0.2, type: 'square' }),
  whoosh: (a) => noise(a, { dur: 0.45, from: 300, to: 3500, vol: 0.35 }),
  boop: (a) => { tone(a, { freq: 880, dur: 0.12 }); tone(a, { freq: 660, at: 0.14, dur: 0.14 }); },
  turn: (a) => { tone(a, { freq: 523, dur: 0.12, vol: 0.35 }); tone(a, { freq: 784, at: 0.11, dur: 0.12, vol: 0.35 }); tone(a, { freq: 1047, at: 0.22, dur: 0.22, vol: 0.35 }); },
  tick: (a) => tone(a, { freq: 1200, type: 'square', dur: 0.04, vol: 0.12 }),
  drumroll: (a) => { for (let i = 0; i < 22; i++) noise(a, { at: i * 0.055, dur: 0.05, from: 180, to: 260, vol: 0.1 + i * 0.012, attackFrac: 0.1 }); },
  cymbal: (a) => noise(a, { dur: 1.1, from: 6000, to: 9000, vol: 0.3, attackFrac: 0.02 }),
  fanfare: (a) => [523, 659, 784, 1047].forEach((f, i) => tone(a, { freq: f, type: 'square', at: i * 0.11, dur: i === 3 ? 0.5 : 0.14, vol: 0.18 })),
  // wah wah wah wahhh
  sad: (a) => [294, 277, 262, 247].forEach((f, i) => {
    const o = tone(a, { freq: f, type: 'sawtooth', at: i * 0.32, dur: i === 3 ? 1.1 : 0.3, vol: 0.16, vibrato: i === 3 ? { rate: 6, depth: 6 } : null });
    if (i === 3) o.frequency.exponentialRampToValueAtTime(f * 0.94, a.currentTime + i * 0.32 + 1.1);
  }),
  ding: (a) => { tone(a, { freq: 1319, dur: 0.6, vol: 0.3, type: 'sine' }); tone(a, { freq: 1760, at: 0.09, dur: 0.7, vol: 0.22, type: 'sine' }); },
  buzz: (a) => tone(a, { freq: 140, type: 'square', dur: 0.45, vol: 0.14 }),
  message: (a) => tone(a, { freq: 880, slideTo: 1320, dur: 0.08, vol: 0.16, type: 'sine' }),
  // the cartoon pack
  fart: (a) => {
    const t = a.currentTime; const dur = rand(0.45, 0.85); const base = rand(70, 110);
    const o = a.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * rand(0.55, 0.8), t + dur);
    const flutter = a.createOscillator(); const fg = a.createGain();
    flutter.type = 'square'; flutter.frequency.setValueAtTime(rand(18, 28), t); flutter.frequency.linearRampToValueAtTime(rand(9, 14), t + dur);
    fg.gain.value = base * 0.45; flutter.connect(fg).connect(o.frequency);
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 6;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.03);
    g.gain.setValueAtTime(0.9, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(sfxBus);
    o.start(t); flutter.start(t); o.stop(t + dur + 0.05); flutter.stop(t + dur + 0.05);
    noise(a, { dur: dur * 0.9, from: 300, to: 160, vol: 0.18, type: 'lowpass', q: 3 });
  },
  boing: (a) => tone(a, { freq: 160, slideTo: 480, dur: 0.5, vol: 0.4, type: 'sine', vibrato: { rate: 16, depth: 55 } }),
  slide: (a) => tone(a, { freq: 380, slideTo: 1700, dur: 0.55, vol: 0.3, type: 'sine', vibrato: { rate: 7, depth: 12 } }),
  slidedown: (a) => tone(a, { freq: 1500, slideTo: 300, dur: 0.55, vol: 0.3, type: 'sine', vibrato: { rate: 7, depth: 12 } }),
  honk: (a) => [0, 0.2].forEach((at) => {
    [370, 377, 555].forEach((f) => tone(a, { freq: f, slideTo: f * 0.92, type: 'square', at, dur: 0.16, vol: 0.1, attack: 0.005 }));
  }),
  vineboom: (a) => {
    tone(a, { freq: 110, slideTo: 38, dur: 1.4, vol: 0.9, type: 'sine', attack: 0.004 });
    tone(a, { freq: 220, slideTo: 70, dur: 0.6, vol: 0.4, type: 'triangle', attack: 0.004 });
    noise(a, { dur: 0.25, from: 900, to: 120, vol: 0.4, type: 'lowpass', attackFrac: 0.02 });
  },
  meow: (a) => {
    const t = a.currentTime;
    const o = a.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(820, t + 0.18); o.frequency.linearRampToValueAtTime(470, t + 0.55);
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2200, t + 0.2); f.frequency.linearRampToValueAtTime(800, t + 0.55);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
    o.connect(f).connect(g).connect(sfxBus); o.start(t); o.stop(t + 0.62);
  },
  bonk: (a) => { tone(a, { freq: 760, slideTo: 180, dur: 0.12, vol: 0.45, type: 'sine', attack: 0.003 }); noise(a, { dur: 0.05, from: 2500, to: 1800, vol: 0.3, attackFrac: 0.05 }); },
  airhorn: (a) => [0, 0.28, 0.56].forEach((at, i) => {
    [440, 446, 554].forEach((f) => tone(a, { freq: f, type: 'sawtooth', at, dur: i === 2 ? 0.6 : 0.22, vol: 0.09, attack: 0.01 }));
  }),
  scratch: (a) => { noise(a, { dur: 0.16, from: 2400, to: 400, vol: 0.5, q: 3 }); noise(a, { at: 0.17, dur: 0.2, from: 500, to: 2600, vol: 0.45, q: 3 }); },
};
export const FUNNY = ['fart', 'boing', 'vineboom', 'honk', 'slide', 'meow', 'bonk', 'airhorn', 'scratch', 'sad'];

export function play(name) {
  if (!sfxOn || !SOUNDS[name]) return;
  try {
    const a = ctx();
    if (!a) return;
    SOUNDS[name](a);
    debug.played.push(name); if (debug.played.length > 50) debug.played.shift();
  } catch { /* sound is optional */ }
}

/* ---------- the room radio ---------- */
export const STATIONS = [
  { id: 'lofi', freq: '88.1', name: 'Lo-fi Purr', desc: 'Chill beats to be sus to' },
  { id: 'chip', freq: '92.5', name: 'Chiptune Chase', desc: '8-bit, fast and frantic' },
  { id: 'jazz', freq: '97.3', name: 'Sneaky Jazz', desc: 'Tiptoe bass for liars' },
  { id: 'bounce', freq: '101.9', name: 'Cartoon Bounce', desc: 'Bouncy, silly, sunny' },
];

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function seeded(seed) { // mulberry32: the same "random" notes on every phone
  let s = seed >>> 0;
  return () => { s += 0x6d2b79f5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// music instruments, all into the music bus, at an exact time
function mNote(a, t, { midi, dur, type = 'triangle', vol = 0.2, cutoff = 2400, attack = 0.01, detune = 0 }) {
  const o = a.createOscillator(); o.type = type; o.frequency.value = mtof(midi); o.detune.value = detune;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(musicBus); o.start(t); o.stop(t + dur + 0.05);
}
function mKick(a, t, vol = 0.8) {
  const o = a.createOscillator(); const g = a.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g).connect(musicBus); o.start(t); o.stop(t + 0.35);
}
function mNoise(a, t, { dur, vol, type = 'highpass', freq = 7000, q = 0.8 }) {
  const s = a.createBufferSource(); s.buffer = noiseBuffer(a);
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(musicBus); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
}
const snare = (a, t, vol = 0.3) => { mNoise(a, t, { dur: 0.16, vol, type: 'bandpass', freq: 1900, q: 0.7 }); mNote(a, t, { midi: 54, dur: 0.08, vol: vol * 0.5, type: 'triangle' }); };
const hat = (a, t, vol = 0.08) => mNoise(a, t, { dur: 0.04, vol });
const chord = (a, t, notes, opts) => notes.forEach((m, i) => mNote(a, t + (opts.strum || 0) * i, { ...opts, midi: m }));

const C = { // chords as MIDI notes
  Fmaj7: [53, 57, 60, 64], Em7: [52, 55, 59, 62], Dm7: [50, 53, 57, 60], Cmaj7: [48, 52, 55, 59],
  Am: [57, 60, 64], F: [53, 57, 60], C: [48, 52, 55], G: [55, 59, 62],
  Dm6: [50, 53, 57, 59], Gm6: [55, 58, 62, 64], A7: [57, 61, 64, 67], Bb7: [58, 62, 65, 68],
};
const PENTA_C = [72, 74, 76, 79, 81, 84];
const PENTA_A = [69, 72, 74, 76, 79, 81];
const D_MINOR_BLUES = [62, 65, 67, 68, 69, 72, 74];

const SONGS = {
  lofi: {
    bpm: 76, swing: 0.2, prog: ['Fmaj7', 'Em7', 'Dm7', 'Cmaj7'],
    step(a, t, s, ch, rnd, dur) {
      if (s === 0 || s === 7 || s === 10) mKick(a, t, s === 0 ? 0.7 : 0.45);
      if (s === 4 || s === 12) snare(a, t, 0.18);
      if (s % 2 === 0) hat(a, t, s % 4 === 0 ? 0.05 : 0.03);
      if (s === 0) chord(a, t, C[ch], { dur: dur * 15, type: 'sine', vol: 0.09, cutoff: 1400, attack: 0.08, strum: 0.02 });
      if (s === 0) mNote(a, t, { midi: C[ch][0] - 12, dur: dur * 7, type: 'sine', vol: 0.32, cutoff: 600 });
      if (s === 8) mNote(a, t, { midi: C[ch][2] - 24, dur: dur * 6, type: 'sine', vol: 0.26, cutoff: 600 });
      if (s % 2 === 0 && s > 0 && rnd() < 0.28) mNote(a, t, { midi: PENTA_C[Math.floor(rnd() * PENTA_C.length)], dur: dur * 3, type: 'sine', vol: 0.11, cutoff: 3000 });
      if (rnd() < 0.15) mNoise(a, t, { dur: 0.01, vol: 0.03, freq: 3000 }); // vinyl crackle
    },
  },
  chip: {
    bpm: 140, swing: 0, prog: ['Am', 'F', 'C', 'G'],
    step(a, t, s, ch, rnd, dur) {
      if (s === 0 || s === 8 || s === 11) mKick(a, t, 0.75);
      if (s === 4 || s === 12) mNoise(a, t, { dur: 0.1, vol: 0.2, type: 'bandpass', freq: 2500, q: 0.6 });
      hat(a, t, 0.03);
      const notes = C[ch];
      mNote(a, t, { midi: notes[s % notes.length] + 12 + (s >= 8 ? 12 : 0), dur: dur * 0.9, type: 'square', vol: 0.045, cutoff: 5000, attack: 0.003 });
      if (s % 2 === 0) mNote(a, t, { midi: notes[0] - 24 + (s % 4 === 2 ? 12 : 0), dur: dur * 1.6, type: 'triangle', vol: 0.3, cutoff: 1500, attack: 0.003 });
      if (s % 2 === 0 && rnd() < 0.35) mNote(a, t, { midi: PENTA_A[Math.floor(rnd() * PENTA_A.length)] + 12, dur: dur * 1.8, type: 'square', vol: 0.05, cutoff: 4000, attack: 0.003 });
    },
  },
  jazz: {
    bpm: 112, swing: 0.33, prog: ['Dm6', 'Gm6', 'A7', 'Dm6'],
    step(a, t, s, ch, rnd, dur, nextCh) {
      if (s % 4 === 0) { // walking bass, leading to the next chord on the last beat
        const n = C[ch];
        const pick = s === 0 ? n[0] : s === 12 ? C[nextCh][0] + (rnd() < 0.5 ? 1 : -1) : n[1 + Math.floor(rnd() * (n.length - 1))];
        mNote(a, t, { midi: (pick % 12) + 36, dur: dur * 3.4, type: 'triangle', vol: 0.4, cutoff: 900, attack: 0.008 });
      }
      if (s % 4 === 0) hat(a, t, 0.045);
      if (s === 6 || s === 14) mNoise(a, t, { dur: 0.18, vol: 0.05, freq: 8000 });
      if (s === 4 || s === 12) mNoise(a, t, { dur: 0.12, vol: 0.06, type: 'bandpass', freq: 2500 });
      if (s === 6 || (s === 14 && rnd() < 0.5)) chord(a, t, C[ch].map((m) => m + 12), { dur: dur * 1.2, type: 'sine', vol: 0.06, cutoff: 2000, attack: 0.01 });
      if (s % 2 === 0 && rnd() < 0.22) mNote(a, t, { midi: D_MINOR_BLUES[Math.floor(rnd() * D_MINOR_BLUES.length)], dur: dur * 0.9, type: 'triangle', vol: 0.13, cutoff: 2600, attack: 0.005 });
    },
  },
  bounce: {
    bpm: 118, swing: 0.12, prog: ['C', 'G', 'Am', 'F'],
    step(a, t, s, ch, rnd, dur) {
      const n = C[ch];
      if (s === 0 || s === 8) mNote(a, t, { midi: n[0] - 24, dur: dur * 2.5, type: 'triangle', vol: 0.4, cutoff: 800, attack: 0.005 });
      if (s === 4 || s === 12) mNote(a, t, { midi: n[2] - 24, dur: dur * 2.5, type: 'triangle', vol: 0.35, cutoff: 800, attack: 0.005 });
      if ([2, 6, 10, 14].includes(s)) chord(a, t, n.map((m) => m + 12), { dur: dur * 1.1, type: 'triangle', vol: 0.07, cutoff: 3500, attack: 0.003, strum: 0.012 });
      if (s === 0 || s === 8) mKick(a, t, 0.5);
      if (s === 4 || s === 12) snare(a, t, 0.14);
      if (s % 2 === 0 && rnd() < 0.3) {
        const o = mtof(PENTA_C[Math.floor(rnd() * PENTA_C.length)] + 12);
        const osc = a.createOscillator(); osc.type = 'sine'; osc.frequency.value = o;
        const l = a.createOscillator(); const lg = a.createGain(); l.frequency.value = 6; lg.gain.value = 8; l.connect(lg).connect(osc.frequency);
        const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 3);
        osc.connect(g).connect(musicBus); osc.start(t); l.start(t); osc.stop(t + dur * 3 + 0.05); l.stop(t + dur * 3 + 0.05);
      }
    },
  },
};

const radio = { want: null, timer: null, next: 0, nextTime: 0, song: null, key: '' };
debug.radio = radio;

/* Tune this phone to the room's station. tuning = { station, since, offset } or null (leave). */
export function tuneRadio(tuning) {
  const key = tuning && tuning.station && tuning.station !== 'off' ? tuning.station + '@' + tuning.since : '';
  radio.want = key ? tuning : null;
  if (key === radio.key) { emit(); return; }
  stopRadio();
  if (key) startRadioIfWaiting();
}
function stopRadio() { const was = !!radio.timer; clearInterval(radio.timer); radio.timer = null; radio.key = ''; radio.song = null; if (was) emit(); }
/* What this phone's radio is doing, for the FM play/pause button.
   station: the one tuned in (playing or paused), null when the radio is off. */
export function radioStatus() {
  const id = radio.key ? radio.key.split('@')[0] : radio.want ? radio.want.station : null;
  return { playing: !!(radio.timer && ac && ac.state === 'running' && volume > 0), paused, station: STATIONS.find((x) => x.id === id) || null };
}
function startRadioIfWaiting() {
  const w = radio.want;
  if (!w || paused || radio.timer || !ac || ac.state !== 'running') return;
  const song = SONGS[w.station];
  if (!song) return;
  radio.song = song; radio.key = w.station + '@' + w.since;
  const stepDur = 60 / song.bpm / 4;
  const songPos = () => (Date.now() + (w.offset || 0) - w.since) / 1000; // seconds into the station, same on every phone
  const pos = Math.max(0, songPos());
  radio.next = Math.ceil(pos / stepDur);
  radio.nextTime = ac.currentTime + (radio.next * stepDur - pos);
  const seedBase = w.station.length * 7919 + (w.since % 100000);
  const tick = () => {
    if (ac.state !== 'running') return;
    if (radio.nextTime < ac.currentTime - 0.5) { // phone slept: jump back in step
      const p = Math.max(0, songPos()); radio.next = Math.ceil(p / stepDur); radio.nextTime = ac.currentTime + (radio.next * stepDur - p);
    }
    while (radio.nextTime < ac.currentTime + 0.2) {
      const s = radio.next % 16; const bar = Math.floor(radio.next / 16);
      const ch = song.prog[bar % song.prog.length]; const nextCh = song.prog[(bar + 1) % song.prog.length];
      const rnd = seeded(seedBase + radio.next * 31);
      const swingDelay = s % 2 === 1 ? song.swing * stepDur : 0;
      try { song.step(ac, radio.nextTime + swingDelay, s, ch, rnd, stepDur, nextCh); } catch { /* keep playing */ }
      radio.next += 1; radio.nextTime += stepDur;
    }
  };
  tick();
  radio.timer = setInterval(tick, 40);
  emit();
}
