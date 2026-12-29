/** Small shared helpers for motion, storage and drawing loops. */
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const reducedMotion = () => !!mq?.matches;
export const coarse = () => matchMedia('(hover: none), (pointer: coarse)').matches;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Frame-rate independent smoothing. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const store = {
  get(k: string) { try { return localStorage.getItem('p77:' + k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem('p77:' + k, v); } catch { /* private mode */ } },
};

/** Runs `frame` only while `el` is on screen and the tab is visible. With reduced motion it draws on demand. */
export function loop(el: Element, frame: (t: number, dt: number) => void) {
  let raf = 0, last = 0, seen = false, dead = false;
  const tick = (now: number) => { raf = 0; const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now; frame(now / 1000, dt); want(); };
  const want = () => { if (!raf && seen && !document.hidden && !dead) raf = requestAnimationFrame(tick); };
  const io = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; last = 0; want(); }, { rootMargin: '80px' });
  io.observe(el); const vis = () => { last = 0; want(); }; document.addEventListener('visibilitychange', vis);
  return () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener('visibilitychange', vis); };
}

/** Keeps a canvas sized to its box. Returns the CSS size and pixel ratio through `on`. */
export function fit(c: HTMLCanvasElement, maxDpr: number, on: (w: number, h: number, dpr: number) => void) {
  const go = () => { const r = c.getBoundingClientRect(); const d = Math.min(maxDpr, devicePixelRatio || 1); const w = Math.max(1, r.width), h = Math.max(1, r.height); c.width = Math.round(w * d); c.height = Math.round(h * d); on(w, h, d); };
  const ro = new ResizeObserver(go); ro.observe(c); go(); return () => ro.disconnect();
}

/** Live pointer position in page space, shared by every scene. */
export const pointer = { x: -1, y: -1, moved: 0, down: false };
if (typeof window !== 'undefined') {
  const set = (e: PointerEvent) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.moved = performance.now(); };
  addEventListener('pointermove', set, { passive: true });
  addEventListener('pointerdown', e => { set(e); pointer.down = true; }, { passive: true });
  addEventListener('pointerup', () => { pointer.down = false; }, { passive: true });
  addEventListener('pointercancel', () => { pointer.down = false; }, { passive: true });
}
