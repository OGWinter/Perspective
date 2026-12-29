import type { Scene } from '../lib/types';
import { clamp, coarse, damp, loop, pointer, reducedMotion } from '../lib/env';

/* The name as plain type in an SVG. A point of focus drifts along each line: letters under it open up, the others make room,
   and the line always stays exactly as wide as the window. The small figures are the real width of each letter. */
export interface Plate { rows: [string, string]; bg: [string, string]; ink: [string, string]; mark: string }
export const plates: Plate[] = [
  { rows: ['', ''], bg: ['#C6FF1A', '#1B2BFF'], ink: ['#000000', '#EDEEE8'], mark: '#FF4B14' },
  { rows: ['', ''], bg: ['#EDEEE8', '#FF1F2D'], ink: ['#000000', '#000000'], mark: '#1B2BFF' },
  { rows: ['', ''], bg: ['#FF4B14', '#000000'], ink: ['#000000', '#FCEE0A'], mark: '#EDEEE8' },
];
export interface NameScene extends Scene { colours(i: number): void }
const NS = 'http://www.w3.org/2000/svg';
const el = <K extends keyof SVGElementTagNameMap>(tag: K, at: Record<string, string | number>, to?: Element) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, String(at[k])); to?.append(e); return e; };
const FONT = 'Anybody, "Archivo Black", "Arial Black", sans-serif';

export function mountName(svg: SVGSVGElement): NameScene {
  const still = reducedMotion(); interface Letter { t: SVGTextElement; n: SVGTextElement; tick: SVGLineElement; nat: number; w: number; x: number }
  interface Row { y: number; h: number; band: SVGRectElement; g: SVGGElement; letters: Letter[]; focus: number; line: SVGLineElement; box: SVGPathElement; colour: 0 | 1 } let rows: Row[] = [], ghosts: SVGUseElement[] = [], clips: SVGRectElement[] = [], w = 1, h = 1, dead = false, pal = 0, glitch = 0, nextG = 3.5, cap = 0.72, runner!: SVGRectElement; const ctx = document.createElement('canvas').getContext('2d')!;
  const paint = () => { const p = plates[pal]; rows.forEach(r => { r.band.setAttribute('fill', p.bg[r.colour]); r.g.setAttribute('fill', p.ink[r.colour]); r.line.setAttribute('stroke', p.mark); r.box.setAttribute('stroke', p.mark); }); ghosts.forEach((g, i) => g.setAttribute('fill', i % 2 ? p.mark : p.bg[1])); runner?.setAttribute('fill', p.mark); };
  const build = () => {
    const b = svg.getBoundingClientRect(); w = Math.max(280, b.width); h = Math.max(300, b.height); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.textContent = ''; rows = []; ghosts = []; clips = []; const tall = w < 700, words = tall ? ['PERSP', 'ECTIVE', '2077'] : ['PERSPECTIVE', '2077'], strip = 34, top = tall ? 78 : 84, defs = el('defs', {}, svg);
    ctx.font = `900 100px ${FONT}`; const m = ctx.measureText('H'); cap = (m.actualBoundingBoxAscent || 72) / 100; const free = h - top - strip * words.length, share = tall ? [0.30, 0.30, 0.40] : [0.46, 0.54]; let y = top; const all = el('g', { id: 'name-all' });
    words.forEach((word, i) => {
      const last = i === words.length - 1, rh = free * share[i], pad = Math.max(12, w * 0.014), inner = rh - pad * (tall ? 1.2 : 1.6), band = el('rect', { x: 0, y: i ? y : 0, width: w, height: (i ? rh : rh + top) + 1 }, svg), g = el('g', { 'font-family': FONT, 'font-weight': 900, 'font-size': inner / cap, id: `row-${i}` }, all), base = y + pad * 0.7 + inner;
      el('rect', { x: 0, y: y + rh, width: w, height: strip, fill: '#000' }, svg); const letters = [...word].map((ch): Letter => { const t = el('text', { y: base, lengthAdjust: 'spacingAndGlyphs' }, g); t.textContent = ch; const n = el('text', { y: y + rh + 22, fill: '#EDEEE8', 'font-family': '"Martian Mono", monospace', 'font-size': tall ? 10 : 12, 'text-anchor': 'middle' }, svg), tick = el('line', { y1: y + rh, y2: y + rh + 9, stroke: '#EDEEE8', 'stroke-width': 1.5 }, svg); return { t, n, tick, nat: ctx.measureText(ch).width / 100, w: 0, x: 0 }; });
      const line = el('line', { y1: i ? y : 0, y2: y + rh + strip, 'stroke-width': 2 }, svg), box = el('path', { fill: 'none', 'stroke-width': 3 }, svg); rows.push({ y: y + pad * 0.7, h: inner, band, g, letters, focus: i % 2 ? 0.8 : 0.15, line, box, colour: last ? 1 : 0 }); y += rh + strip;
    });
    svg.append(all); rows.forEach(r => svg.append(r.line, r.box)); for (let i = 0; i < 6; i++) { const c = el('clipPath', { id: `cut-${i}` }, defs); clips.push(el('rect', { x: 0, y: 0, width: w, height: 0 }, c)); const cg = el('g', { 'clip-path': `url(#cut-${i})` }, svg); ghosts.push(el('use', { href: '#name-all', visibility: 'hidden' }, cg)); } runner = el('rect', { width: 26, height: 5, y: rows[0].y }, svg); paint(); frame(0, 0.016);
  };
  const frame = (t: number, dt: number) => {
    const b = svg.getBoundingClientRect(), over = pointer.moved > 0 && performance.now() - pointer.moved < (coarse() ? 1800 : 6000) && pointer.y > b.top && pointer.y < b.bottom; const pad = Math.max(12, w * 0.014), gap = Math.max(3, w * 0.0045);
    rows.forEach((r, i) => {
      const auto = 0.5 + 0.46 * Math.sin(t * (0.34 + i * 0.07) + i * 2.1), goal = still ? 0.3 + i * 0.3 : over ? clamp((pointer.x - b.left) / w) : auto; r.focus = damp(r.focus, goal, still ? 60 : over ? 6 : 2.2, dt); const n = r.letters.length, total = w - pad * 2 - gap * (n - 1), sig = n > 5 ? 0.115 : 0.22; let sum = 0; const want = r.letters.map((l, k) => { const c = (k + 0.5) / n, v = l.nat * (0.42 + 1.95 * Math.exp(-(((c - r.focus) / sig) ** 2))); sum += v; return v; });
      let x = pad, wide = 0; r.letters.forEach((l, k) => { l.w = (want[k] / sum) * total; l.x = x; const st = clamp((l.w / ((l.nat * r.h) / cap)) * 100, 50, 150); l.t.setAttribute('x', x.toFixed(2)); l.t.setAttribute('textLength', l.w.toFixed(2)); l.t.style.fontStretch = `${st.toFixed(1)}%`; l.n.setAttribute('x', (x + l.w / 2).toFixed(1)); const s = String(Math.round(l.w)); if (l.n.textContent !== s) l.n.textContent = l.w > 24 ? s : ''; l.tick.setAttribute('x1', x.toFixed(1)); l.tick.setAttribute('x2', x.toFixed(1)); if (l.w > r.letters[wide].w) wide = k; x += l.w + gap; });
      const fx = pad + r.focus * (w - pad * 2); r.line.setAttribute('x1', fx.toFixed(1)); r.line.setAttribute('x2', fx.toFixed(1)); const q = r.letters[wide], a = q.x - gap * 0.5, z = q.x + q.w + gap * 0.5, u = r.y - gap, d = r.y + r.h + gap, c = Math.min(26, q.w * 0.25); r.box.setAttribute('d', `M${a} ${u + c}V${u}H${a + c}M${z - c} ${u}H${z}V${u + c}M${z} ${d - c}V${d}H${z - c}M${a + c} ${d}H${a}V${d - c}`);
    });
    if (still) return; const rr = rows[Math.floor(t / 4) % rows.length], k = (t % 4) / 4; runner.setAttribute('x', (k * (w + 40) - 30).toFixed(1)); runner.setAttribute('y', (rr.y + rr.h + Math.max(12, w * 0.014) * 0.9 + 1).toFixed(1));
    if (t > nextG && glitch <= 0) { glitch = 0.42; nextG = t + 5 + Math.random() * 5; } if (glitch > 0) { glitch -= dt; const step = Math.floor(glitch * 14); ghosts.forEach((g, i) => { const s = (n: number) => { const v = Math.sin(step * 7.13 + i * 13.7 + n * 3.1) * 43758.5; return v - Math.floor(v); }, on = glitch > 0 && s(9) > 0.25; g.setAttribute('visibility', on ? 'visible' : 'hidden'); clips[i].setAttribute('y', (s(1) * h).toFixed(0)); clips[i].setAttribute('height', (8 + s(2) * h * 0.09).toFixed(0)); g.setAttribute('x', ((s(3) - 0.5) * w * 0.10).toFixed(1)); }); }
  };
  const ro = new ResizeObserver(() => { if (!dead) build(); }); ro.observe(svg); void document.fonts?.load(`900 40px Anybody`).then(() => { if (!dead) build(); }, () => {}); const stop = loop(svg, (t, dt) => { if (!still && rows.length) frame(t, dt); });
  return { colours(i) { pal = i % plates.length; glitch = still ? 0 : 0.42; paint(); }, destroy() { dead = true; ro.disconnect(); stop(); } };
}
