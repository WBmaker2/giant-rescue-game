/** 외부 음원 없이 코드로 직접 만든 배경음악과 효과음 */
import { disk } from './disk';
let ctx: AudioContext | null = null, master: GainNode, bus: GainNode | null = null, timer = 0;
export let muted = disk.getItem('muted') === '1';
export function unlock() {
  if (!ctx) { ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination); }
  void ctx.resume();
}
export function setMuted(m: boolean) { muted = m; disk.setItem('muted', m ? '1' : '0'); if (ctx) master.gain.value = m ? 0 : 0.55; }
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

// ---------- 악기 ----------
type Ctx = BaseAudioContext;
const noises = new WeakMap<Ctx, AudioBuffer>();
function noiseOf(c: Ctx) {
  let b = noises.get(c);
  if (!b) { b = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noises.set(c, b); }
  return b;
}
function tone(c: Ctx, out: AudioNode, f: number, at: number, len: number, type: OscillatorType, vol: number, to = f, cutoff = 0, detune = 0) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(f, at); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.005); g.gain.exponentialRampToValueAtTime(0.001, at + len);
  if (cutoff) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.Q.value = 3; l.frequency.setValueAtTime(cutoff, at); l.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.3), at + len); o.connect(l).connect(g); } else o.connect(g);
  g.connect(out); o.start(at); o.stop(at + len + 0.02);
}
function noise(c: Ctx, out: AudioNode, at: number, len: number, vol: number, freq: number, type: BiquadFilterType = 'highpass') {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseOf(c); f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
  s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 0.2); s.stop(at + len);
}

// ---------- 곡: 장난감 도시 ----------
/** 16칸 = 한 마디. 멜로디 숫자는 그 마디 근음에서의 반음 차이, . 은 쉼 */
const MAJ = [0, 4, 7], MIN = [0, 3, 7];
const SONG = {
  bpm: 112, chords: [[60, MAJ], [57, MIN], [65, MAJ], [67, MAJ], [64, MIN], [57, MIN], [62, MIN], [67, MAJ]] as [number, number[]][],
  kick: 'x.....x.x.......', clap: '....x.......x...', hat: '..x...x...x...x.', bass: '0..7..0...7.0...', pluck: '..x..x....x..x..',
  lead: ['7 . 4 . 7 . 12 . . . 11 . 7 . . .', '7 . 3 . 7 . 12 . . . 10 . 7 . . .', '4 . 7 . 9 . 12 . 9 . 7 . 4 . . .', '7 . . 5 4 . 2 . 4 . 7 . . . . .', '3 . 7 . 10 . 7 . 12 . . 10 7 . . .', '3 . . 7 . . 12 . 10 . 7 . 3 . . .', '7 . 3 . 7 . 10 . 12 . 10 . 7 . 3 .', '4 . 7 . 11 . 7 . 12 . . . . . . .'],
};
/** tense: 사고가 난 동안은 드럼을 더해 긴박하게 */
let tense = false;
export function setTense(v: boolean) { tense = v; }
/** 단계마다 조와 빠르기를 바꿔 새로운 느낌을 줍니다. */
let key = 0, bpm = SONG.bpm;
export function setStage(i: number) { key = [0, 2, -3, 5, 3][i] ?? 0; bpm = [112, 116, 104, 122, 130][i] ?? 112; }
function playStep(c: Ctx, out: AudioNode, step: number, at: number, hot: boolean) {
  const s = step % 16, bar = Math.floor(step / 16), [base, chord] = SONG.chords[bar % 8], root = base + key, unit = 15 / bpm, t = at + (s % 2 ? unit * 0.14 : 0);
  if (SONG.kick[s] === 'x' || (hot && s % 4 === 0)) tone(c, out, 150, t, 0.15, 'sine', 0.5, 45);
  if (SONG.clap[s] === 'x') noise(c, out, t, 0.1, 0.16, 1800);
  if (SONG.hat[s] === 'x' || hot) noise(c, out, t, 0.03, s % 4 === 2 ? 0.07 : 0.035, 8000);
  if (SONG.bass[s] !== '.') tone(c, out, hz(root - 24 + Number(SONG.bass[s])), t, unit * 1.8, 'triangle', 0.32);
  if (SONG.pluck[s] === 'x') for (const n of chord) tone(c, out, hz(root + n), t, unit * 1.2, 'triangle', 0.06);
  if (bar >= 2 && bar % 16 < 14) { const n = SONG.lead[bar % 8].split(' ')[s]; if (n !== '.') { const f = hz(root + Number(n) + 12); tone(c, out, f, t, unit * 2.4, 'sine', 0.15); tone(c, out, f * 3, t, unit * 0.7, 'sine', 0.035); } } // 실로폰 소리
}
/** 음성 안내가 나오는 동안 음악을 줄입니다. */
let ducked = false;
export function duck(v: boolean) { ducked = v; if (bus && ctx) bus.gain.setTargetAtTime(v ? 0.2 : 0.8, ctx.currentTime, v ? 0.05 : 0.25); }
function makeBus(c: Ctx, out: AudioNode) { const g = c.createGain(), k = c.createDynamicsCompressor(); g.gain.value = ducked ? 0.2 : 0.8; k.threshold.value = -16; k.ratio.value = 4; g.connect(k).connect(out); return g; }
export function startMusic() {
  if (!ctx || bus) return;
  const c = ctx, out = (bus = makeBus(c, master)); let step = 0, next = c.currentTime + 0.05;
  timer = window.setInterval(() => {
    if (next < c.currentTime - 0.3) next = c.currentTime + 0.05;
    while (next < c.currentTime + 0.15) { playStep(c, out, step++, next, tense); next += 15 / bpm; }
  }, 40);
}
export function stopMusic() { clearInterval(timer); if (bus && ctx) { bus.gain.setTargetAtTime(0, ctx.currentTime, 0.04); const b = bus; setTimeout(() => b.disconnect(), 400); } bus = null; }

// ---------- 이어지는 소리: 물줄기, 불, 다리 흔들림 ----------
type Loop = 'water' | 'fire' | 'rumble';
const loops: Partial<Record<Loop, GainNode>> = {};
function loop(k: Loop) {
  const c = ctx!, len = 2, b = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = b.getChannelData(0); let low = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1; low += (w - low) * (k === 'rumble' ? 0.02 : 0.12);
    d[i] = k === 'water' ? w * 0.5 : k === 'rumble' ? low * 5 * (0.7 + 0.3 * Math.sin(i / c.sampleRate * 6.283 * 7)) : low * 0.5;
  }
  if (k === 'fire') for (let n = 0; n < 46; n++) { const at = Math.floor(Math.random() * (d.length - 900)), v = 0.3 + Math.random() * 0.7; for (let i = 0; i < 700; i++) d[at + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / 90); } // 타닥타닥
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0;
  f.type = k === 'water' ? 'bandpass' : 'lowpass'; f.frequency.value = k === 'water' ? 2600 : k === 'fire' ? 3800 : 260; f.Q.value = 0.6;
  s.connect(f).connect(g).connect(master); s.start(); return g;
}
export function setLoop(k: Loop, vol: number) { if (!ctx) return; if (!loops[k]) { if (!vol) return; loops[k] = loop(k); } loops[k]!.gain.setTargetAtTime(vol, ctx.currentTime, 0.07); }
export function quiet() { for (const k of ['water', 'fire', 'rumble'] as const) setLoop(k, 0); }

// ---------- 효과음 ----------
const T = (f: number, d: number, len: number, type: OscillatorType, vol: number, to = f) => { if (ctx) tone(ctx, master, f, ctx.currentTime + d, len, type, vol, to); };
const N = (len: number, vol: number, freq: number, d = 0) => { if (ctx) noise(ctx, master, ctx.currentTime + d, len, vol, freq); };
export const sfx = {
  alarm() { for (let i = 0; i < 3; i++) { T(740, i * 0.32, 0.15, 'square', 0.09); T(560, i * 0.32 + 0.16, 0.15, 'square', 0.09); } },
  grip() { T(130, 0, 0.18, 'sine', 0.55, 60); N(0.08, 0.2, 900); T(hz(67), 0.04, 0.16, 'triangle', 0.2); },
  slip() { T(260, 0, 0.3, 'triangle', 0.18, 110); },
  honk() { for (const d of [0, 0.16]) { T(440, d, 0.11, 'square', 0.05); T(554, d, 0.11, 'square', 0.05); } },
  pop(n: number) { T(hz(72 + n * 2), 0, 0.14, 'triangle', 0.26); T(hz(79 + n * 2), 0.06, 0.16, 'triangle', 0.2); },
  whistle() { T(1500, 0, 1.3, 'sine', 0.1, 380); },
  block() { T(95, 0, 0.35, 'sine', 0.7, 50); N(0.15, 0.35, 500); T(hz(79), 0, 0.3, 'triangle', 0.22); T(hz(86), 0.05, 0.35, 'triangle', 0.18); },
  crash() { T(110, 0, 0.5, 'sine', 0.7, 32); N(0.5, 0.45, 300); },
  hop(i: number) { T(hz(74 + i * 3), 0, 0.12, 'triangle', 0.2, hz(81 + i * 3)); },
  splash() { N(0.4, 0.25, 1200); },
  hiss() { N(0.9, 0.22, 3000); },
  saved() { [72, 76, 79, 84].forEach((n, i) => T(hz(n), i * 0.08, 0.28, 'triangle', 0.26)); },
  lost() { T(300, 0, 0.5, 'triangle', 0.2, 120); T(220, 0.2, 0.6, 'triangle', 0.16, 90); },
  tick() { T(hz(79), 0, 0.08, 'sine', 0.2); },
  go() { T(hz(72), 0, 0.14, 'triangle', 0.25); T(hz(84), 0.12, 0.3, 'triangle', 0.28); },
  star(i: number) { T(hz(76 + i * 4), 0, 0.4, 'triangle', 0.3); T(hz(88 + i * 4), 0.05, 0.3, 'sine', 0.14); },
  fanfare() { [67, 72, 76, 79, 76, 79, 84].forEach((n, i) => T(hz(n), i * 0.11, 0.32, 'triangle', 0.25)); },
};
