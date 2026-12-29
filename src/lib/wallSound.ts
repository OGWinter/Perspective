import { site } from '../site.config';
import { volume } from './audio';

/* The sound of the wall, synthesised live. Mood: a mass that is already there, trembling, and a place you are walking toward.
   Nothing is a loop: slow swells run on unrelated periods and every small event is thrown at random.
   `composeWall` only needs a BaseAudioContext, so the same graph renders offline for measuring.
   Set site.wallSound to an audio file of your own to play that instead. */
export interface WallSound { near(v: number): void; step(run: boolean): void; burst(v: number, pan: number): void; swell(v: number, pan: number): void; crash(): void; mute(m: boolean): void; stop(): void }

const TAU = Math.PI * 2;
function composeWall(ctx: BaseAudioContext, dest: AudioNode, rnd: () => number = Math.random) {
  let close = 0, over = false; const R = (a: number, b: number) => a + rnd() * (b - a);
  const gain = (v: number, to: AudioNode | AudioParam) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to as AudioNode); return g; };
  const filt = (type: BiquadFilterType, f: number, q: number, to: AudioNode, db = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; b.connect(to); return b; };
  const pan = (v: number, to: AudioNode) => { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, v)); p.connect(to); return p; };
  /** An oscillator that starts somewhere inside its cycle, so slow movements never line up at zero. */
  const osc = (f: number, to: AudioNode | AudioParam, type: OscillatorType = 'sine') => { const o = ctx.createOscillator(), a = rnd() * TAU; if (type === 'sine') o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, Math.cos(a)]), new Float32Array([0, Math.sin(a)]), { disableNormalization: true })); else o.type = type; o.frequency.value = f; o.connect(to as AudioNode); o.start(); return o; };
  const noiseBuf = (s: number, brown = 0) => { const n = Math.floor(ctx.sampleRate * s), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = rnd() * 2 - 1; l += (w - l) * (1 - brown); d[i] = brown ? l * 3 : w; } const f = Math.floor(ctx.sampleRate * 0.05); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); } return b; };

  // out: a soft limiter that only acts on peaks, a dip where ears get tired, and a ceiling nothing passes
  const ceil = ctx.createWaveShaper(), curve = new Float32Array(4097); for (let i = 0; i <= 4096; i++) { const x = i / 2048 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.4 ? a : 0.4 + 0.26 * Math.tanh((a - 0.4) / 0.26)); } ceil.curve = curve; ceil.connect(dest);
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 10; lim.attack.value = 0.004; lim.release.value = 0.22; const trim = gain(0.73, ceil); lim.connect(trim); const out = filt('peaking', 3200, 0.7, filt('lowpass', 7500, 0.5, lim), -9), room = gain(0.85, out);
  // a large wet dark room
  { const n = Math.floor(ctx.sampleRate * 3.4), ir = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (rnd() * 2 - 1 - l) * (0.42 - 0.36 * t ** 0.5); d[i] = i < ctx.sampleRate * 0.018 ? 0 : l * (1 - t) ** 4; } } const v = ctx.createConvolver(); v.buffer = ir; v.connect(room); (room as GainNode & { verb?: ConvolverNode }).verb = v; }
  const verb = (room as GainNode & { verb?: ConvolverNode }).verb!;

  /* ---- the bed ---- */
  const bed = gain(1, out), tide = gain(0.85, bed), dip = gain(1, tide), send = gain(0.22, verb); dip.connect(send); osc(0.0613, gain(0.24, tide.gain)); osc(0.0977, gain(0.19, tide.gain)); osc(0.0271, gain(0.13, tide.gain)); // slow swells, 10 to 37 s
  // the tremble: its speed wanders between about 5 and 13 Hz
  const shake = gain(1, dip), shakeBy = gain(0.10, shake.gain), shakeOsc = osc(8.6, shakeBy); osc(0.071, gain(2.4, shakeOsc.frequency)); osc(0.0437, gain(1.7, shakeOsc.frequency));
  const sub = gain(0, dip), subLfo = gain(0.75, sub); const s1 = osc(33.5, subLfo), s2 = osc(41.3, gain(0.55, subLfo)); osc(0.0193, gain(0.9, s1.frequency)); osc(0.0317, gain(1.3, s2.frequency)); osc(0.057, gain(0.22, subLfo.gain));
  // the mass: pairs of tones that never form a chord. Each pair beats against itself and swells on its own clock.
  const dark = filt('lowpass', 520, 0.4, shake), deep = gain(0.5, dark), high = gain(0.35, dark), drift: OscillatorNode[] = [];
  const mass: [number, number, number, number, number, number][] = [[58.7, 5.3, 0.30, -0.15, 0.0713, 0.0311], [83.1, 7.9, 0.30, 0.25, 0.0587, 0.0231], [117.9, 6.1, 0.26, -0.65, 0.0931, 0.0407], [149.3, 9.7, 0.22, 0.70, 0.0817, 0.0269], [203.7, 11.9, 0.20, -0.85, 0.1103, 0.0373], [271.9, 8.3, 0.17, 0.90, 0.1277, 0.0457], [389.3, 13.1, 0.085, -0.4, 0.1483, 0.0523], [613.1, 10.7, 0.042, 0.5, 0.1709, 0.0609]];
  mass.forEach(([f, beat, v, side, a, b], i) => { const g = gain(v, pan(side, i < 4 ? deep : high)); const x = osc(f, g), y = osc(f + beat, gain(0.62, g)), z = osc(f * 2.013 + beat, gain(0.13, g)); drift.push(x, y, z); osc(a, gain(v * 0.52, g.gain)); osc(b, gain(v * 0.40, g.gain)); osc(b * 0.61, gain(f * 0.011, x.frequency)); });
  // grain in the air: two noises of unrelated length whose speed also drifts
  const air = gain(0.05, shake); ([[7.13, 190, 1.1, -0.7, 0.037], [11.41, 340, 1.4, 0.7, 0.053]] as const).forEach(([len, f, q, side, w]) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf(len, 0.55); s.loop = true; osc(w, gain(0.09, s.playbackRate)); const b = filt('bandpass', f, q, pan(side, air)); osc(w * 1.7, gain(f * 0.35, b.frequency)); s.connect(b); s.start(); });
  const white = noiseBuf(4.7);

  const ramp = (p: AudioParam, v: number, t: number, tc: number) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); };
  /** 0 far, 1 touching. Nearer is heavier and darker, and right before contact the whole bed breathes in. */
  const near = (v: number, t: number, tc = 1) => { if (over) return; close = v; const c = v * v; ramp(sub.gain, 0.008 + 0.135 * v ** 2.4, t, tc); ramp(deep.gain, 0.060 + 0.30 * c, t, tc); ramp(high.gain, 0.105 + 0.215 * v, t, tc); ramp(dark.frequency, 900 - 480 * v, t, tc); ramp(shakeBy.gain, 0.09 + 0.17 * v, t, tc); ramp(air.gain, 0.07 + 0.14 * v, t, tc); ramp(dip.gain, v > 0.93 ? 0.42 : 1, t, 0.5); };

  /* ---- events ---- */
  const slice = (t: number, d: number, v: number, f: number, q: number, to: AudioNode, type: BiquadFilterType = 'bandpass') => { const s = ctx.createBufferSource(), g = gain(0, to); s.buffer = white; s.playbackRate.value = R(0.5, 1.2); s.connect(filt(type, f, q, g)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.006, d * 0.2)); g.gain.setTargetAtTime(0, t + d * 0.45, d * 0.18); s.start(t, rnd() * 3.5, d * 1.8); };
  const tone = (t: number, d: number, v: number, f0: number, f1: number, to: AudioNode, att = 0.004, type: OscillatorType = 'sine') => { const o = ctx.createOscillator(), g = gain(0, to); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.setTargetAtTime(0, t + att, Math.max(0.01, (d - att) * 0.26)); o.connect(g); o.start(t); o.stop(t + d * 1.35); };
  const spot = (side: number, dry: number, wet: number) => { const p = pan(side, gain(dry, out)); p.connect(gain(wet, verb)); return p; };
  /** A loose handful of small faults: clicks, dropped samples, one pitch that slips. */
  const cluster = (t: number) => { const n = 1 + Math.floor(R(0, 3 + close * 5)), side = R(-0.95, 0.95), to = spot(side, 0.35 + 0.5 * close, 0.7), base = R(260, 900) * (1 - 0.25 * close); let a = t; for (let i = 0; i < n; i++) { const d = R(0.04, 0.12), v = (0.05 + 0.10 * close) * R(0.4, 1); if (rnd() < 0.62) slice(a, d, v * 1.5, base * R(0.7, 2.4), R(2, 7), to); else tone(a, d, v * 0.55, base * R(0.8, 1.5), base * R(0.4, 1.1), to, 0.003, 'triangle'); if (rnd() < 0.18) slice(a, 0.03, v * 0.5, R(2200, 4200), 3, to); a += d + R(0.03, 0.30); } };
  /** One deep push, timed to the surface bulging. */
  const swell = (v: number, side: number, t: number) => { if (over) return; const k = 0.35 + 0.65 * close, att = R(0.8, 2), d = att + R(2.4, 4.2), lo = gain(0, dip), mid = gain(0, pan(side * 0.7, dip)); const o = ctx.createOscillator(); o.frequency.setValueAtTime(R(44, 52), t); o.frequency.linearRampToValueAtTime(R(33, 38), t + d); o.connect(lo); const s = ctx.createBufferSource(), f = filt('lowpass', 120, 2, mid); s.buffer = white; s.loop = true; s.playbackRate.value = 0.35; s.connect(f); f.frequency.linearRampToValueAtTime(200 + 170 * v, t + att); f.frequency.linearRampToValueAtTime(90, t + d); const c = ctx.createOscillator(), cg = gain(0.55, mid), f1 = R(96, 142); c.frequency.setValueAtTime(f1, t); c.frequency.linearRampToValueAtTime(f1 * R(0.72, 0.9), t + d); c.connect(cg); for (const [g, a] of [[lo, 0.17], [mid, 0.115]] as const) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * v * k, t + att); g.gain.setTargetAtTime(0, t + att, (d - att) / 3); } o.start(t); s.start(t, rnd() * 3); c.start(t); for (const n of [o, s, c]) n.stop(t + d + 1.5); };
  /** Blocks tearing out: a stutter of dull slabs, then small pieces ticking on the wet floor. */
  const burst = (v: number, side: number, t: number) => { if (over) return; const k = 0.30 + 0.70 * close, to = spot(side, 0.55, 0.75); let a = t; const n = 3 + Math.floor(v * 7); for (let i = 0; i < n; i++) { const d = R(0.035, 0.10); slice(a, d, 0.34 * v * k * R(0.5, 1), R(240, 760), 1.6, to); if (rnd() < 0.5) tone(a, d * 1.6, 0.20 * v * k, R(150, 260), R(60, 110), to); a += d * R(0.5, 1.7); } tone(t, 0.55, 0.24 * v * k, 92, 41, to); for (let i = 0; i < 4 + v * 9; i++) slice(a + R(0.1, 2.2) ** 1.3, R(0.015, 0.04), 0.045 * v * k * R(0.3, 1), R(700, 2300), 5, to); };
  let left = 0;
  /** A shoe on a wet slab: heel, water, sole, and the room answering. */
  const step = (run: boolean, t: number) => { if (over) return; left ^= 1; const v = run ? 1.35 : 1, to = spot(left ? -0.10 : 0.10, 0.75, 0.42), l = R(0.05, 0.08); tone(t, 0.13, 0.085 * v * R(0.8, 1.1), R(98, 116), 56, to, 0.003); slice(t + 0.004, 0.045, 0.060 * v, R(420, 640), 1.2, to); slice(t + 0.018, R(0.07, 0.12), 0.034 * v * R(0.6, 1.3), R(1100, 1700), 1.0, to); slice(t + l, 0.05, 0.042 * v, R(300, 430), 1.1, to); if (rnd() < 0.3) slice(t + R(0.12, 0.3), 0.025, 0.018, R(1500, 2300), 6, to); };
  let next = R(1, 3);
  return {
    near, step, swell, burst,
    /** Throws the small events up to time `t`. Call it a little ahead of the clock. */
    until(t: number, from = 0) { if (over) return; next = Math.max(next, from); while (next < t) { cluster(next); const gap = 1 - close; next += rnd() < 0.35 + close * 0.35 ? R(0.35, 1.3) : R(1 + gap, 2.6 + gap * 5); } },
    /** Crossing: the sound is cut, not raised. What is left is a hum in an empty room that goes out. */
    crash(t: number) { if (over) return; over = true; bed.gain.cancelScheduledValues(t); bed.gain.setValueAtTime(1, t); bed.gain.linearRampToValueAtTime(0, t + 0.025); room.gain.setValueAtTime(0.85, t); room.gain.linearRampToValueAtTime(0.30, t + 0.03); const to = spot(0, 0.8, 0.5); tone(t, 0.30, 0.16, 70, 34, to); const hum = gain(0, out); hum.gain.setValueAtTime(0, t + 0.5); hum.gain.linearRampToValueAtTime(0.030, t + 1.6); hum.gain.setValueAtTime(0.030, t + 3.2); hum.gain.linearRampToValueAtTime(0, t + 5.4); for (const f of [101.7, 107.9, 163.3]) { const o = ctx.createOscillator(); o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.86, t + 5.4); o.connect(hum); o.start(t); o.stop(t + 5.5); } let a = t + 0.25; for (let i = 0; i < 11; i++) { slice(a, R(0.02, 0.06), 0.05 * (1 - i / 13), R(400, 1500), 5, spot(R(-0.8, 0.8), 0.7, 0.8)); a += R(0.08, 0.7); } },
  };
}

export function startWallSound(): WallSound {
  let ctx: AudioContext | null = null, master: GainNode | null = null, piece: ReturnType<typeof composeWall> | null = null, file: HTMLAudioElement | null = null, muted = false, dead = false, crashed = false, close = 0, told = -1, set = -1, clock = 0, nap = 0, bye = 0;
  const wakers = ['pointerdown', 'pointerup', 'keydown'] as const;
  const level = (v: number, tc: number) => { if (!ctx || !master) return; const t = ctx.currentTime; set = v; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(v, t, tc); }, loud = () => (muted ? 0 : volume());
  const wake = () => { if (dead || crashed) return; if (!ctx) begin(); void ctx?.resume(); if (file?.paused) void file.play().catch(() => {}); };
  const begin = () => {
    try { ctx = new AudioContext(); } catch { return; } master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    if (site.wallSound) { file = new Audio(site.wallSound); file.loop = true; ctx.createMediaElementSource(file).connect(master); } else { piece = composeWall(ctx, master); piece.near(close, 0, 0.01); }
    let up = false; const tick = () => { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; if (!up) { up = true; level(loud(), 1.1); } else if (!crashed && !document.hidden && Math.abs(set - loud()) > 0.004) level(loud(), 0.1); if (piece && !crashed) { if (Math.abs(close - told) > 0.004) { told = close; piece.near(close, t); } piece.until(t + 0.9, t + 0.1); } };
    clock = setInterval(tick, 250) as unknown as number; ctx.addEventListener('statechange', tick);
  };
  const hide = () => { clearTimeout(nap); if (!ctx || crashed) return; if (document.hidden) { level(0, 0.12); file?.pause(); nap = setTimeout(() => void ctx?.suspend(), 500) as unknown as number; } else { void ctx.resume().then(() => level(loud(), 0.5)); if (file) void file.play().catch(() => {}); } };
  const close_ = () => { if (dead) return; dead = true; clearInterval(clock); clearTimeout(nap); clearTimeout(bye); wakers.forEach(n => removeEventListener(n, wake)); document.removeEventListener('visibilitychange', hide); level(0, 0.09); file?.pause(); const c = ctx; if (c) setTimeout(() => void c.close(), 450); };
  // The browser only lets sound start after a click, tap or key. Until then there is no audio context at all.
  wakers.forEach(n => addEventListener(n, wake)); document.addEventListener('visibilitychange', hide); if (navigator.userActivation?.hasBeenActive) wake();
  const live = () => (!crashed && !dead && ctx?.state === 'running' ? ctx.currentTime + 0.01 : 0);
  return {
    near(v) { close = v; }, step(run) { const t = live(); if (t) piece?.step(run, t); }, burst(v, p) { const t = live(); if (t) piece?.burst(v, p, t); }, swell(v, p) { const t = live(); if (t) piece?.swell(v, p, t); },
    crash() { const t = live(); crashed = true; if (t) piece?.crash(t); file?.pause(); bye = setTimeout(close_, 6000) as unknown as number; },
    mute(m) { muted = m; level(loud(), 0.05); }, stop: close_,
  };
}
/* Measuring only. */
if (typeof location !== 'undefined' && /^(localhost|127\.)/.test(location.hostname)) (window as unknown as { __composeWall: typeof composeWall }).__composeWall = composeWall;
