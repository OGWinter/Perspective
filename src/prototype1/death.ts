import { clamp } from '../lib/env';

/* The crash is theatre: one canvas on top of the page for five seconds. Nothing is blocked and Escape skips it. */
const LOG = ['Boundary crossed', 'Something on the other side looked up', 'Trace: complete', 'Motor control: lost', 'Vision: 61%', 'Vision: 12%', 'Memory: unmounting', 'Heart rate: 188', 'Heart rate: 41', 'Heart rate: 0'];
export function playDeath(canvas: HTMLCanvasElement, done: () => void) {
  const g = canvas.getContext('2d')!, w = innerWidth, h = innerHeight, d = Math.min(1.5, devicePixelRatio || 1); canvas.width = w * d; canvas.height = h * d; const MS = 5200; let start = 0, raf = 0, over = false;
  const R = Array.from({ length: 400 }, Math.random), font = (s: number, m = false) => (m ? `500 ${s}px "Martian Mono", monospace` : `900 expanded ${s}px Anybody, "Archivo Black", sans-serif`);
  const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(guard); removeEventListener('keydown', key); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); done(); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') end(); }; addEventListener('keydown', key); const guard = setTimeout(end, MS + 1500);
  const tick = (now: number) => {
    start ||= now; const t = (now - start) / MS; if (t >= 1) { end(); return; } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const s = Math.max(22, w / 34), cols = Math.ceil(w / s), rows = Math.ceil(h / s);
    // 1. blocks of dead signal close in from the edges
    const eat = clamp(t / 0.5) ** 1.5; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const r = R[(x * 31 + y * 17) % 400], e = Math.max(Math.abs(x / cols - 0.5), Math.abs(y / rows - 0.5)) * 2; if (1 - e + (r - 0.5) * 0.7 < eat * 1.55) { const q = R[(x * 7 + y * 3 + Math.floor(t * 14)) % 400]; g.fillStyle = q > 0.965 && t < 0.62 ? '#FF1F2D' : q > 0.94 && t < 0.62 ? '#7d0b13' : '#000'; g.fillRect(x * s, y * s, s + 1, s + 1); } }
    // 2. tearing bars with the red and cyan channels out of register
    if (t < 0.62) for (let i = 0; i < 9; i++) { const f = Math.floor(t * 14), y = R[(i * 13 + f) % 400] * h, hh = 3 + R[(i * 5 + f) % 400] * h * 0.035, x = (R[(i + f * 3) % 400] - 0.3) * w; g.globalCompositeOperation = 'screen'; g.fillStyle = i % 2 ? '#b0101c' : '#0a6d7d'; g.fillRect(x, y, w * 0.6, hh); g.fillRect(x + 14, y + hh * 0.5, w * 0.5, hh * 0.6); g.globalCompositeOperation = 'source-over'; }
    // 3. the log
    const n = Math.min(LOG.length, Math.floor(t * 15)); g.font = font(clamp(w / 80, 13, 18), true); g.textAlign = 'left'; const lh = clamp(w / 44, 22, 30); if (t < 0.72) for (let i = 0; i < n; i++) { const y = h * 0.14 + i * lh; g.fillStyle = '#000'; g.fillRect(w * 0.06 - 8, y - lh * 0.7, g.measureText(LOG[i]).width + 16, lh); g.fillStyle = i === n - 1 ? '#fff' : '#FF1F2D'; g.fillText(LOG[i], w * 0.06, y); }
    // 4. the word, split in three
    if (t > 0.14 && t < 0.66) { const z = Math.min(w * 0.13, 190), j = (1 - clamp((t - 0.14) / 0.2)) * 60 + 7; g.font = font(z); g.textAlign = 'center'; const T = t < 0.42 ? 'GO BACK' : 'FLATLINE'; const f = Math.floor(t * 14); g.globalCompositeOperation = 'lighter'; [['#ff0000', -1], ['#00ff00', 0.15], ['#0000ff', 1]].forEach(([c, k]) => { g.fillStyle = c as string; g.fillText(T, w / 2 + (k as number) * j * (0.5 + R[f % 400]), h * 0.62 + (k as number) * 3, w * 0.92); }); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; for (let i = 0; i < 4; i++) g.fillRect(0, h * 0.62 - z * R[(f + i * 9) % 400], w, 4); }
    // 5. the heartbeat gives up
    if (t > 0.5) { const q = clamp((t - 0.5) / 0.4), y0 = h * 0.76; g.strokeStyle = '#FF1F2D'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= w * q; x += 3) { const b = (x / w) * 7, a = Math.max(0, 1 - (x / w) * 1.8), f = b % 1, k = f > 0.4 && f < 0.6 ? Math.sin((f - 0.4) * 5 * Math.PI * 4) * (1 - Math.abs(f - 0.5) * 10) : 0; x ? g.lineTo(x, y0 - k * h * 0.14 * a) : g.moveTo(x, y0); } g.stroke(); g.fillStyle = '#fff'; g.fillRect(w * q - 5, y0 - 5, 10, 10); }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick); return end;
}
