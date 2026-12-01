// Web Audio: synthesised sound effects, and background music that uses OpenArt tracks when present
// (assets/bgm/<key>.mp3) and otherwise falls back to a gentle synthesised loop.
// Track keys (see public/assets/bgm/README.txt and the GDD prompt list)
export type BgmKey = string;
let bgmOn = false;
let sfxOn = true;
let wanted: BgmKey | null = null;
export function setAudioEnabled(o: { bgm: boolean; sfx: boolean }) {
  sfxOn = o.sfx;
  if (bgmOn !== o.bgm) {
    bgmOn = o.bgm;
    if (!bgmOn) stopBgm();
    else if (wanted) {
      const k = wanted;
      currentKey = null;
      playBgm(k);
    }
  }
}
export function stopBgm() {
  currentKey = null;
  musicToken++;
  if (loopTimer) { clearTimeout(loopTimer); loopTimer = null; }
  fadeOutVoices(0.8);
  if (el) {
    el.pause();
    el = null;
  }
  stopSynth();
}
export function pauseAudio(on: boolean) {
  if (!ctx) return;
  if (on) ctx.suspend();
  else ctx.resume();
  if (el) { if (on) el.pause(); else el.play().catch(() => undefined); }
}
// synth fallback mood per track
const MOOD: Record<string, string> = {
  title: 'title', intro: 'title', home_spring: 'spring', home_summer: 'summer', home_autumn: 'autumn', home_winter: 'winter',
  cafe: 'spring', class: 'title', library: 'winter', exam: 'exam', forge: 'forge', quench: 'winter', alchemy: 'forge',
  garden: 'autumn', foundry: 'forge', tournament: 'festival', festival: 'festival', icefest: 'winter', spring: 'winter',
  bond: 'ending', mystery: 'exam', graduation: 'ending', ending: 'ending',
};
export type Sfx = 'page' | 'click' | 'heat' | 'quench' | 'chime' | 'coin' | 'shutter' | 'soft' | 'levelup' | 'wrong' | 'correct';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxGain: GainNode | null = null;
let bgmGain: GainNode | null = null;
let volumes = { bgm: 0.5, sfx: 0.7 };
let currentKey: BgmKey | null = null;
let el: HTMLAudioElement | null = null;
let synthTimer: number | null = null;

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = volumes.sfx;
    sfxGain.connect(master);
    bgmGain = ctx.createGain();
    bgmGain.gain.value = volumes.bgm * 0.35;
    bgmGain.connect(master);
  } catch {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}

export function setVolumes(v: { bgm: number; sfx: number }) {
  volumes = v;
  if (sfxGain) sfxGain.gain.value = v.sfx;
  if (bgmGain) bgmGain.gain.value = v.bgm * 0.35;
  if (el) el.volume = v.bgm;
  if (musicGain) musicGain.gain.value = v.bgm;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.25, when = 0, out?: AudioNode) {
  const c = ensure();
  if (!c || !sfxGain) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out ?? sfxGain);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur: number, filterType: BiquadFilterType, freq: number, vol = 0.3) {
  const c = ensure();
  if (!c || !sfxGain) return;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = filterType;
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(sfxGain);
  src.start();
}

export function sfx(kind: Sfx) {
  if (!sfxOn || !ensure()) return;
  switch (kind) {
    case 'page': tone(660, 0.05, 'sine', 0.06); break;
    case 'click': tone(880, 0.06, 'triangle', 0.12); break;
    case 'heat': noise(0.9, 'lowpass', 600, 0.35); tone(110, 0.8, 'sawtooth', 0.05); break;
    case 'quench': noise(1.2, 'highpass', 2500, 0.4); break;
    case 'chime': tone(1046, 0.4, 'sine', 0.18); tone(1568, 0.5, 'sine', 0.1, 0.06); break;
    case 'coin': tone(1318, 0.08, 'square', 0.08); tone(1760, 0.18, 'square', 0.08, 0.07); break;
    case 'shutter': noise(0.08, 'bandpass', 3000, 0.4); break;
    case 'soft': tone(523, 0.5, 'sine', 0.1); break;
    case 'levelup': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.14, i * 0.09)); break;
    case 'correct': [784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.16, i * 0.1)); break;
    case 'wrong': tone(220, 0.35, 'sawtooth', 0.1); tone(196, 0.4, 'sawtooth', 0.08, 0.15); break;
  }
}

// --------------------------------------------------------------- background music

const PROGRESSIONS: Record<string, { chords: number[][]; bpm: number; wave: OscillatorType }> = {
  title: { chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], bpm: 70, wave: 'sine' },
  spring: { chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], bpm: 92, wave: 'triangle' },
  summer: { chords: [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]], bpm: 100, wave: 'triangle' },
  autumn: { chords: [[57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 56, 59]], bpm: 84, wave: 'triangle' },
  winter: { chords: [[52, 55, 59], [48, 52, 55], [50, 53, 57], [47, 50, 54]], bpm: 72, wave: 'sine' },
  forge: { chords: [[45, 52, 57], [43, 50, 55], [41, 48, 53], [43, 50, 55]], bpm: 96, wave: 'sawtooth' },
  exam: { chords: [[50, 53, 57], [50, 53, 56], [48, 52, 55], [47, 50, 53]], bpm: 110, wave: 'square' },
  festival: { chords: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]], bpm: 120, wave: 'square' },
  ending: { chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], bpm: 66, wave: 'sine' },
};

const mtof = (n: number) => 440 * 2 ** ((n - 69) / 12);

function stopSynth() {
  if (synthTimer != null) window.clearInterval(synthTimer);
  synthTimer = null;
}

function startSynth(key: BgmKey) {
  stopSynth();
  const c = ensure();
  if (!c || !bgmGain) return;
  const p = PROGRESSIONS[MOOD[key] ?? 'title'] ?? PROGRESSIONS.title;
  const beat = 60 / p.bpm;
  let step = 0;
  const play = () => {
    const chord = p.chords[Math.floor(step / 4) % p.chords.length];
    if (step % 4 === 0) chord.forEach((n) => tone(mtof(n), beat * 3.8, 'sine', 0.05, 0, bgmGain!));
    const arp = chord[step % chord.length] + 12;
    tone(mtof(arp), beat * 0.9, p.wave, p.wave === 'sine' ? 0.06 : 0.025, 0, bgmGain!);
    step++;
  };
  play();
  synthTimer = window.setInterval(play, beat * 1000);
}

// ---------------------------------------------------------------- music: seamless crossfade loop
// Generated tracks end with an outro, so a plain <audio loop> would jump. Each track is decoded once,
// its leading and trailing silence is trimmed, and the next pass starts XF seconds before the current
// one ends, with equal-power fades, so the loop is continuous. Optional per-track loop points can be
// supplied in assets/bgm/loops.json as { "title": { "start": 2.1, "end": 112.4 } }.
const XF = 4;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let loopPoints: Record<string, { start?: number; end?: number }> | null = null;
let musicGain: GainNode | null = null;
let voice: { key: string; src: AudioBufferSourceNode; g: GainNode }[] = [];
let loopTimer: number | null = null;
let musicToken = 0;

function load(key: string): Promise<AudioBuffer | null> {
  const c = ensure();
  if (!c) return Promise.resolve(null);
  let p = buffers.get(key);
  if (!p) {
    p = fetch(`assets/bgm/${key}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .catch(() => null);
    buffers.set(key, p);
  }
  return p;
}

function bounds(key: string, b: AudioBuffer): [number, number] {
  const lp = loopPoints?.[key];
  const d = b.getChannelData(0);
  const sr = b.sampleRate;
  const thr = 0.004;
  let i0 = 0;
  while (i0 < d.length && Math.abs(d[i0]) < thr) i0++;
  let i1 = d.length - 1;
  while (i1 > i0 && Math.abs(d[i1]) < thr) i1--;
  return [lp?.start ?? i0 / sr, lp?.end ?? i1 / sr];
}

function fadeOutVoices(sec: number) {
  const c = ctx;
  if (!c) return;
  const t = c.currentTime;
  for (const v of voice) {
    v.g.gain.cancelScheduledValues(t);
    v.g.gain.setValueAtTime(v.g.gain.value, t);
    v.g.gain.linearRampToValueAtTime(0, t + sec);
    try { v.src.stop(t + sec + 0.05); } catch { /* already stopped */ }
  }
  voice = [];
}

function playLoop(key: string, b: AudioBuffer, token: number) {
  const c = ctx!;
  if (!musicGain) {
    musicGain = c.createGain();
    musicGain.gain.value = volumes.bgm;
    musicGain.connect(master!);
  }
  const [s0, s1] = bounds(key, b);
  const len = s1 - s0;
  const xf = Math.min(XF, len * 0.15);
  const pass = (when: number, fadeIn: number) => {
    if (token !== musicToken) return;
    const src = c.createBufferSource();
    src.buffer = b;
    const g = c.createGain();
    src.connect(g).connect(musicGain!);
    // equal-power curves for the crossfade
    const N = 32;
    const up = new Float32Array(N), down = new Float32Array(N);
    for (let i = 0; i < N; i++) { up[i] = Math.sin((i / (N - 1)) * Math.PI / 2); down[i] = Math.cos((i / (N - 1)) * Math.PI / 2); }
    g.gain.setValueAtTime(0, when);
    g.gain.setValueCurveAtTime(up, when, Math.max(0.05, fadeIn));
    g.gain.setValueCurveAtTime(down, when + len - xf, xf);
    src.start(when, s0, len + 0.05);
    voice.push({ key, src, g });
    src.onended = () => { voice = voice.filter((v) => v.src !== src); };
    // schedule the next pass a little ahead of its start
    const next = when + len - xf;
    const ms = Math.max(0, (next - c.currentTime - 1.5) * 1000);
    loopTimer = window.setTimeout(() => pass(next, xf), ms);
  };
  pass(c.currentTime + 0.05, voice.length ? 1.5 : 1.0);
}

export function playBgm(key: BgmKey) {
  wanted = key;
  if (!bgmOn) return;
  if (key === currentKey) return;
  currentKey = key;
  const token = ++musicToken;
  if (loopTimer) { clearTimeout(loopTimer); loopTimer = null; }
  if (el) { el.pause(); el = null; }
  stopSynth();
  fadeOutVoices(1.5);
  const c = ensure();
  if (!c) return;
  const lp = loopPoints
    ? Promise.resolve()
    : fetch('assets/bgm/loops.json').then((r) => (r.ok ? r.json() : {})).then((j) => { loopPoints = j; }).catch(() => { loopPoints = {}; });
  lp.then(() => load(key)).then((b) => {
    if (token !== musicToken || currentKey !== key) return;
    if (b) playLoop(key, b, token);
    else startSynth(key);
  });
}
