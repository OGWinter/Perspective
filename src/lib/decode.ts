import { reducedMotion } from './env';
const SET = 'ABCDEFGHKMNPRSTVXYZ0123456789/<>=+*#';
/** Terminal-style reveal: noise settles into the real words, left to right. The full text is in the DOM for screen readers via aria-label. */
export function decode(el: HTMLElement, text: string, delay = 0, ms = 520) {
  if (reducedMotion()) { el.textContent = text; return () => {}; }
  let raf = 0; const t0 = performance.now() + delay; el.textContent = '\u00a0';
  const tick = (now: number) => { const p = (now - t0) / ms; if (p >= 1) { el.textContent = text; return; } if (p > 0) { const n = Math.floor(p * text.length); let s = text.slice(0, n); for (let i = n; i < Math.min(text.length, n + 7); i++) s += text[i] === ' ' ? ' ' : SET[Math.floor(Math.random() * SET.length)]; el.textContent = s; } raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
}
