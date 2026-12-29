import type { Scene } from '../lib/types';
import { clamp, damp, fit, lerp, loop, pointer, reducedMotion } from '../lib/env';
import { current, level, playing, position, spectrum, heard } from '../lib/audio';
import { FULL, look, mul, ortho, persp, program, type M4 } from './gl';
import { createStage, ident, loadModel, type Light } from './stage';

/* An original android pianist under a moon. For the built-in tapes the fingers play the real notes of the recording;
   for your own files they follow the pitches the analyser hears. The camera cuts every 5 to 10 seconds. */
type V3 = [number, number, number]; type Note = { t: number; end: number; key: number; finger: number; base: number };
const rx = (a: number): M4 => { const c = Math.cos(a), s = Math.sin(a), m = ident(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
const ry = (a: number): M4 => { const c = Math.cos(a), s = Math.sin(a), m = ident(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; };
const rz = (a: number): M4 => { const c = Math.cos(a), s = Math.sin(a), m = ident(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; };
const tr = (x: number, y: number, z: number): M4 => { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; };
const chain = (...m: M4[]) => m.reduce(mul); const at = (m: M4, p: V3): V3 => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: V3) => Math.hypot(...a), nrm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const BLACK = new Set([1, 3, 6, 8, 10]);
/* Right hand, wrist at the origin, fingers along +x, little finger toward +z. The left hand is the mirror image. */
const ROOT: V3[] = [[0.024, -0.010, -0.030], [0.088, 0.003, -0.028], [0.092, 0.006, -0.0085], [0.087, 0.004, 0.0115], [0.077, -0.001, 0.030]], SIZE = [0.98, 0.95, 1.04, 0.98, 0.82], OFF = [-0.060, -0.032, -0.0085, 0.0145, 0.039], REACH = [0.026, 0.044, 0.050, 0.046, 0.034];
const FINGERS: number[][] = [[], [2], [1, 3], [0, 2, 4], [0, 1, 2, 4], [0, 1, 2, 3, 4]];

const SKY = `uniform vec2 uR,uSh;uniform vec3 uX,uY,uZ,uCam,uMd,uTint;uniform float uTan,uA,uB,uT,uFloor;uniform mat4 uL;uniform sampler2D uMoon;uniform highp sampler2DShadow uS;out vec4 o;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 sky(vec3 r){vec3 mx=normalize(cross(vec3(0,1,0),-uMd)),my=cross(-uMd,mx);float k=dot(r,uMd);vec2 q=vec2(dot(r,mx),dot(r,my))/max(k,.001)/uA;float d=k>0.?length(q):9.;vec3 c=mix(vec3(.020,.018,.060),vec3(.004,.004,.016),smoothstep(-.1,.7,r.y));c+=vec3(.34,.38,.95)*.34*exp(-max(d-1.,0.)*(1.9-uB*.8))+uTint*.10*exp(-max(d-1.,0.)*3.5)*(1.+uB*2.);c+=vec3(.75,.8,1.)*.38*exp(-max(d-1.,0.)*14.);
if(d<1.01){vec3 m=texture(uMoon,q*.5+.5).rgb;c=mix(c,m*(.90+uB*.16),smoothstep(1.006,.996,d));}
else{vec3 a=abs(r);vec2 s=a.x>a.y&&a.x>a.z?r.yz/a.x+3.:a.y>a.z?r.xz/a.y+7.:r.xy/a.z;s*=58.;vec2 i=floor(s);float b=h1(i);c+=vec3(.8,.87,1.)*step(.986,b)*smoothstep(.22,.0,length(fract(s)-.5))*(.3+.7*h1(i+7.));}return c;}
void main(){vec2 p=(gl_FragCoord.xy*2.-uR)/uR;p+=uSh;vec3 r=normalize(uZ+uX*p.x*uTan*uR.x/uR.y+uY*p.y*uTan);
if(uFloor<.5){if(r.y<0.)r.y=-r.y;vec3 c=sky(r);o=vec4(pow(max(c,0.),vec3(.80)),1.);return;}
if(r.y>-.0005)discard;float t=-uCam.y/r.y;vec3 x=uCam+r*t;vec4 s=uL*vec4(x+vec3(0,.004,0),1.);float sh=1.;if(abs(s.x)<1.&&abs(s.y)<1.){sh=0.;for(int i=0;i<9;i++)sh+=texture(uS,vec3(s.xy*.5+.5+vec2(i%3-1,i/3-1)*2.2/1536.,s.z*.5+.498));sh/=9.;}
float fr=pow(1.+r.y,4.);float d=length(x.xz-vec2(.4,0.));float g=exp(-d*.22);vec3 c=vec3(.095,.105,.21)*sh*g+vec3(.010,.010,.028);float ring=smoothstep(.012,.004,abs(d-2.9))*.25*sh;c+=uTint*ring*(.35+uB);float a=mix(.90,.52,fr);o=vec4(pow(c,vec3(.80))*a,a);}`;
const MOON = `out vec4 o;float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
void main(){vec2 q=gl_FragCoord.xy/512.-1.;float d=length(q);vec3 n=vec3(q,sqrt(max(0.,1.-d*d)));vec2 s=q*(1.+.30*d*d);float f=fb(s*1.9+4.),g=fb(s*8.+9.),w=fb(s*3.4+vec2(f*2.,1.));vec3 k=mix(vec3(1.,.985,.94),vec3(.52,.56,.74),smoothstep(.40,.66,f)*.85);k*=.80+.40*g;k*=.90+.2*w;
for(int i=0;i<46;i++){float a=h1(vec2(i,1.))*6.283,r=sqrt(h1(vec2(i,3.)))*.95;vec2 c=vec2(cos(a),sin(a))*r,e=q-c;float R=.012+.085*pow(h1(vec2(i,8.)),3.5);float l=length(e);k*=1.-.16*smoothstep(R,R*.6,l);k+=.17*smoothstep(R*.28,.0,abs(l-R))*dot(normalize(e+1e-4),vec2(-.6,.8));k+=.05*smoothstep(R*4.,R,l)*step(R,l)*step(.06,R);}k*=.42+.62*pow(n.z,.55);o=vec4(clamp(k,0.,1.6),1.);}`;
const SHEET_V = `layout(location=0) in vec2 aQ;uniform mat4 uM,uVP;uniform float uF;out vec2 vQ;out vec3 vN;void main(){vQ=aQ;vec3 p=vec3((aQ.x-.5)*.21,(aQ.y-.5)*.297,.030*sin(aQ.y*3.1+uF)+.012*sin(aQ.x*4.+uF*1.7));vN=mat3(uM)*normalize(vec3(-.04*cos(aQ.x*4.+uF*1.7),-.3*cos(aQ.y*3.1+uF),1.));gl_Position=uVP*uM*vec4(p,1.);}`;
const SHEET_F = `in vec2 vQ;in vec3 vN;out vec4 o;void main(){vec2 q=vQ;float m=step(.10,q.x)*step(q.x,.90);float b=fract(q.y*7.);float l=0.;for(int i=0;i<5;i++)l=max(l,smoothstep(.016,.006,abs(b-.30-.09*float(i))));l*=m*step(.07,q.y)*step(q.y,.93);vec2 n=vec2(fract(q.x*13.)-.5,b-.48-.22*sin(floor(q.x*13.)*2.3+floor(q.y*7.)*5.));l=max(l,m*smoothstep(.20,.14,length(n*vec2(.75,2.8)))*step(.07,q.y)*step(q.y,.93));float t=.5+.5*abs(dot(normalize(vN),normalize(vec3(-.4,.5,-1.))));vec3 c=mix(vec3(.72,.75,.92),vec3(.05,.05,.12),l*.8)*t;o=vec4(c,1.);}`;

interface Shot { eye(f: Frame): V3; aim(f: Frame): V3; fov: number; moon: V3; size: number }
interface Frame { u: number; hands: number; right: number; tall: boolean }
const shots: Record<'wide' | 'hands' | 'face' | 'behind' | 'over', Shot> = {
  wide: { eye: f => [0.05 + f.u * 0.55, 1.0 + f.u * 0.12, f.tall ? 6.6 : 5.0], aim: f => [f.tall ? 0.12 : 0.36, f.tall ? 0.86 : 0.84, 0], fov: 0.52, moon: [-0.10, 0.20, -1], size: 0.235 },
  hands: { eye: f => [0.02 + f.u * 0.05, 1.03 - f.u * 0.05, clamp(f.right + 0.52 - f.u * 0.08, 0.3, 0.67)], aim: f => [-0.015, 0.75, lerp(f.hands, f.right, 0.62)], fov: 0.54, moon: [-0.25, 0.10, -1], size: 0.4 },
  face: { eye: f => [0.44 - f.u * 0.05, 1.19 + f.u * 0.03, 0.62 - f.u * 0.14], aim: f => [f.tall ? -0.27 : -0.315, 1.235, f.tall ? -0.07 : 0], fov: 0.46, moon: [-0.72, 0.12, -0.66], size: 0.24 },
  behind: { eye: f => [-2.5 + f.u * 0.4, 1.75, 1.7 - f.u * 0.5], aim: () => [0.35, 0.88, -0.06], fov: 0.50, moon: [0.93, 0.02, -0.55], size: 0.30 },
  over: { eye: f => [-0.22 + f.u * 0.10, 2.05 - f.u * 0.18, 0.16], aim: f => [0.09, 0.74, f.hands * 0.5], fov: 0.52, moon: [0.2, 0.4, -1], size: 0.3 },
};
export type ShotName = keyof typeof shots;
const ORDER: ShotName[] = ['wide', 'hands', 'face', 'wide', 'over', 'behind', 'hands', 'face'];
export interface PianistScene extends Scene { tint(hex: string): void }

export async function mountPianist(canvas: HTMLCanvasElement, url: string, notesUrl: string, progress: (p: number) => void, onShot: (n: ShotName) => void, lost: (e: Error) => void, leave: AbortSignal): Promise<PianistScene> {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('WebGL is off in this browser');
  const free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  const [model, scores] = await Promise.all([loadModel(url, 5.4e6, progress, leave), fetch(notesUrl, { signal: leave }).then(r => (r.ok ? r.json() : {}) as Promise<Record<string, number[]>>).catch((): Record<string, number[]> => ({}))]).catch(e => { free(); throw e; });
  const st = createStage(gl, model, 1536), skyP = program(gl, FULL, SKY), sheetP = program(gl, SHEET_V, SHEET_F), empty = gl.createVertexArray();
  // The moon is painted once into a texture.
  const moonT = gl.createTexture(), mfb = gl.createFramebuffer(), mp = program(gl, 'void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}', MOON); gl.bindTexture(gl.TEXTURE_2D, moonT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1024, 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, mfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, moonT, 0); gl.viewport(0, 0, 1024, 1024); gl.disable(gl.DEPTH_TEST); gl.useProgram(mp.p); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.DEPTH_TEST); gl.generateMipmap(gl.TEXTURE_2D);
  const G = 9, quad: number[] = []; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) quad.push(...[0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1].map((v, i) => (v + (i % 2 ? y : x)) / G)); const sv = gl.createVertexArray(); gl.bindVertexArray(sv); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(quad), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);

  const zOf = (k: number) => { const z = st.zw[String(k)]; return z !== undefined ? z : (st.zw[String(k - 1)] + st.zw[String(k + 1)]) / 2; };
  /** Gives every note a finger from the other notes that hand plays around the same moment, and the hand position that finger implies. */
  const finger = (ks: number[], k: number, side: number) => { const s = [...new Set(ks)].sort((a, b) => (a - b) * side); let i = s.indexOf(k), n = s.length; if (n > 5) { i = Math.round((i / (n - 1)) * 4); n = 5; } return FINGERS[n][i]; };
  const plan = (id: string): [Note[], Note[]] | null => { const r = scores[id]; if (!r) return null; const out: [Note[], Note[]] = [[], []]; for (let i = 0; i < r.length; i += 4) out[r[i + 3]].push({ t: r[i] / 100, end: (r[i] + r[i + 1]) / 100, key: r[i + 2], finger: 0, base: 0 }); out.forEach((l, hi) => { const side = hi ? 1 : -1; l.sort((a, b) => a.t - b.t); let a = 0; l.forEach(n => { while (l[a].t < n.t - 0.42) a++; const ks: number[] = []; for (let j = a; j < l.length && l[j].t < n.t + 0.42; j++) if (Math.abs(l[j].key - n.key) <= 13) ks.push(l[j].key); n.finger = finger(ks, n.key, side); n.base = zOf(n.key) - OFF[n.finger] * side; }); }); return out; };
  const plans = new Map<string, [Note[], Note[]] | null>(); const heardNotes: [Note[], Note[]] = [[], []];
  const hand = [0, 1].map(i => ({ side: i ? 1 : -1, z: i ? 0.17 : -0.17, dip: 0, tip: OFF.map((o, f): V3 => [REACH[f], 0.752, (i ? 0.17 : -0.17) + o * (i ? 1 : -1)]) }));

  let w = 1, h = 1, dpr = 1, si = 0, su = 0, len0 = 7.5, bass = 0, tint = [0.6, 0.7, 1], cur = [...tint], lean = 0, nod = 0, turn = 0, last = -1, lastFire = 0, px = 0; const still = reducedMotion();
  const sheets = Array.from({ length: 15 }, (_, i) => ({ s: i * 1.7, x: -2.4 + ((i * 0.618) % 1) * 5.4, z: -0.9 - ((i * 0.381) % 1) * 3.4, v: 0.055 + ((i * 0.27) % 1) * 0.06 }));
  const light: Light = { key: [-1.5, 2.6, -2.9], keyC: [5.2, 5.4, 6.4], rimA: [-2.4, 0.9, 1.3], rimAC: [0.34, 0.42, 1.1], rimB: [2.2, 1.6, 2.4], rimBC: [0.60, 0.62, 0.80], lo: [0.012, 0.012, 0.03], hi: [0.07, 0.08, 0.19], soft: [2.2, 2.3, 2.8], glow: [0.62, 1, 0.12] };
  const L = mul(ortho(2.35, 0.5, 9), look([0.5 - 1.5 * 1.25, 0.6 + 2.6 * 1.25, -2.9 * 1.25], [0.5, 0.6, 0]));

  const pose = (t: number, dt: number): [string, M4][] => {
    const on = playing(), now = position(), tr0 = current(); if (!plans.has(tr0.id)) plans.set(tr0.id, plan(tr0.id)); let both = plans.get(tr0.id) ?? null;
    if (!both) { // a file of yours: play what the analyser hears
      if (on) for (const k of heard()) { const hi = k >= 60 ? 1 : 0, l = heardNotes[hi]; if (l.some(n => n.key === k && n.end > now && n.t <= now)) continue; const side = hi ? 1 : -1, ks = [...l.filter(n => n.t > now - 0.35 && Math.abs(n.key - k) < 13).map(n => n.key), k], f = finger(ks, k, side); l.push({ t: now, end: now + 0.26, key: k, finger: f, base: zOf(k) - OFF[f] * side }); if (l.length > 24) l.shift(); } both = heardNotes; }
    const list: [string, M4][] = []; st.keys.fill(0); let hit = 0, mean = 0;
    hand.forEach((H, hi) => {
      const notes = both![hi]; let a = 0, b = notes.length; while (a < b) { const m = (a + b) >> 1; if (notes[m].t < now - 2.3) a = m + 1; else b = m; }
      let zs = 0, ws = 0; const act: (Note | undefined)[] = [], soon: (Note | undefined)[] = [];
      if (on) for (let i = a; i < notes.length && notes[i].t < now + 0.7; i++) { const n = notes[i], held = n.t <= now && n.end > now, wt = held ? 1 : Math.exp(-(((n.t - now - 0.06) / 0.2) ** 2)) * (n.end > now ? 1 : 0.4); zs += n.base * wt; ws += wt; if (held) { if (!act[n.finger] || act[n.finger]!.t < n.t) act[n.finger] = n; } else if (n.t > now && n.t < now + 0.22 && !soon[n.finger]) soon[n.finger] = n; if (n.t <= now && n.t > last && now - last < 0.5) hit = Math.max(hit, n.key); }
      const rest = H.side * (0.17 + 0.006 * Math.sin(t * 0.7 + hi)); H.z = damp(H.z, ws > 0.02 ? clamp(zs / ws, -0.6, 0.6) : on ? H.z : rest, on ? 13 : 3, dt); if (hi ? H.z < hand[0].z + 0.10 : H.z > hand[1].z - 0.10) H.z = (hi ? hand[0].z : hand[1].z) + H.side * 0.10; mean += H.z / 2;
      const press = act.filter(Boolean).length; H.dip = damp(H.dip, press ? 1 : 0, 16, dt);
      const W: V3 = [-0.082 + (act.some(n => n && BLACK.has(n.key % 12)) ? 0.018 : 0), 0.806 - H.dip * 0.005 + (on ? 0.003 * Math.sin(t * 2.1 + hi * 2) : 0.001 * Math.sin(t * 1.2)), H.z], yaw = clamp(H.z * -0.55, -0.4, 0.4); const mir = ident(); mir[10] = H.side; const palm = chain(tr(...W), ry(yaw), rz(-0.10), mir); list.push(['palm', palm]);
      for (let f = 0; f < 5; f++) {
        const n = act[f], s = soon[f]; const q = n ?? s; let g: V3;
        if (q) { const bl = BLACK.has(q.key % 12), top = bl ? 0.7475 : 0.735, d = n ? Math.min(1, (now - n.t) / 0.035 + 0.35) : 0; if (n) st.keys[q.key - 21] = Math.max(st.keys[q.key - 21], d); g = [(bl ? 0.078 : 0.030) + (f === 0 ? -0.008 : 0), top + 0.0062 - (n ? d * 0.0095 : -0.016), zOf(q.key)]; }
        else g = [REACH[f], 0.752 + (on ? 0.006 : 0.0) - (on ? 0 : 0.0095), H.z + OFF[f] * H.side];
        const T = H.tip[f], rate = n ? 46 : 20; T[0] = damp(T[0], g[0], rate, dt); T[1] = damp(T[1], g[1], rate, dt); T[2] = damp(T[2], g[2], rate, dt);
        // Tip position in the hand's own space, then a planar three-bone solve: the last joint bends 0.55 as much as the middle one.
        const dx = T[0] - W[0], dy = T[1] - W[1], dz = T[2] - W[2], c = Math.cos(yaw), sn = Math.sin(yaw); let lx = c * dx - sn * dz, lz = sn * dx + c * dz; const ly0 = dy, cp = Math.cos(0.10), sp = Math.sin(0.10); const ly = ly0 * cp + lx * sp; lx = lx * cp - ly0 * sp; lz *= H.side;
        const r = ROOT[f], X = lx - r[0], Y = ly - r[1], Z = lz - r[2], k = SIZE[f], A = 0.046 * k, B = 0.029 * k, C = 0.0245 * k, side = clamp(Math.atan2(-Z, Math.max(X, 0.012)), -0.95, 0.95), R = Math.hypot(X, Z), D = clamp(Math.hypot(R, Y), 0.03, (A + B + C) * 0.998); let lo = 0.02, hiA = 1.9;
        const tip = (q2: number): [number, number] => [A + B * Math.cos(q2) + C * Math.cos(1.55 * q2), -B * Math.sin(q2) - C * Math.sin(1.55 * q2)]; for (let i = 0; i < 13; i++) { const m = (lo + hiA) / 2, e = tip(m); if (Math.hypot(e[0], e[1]) > D) lo = m; else hiA = m; } const e = tip(lo), q1 = Math.atan2(Y, R) - Math.atan2(e[1], e[0]); const sc = ident(); sc[0] = sc[5] = sc[10] = k;
        const m0 = chain(palm, tr(...r), ry(side), rz(clamp(q1, -1.2, 1.2))), m1 = chain(m0, tr(A, 0, 0), rz(-lo)), m2 = chain(m1, tr(B, 0, 0), rz(-0.55 * lo)); list.push(['ph0', mul(m0, sc)], ['ph1', mul(m1, sc)], ['ph2', mul(m2, sc)]);
      }
    });
    if (hit && t - lastFire > 0.11) { lastFire = t; st.fire(Math.floor(((hit * 0.137) % 1) * st.neuronCount), 0.8); } if (!on && t - lastFire > 1) { lastFire = t; st.fire(undefined, 0.8); } last = now;
    const beat = on ? bass : 0; lean = damp(lean, 0.13 + beat * 0.05 + 0.018 * Math.sin(t * 0.9), 2.2, dt); nod = damp(nod, (on ? 0.02 + beat * 0.10 : 0.06) + 0.03 * Math.sin(t * 0.62), 3, dt); turn = damp(turn, clamp(mean * 1.6, -0.5, 0.5), 1.6, dt);
    const hip: V3 = [-0.5, 0.545, 0], torso = chain(tr(...hip), rx(turn * 0.16 + 0.012 * Math.sin(t * 0.7)), rz(-lean), tr(-hip[0], -hip[1], -hip[2])); list.push(['torso', torso]); const nk: V3 = [-0.345, 1.165, 0], neck = chain(torso, tr(...nk), ry(-turn * 0.55), rz(-nod), tr(-nk[0], -nk[1], -nk[2])); for (const n of ['head', 'head_glass', 'head_brain']) list.push([n, mul(neck, st.rest[n])]);
    for (const H of hand) { const S = at(torso, [-0.402, 1.012, H.side * 0.182]), W: V3 = [-0.108, 0.802 - H.dip * 0.004, H.z - H.side * 0.004], d = sub(W, S), D = Math.min(len(d), 0.552), n = nrm(d), a = (0.0841 - 0.0729 + D * D) / (2 * D), hh = Math.sqrt(Math.max(0.0004, 0.0841 - a * a)); let pole: V3 = [-0.55, -0.72, H.side * 0.72]; const dp = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2]; pole = nrm([pole[0] - n[0] * dp, pole[1] - n[1] * dp, pole[2] - n[2] * dp]); const E: V3 = [S[0] + n[0] * a + pole[0] * hh, S[1] + n[1] * a + pole[1] * hh, S[2] + n[2] * a + pole[2] * hh], nm = H.side < 0 ? 'sleeve_L' : 'sleeve_R'; st.sleeves[nm] = { s: S, e: E, w: W }; list.push([nm, ident()]); const f = nrm(sub(W, E)), z = nrm(cross(f, [0, 1, 0])), y = cross(z, f), m = ident(); m.set([f[0], f[1], f[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, W[0] + f[0] * 0.006, W[1] + f[1] * 0.006, W[2] + f[2] * 0.006, 1]); list.push(['cuff', m]); }
    for (const n of ['piano', 'keys', 'bench', 'legs', 'tails', 'sheet', 'pedal_0', 'pedal_1']) list.push([n, ident()]); const pd = ident(); pd[13] = on ? -0.012 : 0; list.push(['pedal_2', pd]); return list;
  };
  const frame = (t: number, dt: number) => {
    spectrum(); bass += (level(1, 9) - bass) * Math.min(1, dt * 9); cur = cur.map((c, i) => c + (tint[i] - c) * Math.min(1, dt * 2)); st.tick(dt); st.state.t = t; const list = pose(t, dt);
    su += dt; if (!still && su > len0) { su = 0; si = (si + 1) % ORDER.length; len0 = 5 + Math.random() * 5; onShot(ORDER[si]); } const S = shots[ORDER[si]], asp = w / h, f: Frame = { u: still ? 0.5 : su / len0, hands: (hand[0].z + hand[1].z) / 2, right: hand[1].z, tall: asp < 1 }; const eye = S.eye(f), aim = S.aim(f);
    px = damp(px, pointer.moved && !still ? clamp(pointer.x / innerWidth - 0.5, -0.5, 0.5) : 0, 2, dt); eye[0] += px * 0.16;
    const fov = S.fov * (asp < 1 && ORDER[si] !== 'wide' ? 1.25 : 1), P = persp(fov, asp, 0.05, 40), sx = asp > 1.25 ? -0.10 : 0, sy = asp < 1 ? -0.22 : -0.12; P[8] = sx; P[9] = sy; const V = look(eye, aim), VP = mul(P, V), X = [V[0], V[4], V[8]], Y = [V[1], V[5], V[9]], Z = [-V[2], -V[6], -V[10]];
    const glow = cur.map(c => 0.25 + c * 0.75); light.glow = glow; light.rimAC = [0.18 + cur[0] * 0.5, 0.2 + cur[1] * 0.5, 0.45 + cur[2] * 0.7]; const close = ORDER[si] === 'face' || ORDER[si] === 'hands' || ORDER[si] === 'over'; light.rimBC = close ? [1.15, 1.2, 1.55] : [0.5, 0.52, 0.72];
    st.shadow(L, list); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const sky = (floor: number) => { gl.useProgram(skyP.p); gl.bindVertexArray(empty); const { u } = skyP; gl.uniform2f(u('uR'), canvas.width, canvas.height); gl.uniform2f(u('uSh'), sx, sy); gl.uniform3fv(u('uX'), X); gl.uniform3fv(u('uY'), Y); gl.uniform3fv(u('uZ'), Z); gl.uniform3fv(u('uCam'), eye); gl.uniform3fv(u('uMd'), nrm(S.moon)); gl.uniform3fv(u('uTint'), cur); gl.uniform1f(u('uTan'), Math.tan(fov / 2)); gl.uniform1f(u('uA'), S.size * (asp < 1 && ORDER[si] === 'wide' ? 0.72 : 1)); gl.uniform1f(u('uB'), bass); gl.uniform1f(u('uT'), t); gl.uniform1f(u('uFloor'), floor); gl.uniformMatrix4fv(u('uL'), false, L); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.shadowTex); gl.uniform1i(u('uS'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, moonT); gl.uniform1i(u('uMoon'), 1); gl.activeTexture(gl.TEXTURE0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    gl.disable(gl.DEPTH_TEST); sky(0); gl.enable(gl.DEPTH_TEST); const o = { VP, L, cam: eye as number[], light, list, w, h, dpr, bias: 0.00003 };
    if (eye[1] < 1.9 && !close) { st.draw({ ...o, flip: true }); gl.clear(gl.DEPTH_BUFFER_BIT); }
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); sky(1); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    gl.useProgram(sheetP.p); gl.uniformMatrix4fv(sheetP.u('uVP'), false, VP); gl.bindVertexArray(sv); for (const q of sheets) { const life = (t * q.v + q.s) % 3.4, m = chain(tr(q.x + 0.35 * Math.sin(t * 0.3 + q.s), 3.3 - life, q.z + 0.3 * Math.sin(t * 0.23 + q.s * 2)), ry(t * 0.35 + q.s * 3), rx(0.9 * Math.sin(t * 0.5 + q.s)), rz(t * 0.22 + q.s)); gl.uniformMatrix4fv(sheetP.u('uM'), false, m); gl.uniform1f(sheetP.u('uF'), t * 1.3 + q.s); gl.drawArrays(gl.TRIANGLES, 0, quad.length / 2); }
    st.draw(o);
  };
  let slow = 0, scale = 1; const unfit = fit(canvas, 1.6, (a, b, c) => { w = a; h = b; dpr = c * scale; if (scale < 1) { canvas.width = Math.round(a * dpr); canvas.height = Math.round(b * dpr); } });
  const stop = loop(canvas, (t, dt) => { frame(t, dt); if (dt > 0.034) { if (++slow > 60 && scale > 0.5) { scale *= 0.8; slow = 0; dpr *= 0.8; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); } } else slow = Math.max(0, slow - 0.5); });
  const gone = (e: Event) => { e.preventDefault(); stop(); lost(new Error('The browser took the graphics memory back')); }; canvas.addEventListener('webglcontextlost', gone);
  progress(1); onShot(ORDER[0]);
  if (typeof location !== 'undefined' && /^(localhost|127\.)/.test(location.hostname)) (window as unknown as { __shot: (n: ShotName) => void }).__shot = n => { si = ORDER.indexOf(n); su = 0; len0 = 999; onShot(n); };
  return { tint(hex) { tint = [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 1.6); }, destroy() { canvas.removeEventListener('webglcontextlost', gone); unfit(); stop(); free(); } };
}
