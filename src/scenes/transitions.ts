import type { RouteName, TransitionStyle } from '../lib/types';
import { routeInfo } from '../content/routes';
import { clamp } from '../lib/env';

interface Ctx { g: CanvasRenderingContext2D; w: number; h: number; from: string; to: string; rnd: number[]; color: string; ink: string; old: string }
/** p runs 0→1. At `mid` the canvas must hide the page completely: that is when the route swaps. */
interface Style { ms: number; mid: number; draw(c: Ctx, p: number): void }
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;
const face = (px: number, stretch = 'normal') => `900 ${stretch === 'normal' ? '' : stretch + ' '}${px}px Anybody, "Archivo Black", sans-serif`;

const styles: Record<TransitionStyle, Style> = {
  /** Slats slam in from both sides with their colour channels out of register, then slide off. */
  glitch: { ms: 820, mid: 0.52, draw({ g, w, h, rnd, color, ink, to }, p) {
    const n = 9, sh = Math.ceil(h / n), inn = p < 0.52;
    for (const [tint, lag] of [['#19E3FF', 0.05], ['#FF2E88', 0.025], [color, 0]] as const) {
      g.fillStyle = tint;
      for (let i = 0; i < n; i++) {
        const dir = i % 2 ? 1 : -1, d = rnd[i] * 0.16;
        const q = inn ? io(clamp((p + lag - d) / 0.3)) : 1 - io(clamp((p - 0.56 - lag - d) / 0.22));
        if (q <= 0) continue;
        const ww = w * q; g.fillRect(inn === dir > 0 ? 0 : w - ww, i * sh, ww + 1, sh + 1);
      }
    }
    const a = p > 0.28 && p < 0.72; if (!a) return;
    const size = Math.min(w / (to.length * 0.72), h * 0.42); g.font = face(size, 'expanded'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink;
    for (let i = 0; i < n; i++) { const jump = Math.abs(p - 0.5) > 0.08 ? (rnd[(i + Math.floor(p * 24)) % rnd.length] - 0.5) * w * 0.12 : 0; g.save(); g.beginPath(); g.rect(0, i * sh, w, sh); g.clip(); g.fillText(to, w / 2 + jump, h / 2 + size * 0.04, w * 0.94); g.restore(); }
  } },
  /** A route is negotiated hop by hop; the cells it passes through close over the old page. */
  network: { ms: 980, mid: 0.6, draw({ g, w, h, rnd, color, from, to }, p) {
    const cols = w < 700 ? 6 : 12, s = Math.ceil(w / cols), rows = Math.ceil(h / s); const inn = p < 0.6;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const d = (x / cols) * 0.62 + rnd[(x * 7 + y * 13) % rnd.length] * 0.2; const q = inn ? clamp((p / 0.42 - d) / 0.22) : 1 - clamp(((p - 0.64) / 0.34 - d) / 0.2);
      if (q <= 0) continue; const e = s * (1 - q) * 0.5; g.fillStyle = '#000'; g.fillRect(x * s + e, y * s + e, s - 2 * e + 1, s - 2 * e + 1);
    }
    if (p < 0.12 || p > 0.8) return;
    const k = clamp((p - 0.12) / 0.42), pts = 7, y0 = h * 0.5, px = Math.min(w * 0.08, 90), W = w - px * 2; g.globalAlpha = p > 0.7 ? 1 - (p - 0.7) / 0.1 : 1;
    g.lineWidth = 2; g.strokeStyle = '#EDEEE8'; g.fillStyle = color; g.beginPath(); const pos = (i: number) => [px + (W * i) / (pts - 1), y0 + (i % (pts - 1) ? (rnd[i + 3] - 0.5) * h * 0.34 : 0)] as const;
    for (let i = 0; i < pts; i++) { const f = k * (pts - 1); if (i > f + 1) break; const [x, y] = pos(i); if (!i) g.moveTo(x, y); else { const [a, b] = pos(i - 1), t = clamp(f - i + 1); g.lineTo(a + (x - a) * t, b + (y - b) * t); } } g.stroke();
    for (let i = 0; i < pts; i++) if (k * (pts - 1) >= i - 0.02) { const [x, y] = pos(i), r = i % (pts - 1) ? 7 : 14; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.fillStyle = '#EDEEE8'; g.font = '500 13px "Martian Mono", monospace'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText(from, px - 14, y0 + 40); g.textAlign = 'right'; if (k > 0.9) g.fillText(to, w - px + 14, y0 + 40);
    g.textAlign = 'left'; g.font = face(Math.min(w * 0.1, 88), 'expanded'); g.fillText(String(Math.round(k * 100)), px - 14, h - px);
  } },
  /** The picture collapses to a line, the tube goes dark, the next page opens from the line. */
  crt: { ms: 860, mid: 0.5, draw({ g, w, h, rnd, color }, p) {
    const close = p < 0.5 ? out(clamp(p / 0.3)) : 1 - io(clamp((p - 0.6) / 0.36)); const bar = (h / 2) * close; g.fillStyle = '#000'; g.fillRect(0, 0, w, bar + 1); g.fillRect(0, h - bar - 1, w, bar + 2);
    if (close > 0.96) { const q = p < 0.5 ? 1 - io(clamp((p - 0.3) / 0.18)) : io(clamp((p - 0.5) / 0.1)); const ww = Math.max(6, w * q); g.fillStyle = color; g.fillRect((w - ww) / 2, h / 2 - 5, ww, 10); g.fillStyle = '#fff'; g.fillRect((w - ww) / 2, h / 2 - 1.5, ww, 3); }
    else { g.fillStyle = '#fff'; g.fillRect(0, bar - 2, w, 3); g.fillRect(0, h - bar - 1, w, 3); g.fillStyle = 'rgba(0,0,0,.34)'; for (let y = bar; y < h - bar; y += 4) g.fillRect(0, y, w, 2); g.fillStyle = color; for (let i = 0; i < 5; i++) { const y = bar + (h - 2 * bar) * rnd[(i + Math.floor(p * 18)) % rnd.length]; g.fillRect(rnd[i + 4] * w * 0.6, y, w * 0.4 * rnd[i + 9], 3); } }
  } },
};

let canvas: HTMLCanvasElement | null = null;
export function playTransition(style: TransitionStyle, from: RouteName, to: RouteName, swap: () => void) {
  return new Promise<void>(done => {
    canvas ??= Object.assign(document.createElement('canvas'), { className: 'transition-layer', ariaHidden: 'true' }); document.body.append(canvas);
    const w = innerWidth, h = innerHeight, d = Math.min(1.5, devicePixelRatio || 1); canvas.width = w * d; canvas.height = h * d;
    const g = canvas.getContext('2d'); if (!g) { swap(); canvas.remove(); done(); return; }
    const a = routeInfo(from), b = routeInfo(to), s = styles[style] ?? styles.glitch;
    const c: Ctx = { g, w, h, from: a.label, to: b.label, color: b.color, ink: b.ink, old: a.color, rnd: Array.from({ length: 97 }, Math.random) };
    let start = 0, swapped = false;
    const finish = () => { if (!swapped) { swapped = true; swap(); } canvas?.remove(); done(); };
    // A hidden tab stops animation frames, so a timer guarantees the page still changes.
    const guard = setTimeout(() => { cancelAnimationFrame(raf); finish(); }, s.ms + 1500);
    const tick = (now: number) => {
      start ||= now; const p = Math.min(1, (now - start) / s.ms); g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, w, h); s.draw(c, swapped ? p : Math.min(p, s.mid));
      if (!swapped && p >= s.mid) { swapped = true; swap(); start = performance.now() - s.mid * s.ms; }
      if (p < 1) raf = requestAnimationFrame(tick); else { clearTimeout(guard); finish(); }
    };
    let raf = requestAnimationFrame(tick);
  });
}
export const transitionStyles = Object.keys(styles) as TransitionStyle[];
