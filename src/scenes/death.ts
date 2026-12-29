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
    // 1. the wall closes over you: slabs of it, large and small, from the edges in. A few still carry a picture.
    const f = Math.floor(t * 14), eat = clamp(t / 0.5) ** 1.5; for (let y = 0; y < rows; y += 2) for (let x = 0; x < cols; x += 2) { const whole = R[(x * 11 + y * 29) % 400] < 0.45, n = whole ? 1 : 4, z = whole ? s * 2 : s; for (let i = 0; i < n; i++) { const cx = x + (i & 1), cy = y + (i >> 1), r = R[(cx * 31 + cy * 17) % 400], e = Math.max(Math.abs(x / cols - 0.5), Math.abs(y / rows - 0.5)) * 2; if (1 - e + (r - 0.5) * 0.7 >= eat * 1.55) continue;
      const q = R[(cx * 7 + cy * 3 + f) % 400], px = cx * s, py = cy * s; g.fillStyle = '#000'; g.fillRect(px, py, z + 1, z + 1); if (q > 0.90 && t < 0.62) { const m = z / 4; for (let k = 0; k < 16; k++) { const v = R[(k * 23 + cx * 5 + cy * 13 + f) % 400]; if (v < 0.45) continue; g.fillStyle = v > 0.93 ? '#FF1F2D' : v > 0.7 ? '#7d0b13' : '#2c0408'; g.fillRect(px + (k & 3) * m, py + (k >> 2) * m, m - 1, m - 1); } } } }
    // 2. rows that tear loose and slide
    if (t < 0.62) for (let i = 0; i < 9; i++) { const y = Math.floor(R[(i * 13 + f) % 400] * rows) * s, hh = s * (i % 3 ? 0.25 : 0.5), x = (R[(i + f * 3) % 400] - 0.3) * w; g.fillStyle = i % 2 ? '#8d0d18' : '#33050a'; g.fillRect(x, y, w * 0.6, hh); g.fillStyle = '#000'; g.fillRect(x + w * 0.2 * R[(i * 7 + f) % 400], y, s * 2, hh); }
    // 3. the log
    const n = Math.min(LOG.length, Math.floor(t * 15)); g.font = font(clamp(w / 80, 13, 18), true); g.textAlign = 'left'; const lh = clamp(w / 44, 22, 30); if (t < 0.72) for (let i = 0; i < n; i++) { const y = h * 0.14 + i * lh; g.fillStyle = '#000'; g.fillRect(w * 0.06 - 8, y - lh * 0.7, g.measureText(LOG[i]).width + 16, lh); g.fillStyle = i === n - 1 ? '#fff' : '#FF1F2D'; g.fillText(LOG[i], w * 0.06, y); }
    // 4. the word, cut into strips that will not line up
    if (t > 0.14 && t < 0.66) { const z = Math.min(w * 0.13, 190), j = (1 - clamp((t - 0.14) / 0.2)) * 90 + 6, T = t < 0.42 ? 'GO BACK' : 'FLATLINE', top = h * 0.62 - z * 0.95, n = 7, sh = z * 1.2 / n; g.font = font(z); g.textAlign = 'center'; for (let i = 0; i < n; i++) { const q = R[(i * 41 + f * 3) % 400] - 0.5; g.save(); g.beginPath(); g.rect(0, top + i * sh, w, sh - (i % 2 ? 2 : 0)); g.clip(); g.fillStyle = Math.abs(q) > 0.42 ? '#FF1F2D' : '#fff'; g.fillText(T, w / 2 + q * j * (Math.abs(q) > 0.3 ? 2 : 0.4), h * 0.62, w * 0.92); g.restore(); } }
    // 5. the heartbeat gives up
    if (t > 0.5) { const q = clamp((t - 0.5) / 0.4), y0 = h * 0.76; g.strokeStyle = '#FF1F2D'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= w * q; x += 3) { const b = (x / w) * 7, a = Math.max(0, 1 - (x / w) * 1.8), f = b % 1, k = f > 0.4 && f < 0.6 ? Math.sin((f - 0.4) * 5 * Math.PI * 4) * (1 - Math.abs(f - 0.5) * 10) : 0; x ? g.lineTo(x, y0 - k * h * 0.14 * a) : g.moveTo(x, y0); } g.stroke(); g.fillStyle = '#fff'; g.fillRect(w * q - 5, y0 - 5, 10, 10); }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick); return end;
}
