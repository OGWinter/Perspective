import { createSignal } from 'solid-js';
import type { Track } from './types';
import { tracks as builtIn } from '../content/music';
import { store } from './env';

/** One <audio> element for the whole site. Pages and the radio only read these signals, so music survives route changes. */
const el = new Audio(); el.preload = 'none';
const [list, setList] = createSignal<Track[]>(builtIn);
const [index, setIndex] = createSignal(0);
const [playing, setPlaying] = createSignal(false);
const [loading, setLoading] = createSignal(false);
const [time, setTime] = createSignal(0);
const [duration, setDuration] = createSignal(0);
const [volume, setVol] = createSignal(Number(store.get('volume') ?? 0.8));
const [error, setError] = createSignal('');
export { list, index, playing, loading, time, duration, volume, error };
export const current = () => list()[index()] ?? list()[0];
el.volume = volume();

let ctx: AudioContext | null = null, an: AnalyserNode | null = null, fine: AnalyserNode | null = null, loaded = '';
const bins = new Uint8Array(256), blobs = new Map<string, string>();
function graph() {
  if (ctx) { void ctx.resume(); return; }
  try {
    ctx = new AudioContext(); an = ctx.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.72; an.minDecibels = -78; an.maxDecibels = -18;
    const src = ctx.createMediaElementSource(el); src.connect(an); an.connect(ctx.destination);
    fine = ctx.createAnalyser(); fine.fftSize = 8192; fine.smoothingTimeConstant = 0.35; fine.minDecibels = -80; fine.maxDecibels = -15; src.connect(fine);
  } catch { ctx = null; an = null; }
}
/** Real frequency data from the playing track (0–255). All zeros when nothing plays. */
export function spectrum(): Uint8Array { if (an && !el.paused) an.getByteFrequencyData(bins); else for (let i = 0; i < bins.length; i++) bins[i] = bins[i] * 0.9; return bins; }
/** Average level of a slice of the spectrum, 0–1. */
export function level(from: number, to: number) { let s = 0; for (let i = from; i < to; i++) s += bins[i]; return s / (to - from) / 255; }

/** Where the current track is, read straight from the element so fingers and sound stay together. */
export const position = () => el.currentTime;
/** MIDI keys that just got louder, taken from a high-resolution spectrum. Used for files that have no written notes. */
const wide = new Uint8Array(4096), was = new Float32Array(128);
export function heard(): number[] {
  if (!fine || !ctx || el.paused) return []; fine.getByteFrequencyData(wide); const hz = ctx.sampleRate / fine.fftSize, up: [number, number][] = [];
  for (let k = 36; k <= 88; k++) { const f = 440 * 2 ** ((k - 69) / 12) / hz, a = Math.floor(f), v = Math.max(wide[a], wide[a + 1]), side = (wide[Math.max(0, a - 4)] + wide[a + 5]) / 2, rise = v - was[k]; was[k] = was[k] * 0.6 + v * 0.4; if (v > 70 && rise > 16 && v > side * 1.04) up.push([rise, k]); }
  return up.sort((a, b) => b[0] - a[0]).slice(0, 3).map(u => u[1]);
}

/** Fetching into a blob keeps the analyser working even where the page has no origin of its own (sandboxed previews). */
async function resolve(t: Track) {
  if (/^blob:/.test(t.src)) return t.src;
  const hit = blobs.get(t.id); if (hit) return hit;
  try { const r = await fetch(t.src); if (!r.ok) throw new Error(String(r.status)); const u = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'audio/mpeg' })); blobs.set(t.id, u); return u; } catch { return t.src; }
}
let ask = 0;
export async function play(i = index(), l = list()) {
  const t = l[i]; if (!t) return;
  graph(); setError(''); setIndex(i); const me = ++ask;
  if (loaded !== t.id) { el.pause(); setTime(0); setDuration(0); setLoading(true); const src = await resolve(t); if (me !== ask) return; el.src = src; loaded = t.id; }
  try { await el.play(); } catch (e) { if (me === ask && (e as Error).name !== 'AbortError') setError('This track would not play. Try another one.'); }
  if (me === ask) setLoading(false);
}
export const pause = () => { ask++; setLoading(false); el.pause(); };
export const toggle = () => (el.paused ? play() : pause());
export const playId = (id: string) => { const i = list().findIndex(t => t.id === id); if (i >= 0) { if (current().id === id && !el.paused) pause(); else void play(i); } };
const step = (d: number) => { const n = list().length; void play((index() + d + n) % n); };
export const next = () => step(1);
export const prev = () => { if (el.currentTime > 3) { el.currentTime = 0; } else step(-1); };
export const seek = (s: number) => { if (Number.isFinite(el.duration)) { el.currentTime = s; setTime(s); } };
export const setVolume = (v: number) => { el.volume = v; setVol(v); store.set('volume', String(v)); };
/** Files stay in this browser tab. Nothing is uploaded. */
export function addFiles(files: FileList | File[]) {
  const ok = Array.from(files).filter(f => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|flac|m4a|aac|opus)$/i.test(f.name));
  if (!ok.length) { setError('That is not an audio file. Pick an mp3, wav, ogg or flac.'); return; }
  const add = ok.map((f, i): Track => ({ id: `file-${Date.now()}-${i}`, title: f.name.replace(/\.[^.]+$/, ''), artist: 'Your file', src: URL.createObjectURL(f), colors: ['#EDEEE8', '#FF4B14', '#141414'], art: 'file', note: 'Stays on this device' }));
  const l = [...list(), ...add]; setList(l); void play(l.length - add.length, l);
}
el.addEventListener('play', () => setPlaying(true)); el.addEventListener('pause', () => setPlaying(false));
el.addEventListener('timeupdate', () => setTime(el.currentTime)); el.addEventListener('durationchange', () => setDuration(Number.isFinite(el.duration) ? el.duration : 0));
el.addEventListener('ended', next);
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
