import type { Scene } from '../lib/types';
import { clamp, coarse, damp, fit, loop, reducedMotion } from '../lib/env';
import { look, mul, ortho, persp, type M4 } from '../scenes/gl';
import { createStage, loadModel, type Light } from './stage';

/* The bust sits perfectly still. Only its brain moves: one neuron fires every second and the signal leaves through the wires. */
export interface AndroidScene extends Scene { fire(): void; nudge(dx: number, dy: number): void }
const light: Light = { key: [-2.4, 3.4, 3.6], keyC: [4.0, 3.9, 3.75], rimA: [3.2, 0.7, -1.4], rimAC: [0.62, 0.70, 0.86], rimB: [-3, -0.2, -1.8], rimBC: [2.6, 0.55, 0.15], lo: [0.03, 0.045, 0.32], hi: [0.24, 0.29, 0.78], soft: [2.6, 2.6, 2.6], glow: [0.62, 1, 0.12] };

export async function mountAndroid(canvas: HTMLCanvasElement, url: string, progress: (p: number) => void, onFire: () => void): Promise<AndroidScene> {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('WebGL is off in this browser');
  const st = createStage(gl, await loadModel(url, 5.2e6, progress), 2048), list = st.nodes.map((n): [string, M4] => [n, st.rest[n]]); const L = mul(ortho(2.3, 1, 14), look([-4, 5.4, 6], [0, -0.7, 0])); st.shadow(L, list);
  let w = 1, h = 1, dpr = 1, yaw = 0.46, pitch = 0.03, tyaw = 0.46, tpitch = 0.03, grab = false, moved = 0, lx = 0, ly = 0, since = 0; const still = reducedMotion();
  const fire = () => { st.fire(undefined, 1.15); onFire(); };
  const frame = (t: number, dt: number) => {
    if (t - since >= 1) { since = t; fire(); } st.tick(dt); st.state.t = t; yaw = damp(yaw, tyaw, still ? 60 : 9, dt); pitch = damp(pitch, tpitch, still ? 60 : 9, dt);
    const asp = w / h, wide = asp > 1.1, dist = wide ? 7.0 : 7.6, cy = -0.40, eye: [number, number, number] = [Math.sin(yaw) * Math.cos(pitch) * dist, cy + 0.25 + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist]; const P = persp(wide ? 0.44 : 0.50, asp, 0.5, 40); if (wide) P[8] = -0.24; const VP = mul(P, look(eye, [0, cy, 0]));
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); st.draw({ VP, L, cam: eye, light, list, w, h, dpr });
  };
  const down = (e: PointerEvent) => { grab = true; moved = 0; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { if (!grab) return; const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); tyaw -= dx * 0.0075; if (!coarse()) tpitch = clamp(tpitch + dy * 0.004, -0.3, 0.75); lx = e.clientX; ly = e.clientY; };
  const up = (e: PointerEvent) => { if (grab && moved < 6 && e.type === 'pointerup') for (let i = 0; i < 3; i++) setTimeout(fire, i * 90); grab = false; };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  const unfit = fit(canvas, 1.75, (a, b, c) => { w = a; h = b; dpr = c; }), stop = loop(canvas, frame); progress(1);
  return { fire, nudge(dx, dy) { tyaw += dx; tpitch = clamp(tpitch + dy, -0.3, 0.75); }, destroy() { unfit(); stop(); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
