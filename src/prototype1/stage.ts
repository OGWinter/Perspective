import { clamp } from '../lib/env';
import { program, type M4 } from '../scenes/gl';

/* The renderer both characters share: loads a .glb, draws it with soft shadows and studio light, and runs the living brain. */
interface Gltf { extras: { neurons: { p: number[]; e: number[] }; zw?: Record<string, number> }; nodes: { name: string; mesh: number; matrix?: number[] }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[]; materials: { name: string; pbrMetallicRoughness: { baseColorFactor: number[]; metallicFactor: number; roughnessFactor: number } }[]; accessors: { bufferView: number; componentType: number; count: number; type: string }[]; bufferViews: { byteOffset: number; byteLength: number; byteStride?: number }[] }
export interface Model { J: Gltf; bin: Uint8Array }
/** Accepts a .glb, or a .json holding the same bytes as one gzipped base64 string (some hosts refuse .glb files). */
export async function loadModel(url: string, size: number, progress: (p: number) => void): Promise<Model> {
  const res = await fetch(url); if (!res.ok || !res.body) throw new Error('The 3D model did not load');
  const total = Number(res.headers.get('content-length')) || size, rd = res.body.getReader(), parts: Uint8Array[] = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(clamp(got / total, 0, 0.98)); }
  let file = new Uint8Array(got); parts.reduce((o, b) => (file.set(b, o), o + b.length), 0);
  if (url.endsWith('.json')) { const raw = Uint8Array.from(atob((JSON.parse(new TextDecoder().decode(file)) as string[])[0]), c => c.charCodeAt(0)); file = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
  const jl = new DataView(file.buffer).getUint32(12, true); return { J: JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + jl))) as Gltf, bin: file.subarray(28 + jl) };
}

/* What each material does beyond plain shading. */
const KIND: Record<string, number> = { ceramic: 1, shell: 9, brain: 2, lens: 3, glass: 4, wire_black: 5, wire_orange: 5, wire_lime: 5, wire_white: 5, ivory: 6, ebony: 6, lacquer: 7, shirt: 8, glow: 10 };
const VS = `in vec3 aP;in vec3 aN;in vec4 aC;in vec2 aU;uniform mat4 uM,uVP,uL;uniform int uBend;uniform float uK[88];uniform vec3 uS,uE,uW;uniform float uT,uFlip;out vec3 vP,vN,vO;out vec4 vS;out float vA,vU;
vec3 lim(float f){float a=.40,b=.64,m=.52;vec3 p0=mix(uS,uE,a/m),p1=mix(uE,uW,(b-m)/(1.-m));if(f<a)return mix(uS,uE,f/m);if(f>b)return mix(uE,uW,(f-m)/(1.-m));float t=(f-a)/(b-a);return mix(mix(p0,uE,t),mix(uE,p1,t),t);}
void main(){vec3 p=aP,n=aN;vU=aU.x;
if(uBend==1){int k=int(aU.x+.5)-21;p.y-=uK[k]*.0105*clamp((.15-p.x)/.15,0.,1.);}
if(uBend==2){float f=aU.x;vec3 c=lim(f),t=normalize(lim(min(f+.02,1.))-lim(max(f-.02,0.)));vec3 b=normalize(cross(uE-uS,uW-uE)),d=cross(t,b);p=c+b*aP.x+d*aP.z;n=normalize(b*aN.x+d*aN.z);}
if(uBend==3){float f=aU.x*aU.x;p.x+=f*.020*sin(uT*1.1+p.z*7.);p.z+=f*.008*sin(uT*.8+p.y*5.);}
vO=aP;vec4 w=uM*vec4(p,1.);w.y*=uFlip;vP=w.xyz;vN=mat3(uM)*n;vN.y*=uFlip;vA=aC.r;vS=uL*vec4(vP+normalize(vN)*.004,1.);gl_Position=uVP*w;}`;
const FS = `in vec3 vP,vN,vO;in vec4 vS;in float vA,vU;uniform vec3 uCam,uCol,uKey,uKeyC,uRimA,uRimAC,uRimB,uRimBC,uLo,uHi,uSoft,uGlow;uniform float uT,uMet,uRou,uHead,uShT,uPulse,uDim,uView;uniform int uKind;uniform vec4 uWave[5];uniform highp sampler2DShadow uSh;out vec4 o;
float shadow(){vec3 s=vS.xyz*.5+.5;if(s.z>1.||abs(vS.x)>1.||abs(vS.y)>1.)return 1.;float a=0.;for(int i=0;i<9;i++){vec2 f=vec2(i%3-1,i/3-1)*1.5*uShT;a+=texture(uSh,vec3(s.xy+f,s.z-.0016));}return a/9.;}
float bx(vec3 r,vec3 d,vec2 z,float s){vec3 x=normalize(cross(vec3(0,1,0),d)),y=cross(d,x);float k=dot(r,d);vec2 q=vec2(dot(r,x),dot(r,y))/max(k,.001);return k>0.?smoothstep(z.x+s,z.x-s,abs(q.x))*smoothstep(z.y+s,z.y-s,abs(q.y)):0.;}
vec3 env(vec3 r,float ro){float s=.05+ro*.75,m=1./(1.+ro*2.2);vec3 c=mix(uLo,uHi,smoothstep(-.6,.8,r.y));c+=uSoft*bx(r,normalize(uKey),vec2(.45,.32),s)*m;c+=uRimAC*.55*bx(r,normalize(uRimA),vec2(.10,.9),s)*m;c+=uRimBC*.55*bx(r,normalize(uRimB),vec2(.12,.9),s)*m;return c;}
vec3 lit(vec3 N,vec3 V,vec3 L,vec3 lc,vec3 al,float me,float ro){vec3 H=normalize(L+V);float nl=max(dot(N,L),0.),nv=max(dot(N,V),.02),nh=max(dot(N,H),0.),a=ro*ro,a2=a*a,dd=nh*nh*(a2-1.)+1.,D=a2/(3.1416*dd*dd),k=(ro+1.)*(ro+1.)/8.,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);vec3 F0=mix(vec3(.04),al,me),F=F0+(1.-F0)*pow(1.-max(dot(H,V),0.),5.);return (al*(1.-me)*(1.-F)/3.1416+min(D*G,40.)*F)*lc*nl;}
/* Panel seams and small print, drawn in the model's own space so they stay razor sharp. */
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
float seam(vec3 p){float x=abs(p.x),g=9.;if(uHead<1.5){if(p.z<.0)g=min(g,abs(p.z+.52+.18*p.y));if(p.z<.10&&p.y<-.20)g=min(g,abs(p.y+.36-.5*(p.z)));if(p.z>.4&&p.y>.2)g=min(g,max(x-.0,abs(p.y-.34)-.03)+.0);if(p.z>.3){vec2 q=vec2(x-.30,p.y+.135);g=min(g,seg(q,vec2(0.,0.),vec2(.10,.045)));}return g;}
float cp=length(p*vec3(sign(p.x),1.,1.)-vec3(.98,-2.10,-.36))-.455;g=abs(cp);if(p.z>0.&&cp>0.)g=min(g,abs(x-(.105+.10*clamp(-1.75-p.y,0.,1.))));if(cp>0.)g=min(g,abs(p.y+2.62-.25*x));if(cp>0.&&p.z>-.1){vec2 q=vec2(x,p.y);g=min(g,min(abs(length(q-vec2(.26,-1.93))-.020),abs(length(q-vec2(.60,-1.96))-.020)));}if(cp<0.)g=min(g,abs(length(p*vec3(sign(p.x),1.,1.)-vec3(1.34,-2.02,-.20))-.17));return g;}
float print_(vec3 p){if(p.z<0.)return 0.;vec2 q=p.xy-vec2(.33,-2.12);float b=step(0.,q.x)*step(q.x,.30)*step(0.,q.y)*step(q.y,.055);float i=floor(q.x*150.);b*=step(.42,fract(sin(i*12.9898)*43758.5453));vec2 r=p.xy-vec2(-.34,-2.09);float t=step(abs(r.x),.014)*step(abs(r.y),.05)+step(abs(r.y),.014)*step(abs(r.x),.05);return clamp(b+t,0.,1.);}
void main(){vec3 N=normalize(vN),V=normalize(uCam-vP);if(dot(N,V)<0.&&uKind!=4)N=reflect(N,V);vec3 al=uCol;float me=uMet,ro=uRou,ao=vA;vec3 em=vec3(0);
if((uKind==1||uKind==9)&&uHead>.5){float g=seam(vO),w=min(fwidth(g),.012);float l=1.-smoothstep(.0035,.0035+w*1.2,g);al*=1.-.88*l;ao*=1.-.4*l;if(uKind==9)em+=vec3(1.,.27,.03)*l*.0;if(uKind==1){if(uHead>1.5)al=mix(al,vec3(.02),print_(vO));else{/* lips: a warmer, slightly glossier porcelain */float x=abs(vO.x),my=-.3585-.30*x*x;float y=vO.y-my;float e=(1.-smoothstep(.95,1.12,length(vec2(x/.112,y>0.?y/.040:y/.062))))*step(.5,vO.z);al=mix(al,vec3(.60,.20,.17),e*.72);ro=mix(ro,.24,e);vec2 k=vec2(x-.31,vO.y+.10);al=mix(al,al*vec3(1.,.80,.74),exp(-dot(k*vec2(5.,8.),k*vec2(5.,8.)))*.55*step(.2,vO.z));}}}
if(uKind==2){float t=0.;for(int i=0;i<5;i++){float d=distance(vO,uWave[i].xyz),a=uWave[i].w;if(a<2.5){float q=(d-a*1.05)/.075;t+=exp(-q*q)*exp(-a*1.7)+.55*exp(-d*d*26.)*exp(-a*4.5);}}float v=abs(sin(vO.x*31.+3.*sin(vO.z*17.)+2.*sin(vO.y*23.)))*abs(sin(vO.z*29.+3.*sin(vO.y*19.)+1.7*sin(vO.x*13.)));float th=1.-smoothstep(.0,.16,v);em=uGlow*t*(.32+2.6*th)+uGlow*th*.030;al*=.35+.5*ao;ao*=.75;}
if(uKind==3){/* the eye: porcelain white, graphite iris, a thin lit ring. It never moves. */vec3 e=vec3(sign(vO.x)*.215,.036,.572),d=normalize(vO-e);vec3 g=normalize(vec3(-sign(vO.x)*.03,-.14,1.));float a=acos(clamp(dot(d,g),-1.,1.));vec3 t=d-g*dot(d,g);float an=atan(t.y,t.x);float w=fwidth(a);float ir=1.-smoothstep(.40-w,.40+w,a),pu=1.-smoothstep(.155-w,.155+w,a);float f=.5+.5*sin(an*46.+3.*sin(an*7.));al=mix(vec3(.66,.67,.70),mix(vec3(.030,.045,.07),vec3(.12,.17,.24),f*smoothstep(.40,.17,a)),ir);al=mix(al,vec3(.003),pu);al*=1.-.75*smoothstep(-.02,.16,d.y+.0);em=uGlow*(smoothstep(.030,.0,abs(a-.29))*.85+smoothstep(.02,.0,abs(a-.40))*.10);ro=.07;}
if(uKind==5){float a=(vU-.5)/3.*0.;a=clamp((vU-.0),0.,1.);float q=(a-uPulse*.52)/.018;em=uCol*.10+(uGlow*1.2+.35)*exp(-q*q)*step(uPulse,1.4)*1.6;}
if(uKind==10)em=uCol*(.62+.16*sin(uT*2.6));
if(uKind==8){float l=step(fract((vO.y-1.05)*42.),.10);al*=1.-.55*l*step(1.04,vO.y);}
float sh=shadow();vec3 c=lit(N,V,normalize(uKey),uKeyC*sh,al,me,ro)+lit(N,V,normalize(uRimA),uRimAC,al,me,ro)+lit(N,V,normalize(uRimB),uRimBC,al,me,ro);
if(uKind==1){vec3 K=normalize(uKey);float w=max((dot(N,K)+.35)/1.35,0.)-max(dot(N,K),0.);c+=al*vec3(1.,.72,.62)*uKeyC*w*.10*mix(.5,1.,sh);vec3 H=normalize(K+V);c+=uKeyC*pow(max(dot(N,H),0.),420.)*.55*sh;}
vec3 F0=mix(vec3(.04),al,me),R=reflect(-V,N),F=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-max(dot(N,V),0.),5.);
if(uKind==4){float f=pow(1.-abs(dot(N,V)),2.6);vec3 s=env(reflect(-V,N),.02);float a=clamp(.015+f*.55+dot(s,vec3(.055)),0.,.85);vec3 g=mix(uHi*1.1+.05,vec3(.85,.95,1.),f)*(.25+f)+s*.55;g=g*(2.51*g+.03)/(g*(2.43*g+.59)+.14);o=vec4(pow(g,vec3(1./2.2))*a,a)*uDim;return;}
c+=(al*(1.-me)*env(N,1.)*.45+env(R,ro)*F*.9)*ao*mix(.6,1.,sh);
if(uView==1.){float h=.5+.5*dot(N,normalize(vec3(-.4,.7,.55)));c=vec3(.9)*mix(vec3(.25,.28,.5),vec3(1.),h)*ao*mix(.7,1.,sh)*.8;}
c+=em;c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2))*uDim,1.);}`;
const DV = VS.replace(/out vec3 vP,vN,vO;out vec4 vS;out float vA,vU;/, 'vec3 vP,vN,vO;vec4 vS;float vA,vU;');
/* Neurons: each link knows when the signal reaches both of its ends, so the spark can be placed anywhere in between. */
const NV = `layout(location=0) in vec3 aA;layout(location=1) in vec3 aB;layout(location=2) in vec4 aT;uniform mat4 uM,uVP;uniform vec2 uR;uniform float uFlip,uPx,uBi;out float vK;out vec4 vT;out float vS;
void main(){float k=float(gl_VertexID/2),s=float(gl_VertexID%2)*2.-1.;vec4 a=uM*vec4(aA,1.),b=uM*vec4(aB,1.);a.y*=uFlip;b.y*=uFlip;vec4 A=uVP*a,B=uVP*b;vec2 d=normalize((B.xy/B.w-A.xy/A.w)*uR+1e-5);vec4 P=mix(A,B,k);P.xy+=vec2(-d.y,d.x)*s*uPx/uR*P.w*2.;P.z-=uBi*P.w;gl_Position=P;vK=k;vT=aT;vS=s;}`;
const NF = `in float vK,vS;in vec4 vT;uniform vec2 uAge;uniform vec3 uGlow;uniform float uDim;out vec4 o;float sp(float a,float b,float t){if(min(a,b)>50.)return 0.;float q=t-mix(a,b,vK);return (exp(-q*q*900.)*1.5+.55*step(0.,q)*exp(-q*5.))*exp(-t*.55);}
void main(){float e=sp(vT.x,vT.y,uAge.x)+sp(vT.z,vT.w,uAge.y);float w=1.-vS*vS*.75;o=vec4((uGlow*(.20+e*1.7)+vec3(1.)*e*e*.55)*w*uDim,0.);}`;
const PV = `layout(location=0) in vec3 aA;layout(location=2) in vec2 aT;uniform mat4 uM,uVP;uniform vec2 uAge,uR;uniform float uFlip,uPx,uBi;out float vE;void main(){vec4 a=uM*vec4(aA,1.);a.y*=uFlip;gl_Position=uVP*a;gl_Position.z-=uBi*1.3*gl_Position.w;float e=0.;float x=uAge.x-aT.x,y=uAge.y-aT.y;if(aT.x<50.&&x>0.)e+=exp(-x*5.5);if(aT.y<50.&&y>0.)e+=exp(-y*5.5);vE=e;gl_PointSize=uPx*(2.2+7.*min(e,1.));}`;
const PF = `in float vE;uniform vec3 uGlow;uniform float uDim;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float c=exp(-r*5.);o=vec4((mix(uGlow,vec3(1.),min(vE,1.)*c)*c*(.40+1.9*vE))*uDim,0.);}`;

export interface Prim { node: string; mat: string; vao: WebGLVertexArrayObject; n: number; type: number; col: number[]; met: number; rou: number; kind: number; bend: number; head: number }
export interface Light { key: number[]; keyC: number[]; rimA: number[]; rimAC: number[]; rimB: number[]; rimBC: number[]; lo: number[]; hi: number[]; soft: number[]; glow: number[] }
export interface Bones { [node: string]: M4 }
export interface Sleeve { s: number[]; e: number[]; w: number[] }
export const ident = (): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function createStage(gl: WebGL2RenderingContext, model: Model, shadowSize = 1536) {
  const main = program(gl, VS, FS), dep = program(gl, DV, 'void main(){}'), link = program(gl, NV, NF), dot = program(gl, PV, PF); const { J, bin } = model; const prims: Prim[] = [], rest: Bones = {}; const size: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  J.nodes.forEach(nd => { rest[nd.name] = nd.matrix ? new Float32Array(nd.matrix) : ident(); J.meshes[nd.mesh].primitives.forEach(pr => {
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    ['POSITION', 'NORMAL', 'COLOR_0', 'TEXCOORD_0'].forEach((k, i) => { const ai = pr.attributes[k]; if (ai === undefined) { gl.vertexAttrib4f(i, 0, 0, 0, 1); return; } const a = J.accessors[ai], v = J.bufferViews[a.bufferView]; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, bin.subarray(v.byteOffset, v.byteOffset + v.byteLength), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size[a.type], a.componentType, a.componentType !== gl.FLOAT, v.byteStride ?? 0, 0); });
    const ia = J.accessors[pr.indices], iv = J.bufferViews[ia.bufferView]; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bin.subarray(iv.byteOffset, iv.byteOffset + iv.byteLength), gl.STATIC_DRAW);
    const m = J.materials[pr.material], q = m.pbrMetallicRoughness; prims.push({ node: nd.name, mat: m.name, vao, n: ia.count, type: ia.componentType, col: q.baseColorFactor.slice(0, 3), met: q.metallicFactor, rou: q.roughnessFactor, kind: KIND[m.name] ?? 0, bend: nd.name === 'keys' ? 1 : nd.name.startsWith('sleeve') ? 2 : nd.name === 'tails' ? 3 : 0, head: nd.name === 'head' ? 1 : nd.name === 'bust' ? 2 : 0 });
  }); }); gl.bindVertexArray(null);

  const tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSize, shadowSize); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.DEPTH_TEST);

  /* ---- the brain ---- */
  const nn = J.extras.neurons, P = nn.p, E = nn.e, count = P.length / 3, links = E.length / 2, near: [number, number][][] = Array.from({ length: count }, () => []);
  for (let i = 0; i < E.length; i += 2) { const a = E[i], b = E[i + 1], d = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); near[a].push([b, d]); near[b].push([a, d]); }
  const seg = new Float32Array(links * 6), lt = new Float32Array(links * 4).fill(99), pt = new Float32Array(count * 2).fill(99); for (let i = 0; i < links; i++) for (let k = 0; k < 3; k++) { seg[i * 6 + k] = P[E[i * 2] * 3 + k]; seg[i * 6 + 3 + k] = P[E[i * 2 + 1] * 3 + k]; }
  const lvao = gl.createVertexArray(), lb = gl.createBuffer(), pvao = gl.createVertexArray(), pb = gl.createBuffer(); gl.bindVertexArray(lvao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, seg, gl.STATIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); gl.vertexAttribDivisor(i, 1); } gl.bindBuffer(gl.ARRAY_BUFFER, lb); gl.bufferData(gl.ARRAY_BUFFER, lt, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
  gl.bindVertexArray(pvao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pt, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  const waves = Array.from({ length: 5 }, () => [0, 0, 0, 9]); let ages = [9, 9], wi = 0;
  /** One neuron fires. The signal spreads link by link (Dijkstra gives the arrival time at every cell) and dies out within a second. */
  const fire = (which = Math.floor(Math.random() * count), reach = 1.0) => {
    const at = new Float32Array(count).fill(99); at[which] = 0; const open = [which], done = new Uint8Array(count);
    while (open.length) { let b = 0; for (let i = 1; i < open.length; i++) if (at[open[i]] < at[open[b]]) b = i; const u = open.splice(b, 1)[0]; if (done[u]) continue; done[u] = 1; for (const [v, d] of near[u]) { const t = at[u] + d / 1.25 + 0.012; if (t < at[v] && t < reach) { at[v] = t; open.push(v); } } }
    for (let i = 0; i < links; i++) { lt[i * 4 + 2] = lt[i * 4]; lt[i * 4 + 3] = lt[i * 4 + 1]; lt[i * 4] = at[E[i * 2]]; lt[i * 4 + 1] = at[E[i * 2 + 1]]; } for (let i = 0; i < count; i++) { pt[i * 2 + 1] = pt[i * 2]; pt[i * 2] = at[i]; }
    ages = [0, ages[0]]; waves[wi] = [P[which * 3], P[which * 3 + 1], P[which * 3 + 2], 0]; wi = (wi + 1) % 5; gl.bindBuffer(gl.ARRAY_BUFFER, lb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lt); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pt);
  };
  const tick = (dt: number) => { ages = [ages[0] + dt, ages[1] + dt]; waves.forEach(w => { w[3] += dt; }); };

  const keys = new Float32Array(88), sleeves: Record<string, Sleeve> = {}; const st = { hidden: new Set<string>(), t: 0, clay: 0 };
  type Prog = ReturnType<typeof program>;
  const shape = (pg: Prog, p: Prim, M: M4) => { gl.uniformMatrix4fv(pg.u('uM'), false, M); gl.uniform1i(pg.u('uBend'), p.bend); if (p.bend === 2) { const s = sleeves[p.node]; gl.uniform3fv(pg.u('uS'), s.s); gl.uniform3fv(pg.u('uE'), s.e); gl.uniform3fv(pg.u('uW'), s.w); } gl.bindVertexArray(p.vao); gl.drawElements(gl.TRIANGLES, p.n, p.type, 0); };
  /** `list` says which node to draw with which matrix, so one mesh (a finger bone) can appear many times. */
  type Item = [string, M4]; const each = (list: Item[], f: (p: Prim, M: M4) => void, want: (p: Prim) => boolean) => { for (const [n, M] of list) { if (st.hidden.has(n)) continue; for (const p of prims) if (p.node === n && want(p)) f(p, M); } };
  const shadow = (L: M4, list: Item[]) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, shadowSize, shadowSize); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(dep.p); gl.uniformMatrix4fv(dep.u('uVP'), false, L); gl.uniform1f(dep.u('uFlip'), 1); gl.uniform1f(dep.u('uT'), st.t); gl.uniform1fv(dep.u('uK'), keys); each(list, (p, M) => shape(dep, p, M), p => p.kind !== 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
  const draw = (o: { VP: M4; L: M4; cam: number[]; light: Light; list: Item[]; w: number; h: number; dpr: number; flip?: boolean; dim?: number; bias?: number }) => {
    const { u } = main, l = o.light, dim = o.dim ?? 1; gl.useProgram(main.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u('uSh'), 0); gl.uniformMatrix4fv(u('uVP'), false, o.VP); gl.uniformMatrix4fv(u('uL'), false, o.L); gl.uniform3fv(u('uCam'), o.cam); gl.uniform1f(u('uShT'), 1 / shadowSize); gl.uniform1f(u('uT'), st.t); gl.uniform1f(u('uFlip'), o.flip ? -1 : 1); gl.uniform1f(u('uDim'), dim); gl.uniform1f(u('uPulse'), ages[0]); gl.uniform1f(u('uView'), st.clay);
    for (const [k, v] of [['uKey', l.key], ['uKeyC', l.keyC], ['uRimA', l.rimA], ['uRimAC', l.rimAC], ['uRimB', l.rimB], ['uRimBC', l.rimBC], ['uLo', l.lo], ['uHi', l.hi], ['uSoft', l.soft], ['uGlow', l.glow]] as const) gl.uniform3fv(u(k), v); gl.uniform4fv(u('uWave[0]'), waves.flat()); gl.uniform1fv(u('uK'), keys);
    const one = (p: Prim, M: M4) => { gl.uniform3fv(u('uCol'), p.col); gl.uniform1f(u('uMet'), p.met); gl.uniform1f(u('uRou'), p.rou); gl.uniform1i(u('uKind'), p.kind); gl.uniform1f(u('uHead'), p.head); shape(main, p, M); };
    each(o.list, one, p => p.kind !== 4); const brain = o.list.find(i => i[0] === 'head_brain')?.[1];
    if (brain && !st.clay) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); for (const [pg, vao] of [[link, lvao], [dot, pvao]] as const) { gl.useProgram(pg.p); gl.uniformMatrix4fv(pg.u('uM'), false, brain); gl.uniformMatrix4fv(pg.u('uVP'), false, o.VP); gl.uniform2f(pg.u('uR'), o.w * o.dpr, o.h * o.dpr); gl.uniform2f(pg.u('uAge'), ages[0], ages[1]); gl.uniform3fv(pg.u('uGlow'), l.glow); gl.uniform1f(pg.u('uFlip'), o.flip ? -1 : 1); gl.uniform1f(pg.u('uDim'), dim); gl.uniform1f(pg.u('uBi'), o.bias ?? 0.0006); gl.uniform1f(pg.u('uPx'), (pg === link ? 0.8 : 1) * o.dpr); gl.bindVertexArray(vao); if (pg === link) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, links); else gl.drawArrays(gl.POINTS, 0, count); } gl.depthMask(true); gl.disable(gl.BLEND); }
    gl.useProgram(main.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); each(o.list, one, p => p.kind === 4); gl.depthMask(true); gl.disable(gl.BLEND);
  };
  return { rest, nodes: J.nodes.map(n => n.name), keys, sleeves, state: st, shadowTex: tex, neuronCount: count, neurons: P, fire, tick, shadow, draw, zw: J.extras.zw ?? {} };
}
export type Stage = ReturnType<typeof createStage>;
