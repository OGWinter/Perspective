import type { Scene } from '../lib/types';
import { clamp, damp, fit, loop, pointer, reducedMotion } from '../lib/env';

/* A three-sided advertising board: rows of triangular prisms that turn together to show the next poster. */
export interface Poster { bg: string; ink: string; accent: string; big: string; art: 'eye' | 'year' | 'self' }
export interface BillboardScene extends Scene { show(i: number): void }

const wrap = (g: CanvasRenderingContext2D, text: string, max: number) => { const out: string[] = []; let l = ''; for (const w of text.split(' ')) { const t = l ? l + ' ' + w : w; if (g.measureText(t).width > max && l) { out.push(l); l = w; } else l = t; } out.push(l); return out; };
function drawPoster(c: HTMLCanvasElement, P: Poster, w: number, h: number, d: number) {
  c.width = w * d; c.height = h * d; const g = c.getContext('2d')!; g.scale(d, d); g.fillStyle = P.bg; g.fillRect(0, 0, w, h); const tall = h > w * 0.9;
  g.save(); const cx = tall ? w * 0.62 : w * 0.8, cy = tall ? h * 0.26 : h * 0.5, R = tall ? w * 0.52 : h * 0.62; g.fillStyle = P.accent;
  if (P.art === 'eye') { // a corridor of frames that converge off-centre
    for (let i = 0; i < 9; i++) { const k = 1 - i / 9, x = cx + (1 - k) * R * 0.35, y = cy - (1 - k) * R * 0.18, s = R * k; g.fillStyle = i % 2 ? P.bg : i === 0 ? P.accent : P.ink; g.beginPath(); g.moveTo(x - s, y - s * 0.7); g.lineTo(x + s * 0.7, y - s); g.lineTo(x + s, y + s * 0.7); g.lineTo(x - s * 0.7, y + s); g.fill(); }
  } else if (P.art === 'year') { // tower blocks seen from the gutter
    const n = tall ? 9 : 15; for (let i = 0; i < n; i++) { const a = Math.sin(i * 12.9) * 0.5 + 0.5, bw = (w * (tall ? 1 : 0.62)) / n, x = (tall ? 0 : w * 0.4) + i * bw, bh = h * (0.22 + 0.6 * a) * (tall ? 0.6 : 1), y0 = tall ? h * 0.5 : h; g.fillStyle = i % 4 === 1 ? P.ink : P.accent; g.fillRect(x, y0 - bh, bw - 3, bh); g.fillStyle = P.bg; for (let y = y0 - bh + 12; y < y0 - 8; y += 15) for (let q = 5; q < bw - 9; q += 11) if (Math.sin(x * 3 + y * 7 + q) > 0.1) g.fillRect(x + q, y, 5, 7); }
    g.fillStyle = P.ink; g.beginPath(); g.arc(cx, tall ? h * 0.13 : h * 0.22, R * 0.17, 0, 7); g.fill();
  } else { // one head, four outlines that do not agree
    const cols = [P.accent, P.ink, P.bg, P.ink]; cols.forEach((col, i) => { const s = R * (1 - i * 0.2), ox = cx - i * R * 0.1, oy = cy + i * R * 0.07; g.fillStyle = col; g.beginPath(); g.moveTo(ox - s * 0.42, oy + s); g.lineTo(ox - s * 0.36, oy + s * 0.5); g.lineTo(ox - s * 0.62, oy + s * 0.42); g.lineTo(ox - s * 0.6, oy + s * 0.16); g.lineTo(ox - s * 0.78, oy + s * 0.08); g.lineTo(ox - s * 0.58, oy - s * 0.24); g.lineTo(ox - s * 0.5, oy - s * 0.7); g.lineTo(ox - s * 0.12, oy - s * 0.96); g.lineTo(ox + s * 0.4, oy - s * 0.86); g.lineTo(ox + s * 0.72, oy - s * 0.42); g.lineTo(ox + s * 0.6, oy + s * 0.18); g.lineTo(ox + s * 0.36, oy + s * 0.5); g.lineTo(ox + s * 0.46, oy + s); g.fill(); });
  }
  g.restore(); const pad = Math.max(18, w * 0.035), maxW = tall ? w - pad * 2 : w * 0.56; let size = tall ? w * 0.125 : Math.min(w * 0.066, h * 0.17), lines: string[] = [];
  for (let i = 0; i < 12; i++) { g.font = `900 ${size}px Anybody, "Archivo Black", sans-serif`; lines = wrap(g, P.big, maxW); if (lines.length * size * 0.98 < (tall ? h * 0.44 : h * 0.8)) break; size *= 0.93; }
  g.textBaseline = 'alphabetic'; const lh = size * 0.98, y = h - pad - (lines.length - 1) * lh; if (tall) { g.fillStyle = P.bg; g.fillRect(0, y - size - pad * 0.6, w, h); }
  g.fillStyle = P.ink; lines.forEach((l, i) => g.fillText(l, pad, y + i * lh));
}
export function mountBillboard(canvas: HTMLCanvasElement, posters: Poster[]): BillboardScene {
  const g = canvas.getContext('2d')!; const faces = posters.map(() => document.createElement('canvas')); let w = 1, h = 1, d = 1, N = 24, ang: number[] = [], goal = 0, dead = false; const still = reducedMotion();
  const paint = () => { faces.forEach((c, i) => drawPoster(c, posters[i], w, h, d)); if (still) frame(0, 1); };
  const T = (Math.PI * 2) / 3;
  const frame = (_t: number, dt: number) => {
    const r = canvas.getBoundingClientRect(), mx = pointer.x - r.left, my = pointer.y - r.top, near = pointer.moved > 0 && my > -20 && my < h + 20; const s = w / N, inr = s / (2 * Math.sqrt(3)); g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < N; i++) {
      const cx = (i + 0.5) * s; const lean = near && !still ? clamp(1 - Math.abs(mx - cx) / (w * 0.16)) ** 2 * 0.5 * clamp((mx - cx) / (w * 0.05), -1, 1) : 0; const target = goal * T + lean; const lag = still ? 60 : 3.2 + 5 * (1 - i / N); ang[i] = damp(ang[i] ?? target, target, lag, dt);
      for (let f = 0; f < 3; f++) { const n = posters.length, a = ((f * T - ang[i]) % (3 * T) + 4.5 * T) % (3 * T) - 1.5 * T, c = Math.cos(a); if (c < 0.02) continue; const mid = cx + inr * Math.sin(a) * 1.0, ww = s * c, src = faces[f % n]; g.drawImage(src, (i * src.width) / N, 0, src.width / N, src.height, mid - ww / 2, 0, ww + 0.6, h); g.fillStyle = `rgba(0,0,0,${clamp((1 - c) * 1.25 + (a > 0 ? 0.1 * Math.min(1, a * 6) : 0))})`; g.fillRect(mid - ww / 2, 0, ww + 0.8, h); }
    }
    g.fillStyle = 'rgba(0,0,0,.5)'; for (let i = 1; i < N; i++) g.fillRect(i * s - 0.5, 0, 1, h);
  };
  const unfit = fit(canvas, 1.75, (a, b, c) => { w = a; h = b; d = c; N = Math.max(12, Math.round(w / 40)); ang = Array(N).fill(goal * T); paint(); });
  void document.fonts?.load('900 40px Anybody').then(() => { if (!dead) paint(); }, () => {}); const stop = loop(canvas, frame);
  return { show(i) { const cur = ((goal % 3) + 3) % 3; goal += ((i - cur + 4) % 3) - 1; if (still) { ang = ang.map(() => goal * T); frame(0, 1); } }, destroy() { dead = true; unfit(); stop(); } };
}
