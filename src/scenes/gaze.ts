/* How the watcher behaves. No drawing here: only when to blink, where to look and how fast, so it can be tested on its own.
   Angles are degrees seen from between the eyes: x to the viewer's right, y up, and 0,0 is the visitor. */
export type Mood = 'idle' | 'noticing' | 'holding' | 'away';
interface Senses { /** Where the pointer rests, in the same degrees, or null if it was never seen. */ at: [number, number] | null; /** Seconds since it last moved. */ still: number; /** 0..1, how much light falls on the way it looks. */ light?: number }
export interface Face { x: number; y: number; /** 0 = looking at the visitor, 1 = into the distance. */ far: number; upper: number; lower: number; blink: number; pupil: number; brow: number; headX: number; headY: number; headZ: number; mood: Mood; saccades: number }
interface Jump { x0: number; y0: number; x1: number; y1: number; t: number; d: number; fix: number }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (t: number) => t * t * t * (10 - 15 * t + 6 * t * t);

export function createGaze(calm = false, rnd: () => number = Math.random) {
  const range = (a: number, b: number) => mix(a, b, rnd()), bell = () => (rnd() + rnd() + rnd() - 1.5) / 0.5, to = (a: number, b: number, rate: number, dt: number) => mix(a, b, 1 - Math.exp(-rate * dt));
  let mood: Mood = 'idle', left = 0.9, x = 0, y = 0, dx = 0, dy = 0, vx = 0, vy = 0, jump: Jump | null = null, rest = 0, hold = 0.6, micro = 0.7, count = 0, far = 0, farTo = 0;
  let px = 0, py = 0, attention = 0.3, wide = 0, startle = 0, hx = 0, hy = 0, hvx = 0, hvy = 0, t = 0, pupil = 1.65, was = 99;
  let next = 2.6, since = 9, phase = -1, depth = 1, again = false, close = 0.08, open = 0.18, lid = 0;
  const shut = () => { phase = 0; since = 0; const k = rnd(); depth = k < 0.07 ? range(0.42, 0.66) : 1; again = depth === 1 && k > 0.88; close = calm ? 0.16 : range(0.07, 0.092); open = calm ? 0.34 : range(0.16, 0.215); next = calm ? range(9, 17) : 2 + 5 * (rnd() + rnd()) / 2; };
  /** Eyes jump on rails: the bigger the jump the longer it takes, but never slower than a few hundredths of a second. */
  const leap = (x1: number, y1: number, aim = true) => { const a = Math.hypot(x1 - x, y1 - y); if (a < 0.05) return; const short = aim && a > 5 ? range(0.90, 0.99) : 1, tx = mix(x, x1, short), ty = mix(y, y1, short); jump = { x0: x, y0: y, x1: tx, y1: ty, t: 0, d: 0.021 + 0.0023 * a, fix: short < 0.965 ? 1 : 0 }; if (a > 1) count++; if (a > 9 && since > 2 && rnd() < 0.4) shut(); };
  const enter = (m: Mood) => {
    mood = m;
    if (m === 'noticing') { left = range(0.7, 1.2); hold = range(0.15, 0.3); startle = 1; farTo = 0; }
    if (m === 'holding') { left = 3 + 7 * rnd() + 4 * rnd() * rnd(); hold = range(0.25, 0.9); farTo = 0; }
    if (m === 'idle') { left = range(2.5, 6); hold = range(0.3, 0.9); farTo = 0; }
    if (m === 'away') { left = range(0.7, 2.2); hold = range(0.5, 1.3); farTo = 1; const s = rnd() < 0.5 ? -1 : 1; leap(s * range(7, 17), range(-7, 5)); }
  };
  const face: Face = { x: 0, y: 0, far: 0, upper: 0.16, lower: 0.15, blink: 0, pupil, brow: 0, headX: 0, headY: 0, headZ: 0, mood, saccades: 0 };
  return function step(dt: number, s: Senses): Face {
    t += dt; left -= dt; since += dt;
    // The pointer is only a hint of where the visitor's attention is. It is followed late and not all the way.
    const k = s.at ? 0.8 : 0; px = to(px, (s.at?.[0] ?? 0) * k, 3.2, dt); py = to(py, (s.at?.[1] ?? 0) * k, 3.2, dt);
    if (!calm) {
      if (s.at && s.still < 0.25 && was > 2.5 && mood !== 'noticing') enter('noticing'); was = s.still;
      if (left <= 0 && !jump) enter(mood === 'noticing' ? 'holding' : mood === 'holding' ? (rnd() < 0.62 ? 'away' : 'idle') : mood === 'away' ? (rnd() < 0.7 ? 'holding' : 'idle') : rnd() < 0.7 ? 'holding' : 'away');
      hold -= dt; micro -= dt;
      if (jump) {
        jump.t += dt; const q = clamp(jump.t / jump.d, 0, 1), e = ease(q); x = mix(jump.x0, jump.x1, e); y = mix(jump.y0, jump.y1, e);
        if (q >= 1) { const fix = jump.fix; jump = null; rest = 0.14; if (fix) hold = Math.min(hold, range(0.12, 0.2)); }
      } else if ((rest -= dt) <= 0) {
        const home: [number, number] = mood === 'idle' ? [px * 0.6, py * 0.6] : [px, py], off = Math.hypot(home[0] - x, home[1] - y);
        if (hold <= 0) {
          if (mood === 'away') { if (rnd() < 0.6) leap(x + bell() * 3.2, y + bell() * 2); hold = range(0.35, 1.2); }
          else { const w = mood === 'idle' ? 2.6 : 1.15; leap(home[0] + bell() * w, home[1] + bell() * w * 0.7); hold = (mood === 'idle' ? 0.35 : 0.45) + 1.5 * rnd() * rnd() + 0.7 * rnd(); }
        } else if (mood !== 'away' && off > 4.5 && rnd() < dt * 5) { leap(home[0] + bell() * 0.7, home[1] + bell() * 0.5); hold = range(0.4, 1.1); }
        else if (micro <= 0) { const a = rnd() * 6.283, r = range(0.08, 0.38); leap(x - dx * 0.6 + Math.cos(a) * r, y - dy * 0.6 + Math.sin(a) * r * 0.7, false); micro = range(0.35, 1.5); }
      }
      vx += (-vx * 3 - dx * 1.5) * dt + bell() * 0.42 * Math.sqrt(dt); vy += (-vy * 3 - dy * 1.5) * dt + bell() * 0.34 * Math.sqrt(dt); dx += vx * dt; dy += vy * dt;
    }
    // Attention, lids and pupils move slowly enough that a change of mood is never seen as a step.
    attention = to(attention, mood === 'holding' ? 1 : mood === 'noticing' ? 0.75 : mood === 'away' ? 0.12 : 0.3, mood === 'holding' ? 0.9 : 1.6, dt); startle = to(startle, 0, 2.4, dt); wide = to(wide, startle, 11, dt); far = to(far, farTo, 9, dt); face.brow = to(face.brow, wide * 0.8 - attention * 0.5, 4, dt);
    next -= dt; if (next <= 0 && phase < 0) shut();
    if (phase >= 0) { phase += dt; const hang = 0.028, a = phase / close, b = (phase - close - hang) / open; lid = depth * (a < 1 ? a * a * (3 - 2 * a) : b < 0 ? 1 : 1 - (1 - Math.pow(1 - clamp(b, 0, 1), 2.2)) ); if (b >= 1) { phase = -1; lid = 0; if (again) { again = false; phase = 0; depth = range(0.9, 1); since = 0; } } }
    // The head follows the eyes late and only part of the way, and it is never perfectly still.
    const gx = calm ? 0 : clamp(x * 0.34, -5.5, 5.5), gy = calm ? 0 : clamp(y * 0.30, -3, 3), w = 1.9; hvx += (w * w * (gx - hx) - 2 * w * hvx) * dt; hvy += (w * w * (gy - hy) - 2 * w * hvy) * dt; hx += hvx * dt; hy += hvy * dt;
    const sway = calm ? 0 : 1; face.headX = hx + sway * (0.55 * Math.sin(t * 0.31) + 0.25 * Math.sin(t * 0.83 + 1)); face.headY = hy + sway * (0.35 * Math.sin(t * 0.47 + 2) + 0.18 * Math.sin(t * 1.35)); face.headZ = sway * 0.5 * Math.sin(t * 0.23 + 0.5) - hx * 0.10;
    const hip = calm ? 0 : 0.05 * Math.sin(t * 1.9) + 0.07 * Math.sin(t * 0.77 + 1) + 0.04 * Math.sin(t * 3.1 + 2); pupil = to(pupil, 1.62 + attention * 0.22 + wide * 0.25 - (s.light ?? 0) * 0.35, 2.2, dt);
    face.x = x + dx; face.y = y + dy - lid * 1.1; face.far = far; face.blink = lid; face.pupil = pupil + hip; face.mood = mood; face.saccades = count;
    const up = clamp(0.215 - face.y * 0.0165 + attention * 0.055 - wide * 0.085, -0.08, 0.7), lo = clamp(0.12 + attention * 0.30 + face.y * 0.035, -0.7, 0.8); face.upper = mix(up, 1, lid); face.lower = mix(lo, 1, Math.min(1, lid * 1.05));
    return face;
  };
}
