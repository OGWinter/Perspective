import type { ArtKind } from '../lib/types';
import type { CoverKind } from '../content/movies';
import { fit } from '../lib/env';

/* Original geometric covers, drawn at any size. No stills, no box art: swap in your own images whenever you like. */
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5; return s - Math.floor(s); };
const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };
const poly = (g: CanvasRenderingContext2D, ...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
const covers: Record<CoverKind | ArtKind, Draw> = {
  blast(g, w, h) {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const x = w * 0.6, y = h * 0.72, R = Math.max(w * 0.34, h * 0.7);
    for (let i = 0; i < 40; i++) { const a = Math.PI + (i / 39) * Math.PI, l = R * (1.25 + rnd(i) * 1.6), t = 0.008 + rnd(i + 50) * 0.022; g.fillStyle = i % 5 === 0 ? '#FCEE0A' : i % 3 ? '#FF1F2D' : '#7d0b13'; poly(g, x, y, x + Math.cos(a - t) * l, y + Math.sin(a - t) * l, x + Math.cos(a + t) * l, y + Math.sin(a + t) * l); }
    ['#FFFFFF', '#FF1F2D', '#FFFFFF', '#000000', '#FFFFFF'].forEach((c, i) => { g.fillStyle = c; disc(g, x, y, R * (1 - [0, 0.1, 0.16, 0.5, 0.56][i])); });
    for (let i = 0; i < 46; i++) { const bw = w / 46, d = Math.abs(i * bw - x) / w, bh = h * (0.1 + rnd(i + 9) * 0.2 + d * 0.34); g.fillStyle = i % 2 ? '#1c0204' : '#000'; g.fillRect(i * bw, h - bh, bw + 1, bh); g.fillStyle = '#FF1F2D'; for (let q = 0; q < 4; q++) if (rnd(i * 7 + q) > 0.6) g.fillRect(i * bw + bw * 0.3, h - bh + 8 + q * 12, bw * 0.3, 4); }
  },
  ripple(g, w, h) {
    g.fillStyle = '#021014'; g.fillRect(0, 0, w, h); const n = Math.round(w / 13), cs = [[0.66, 0.46, 0.44], [0.84, 0.74, 0.22], [0.5, 0.86, 0.16]] as const;
    for (let y = 0; y < h; y += 3) for (let i = 0; i < n; i++) { let x = (i / n) * w, k = 0; for (const [a, b, r] of cs) { const dx = x - a * w, dy = y - b * h, q = Math.hypot(dx, dy) / (r * h); if (q < 1) { x = a * w + dx * (0.42 + 0.58 * q * q) + Math.sin(q * 16) * 5; k = Math.max(k, 1 - q * 0.7); } } g.fillStyle = k ? (i % 7 === 0 ? '#EDEEE8' : k > 0.55 ? '#19E3FF' : '#0a8ea3') : i % 9 === 0 ? '#0e4b57' : '#08262d'; g.fillRect(x, y, k ? 3.4 : 5, 3); }
  },
  lantern(g, w, h) {
    g.fillStyle = '#120500'; g.fillRect(0, 0, w, h); const hz = h * 0.56;
    for (let i = 0; i < 26; i++) { const z = rnd(i + 3), r = h * (0.025 + z * z * 0.12), x = w * rnd(i * 3 + 1), y = hz - h * (0.03 + z * 0.4 * rnd(i + 70)) - r, c = z > 0.75 ? '#FCEE0A' : z > 0.4 ? '#FF8A00' : '#a33a00'; g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r * 0.82, r, 0, 0, 7); g.fill(); g.fillStyle = '#120500'; for (let q = -2; q <= 2; q++) g.fillRect(x - r, y + q * r * 0.36, r * 2, Math.max(1, r * 0.05)); g.fillRect(x - r * 0.3, y - r * 1.08, r * 0.6, r * 0.16); g.fillStyle = c; for (let q = 0; q < 9; q++) { const yy = hz + (hz - y) * 0.5 + q * r * 0.32, ww = r * (1.5 - q * 0.13) * (0.6 + rnd(i + q * 9) * 0.6); g.globalAlpha = 0.75 - q * 0.075; g.fillRect(x - ww / 2 + Math.sin(q * 2 + i) * r * 0.2, yy, ww, r * 0.13); } g.globalAlpha = 1; }
    g.fillStyle = '#5a1f00'; g.fillRect(0, hz, w, 2);
  },
  towers(g, w, h) {
    g.fillStyle = '#19E3FF'; g.fillRect(0, 0, w, h); g.fillStyle = '#FF1F2D'; const r = h * 0.36; for (let i = 0; i < 12; i++) { const y = h * 0.4 - r + (i / 12) * r * 2, yy = y + r / 12 - h * 0.4, hw = Math.sqrt(Math.max(0, r * r - yy * yy)); g.fillRect(w * 0.6 - hw, y, hw * 2, (r / 6) * (1 - i * 0.055)); }
    [['#0a5c69', 18, 0.62, 0], ['#062c33', 13, 0.5, 40], ['#000000', 9, 0.38, 90]].forEach(([c, n, m, s]) => { const N = n as number, bw = w / N; for (let i = 0; i < N; i++) { const bh = h * ((m as number) * (0.45 + rnd(i + (s as number)) * 0.9)); g.fillStyle = c as string; g.fillRect(i * bw, h - bh, bw * (0.72 + rnd(i) * 0.3), bh); if (rnd(i + 20) > 0.6) g.fillRect(i * bw + bw * 0.3, h - bh - h * 0.09, 3, h * 0.09); if (c === '#000000') { g.fillStyle = '#FCEE0A'; for (let y = h - bh + 12; y < h; y += 13) for (let x = 6; x < bw * 0.66; x += 11) if (rnd(i * 31 + x * 3 + y) > 0.62) g.fillRect(i * bw + x, y, 6, 4); } } });
  },
  spire(g, w, h) {
    g.fillStyle = '#FF1F2D'; g.fillRect(0, 0, w, h); const x = w * 0.58; g.fillStyle = '#c40d1a'; for (const [a, s] of [[0.1, 0.3], [0.42, 0.52], [0.78, 0.92]]) poly(g, x, h * 0.95, w * a, 0, w * s, 0);
    g.fillStyle = '#000'; poly(g, x - w * 0.035, h, x - w * 0.012, h * 0.16, x, 0, x + w * 0.012, h * 0.16, x + w * 0.035, h); g.fillRect(x - w * 0.05, h * 0.36, w * 0.1, h * 0.035); g.fillRect(x - w * 0.036, h * 0.24, w * 0.072, h * 0.02); g.fillStyle = '#fff'; g.fillRect(x - 2, h * 0.2, 4, h * 0.13);
    g.fillStyle = '#000'; for (let i = 0; i < 30; i++) { const bw = w / 30, d = Math.abs(i * bw - x) / w, bh = h * (0.08 + d * 0.3 * (0.5 + rnd(i))); g.fillRect(i * bw, h - bh, bw + 1, bh); }
    g.fillStyle = '#000'; for (let y = 0; y < h; y += 7) g.fillRect(0, y, w * 0.12 * (1 - y / h), 3);
  },
  runner(g, w, h) {
    g.fillStyle = '#C6FF1A'; g.fillRect(0, 0, w, h); const u = Math.min(w, h) / 6; g.fillStyle = '#1B2BFF'; g.fillRect(w * 0.42, 0, w * 0.34, h); g.fillStyle = '#FF4B14'; disc(g, w * 0.76, h * 0.38, h * 0.34); g.fillStyle = '#000'; g.fillRect(w * 0.76, 0, w * 0.24, h); g.fillStyle = '#C6FF1A'; g.beginPath(); g.arc(w * 0.76, h * 0.38, h * 0.34, -Math.PI / 2, Math.PI / 2); g.fill(); g.fillStyle = '#000'; disc(g, w * 0.76, h * 0.38, h * 0.1);
    g.fillStyle = '#EDEEE8'; for (let i = 0; i < 4; i++) { const x = w * 0.44 + i * u * 0.95; poly(g, x, h * 0.72, x + u * 0.5, h * 0.72, x + u * 0.95, h * 0.82, x + u * 0.5, h * 0.92, x, h * 0.92, x + u * 0.45, h * 0.82); } g.fillStyle = '#000'; for (let i = 0; i < 9; i++) g.fillRect(w * 0.04 + i * u * 0.34, h * 0.1, u * (0.06 + rnd(i) * 0.18), h * 0.5); poly(g, w * 0.04, h * 0.7, w * 0.3, h * 0.7, w * 0.36, h * 0.92, w * 0.04, h * 0.92);
  },
  moon(g, w, h) { g.fillStyle = '#0B0A1E'; g.fillRect(0, 0, w, h); g.fillStyle = '#EDEEE8'; disc(g, w * 0.62, h * 0.42, h * 0.3); g.fillStyle = '#c9cce0'; disc(g, w * 0.55, h * 0.34, h * 0.06); disc(g, w * 0.7, h * 0.5, h * 0.09); g.strokeStyle = '#8FA2FF'; g.lineWidth = 1.5; const s = h * 0.09; for (let r = 0; r < 4; r++) for (let c = -1; c < w / s / 1.7 + 1; c++) { const x = c * s * 1.732 + (r % 2) * s * 0.866, y = h * 0.74 + r * s * 1.5; g.beginPath(); for (let k = 0; k < 7; k++) { const a = (k * Math.PI) / 3 + Math.PI / 6; g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } g.stroke(); } },
  phone(g, w, h) { g.fillStyle = '#FF4B14'; g.fillRect(0, 0, w, h); g.save(); g.translate(w * 0.5, h * 0.54); g.rotate(-0.32); g.fillStyle = '#000'; const a = h * 0.2, b = h * 0.42; g.fillRect(-a, -b, a * 2, b * 2); g.fillRect(a * 0.45, -b * 1.5, a * 0.36, b * 0.6); g.fillStyle = '#FCEE0A'; g.fillRect(-a * 0.72, -b * 0.8, a * 1.44, b * 0.5); g.fillStyle = '#FF4B14'; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.fillRect(-a * 0.7 + c * a * 0.52, -b * 0.12 + r * b * 0.25, a * 0.36, b * 0.14); g.restore(); },
  grid(g, w, h) { g.fillStyle = '#FF2E88'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; const n = 7, s = w / n; for (let y = 0; y < h / s + 1; y++) for (let x = 0; x < n; x++) if ((x + y) % 2 && rnd(x * 5 + y * 11) > 0.12) g.fillRect(x * s, y * s, s + 0.5, s + 0.5); g.save(); g.translate(w / 2, h / 2); g.rotate(-0.2); g.fillStyle = '#fff'; g.fillRect(-w, -h * 0.11, w * 2, h * 0.22); g.fillStyle = '#000'; for (let i = -6; i < 7; i++) poly(g, i * h * 0.17, h * 0.07, i * h * 0.17 + h * 0.05, -h * 0.07, i * h * 0.17 + h * 0.1, h * 0.07); g.restore(); },
  train(g, w, h) { g.fillStyle = '#00141A'; g.fillRect(0, 0, w, h); const x = w * 0.68, y = h * 0.4; for (let i = 0; i < 22; i++) { g.fillStyle = i % 4 === 0 ? '#C6FF1A' : '#19E3FF'; g.globalAlpha = 0.35 + rnd(i) * 0.65; const a = (rnd(i + 5) - 0.42) * 1.5; poly(g, x, y, -w * 0.1, y + a * h - h * 0.012, -w * 0.1, y + a * h + h * 0.022); } g.globalAlpha = 1; g.fillStyle = '#EDEEE8'; g.fillRect(x - h * 0.05, y - h * 0.05, h * 0.1, h * 0.1); },
  file(g, w, h) { g.fillStyle = '#EDEEE8'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; for (let i = 0; i < 24; i++) { const v = h * (0.1 + rnd(i) * 0.7); g.fillRect(w * 0.1 + (i * w * 0.8) / 24, (h - v) / 2, w * 0.018, v); } g.fillStyle = '#FF4B14'; g.fillRect(w * 0.1, h / 2 - 2, w * 0.8, 4); },
};
export function mountCover(c: HTMLCanvasElement, kind: CoverKind | ArtKind) { return fit(c, 2, (w, h, d) => { const g = c.getContext('2d')!; g.setTransform(d, 0, 0, d, 0, 0); covers[kind](g, w, h); }); }
