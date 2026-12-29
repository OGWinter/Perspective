import type { Scene } from '../lib/types';
import { clamp, coarse, damp, fit, loop, reducedMotion } from '../lib/env';
import { FULL, look, mul, ortho, persp, program, type M4 } from './gl';
import { loadModel } from './stage';

/* A woman at work, wired in from behind. She has her own renderer because skin and hair need more than the shared one gives. */
export interface NetrunnerScene extends Scene { fire(): void; nudge(dx: number, dy: number): void }
type V3 = [number, number, number];
interface Extras { toHead: number[]; pivot: V3; ports: number[]; map: V3; cloth: [number, number]; cam: { yaw: number; pitch: number; dist: number; at: V3; fov: number } }

/* Light: one large cool-white key from where she faces, the electric blue room behind her, and a little warmth from the ports. */
const KEY: V3 = [-2.0, 3.4, 5.2], RIM: V3 = [5.4, 1.3, -1.5], BACK: V3 = [-5.5, 2.6, -3.4];
const vec = (v: V3) => `normalize(vec3(${v.map(x => x.toFixed(2)).join()}))`;
const LIB = `uniform vec4 uView;uniform float uShift,uWide;
const vec3 KEY=${vec(KEY)},RIM=${vec(RIM)},BACK=${vec(BACK)};
const vec3 KC=vec3(1.86,1.76,1.62),RC=vec3(.42,.62,3.3),BC=vec3(.28,.42,2.3),EMB=vec3(1.,.165,.022);
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
/* The room: blue-black, with one field of electric blue far behind her. Fog fades to exactly this, so the hoses dissolve into it. */
vec3 room(vec2 px){vec2 q=px/uView.xy*2.-1.;q.x=(q.x-uShift)*uView.x/uView.y;vec2 a=q-vec2(.30,.16);float d=length(a*vec2(.82,1.));float g=exp(-d*d*1.55)*.135+exp(-d*d*.42)*.028;return vec3(.0022,.0034,.0125)+vec3(.013,.030,1.)*g*.8;}
float veil(vec2 px){return uWide>.5?smoothstep(.20,.50,px.x/uView.x):1.;}
vec3 done(vec3 c,vec2 px){c=mix(vec3(.0022,.0034,.0125),c,veil(px));c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2))+(h21(px+.37)-.5)/255.;}
`;
const VS = `in vec3 aP;in vec3 aN;in vec4 aC;in vec2 aU;layout(location=4) in vec3 aD;uniform mat4 uVP,uL,uH;uniform vec3 uCam,uPiv,uTurn;uniform float uPx,uHead,uRib,uBreath,uT,uSway;out vec3 vP,vN,vD,vO;out vec4 vC,vL;out vec2 vU;out float vW;
vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);}
void main(){vec3 p=aP,n=aN,d=aD;vC=aC;vU=aU;vW=1.;
if(uRib>.5){vec3 s=normalize(cross(d,n)+1e-5);p-=s*aU.x;}
vO=p;
float w=uHead>.5?1.:uHead<-.5?0.:smoothstep(-1.55,-.75,p.y);
if(w>0.){vec3 q=p-uPiv;q=ry(rx(q,uTurn.x*w),uTurn.y*w);n=ry(rx(n,uTurn.x*w),uTurn.y*w);d=ry(rx(d,uTurn.x*w),uTurn.y*w);p=q+uPiv;}
vec3 held=p;if(uSway<.5){float c=1.-w;p.y+=uBreath*(.018*c+.008*w);p.z+=uBreath*.022*c*smoothstep(-1.2,-2.4,p.y)*step(0.,p.z);}
else{float k=aC.g*6.283;p+=aC.a*vec3(.16*sin(uT*.61+k),.11*sin(uT*.47+k*1.7),.10*sin(uT*.53+k*2.3));}
n=normalize(n);
/* a hair is a flat strip that always faces you and is never thinner than half a pixel; what it lacks in width it loses in cover */
if(uRib>.5){vec3 V=normalize(uCam-p),s=normalize(cross(d,V));float px=distance(uCam,p)*uPx,ww=max(abs(aU.x),px*.55);vW=clamp(abs(aU.x)/ww,0.,1.);p+=s*ww*sign(aU.x);}
vP=p;vN=n;vD=d;vL=uL*vec4(held+n*.012,1.);gl_Position=uVP*vec4(p,1.);}`;
const DEPTH = VS.replace('out vec3 vP,vN,vD,vO;out vec4 vC,vL;out vec2 vU;out float vW;', 'vec3 vP,vN,vD,vO;vec4 vC,vL;vec2 vU;float vW;');
const FS = `in vec3 vP,vN,vD,vO;in vec4 vC,vL;in vec2 vU;in float vW;uniform vec3 uCam,uCol,uMap;uniform vec2 uCloth;uniform float uMet,uRou,uT,uClay,uShT,uFire[6];uniform int uSub;uniform vec3 uPort[10];uniform mat4 uH;uniform highp sampler2DShadow uSh;uniform sampler2D uTc,uTn;out vec4 o;
float shadow(float r){vec3 s=vL.xyz*.5+.5;if(s.z>1.||abs(vL.x)>1.||abs(vL.y)>1.)return 1.;float a=0.,k=h21(gl_FragCoord.xy)*6.283;for(int i=0;i<12;i++){float t=float(i)*2.4+k,q=sqrt((float(i)+.5)/12.)*r*uShT;a+=texture(uSh,vec3(s.xy+vec2(cos(t),sin(t))*q,s.z-.0011));}return a/12.;}
float box(vec3 r,vec3 d,vec2 z,float s){vec3 x=normalize(cross(vec3(0,1,0),d)),y=cross(d,x);float k=dot(r,d);vec2 q=vec2(dot(r,x),dot(r,y))/max(k,.001);return k>0.?smoothstep(z.x+s,z.x-s,abs(q.x))*smoothstep(z.y+s,z.y-s,abs(q.y)):0.;}
vec3 env(vec3 r,float ro){float s=.04+ro*.8,m=1./(1.+ro*2.4);vec3 c=mix(vec3(.004,.006,.030),vec3(.030,.040,.11),smoothstep(-.7,.9,r.y));c+=KC*.75*box(r,KEY,vec2(.34,.46),s)*m;c+=RC*.42*box(r,RIM,vec2(.16,.9),s)*m;c+=BC*.42*box(r,BACK,vec2(.16,.9),s)*m;c+=vec3(.02,.04,.6)*smoothstep(.1,-1.,r.z)*.20;return c;}
float ggx(float nh,float ro){float a=ro*ro,a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.1416*d*d);}
float spec(vec3 N,vec3 V,vec3 L,float ro,float f0){vec3 H=normalize(L+V);float nl=max(dot(N,L),0.),nv=max(dot(N,V),.03),k=(ro+1.)*(ro+1.)/8.,F=f0+(1.-f0)*pow(1.-max(dot(H,V),0.),5.);return min(ggx(max(dot(N,H),0.),ro),60.)*F*nl/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);}
/* The ports are small and close: real point lights with a short reach. */
vec3 ember(vec3 p,vec3 N,float wrap){vec3 c=vec3(0);for(int i=0;i<10;i++){vec3 d=uPort[i]-p;float r2=dot(d,d);c+=EMB*max((dot(N,d/sqrt(r2))+wrap)/(1.+wrap),0.)*.085/(.045+r2)*exp(-r2*.55);}return c;}
/* The lower edge of the visor, from the same rule as the sculpt. Light leaks out under it onto the cheekbones and the nose. */
float under(vec3 h){float t=smoothstep(5.4,2.4,h.z),B=-1.42+1.42*exp(-h.x*h.x/1.5625)-.36*smoothstep(1.2,3.6,h.x)*smoothstep(6.2,4.,h.x)+.018*h.x*h.x;return mix(B,.30,t);}
#if K==0
vec3 tnorm(vec3 N,vec3 q,vec2 g){vec3 T=normalize(vec3(q.z,0.,-q.x));T=normalize(T-N*dot(N,T));vec3 B=cross(N,T);if(B.y<0.)B=-B;return normalize(N+T*g.x+B*g.y);}
/* Skin: light goes in and comes out redder and softer, so each colour channel sees a differently blurred normal. */
void main(){vec3 V=normalize(uCam-vP),h=(uH*vec4(vO,1.)).xyz;vec3 Ng=normalize(vN),Ns=normalize(vD);vec2 uv=vec2(atan(h.x,h.z-uMap.x)/6.28318+.5,(uMap.z-h.y)/(uMap.z-uMap.y));vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x=fract(dx.x+.5)-.5;dy.x=fract(dy.x+.5)-.5;
vec3 al=pow(textureGrad(uTc,uv,dx,dy).rgb,vec3(2.2)),q=textureGrad(uTn,uv,dx,dy).rgb;vec2 g=(q.xy-.502)*1.2;float ro=clamp(q.z,.18,.9);vec3 N=tnorm(Ng,h-vec3(0.,0.,uMap.x),g*1.05);
if(uClay>.5){float s=shadow(5.);o=vec4(done(vec3(.55)*(max(dot(N,KEY),0.)*s*1.6+vC.r*.35),gl_FragCoord.xy),1.);return;}
vec3 nr=normalize(mix(N,Ns,.42)),ng=normalize(mix(N,Ns,.22)),nb=normalize(mix(N,Ns,.12));float sh=shadow(11.),ao=vC.r;vec3 shc=pow(vec3(sh),vec3(.88,.98,1.01)),aoc=pow(vec3(ao),vec3(.88,.99,1.02));
#define DIF(L) vec3(max((dot(nr,L)+.13)/1.13,0.),max((dot(ng,L)+.075)/1.075,0.),max((dot(nb,L)+.05)/1.05,0.))
vec3 dk=DIF(KEY),dr=DIF(RIM),db=DIF(BACK);vec3 c=al*dk*KC*shc*aoc/3.1416*1.22;c+=al*(dr*RC*.62+db*BC*.85)*aoc/3.1416;c+=al*aoc*mix(vec3(.022,.024,.040),vec3(.050,.054,.085),nr.y*.5+.5);c+=al*ember(vP,ng,.35)*aoc;
vec3 q3=h*10.;float gap=under(q3)-q3.y;c+=(al*.8+.10)*vec3(.035,.075,1.)*exp(-max(gap,0.)*.80)*smoothstep(-.35,.10,gap)*smoothstep(4.2,6.6,q3.z)*(.35+.65*max(dot(N,normalize(vec3(0.,.8,.6))),0.))*1.35;
c+=vec3(.70,.22,.13)*vC.g*(max(dot(-Ns,KEY),0.)*KC*.10+max(dot(-Ns,RIM),0.)*vec3(1.1,.4,.9)*.08);
float s1=spec(N,V,KEY,ro*.78,.030)*.62+spec(normalize(mix(N,Ns,.25)),V,KEY,min(ro*1.45,1.),.030)*.75;c+=KC*s1*sh*ao*.92;c+=(RC*spec(N,V,RIM,ro,.03)*.6+BC*spec(N,V,BACK,ro,.03)*.8)*ao*.8;
float fr=.03+.55*pow(1.-max(dot(N,V),0.),5.)*(1.-ro);c+=env(reflect(-V,N),ro)*fr*ao*ao*mix(.4,1.,sh)*1.5;o=vec4(done(c,gl_FragCoord.xy),1.);}
#elif K==1
/* Hair: two stretched highlights along the strand, light bleeding through from behind. */
float kk(vec3 T,vec3 V,vec3 L,vec3 N,float s,float e){vec3 t=normalize(T+N*s),H=normalize(L+V);float d=dot(t,H);return pow(sqrt(max(1.-d*d,0.)),e)*smoothstep(-1.,0.,d);}
void main(){vec3 V=normalize(uCam-vP),N=normalize(vN),T=normalize(vD);float al=1.,sd=vC.g,ao=vC.r;vec3 col=uCol;
if(uSub==0){float hp=vn(vec2(vU.x*26.,3.))*.55+vn(vec2(vU.x*7.,8.))*.45;al=smoothstep(0.,.50,vC.b-hp*.50);col*=mix(.16,1.,smoothstep(.05,.95,vC.b));float a=vn(vec2(vU.x*9.,vU.y*.35)),b=vn(vec2(vU.x*31.,vU.y*.8+9.));sd=a*.5+b*.5;float g=(b-.5)*.8+(a-.5)*.7;N=normalize(N+cross(N,T)*g);col*=.62;ao*=.62+.5*b;}
else{float e=1.-smoothstep(.9,1.,vU.y);al=vW*mix(1.,e,.9);float rt=smoothstep(.02,.55,vU.y);col*=mix(.14,1.,rt);al*=mix(.18,1.,smoothstep(0.,.22,vU.y));N=normalize(N+cross(N,T)*(sd-.5)*.9);}
const float sk=.62;col*=mix(.26,.74,sd*sd*.7+sd*.3);col=mix(col,vec3(.055,.052,.055),step(.80,fract(sd*7.31+vC.b*3.))*.75);
if(uClay>.5){o=vec4(vec3(.4)*ao,al);return;}
float sh=shadow(6.);vec3 c=vec3(0);
#define HL(L,LC,S) {float tl=dot(T,L),df=sqrt(max(1.-tl*tl,0.))*max((dot(N,L)+.35)/1.35,0.);c+=LC*S*(col*df*.42+sk*(kk(T,V,L,N,-.10+.12*(sd-.5),70.)*.10+kk(T,V,L,N,.13,16.)*col*.42)*smoothstep(-.25,.45,dot(N,L)));}
HL(KEY,KC,mix(.10,1.,sh)) HL(RIM,RC,.6) HL(BACK,BC,.6) c+=(RC*pow(max(dot(-V,RIM),0.),6.)+BC*pow(max(dot(-V,BACK),0.),6.))*.35*col*sk;c+=col*(vec3(.035,.045,.10)+ember(vP,N,.5)*.5);c*=ao;o=vec4(done(c,gl_FragCoord.xy),al);}
#elif K==2
/* Quilted canvas. The seams are recomputed here from the same rules the sculpt used, so the thread is always sharp. */
void main(){vec3 V=normalize(uCam-vP),N=normalize(vN),p=vO*10.;p=vec3(p.x/uCloth.x,(p.y-uCloth.y*10.)/uCloth.x,(p.z+4.)/uCloth.x-4.);float ao=vC.r,a=abs(p.x),px=length(fwidth(p));vec2 th=vec2(9.,0.);float zone=0.;vec2 wv;
if(uSub==1){float cy=p.y+17.8,n=cy/2.35;th=vec2(abs(fract(n+.5)-.5)*2.35,atan(p.x,p.z+3.6)*7.3);wv=vec2(th.y,p.y);zone=.35;ao*=mix(.62,1.,smoothstep(0.,.45,th.x));}
else{float e=-1.6-.05*(p.y+20.),w=8.2+.9*smoothstep(-19.,-15.,p.y);float f=max(abs(p.x-(e+w*.5))-w*.5,-(p.z-1.)),y=max(-(p.y+26.2+.10*a+.004*a*a-.8*exp(-a*a/9.)),a-13.8-.08*(p.y+24.));
if(f<0.){th=vec2(abs(f+.5),p.y);zone=1.;wv=p.xy;ao*=mix(.75,1.,smoothstep(0.,-.35,f));}
else if(y<0.){th=vec2(abs(y+.55),p.x+p.y);zone=.7;wv=vec2(p.x,p.y+p.z*.6);ao*=mix(.75,1.,smoothstep(0.,-.35,y))*mix(.55,1.,smoothstep(0.,.5,f));}
else{float Y=p.y+.40*sin(p.x*.21+1.)*sin(p.y*.17+.4)+.25*sin(p.x*.47+p.y*.31+2.)+.28*sin(p.z*.35+p.x*.1);float arm=a-14.2-.08*(Y+24.);vec2 q;if(arm>0.){float t=(a-16.6)*.122-(Y+22.4)*.992,h=atan(p.z+5.2,(a-16.6)*.992+.4)*5.6;q=vec2(t+h*.62,t-h*.62)/6.2;}else{float h=Y-.45*max(-(p.z+2.),0.)+.35*(p.z-4.);q=vec2(a+h,a-h)/7.4;}
vec2 d=abs(fract(q+.5)-.5)*(arm>0.?5.:5.2);th=d.x<d.y?vec2(d.x,q.y*5.2):vec2(d.y,q.x*5.2);wv=q*5.2;ao*=mix(.50,1.,smoothstep(0.,.55,th.x))*mix(.45,1.,smoothstep(0.,.8,min(y,f)));}
}
mat2 ro2=mat2(.8,-.6,.6,.8);vec2 wq=p.xy*.43+p.z*vec2(.31,.17);float wear=0.,wa=.5;for(int i=0;i<4;i++){wear+=wa*vn(wq);wq=ro2*wq*2.17+3.1;wa*=.5;}wear=clamp(wear*1.06,0.,1.);vec2 k=wv*13.;float tw=(sin((k.x+k.y)*3.1416)*.5+.5)*smoothstep(.032,.012,px);
vec3 col=zone>.6?vec3(.066,.071,.083):zone>.2?vec3(.050,.052,.060):vec3(.036,.039,.050);col*=.72+.56*wear;col*=1.-.30*tw;col=mix(col,col*1.9+.012,smoothstep(.52,.85,wear)*.28*(zone>.2?1.:.6));
float dash=smoothstep(.36,.30,abs(fract(th.y/.62)-.5)),line=smoothstep(.040+px*.7,.022,th.x)*dash*smoothstep(.40,.10,px);col=mix(col,vec3(.150,.060,.034)*(.45+.7*wear),line*.70);ao*=1.-.45*smoothstep(.20,.04,th.x)*(1.-line);
N=normalize(N+(vec3(vn(p.xy*3.1+p.z),vn(p.yz*3.3),vn(p.zx*2.9))-.5)*.16+vec3(tw-.5,.5-tw,0.)*.10);if(uClay>.5){float s=shadow(5.);o=vec4(done(vec3(.4)*(max(dot(N,KEY),0.)*s*1.6+ao*.35),gl_FragCoord.xy),1.);return;}
float sh=shadow(7.),ro=.68-.12*wear;vec3 c=col*(max((dot(N,KEY)+.1)/1.1,0.)*KC*sh+max(dot(N,RIM),0.)*RC+max(dot(N,BACK),0.)*BC)/3.1416*1.25;float fz=pow(1.-max(dot(N,V),0.),3.);c+=col*fz*(KC*.16*sh*max(dot(N,KEY),0.)+RC*.42*max(dot(N,RIM),0.)+BC*.42*max(dot(N,BACK),0.));
c+=(KC*spec(N,V,KEY,ro,.04)*sh+RC*spec(N,V,RIM,ro,.04)+BC*spec(N,V,BACK,ro,.04))*.75;c+=col*mix(vec3(.05,.055,.10),vec3(.11,.13,.26),N.y*.5+.5)*.9+col*ember(vP,N,.2)*1.6;c*=ao;float low=smoothstep(-3.5,-2.2,vP.y);c=mix(room(gl_FragCoord.xy)*.5,c,low);o=vec4(done(c,gl_FragCoord.xy),1.);}
#else
/* Metal, rubber, wet flesh and light. uSub: 0 steel, 1 hose, 2 thin line, 3 ember, 4 visor, 5 pad and straps */
void main(){vec3 V=normalize(uCam-vP),N=normalize(vN);vec3 al=uCol,em=vec3(0);float me=uMet,ro=uRou,ao=vC.r;float px=length(fwidth(vP))*10.;
if(uSub==1){float u=vU.x,a=vU.y;if(vC.b<.25){float s=sin(u*8.),f=smoothstep(.55,.12,px);N=normalize(N+normalize(vD)*cos(u*8.)*.55*f);ao*=mix(1.,.55+.45*smoothstep(-1.,.3,s),f);}
else if(vC.b<.75){vec2 q=vec2(a*14.,u*1.4);float k=max(sin((q.x+q.y)*3.1416),sin((q.x-q.y)*3.1416));al*=.8+.9*smoothstep(.2,.9,k)*smoothstep(.5,.1,px);ro=.42;me=.35;}else{al=vec3(.040,.043,.060);ro=.6;float w=fract(u*.42+a);al*=.75+.35*w;ao*=mix(1.,.6,smoothstep(.10,.0,w));}}
if(uSub==2){ro=.8;me=0.;al*=.5;int i=int(vC.b*8.+.5);float x=uFire[i]*70.-vU.x;float tail=step(0.,x)*exp(-x*.11),hd=exp(-x*x*.16);float live=exp(-uFire[i]*.75);em=(vec3(.05,.10,1.)*tail*.75+vec3(.45,.58,1.)*hd*.8)*live+vec3(.004,.007,.045);}
if(uSub==3)em=EMB*(3.4+.5*sin(uT*1.9+vC.g*6.28));
if(uSub==4){vec3 h=(uH*vec4(vO,1.)).xyz*10.;float pw=length(fwidth(h));/* a few thin slits, cut at the angle of a blind */float sl=0.;for(int i=0;i<4;i++){float f=float(i),y=i==3?1.62:1.02+.03*h.x,x0=i==0?-4.6:i==1?1.7:i==2?3.9:-4.2,x1=i==0?1.3:i==1?3.6:i==2?4.5:-2.9;sl+=smoothstep(.042+pw*.6,.020,abs(h.y-y))*smoothstep(0.,.05+pw,h.x-x0)*smoothstep(0.,.05+pw,x1-h.x)*step(5.,h.z);}
float ed=h.y-under(h);em=vec3(.03,.07,1.)*(sl*.30+smoothstep(.20,.0,ed)*smoothstep(3.4,5.,h.z)*.22);al*=1.-.8*sl;ao*=1.-.6*sl;float gr=vn(h.xy*5.+h.z)*.6+vn(h.xy*19.)*.4;ro=.40+.16*gr;}
if(uSub==5){vec3 h=(uH*vec4(vO,1.)).xyz*10.;float px2=length(fwidth(h));al*=.8+.5*vn(h.xy*9.+h.z*7.);al*=1.-.35*(sin((h.x+h.y+h.z)*34.)*.5+.5)*smoothstep(.12,.03,px2);}
if(uClay>.5){o=vec4(done(vec3(.4)*(max(dot(N,KEY),0.)+ao*.35),gl_FragCoord.xy),1.);return;}
if(uSub==2)N=normalize(vN);float sh=shadow(5.);vec3 F0=mix(vec3(.04),al,me),R=reflect(-V,N),df=al*(1.-me)/3.1416;float f0=max(F0.r,max(F0.g,F0.b));vec3 tint=F0/f0;vec3 c=df*(max(dot(N,KEY),0.)*KC*sh+max(dot(N,RIM),0.)*RC+max(dot(N,BACK),0.)*BC);c+=tint*(KC*spec(N,V,KEY,ro,f0)*sh+RC*spec(N,V,RIM,ro,f0)+BC*spec(N,V,BACK,ro,f0));
vec3 F=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-max(dot(N,V),0.),5.);c+=env(R,ro)*F*ao+al*(1.-me)*vec3(.03,.036,.09)*ao;c+=(al*.8+.02)*ember(vP,N,.1)*(uSub==3?0.:.55);
c*=mix(ao,1.,.25);if(uSub==2)c*=.30;if(uSub<=3){float far=max(-vP.z-1.5,0.),f=1.-exp(-far*.30-far*far*.035);c=mix(c,room(gl_FragCoord.xy),f);em*=1.-f*.55;}
c+=em;o=vec4(done(c,gl_FragCoord.xy),1.);}
#endif`;
const BG = 'out vec4 o;void main(){o=vec4(done(room(gl_FragCoord.xy),gl_FragCoord.xy),1.);}';
const GV = 'uniform mat4 uVP;uniform vec3 uPort[10];uniform vec2 uPr;out vec2 vQ;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vQ=q;vec4 p=uVP*vec4(uPort[gl_InstanceID],1.);p.xy+=q*uPr*.62;p.z-=.004*p.w;gl_Position=p;}';
const GF = 'in vec2 vQ;out vec4 o;void main(){float r=dot(vQ,vQ);if(r>1.)discard;o=vec4(vec3(1.,.27,.07)*exp(-r*7.)*(1.-r)*veil(gl_FragCoord.xy)*.30,0.);}';

/* node name -> [program, sub-kind, how much it follows the head (1 all, 0 by height, -1 none), hair strip, sways] */
const PART: Record<string, [number, number, number, number, number]> = { skin: [0, 0, 0, 0, 0], hair: [1, 1, 1, 1, 0], hair_cap: [1, 0, 1, 0, 0], jacket: [2, 0, -1, 0, 0], collar: [2, 1, -1, 0, 0], visor: [3, 4, 1, 0, 0], pad: [3, 5, 1, 0, 0], strap: [3, 5, 1, 0, 0], lead: [3, 5, 1, 0, 0], rack: [3, 0, -1, 0, 1], rack_dark: [3, 0, -1, 0, 1], ports: [3, 3, -1, 0, 1], hoses: [3, 1, -1, 0, 1], lines: [3, 2, -1, 0, 1] };

export async function mountNetrunner(canvas: HTMLCanvasElement, url: string, progress: (p: number) => void, onFire: () => void, lost: (e: Error) => void, leave: AbortSignal): Promise<NetrunnerScene> {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('WebGL is off in this browser');
  const free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  const model = await loadModel(url, 5.9e6, progress, leave).catch(e => { free(); throw e; }), J = model.J as unknown as Omit<typeof model.J, 'extras'> & { extras: Extras; images: { bufferView: number }[] }, X = J.extras, bin = model.bin;
  const progs = [0, 1, 2, 3].map(k => program(gl, VS, `#define K ${k}\n${LIB}${FS}`)), dep = program(gl, DEPTH, 'void main(){}'), bg = program(gl, FULL, LIB + BG), glow = program(gl, GV, LIB + GF); type Prog = ReturnType<typeof program>;

  /* ---- the file ---- */
  const size: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, at = ['POSITION', 'NORMAL', 'COLOR_0', 'TEXCOORD_0'];
  const parts = J.nodes.map(nd => {
    const pr = J.meshes[nd.mesh].primitives[0], vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    [...at, pr.attributes._SOFT !== undefined ? '_SOFT' : '_DIR'].forEach((k, i) => { const ai = pr.attributes[k]; if (ai === undefined) return; const a = J.accessors[ai], v = J.bufferViews[a.bufferView]; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, bin.subarray(v.byteOffset, v.byteOffset + v.byteLength), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size[a.type], a.componentType, a.componentType !== gl.FLOAT, v.byteStride ?? 0, 0); });
    const ia = J.accessors[pr.indices], iv = J.bufferViews[ia.bufferView]; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bin.subarray(iv.byteOffset, iv.byteOffset + iv.byteLength), gl.STATIC_DRAW);
    const q = J.materials[pr.material].pbrMetallicRoughness, [prog, sub, head, rib, sway] = PART[nd.name] ?? [3, 0, -1, 0, 0]; return { name: nd.name, vao, n: ia.count, type: ia.componentType, col: q.baseColorFactor.slice(0, 3), met: q.metallicFactor, rou: q.roughnessFactor, prog, sub, head, rib, sway };
  }); gl.bindVertexArray(null);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const maps = await Promise.all(J.images.map(async im => { const v = J.bufferViews[im.bufferView], b = await createImageBitmap(new Blob([bin.slice(v.byteOffset, v.byteOffset + v.byteLength)], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' }), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); b.close(); return t; }));

  /* ---- shadow map ---- */
  const S = coarse() ? 1536 : 2048, tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const H = new Float32Array(X.toHead);
  const kl = Math.hypot(...KEY), L = mul(ortho(2.35, 2, 14), look([KEY[0] / kl * 8, -0.7 + KEY[1] / kl * 8, KEY[2] / kl * 8 - 0.4], [0, -0.7, -0.4]));
  const C = X.cam, still = reducedMotion(), fires = new Float32Array(6).fill(99), sentAt = new Float64Array(6).fill(-99); let w = 1, h = 1, yaw = C.yaw, pitch = C.pitch, tyaw = yaw, tpitch = pitch, grab = false, moved = 0, lx = 0, ly = 0, since = 0, turn = 0, clay = 0, dead = false, nth = 0, pose = [0, 0, 0], breath = 0, now = 0;
  /** One thin line carries a pulse away. */
  const fire = () => { if (dead) return; if (!still) sentAt[turn] = performance.now() / 1000; turn = (turn + 1) % 6; onFire(); };
  /* localhost only: lets the screenshot script hold a pose */
  const dbg = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? ((window as unknown as { __net?: Record<string, any> }).__net ??= {}) : null;
  const vertex = (g: Prog, VP: M4, cam: number[], px: number) => { const { u } = g; gl.useProgram(g.p); gl.uniformMatrix4fv(u('uVP'), false, VP); gl.uniformMatrix4fv(u('uL'), false, L); gl.uniformMatrix4fv(u('uH'), false, H); gl.uniform3fv(u('uCam'), cam); gl.uniform3fv(u('uPiv'), X.pivot); gl.uniform3fv(u('uTurn'), pose); gl.uniform1f(u('uPx'), px); gl.uniform1f(u('uBreath'), breath); gl.uniform1f(u('uT'), now); };
  const put = (g: Prog, p: (typeof parts)[number]) => { gl.uniform1f(g.u('uHead'), p.head); gl.uniform1f(g.u('uRib'), p.rib); gl.uniform1f(g.u('uSway'), p.sway); gl.bindVertexArray(p.vao); gl.drawElements(gl.TRIANGLES, p.n, p.type, 0); };
  const frame = (t: number, dt: number) => {
    if (gl.isContextLost()) return; if (t - since >= 1) { since = t; fire(); } for (let i = 0; i < 6; i++) fires[i] = Math.min(99, t - sentAt[i]); now = still ? 0 : t; yaw = damp(yaw, tyaw, still ? 60 : 8, dt); pitch = damp(pitch, tpitch, still ? 60 : 8, dt);
    if (!still) {
      pose = [0.014 * Math.sin(t * 0.31) + 0.006 * Math.sin(t * 0.83), 0.026 * Math.sin(t * 0.23 + 1) + 0.008 * Math.sin(t * 0.61), 0]; breath = Math.sin(t * 1.45);
    }
    if (dbg) { if (dbg.yaw !== undefined) yaw = tyaw = dbg.yaw; if (dbg.pitch !== undefined) pitch = tpitch = dbg.pitch; clay = dbg.clay ?? 0; dbg.now = { yaw, pitch }; }
    if (nth++ % 3 === 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, S, S); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); { const b = breath; breath = 0; vertex(dep, L, KEY.map(v => v * 2), 0.0006); breath = b; } for (const p of parts) put(dep, p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    const asp = w / h, wide = w > 1000 && !dbg?.at, dist = C.dist * (dbg?.zoom ?? 1) * (wide ? Math.max(1, 1.5 / asp) : Math.max(1, 0.62 / asp * 1.02)), cp = Math.cos(pitch), A = (dbg?.at ?? C.at) as V3, eye: V3 = [A[0] + Math.sin(yaw) * cp * dist, A[1] + Math.sin(pitch) * dist, A[2] + Math.cos(yaw) * cp * dist], P = persp(C.fov, asp, 1, 60), shift = wide ? 0.30 : 0; P[8] = -shift; const VP = mul(P, look(eye, A));
    const screen = (g: Prog) => { gl.uniform4f(g.u('uView'), canvas.width, canvas.height, 0, 0); gl.uniform1f(g.u('uShift'), shift); gl.uniform1f(g.u('uWide'), wide ? 1 : 0); };
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.useProgram(bg.p); screen(bg); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
    [tex, ...maps].forEach((m, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, m); });
    progs.forEach((g, i) => {
      const { u } = g; vertex(g, VP, eye, 2 * Math.tan(C.fov / 2) / canvas.height); screen(g); gl.uniform1i(u('uSh'), 0); gl.uniform1i(u('uTc'), 1); gl.uniform1i(u('uTn'), 2); gl.uniform1f(u('uShT'), 1 / S); gl.uniform1f(u('uClay'), clay); gl.uniform3fv(u('uPort[0]'), X.ports); gl.uniform1fv(u('uFire[0]'), fires); gl.uniform3fv(u('uMap'), X.map); gl.uniform2fv(u('uCloth'), X.cloth);
      if (i === 1) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      for (const p of parts) { if (p.prog !== i) continue; gl.uniform1i(u('uSub'), p.sub); gl.uniform3fv(u('uCol'), p.col); gl.uniform1f(u('uMet'), p.met); gl.uniform1f(u('uRou'), p.rou); put(g, p); }
      if (i === 1) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    });
    if (!clay) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.useProgram(glow.p); screen(glow); gl.uniformMatrix4fv(glow.u('uVP'), false, VP); gl.uniform3fv(glow.u('uPort[0]'), X.ports); gl.uniform2f(glow.u('uPr'), P[0], P[5]); gl.bindVertexArray(null); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, X.ports.length / 3); gl.depthMask(true); gl.disable(gl.BLEND); }
    if (dbg) dbg.frames = nth;
  };
  /* She can be turned until her far cheek or the end of the rack shows, never to a bare back. */
  const aim = (dx: number, dy: number) => { tyaw = clamp(tyaw + dx, -0.62, 1.0); tpitch = clamp(tpitch + dy, -0.10, 0.30); };
  const down = (e: PointerEvent) => { grab = true; moved = 0; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { if (!grab) return; const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); aim(-dx * 0.005, coarse() ? 0 : dy * 0.003); lx = e.clientX; ly = e.clientY; };
  const up = (e: PointerEvent) => { if (grab && moved < 6 && e.type === 'pointerup') for (let i = 0; i < 3; i++) setTimeout(fire, i * 120); grab = false; };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  // Too slow for 50 frames: draw fewer pixels, but never so few that she turns to mush.
  let cap = 1.75, slow = 0, unfit = () => {}; const size0 = () => { unfit(); unfit = fit(canvas, cap, (a, b) => { w = a; h = b; }); }; size0();
  const stop = loop(canvas, (t, dt) => { frame(t, dt); if (dt > 0.034) { const d = devicePixelRatio || 1, now = Math.min(cap, d), least = d < 1.5 ? 0.75 : 1; if (++slow > 50 && now > least) { slow = 0; cap = Math.max(least, now * 0.78); size0(); } } else slow = Math.max(0, slow - 1); });
  const drop = (e: Event) => { e.preventDefault(); dead = true; stop(); lost(new Error('The browser took the graphics memory back')); }; canvas.addEventListener('webglcontextlost', drop); progress(1);
  return { fire, nudge: aim, destroy() { dead = true; canvas.removeEventListener('webglcontextlost', drop); unfit(); stop(); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); free(); } };
}
