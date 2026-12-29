import type { Scene } from '../lib/types';
import { clamp, coarse, damp, fit, lerp, loop, reducedMotion } from '../lib/env';
import { FULL, look, mul, persp, program } from './gl';

/* The wall, first person. You stand on a wet floor in front of a barrier made of data blocks that has no top and no ends.
   Pass 1 (WALL) casts one ray per pixel through a grid of blocks that split into smaller blocks: real depth, real gaps, no geometry.
   Then the loose pieces are drawn as instanced boxes, and pass 2 (POST) adds glow, block errors and colour.
   The scene is a single number per pixel, how hot it is. Only POST turns heat into colour, so nothing can drift out of red.
   Units are metres. The wall face is z = 0, you stand at z > 0. */

const SEG = 256, TALL = 64; // the damage map covers 256 x 64 m and repeats sideways
const COMMON = `uniform sampler2D uN,uF;uniform float uT,uNear;uniform vec3 uCam;
vec4 rn(ivec2 p){return texelFetch(uN,p&255,0);}
/* r damage, g heat, b relief, a mottling */
vec4 fld(vec2 p,float l){return textureLod(uF,p/vec2(${SEG}.,${TALL}.),l);}
float wet(vec2 p){return smoothstep(.40,.62,textureLod(uF,p*vec2(.021,.055),0.).a*.7+textureLod(uF,p.yx*vec2(.11,.17),0.).a*.3);}
float haze(float d){return exp(-d*.020);}`;

const WALL = `${COMMON}
uniform mat3 uBasis;uniform vec2 uTan,uRes,uClip;uniform vec4 uB[3];uniform float uPx,uSway;uniform int uSteps;out vec4 o;
float bulge(vec2 c,float n){float s=0.;for(int i=0;i<3;i++){vec2 d=(c-uB[i].xy)/uB[i].z;d.y*=.8;s+=uB[i].w*exp(-dot(d,d)*(.45+1.3*n));}return s;}
struct Hit{float t;vec2 a,s,off;vec4 f;float h;int ax;vec4 r;float press,top,near;};
/* The block under p: its box in wall space, and how far it stands out. up=true means nothing in this plate reaches p.z, skip it whole. */
void block(vec3 p,int lv,out vec2 a,out vec2 b,out Hit q,out bool up){
  vec2 R=floor(p.xy/16.);a=R*16.;b=a+16.;ivec2 Ri=ivec2(R);vec4 g=rn(Ri*ivec2(7,13)+ivec2(11,3));vec2 off=vec2(0.);
  if(g.x<.34){float w=g.y<.5?1.:2.,k=floor(p.y/w);a.y=k*w;b.y=a.y+w;vec4 z=rn(ivec2(int(k)*3+Ri.x*5,Ri.x+41));if(z.y<.55+.3*uNear){float T=uT*(.10+.30*z.z)+z.w*37.;int n=int(floor(T));float m=mix(rn(ivec2(n,int(k)+97)).x,rn(ivec2(n+1,int(k)+97)).x,smoothstep(0.,.07,fract(T)));off.x=(m-.5)*(3.+5.*uNear);}}
  else if(g.x<.56){float k=floor(p.x);a.x=k;b.x=k+1.;vec4 z=rn(ivec2(int(k)*5+7,Ri.y+171));if(z.y<.7){float T=uT*(.12+.45*z.z)*uSway+z.w*41.,n=floor(T);off.y=(n+min(fract(T)*(2.+2.*z.x),1.))*(1.+floor(z.w*3.));}}
  vec2 c=p.xy+off,A=floor(c*.25)*4.,S=vec2(4.);ivec2 seed=Ri*73;vec4 pr=rn(ivec2(A*.25)+seed+5);q.near=0.;q.f=fld(A+2.-off,0.);float D=q.f.r;
  q.press=bulge(A+2.-off,q.f.a);float base=(floor(q.f.b*6.)/6.)*1.25+(pr.z-.5)*.35-.35;
  up=p.z>base+.95*(.30+D)+q.press+.35;q.off=off;q.a=A;q.s=S;q.r=pr;q.h=base+.95*(.30+D)+q.press+.34;if(up){a=max(a,A-off);b=min(b,A+S-off);return;}
  float close=smoothstep(7.,3.,uCam.z)*smoothstep(6.,3.5,length(A+2.-off-uCam.xy))*.93;vec4 r=pr;float sp=max(.66+.34*D,close);
  for(int i=0;i<lv;i++){if(r.x>sp&&i>(D>.5?2:1))break;vec2 k=r.y<.22?vec2(.5,1.):r.y<.50?vec2(1.,.5):vec2(.5);S*=k;A+=S*floor((c-A)/S);r=rn(ivec2(A*8.)+ivec2(i*37+19,i*91+7)+seed);sp*=.90;}
  vec2 m=A+S*.5-off;float pm=bulge(m,q.f.a);q.press=pm;float h=base+r.z*r.z*.95*(.30+D)+pm;
  if(r.w<.012+.62*D*D)h=-3.;
  float op=smoothstep(2.7,1.0,length((m-uCam.xy)*vec2(1.,.8)))*smoothstep(6.,1.8,uCam.z);if(h>-2.)h=mix(h,min(h,max(uCam.z-1.5-.8*r.z,-1.1-.55*r.y)),op);
  q.top=h;
  // within a few metres every block turns out to be shattered: uneven pieces, small steps in depth, and slits you can look into
  float cl=smoothstep(6.5,3.,length(vec3(m-uCam.xy,uCam.z-max(h,-1.))));q.near=cl;if(cl>.02&&h>-2.){ivec2 K=ivec2(r.zw*255.)+ivec2(A*8.);for(int i=0;i<min(lv,4);i++){if(r.y>.90&&i>0||min(S.x,S.y)<.05)break;vec2 cut=mix(vec2(.24),vec2(.76),r.zw);if(S.x>S.y*1.7||r.x<.30)cut.y=1.;else if(S.y>S.x*1.7||r.x>.78)cut.x=1.;vec2 w=(c-A)/S,s=step(cut,w)*step(cut,vec2(.99));A+=S*cut*s;S*=mix(cut,mix(vec2(1.),1.-cut,step(cut,vec2(.99))),s);K=(K*3+ivec2(s*vec2(17.,43.))+ivec2(29+i*7,11))&255;r=rn(K);h+=(r.z-.72)*min(min(S.x,S.y),.5)*.62*cl;if(r.w<.085){h-=.35+.6*r.x;break;}}h=max(h,-1.6);}
  q.a=A;q.s=S;q.r=r;q.h=h;a=max(a,A-off);b=min(b,A+S-off);
}
bool march(vec3 ro,vec3 rd,int n,float loPx,out Hit q){
  float t=0.;const float ZF=4.2,ZB=-1.7;if(ro.z>ZF){if(rd.z>-1e-4)return false;t=(ZF-ro.z)/rd.z;}
  int ax=2;vec3 iv=1./(abs(rd)+1e-6)*sign(rd+1e-9);
  for(int i=0;i<64;i++){if(i>=n)break;vec3 p=ro+rd*t;if(p.z<ZB||p.z>ZF+.1)break;float e=t*loPx;int lv=e<.0032?6:e<.030?5:e<.065?4:e<.15?3:e<.35?2:1;vec2 a,b;bool up;block(p+vec3(rd.xy*1e-4,0.),lv,a,b,q,up);
    if(!up&&p.z<=q.h){q.t=t;q.ax=ax;return true;}
    vec2 tb=(mix(a,b,step(0.,rd.xy))-ro.xy)*iv.xy;float te=min(tb.x,tb.y),tz=rd.z<0.?(q.h-ro.z)*iv.z:1e9;
    if(tz<=te&&tz>=t){if(!up&&q.h<ZB){t=(ZB-.05-ro.z)*iv.z;break;}if(!up){q.t=tz;q.ax=2;return true;}t=tz+1e-4;ax=2;continue;}
    ax=tb.x<tb.y?0:1;t=max(te,t)+1e-4*(1.+t*.02);if(t>260.)break;}
  q.t=t;q.ax=3;return false;}
/* What moves behind the holes: two slow sheets of bigger blocks, dimmed wherever something is leaning. */
float behind(vec3 ro,vec3 rd,float px){float s=0.;if(rd.z>-.02)return 0.;for(int k=0;k<2;k++){float z=k==0?-4.5:-10.,t=(z-ro.z)/rd.z;vec2 p=(ro+rd*t).xy;vec2 g=k==0?vec2(.34,.17):vec2(1.5,.6);float row=floor(p.y/g.y);vec4 w=rn(ivec2(int(row),k*31+9));p.x+=uT*(w.x-.5)*(k==0?1.6:1.)+w.y*40.;ivec2 c=ivec2(floor(p.x/g.x),row);vec4 r=rn(c+k*57);vec2 u=fract(vec2(p.x/g.x,p.y/g.y));float in_=step(.08,u.x)*step(.12,u.y)*step(u.x,.92)*step(u.y,.88);float f=fld((ro+rd*t).xy,2.).g;s+=in_*step(.50,r.x)*(.12+r.y*r.y)*(.25+f)*(k==0?.30:.26)*(1.+2.2*uNear)*exp(-t*.02)*(.3+.7*step(.25,rn(ivec2(int(uT*(1.+5.*r.z)),int(r.w*255.))).x));}
  vec2 p=(ro+rd*((-3.-ro.z)/rd.z)).xy;return s*(1.-.85*clamp(bulge(p,.4)*.8,0.,1.));}
/* Raw surface: no grid. Uneven rows of uneven dashes over a mottled ground, and a few scratches. */
float grain(vec2 p,float px,int k){float R=p.y*9.+textureLod(uF,vec2(.3,p.y*.9),0.).a*3.,row=floor(R);vec4 w=rn(ivec2(int(row),k));float c=floor(p.x*mix(3.,17.,w.x*w.x)+w.y*9.);float x=rn(ivec2(int(c)+int(w.z*200.),int(row)+k)).x;
  float R2=p.y*37.,row2=floor(R2);vec4 w2=rn(ivec2(int(row2),k+71));float x2=rn(ivec2(int(floor(p.x*mix(9.,60.,w2.x)+w2.y*7.)),int(row2)+k)).y;float mo=textureLod(uF,p*vec2(.37,1.1)+w.zw*.01,0.).a,m=smoothstep(.10,.03,px),n=smoothstep(.014,.004,px);
  float sc=step(.985,textureLod(uF,vec2(p.x*.05+p.y*.31,p.y*.9-p.x*.8),0.).a+.33*x2);return mix(.45,.10+1.0*x*x*x+.25*mo,m)*mix(1.,.35+1.1*x2*x2+.5*mo+sc,n);}
float tone(Hit q,vec3 p,vec3 rd,float px){
  vec4 r=rn(ivec2(q.a*8.)+ivec2(137,61)+ivec2(q.s*8.));float D=q.f.r,H=q.f.g;float fade=exp(-p.y*.030);
  float stress=clamp(q.press*(1.35-q.press)*2.4,0.,1.);
  // the mass behind the wall: a whole region goes dark as it passes, and burns around the edge of it
  float shade=(1.-.93*smoothstep(.22,.80,q.press))*(1.+.75*smoothstep(.02,.16,q.press)*smoothstep(.45,.20,q.press));
  // light that leaks out between the blocks: strongest deep in the gaps
  float deep=exp(-max(p.z-q.press-q.f.b*1.25+1.1,0.)*2.7);
  float dep=q.top-p.z;deep=mix(deep,pow(smoothstep(.12,1.7,dep),1.6)+.05*exp(-dep*9.),q.near);if(q.ax<2){float lo=q.ax==0?p.y:p.x;float gate=mix(smoothstep(.62,1.,r.x),.55+.45*r.y,max(min(1.,D*1.3),q.near));float run_=rn(ivec2(floor(lo*8.),q.ax+7)).x;float bars=2.1*grain(vec2(lo,p.z-floor(uT*8.*(.2+run_))*.03125*step(.55,run_)),px,q.ax*31+5);return (.002+deep*mix(2.1*H*H*smoothstep(.12,.45,H)+.8*D*D,.22+1.25*H*H,q.near)*bars*gate+.010*H*H*bars)*fade*shade*(q.ax==1&&rd.y>0.?.75:1.);}
  vec2 u=clamp((p.xy+q.off-q.a)/q.s,0.,.9999);float M=max(q.s.x,q.s.y),N=M>=2.?32.:M>=.5?16.:M>=.25?8.:4.;vec2 nn=vec2(N)*q.s/max(q.s.x,q.s.y);nn=max(nn,2.);vec2 g=u*nn,c=floor(g);
  // each block shows one leftover of the picture it once held: a cosine pattern, crushed to four levels
  vec2 k=floor(r.xy*vec2(5.,6.));float w=cos((2.*c.x+1.)*k.x*1.5708/nn.x)*cos((2.*c.y+1.)*k.y*1.5708/nn.y);float tick=floor(uT*(.7+7.*r.z)+r.w*50.);
  float nz=rn(ivec2(c)+ivec2(q.a*8.)+(r.w<.25?int(tick)*13:0)).y;float v=floor(clamp(w*.5+.5+(nz-.5)*.55,0.,.999)*4.)/3.;
  float cell=max(q.s.x/nn.x,q.s.y/nn.y),fine=smoothstep(.75,.25,px/cell);v=mix(.42,v,fine);
  v=mix(v,(v*.75+.25)*1.3*grain(p.xy+q.off,px,3),q.near);
  float lit=smoothstep(1.-(.035+.62*D*D+.10*stress),1.02-(.035+.62*D*D),r.x*.97);float fl=r.w<.30?mix(1.,step(.42,rn(ivec2(int(tick),int(r.y*255.))).z),.85):1.;
  float e=lit*(.10+1.25*r.y*r.y*(.3+D))*v*fl;e+=step(.965,r.z)*step(.55,D)*v*1.6*fl;
  // far from any wound a few blocks still smoulder, so you can feel how far the thing goes; and it wakes where you lean in
  e+=step(.80,r.x)*(.021+.11*pow(r.y,3.))*v*fl*(1.+.9*exp(-p.y*.05));float op=smoothstep(3.2,.5,length(p.xy-uCam.xy))*smoothstep(5.,.6,uCam.z);e+=op*(.030+.22*pow(r.y,4.))*(.35+.65*v)*fl;
  // cold blocks still catch some of the light: each is tilted by a hair, so no two answer alike
  vec2 ti=(r.zw-.5);float sh=pow(clamp(.55+dot(ti,rd.xy*2.2+vec2(.3,.5)),0.,1.),3.);e+=(.011+.125*H*H*(1.-.45*uNear))*sh*(.25+1.5*v*(.4+.6*nz));
  e*=1.-.30*q.near;e+=q.near*smoothstep(.12,.95,dep)*(.10+.75*H*H)*grain(p.yx+q.off,px,9);
  vec2 ed=min(u,1.-u)*q.s;float rim=smoothstep(.030+px,.0,min(ed.x,ed.y))*smoothstep(.12,.02,px)*(1.-q.near);e+=q.near*.05*(.2+H)*smoothstep(.010+px,.0,min(ed.x,ed.y))*step(.35,r.x)*(.4+v);e+=rim*(.16*H*H*step(.70,r.y)+.05*stress);
  return e*fade*shade+stress*.035*v;}
float scene(vec3 ro,vec3 rd,int n,float loPx,out float dist){Hit q;bool hit=march(ro,rd,n,loPx,q);dist=q.t;if(hit){vec3 p=ro+rd*q.t;return tone(q,p,rd,q.t*uPx)*haze(q.t);}if(rd.z>-1e-3||q.t<=0.){dist=400.;vec2 a=vec2(atan(rd.x,rd.z)*46.,asin(clamp(rd.y,-1.,1.))*46.+uT*.10);ivec2 c=ivec2(floor(a));vec4 r=rn(c);vec2 u=fract(a)-.25-.5*r.zw*.9;float s=.05+.13*r.w;return step(.955,r.x)*step(max(abs(u.x),abs(u.y)),s)*(.03+.10*r.y)*(.6+.4*sin(uT*.7*r.z+r.w*40.));}dist=q.t;vec3 p=ro+rd*q.t;return p.z<-1.5?behind(ro,rd,uPx)*exp(-p.y*.03):.004*haze(q.t);}
void main(){vec2 v=(gl_FragCoord.xy/uRes*2.-1.)*uTan;vec3 rd=normalize(uBasis*vec3(v,-1.)),ro=uCam;float d=400.,h=0.;float tf=rd.y<-1e-4?-ro.y/rd.y:1e9;vec3 f=ro+rd*tf;
  if(tf<1e8&&f.z>-1.2){
    // the floor: big worn slabs under a film of water
    d=tf;vec2 g=f.xz/vec2(5.,3.2);g.x+=.5*mod(floor(g.y),2.);vec2 gi=floor(g),gf=abs(fract(g)-.5);vec4 r=rn(ivec2(gi)+31);float px=tf*uPx/max(-rd.y,.05);
    float seam=smoothstep(.0,.012+px*.4,min((.5-gf.x)*5.,(.5-gf.y)*3.2)-.02);float W=wet(f.xz)*seam;vec4 a=textureLod(uF,f.xz*vec2(.31,.9)+uT*vec2(.004,.009),0.),b=textureLod(uF,f.zx*vec2(.13,.35)-uT*.004,0.);
    vec2 n2=(vec2(a.a,b.a)-.5)*(.055+.05*uNear)*mix(1.,.35,smoothstep(8.,40.,tf))+(r.xy-.5)*.018;vec3 n=normalize(vec3(n2.x*.55,1.,n2.y));vec3 rr=reflect(rd,n);rr.y=abs(rr.y);float F=.10+.90*pow(1.-clamp(dot(-rd,n),0.,1.),4.);
    float Z=max(f.z,.15);vec2 wp=vec2(f.x+rr.x/max(-rr.z,.12)*Z,rr.y/max(-rr.z,.12)*Z);float soft=rr.z<-.05?fld(wp,clamp(2.+Z*.12,2.,5.)).g:0.;soft*=soft*exp(-wp.y*.05);
    float dry=fld(vec2(f.x,2.),4.).g;h=(dry*dry*.42/(1.+Z*.16)+.026*exp(-tf*.035))*(.35+.65*r.z)*(.45+.9*a.a)*.55*mix(.25,1.,seam)+soft*F*.22*(1.-W)*(.4+.9*a.a);
    if(W>.03&&rr.z<0.){float dd;h+=scene(vec3(f.x,.0,f.z),rr,uSteps*2/3,uPx*2.2,dd)*W*F*1.25;}h*=haze(tf);
  }else h=scene(ro,rd,uSteps,uPx,d);
  // low mist, lit from the wall side
  float T=min(d,120.),k=.55,yy=rd.y*k;float od=exp(-k*ro.y)*(abs(yy)<1e-4?T:(1.-exp(-yy*T))/yy);vec3 m=ro+rd*min(T,60.);float glow=fld(vec2(m.x,3.),4.5).g;float side=smoothstep(.35,-1.,rd.z);h+=glow*glow*side*(1.-exp(-od*.055))*(.13+.15*textureLod(uF,vec2(m.x*.03+uT*.004,rd.y*2.),0.).a);
  h+=(.004+.017*exp(-abs(rd.y)*6.))*(1.-exp(-min(d,120.)*.022))*mix(.22,1.,smoothstep(-.35,.2,rd.z));
  o=vec4(h,h,h,1.);float zv=max(d*dot(rd,-uBasis[2]),.06);gl_FragDepth=clamp(.5*(uClip.x+uClip.y/zv)+.5,0.,1.);}`;

const BOXV = `${COMMON}
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=4) in vec4 iP;layout(location=5) in vec4 iS;layout(location=6) in vec4 iQ;uniform mat4 uVP;uniform float uFlip;out vec3 vW,vN,vL;flat out vec4 vS;flat out float vH;
vec3 turn(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){vL=aP*iS.xyz;vN=turn(iQ,aN);vW=iP.xyz+turn(iQ,vL);vS=iS;vH=iP.w;gl_Position=uVP*vec4(vW.x,vW.y*uFlip,vW.z,1.);}`;
const BOXF = `${COMMON}
in vec3 vW,vN,vL;flat in vec4 vS;flat in float vH;uniform float uFlip;out vec4 o;
void main(){if(vW.y<0.)discard;vec3 n=normalize(vN);float d=length(uCam-vW);vec3 a=abs(vL)/vS.xyz*2.;float still=step(vH,-.5),h;
  // the light comes from the wall, so the sides that face you stay dark and only edges burn
  vec4 f=fld(vec2(vW.x,vW.y+1.),3.);float L=max(dot(n,normalize(vec3(0.,.25,-1.))),0.),up=max(n.y,0.);float reach=1./(1.+max(vW.z,0.)*.10);float lit=f.g*f.g*(L*.8+up*.10+.02)*reach;
  vec3 e=(1.-a)*vS.xyz*.5;float w=.012+d*.0012;float m=min(e.x+step(.999,a.x)*9.,min(e.y+step(.999,a.y)*9.,e.z+step(.999,a.z)*9.));float edge=smoothstep(w,0.,m);
  if(still>.5){vec3 k=step(.999,a);vec2 q=k.x>.5?vL.zy:k.y>.5?vL.xz:vL.xy;float x=rn(ivec2(floor(q*12.))+int(vS.w*200.)).x;h=lit*(.35+1.1*x)+edge*f.g*f.g*.10*reach*(.3+x)+f.g*f.g*.055*reach*exp(-vW.y*1.1)*(.3+x);}
  else{vec3 g=floor(vL*64.+.01*sign(vL));float x=rn(ivec2(g.xy+g.zz*vec2(7.,13.))+int(vS.w*250.)).x;float face=(.35+.65*abs(dot(n,normalize(vec3(.4,.7,.6)))))*mix(1.,.25+1.4*x*x,smoothstep(9.,3.,d));h=vH*face*(.55+.6*edge)+lit*.6;}
  h*=haze(d);float al=1.;if(uFlip<0.){vec3 q=vec3(vW.x,-vW.y,vW.z);float k=uCam.y/(uCam.y+vW.y);vec3 p=mix(uCam,q,k);float c=abs(normalize(q-uCam).y);al=wet(p.xz)*.9*(.12+.88*pow(1.-c,4.));}o=vec4(vec3(h)*al,al);}`;

const POST = `${COMMON}
uniform sampler2D uS;uniform vec2 uRes,uOut;uniform float uTear,uFlash,uEnc;out vec4 o;
float dec(float v){return uEnc>.5?v*v*6.:v;}
float s(vec2 u,float l){return dec(textureLod(uS,u,l).r);}
float soft(vec2 u,float l){vec2 e=exp2(l)*.5/uRes;return .25*(s(u+e,l)+s(u-e,l)+s(u+vec2(e.x,-e.y),l)+s(u+vec2(-e.x,e.y),l));}
void main(){vec2 u=gl_FragCoord.xy/uOut,uv=u;float asp=uOut.x/uOut.y;
  // torn strips and crushed blocks, a few at a time, more of them the closer you stand
  int k=int(floor(uT*7.));float rows=18.+30.*rn(ivec2(k,3)).x;ivec2 b=ivec2(floor(uv.x*asp*5.+rn(ivec2(int(uv.y*rows),k)).x*4.),int(uv.y*rows));vec4 r=rn(b*ivec2(3,1)+ivec2(k*17,k*5));vec4 q=rn(ivec2(int(uv.y*rows*.5),k/3+77));
  if(r.x<uTear*.10)uv.x+=(r.y-.5)*.055*uTear;if(q.x<uTear*.09)uv.x+=(q.y-.5)*.030*uTear;
  float h=s(uv,0.);if(r.z<uTear*.055){vec2 g=(uv.y>.0?vec2(16.):vec2(8.))/uRes;h=mix(h,s((floor(uv/g)+.5)*g,4.)*1.5,.85);}
  float bl=soft(uv,2.)*.10+soft(uv,3.5)*.12+soft(uv,5.)*.13+soft(uv,6.5)*.12;h=h*.86+bl;
  vec2 c=u-.5;h*=1.-.75*dot(c,c);h+=uFlash;h=max(h-.010,0.)*mix(1.65,.52,uNear);
  float x=h/(h+.55)*1.45;x=min(x,1.6);float l=pow(clamp(x,0.,1.),.70);vec3 col=vec3(1.,.105,.150)*l;col.gb*=mix(.55,1.,l);col=mix(col,vec3(1.,.58,.47),smoothstep(1.02,1.42,x)*.85);
  float n=rn(ivec2(gl_FragCoord.xy)+ivec2(k*37,k*91)).x+rn(ivec2(gl_FragCoord.yx)+ivec2(k*11,k*53)).y-1.;col+=n*vec3(.016,.004,.005)*(.35+l);o=vec4(max(col,0.),1.);}`;

type V3 = [number, number, number];
interface Bit { p: V3; v: V3; s: V3; q: [number, number, number, number]; w: V3; age: number; life: number; heat: number; seed: number }
export type Dir = 'up' | 'down' | 'left' | 'right' | 'run';
export interface WallScene extends Scene { walk(d: Dir, on: boolean): void; reset(): void; rest(on: boolean): void }
/** What the sound needs to know. `near` runs 0 to 1; `burst` and `swell` give strength and side (-1 left, 1 right). */
interface WallEvents { near(v: number): void; step(run: boolean): void; burst(v: number, pan: number): void; swell(v: number, pan: number): void; moved(): void; cross(): void; lost(): void }

/** The same wall for everyone: a seeded generator, not Math.random. */
const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const FW = 512, FH = 128;
/** Where the wall is broken, how hot it is there, and its large plates. Baked once and read by both the shader and the loose pieces. */
function survey() {
  const R = seeded(2077), g = Float32Array.from({ length: 4096 }, R);
  const noise = (x: number, y: number, per: number, k: number) => { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); const at = (i: number, j: number) => g[((((i % per) + per) % per) * 131 + j * 37 + k * 977) & 4095]; return lerp(lerp(at(xi, yi), at(xi + 1, yi), a), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), a), b); };
  const fbm = (x: number, y: number, per: number, k: number) => noise(x, y, per, k) * 0.55 + noise(x * 2, y * 2, per * 2, k + 1) * 0.29 + noise(x * 4, y * 4, per * 4, k + 2) * 0.16;
  // [foot x, lean per metre, width, strength, reach]: the long fractures. The first is the one you see when you arrive.
  const cracks = [[7, 0.10, 2.1, 1.1, 46], [-9, -0.42, 0.9, 0.7, 20], [30, 0.35, 1.2, 0.85, 30], [52, -0.2, 2.6, 0.9, 38], [92, 0.15, 1.6, 0.9, 50], [128, -0.3, 2.2, 1, 30], [168, 0.3, 1.4, 0.8, 44], [203, -0.12, 2.4, 1, 40], [226, 0.25, 1.1, 0.8, 26]];
  const dmg = new Float32Array(FW * FH), out = new Uint8Array(FW * FH * 4);
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
    const x = (i + 0.5) * SEG / FW, y = (j + 0.5) * TALL / FH; let d = 0.62 * smooth(0.54, 0.80, fbm(x / 8, y / 5, 32, 3));
    cracks.forEach(([cx, lean, w, s, h], n) => { const mid = cx + lean * y + (noise(0, y * 0.16, 9, 40 + n) - 0.5) * 9 + (noise(0, y * 0.7, 9, 60 + n) - 0.5) * 2.6; let e = Math.abs(x - mid); e = Math.min(e, SEG - e); const wide = w * (0.45 + 1.1 * noise(1, y * 0.3, 9, 80 + n)) + 1.5 * Math.exp(-y / 2.2); d += s * Math.exp(-((e / wide) ** 2)) * smooth(h, h * 0.45, y); });
    dmg[j * FW + i] = clamp(d + (noise(x, y, 256, 20) - 0.5) * 0.35 * smooth(0.08, 0.4, d));
  }
  const heat = Float32Array.from(dmg), tmp = new Float32Array(heat.length); // damage blurred sideways and up, so the light spills past the wound
  for (let k = 0; k < 3; k++) { for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { let s = 0; for (let o = -5; o <= 5; o++) s += heat[j * FW + ((i + o + FW) % FW)]; tmp[j * FW + i] = s / 11; } for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { let s = 0; for (let o = -5; o <= 5; o++) s += tmp[clamp(j + o, 0, FH - 1) * FW + i]; heat[j * FW + i] = s / 11; } }
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { const n = j * FW + i, x = i * SEG / FW, y = j * TALL / FH; out[n * 4] = dmg[n] * 255; out[n * 4 + 1] = clamp(heat[n] * 1.25 + 0.10 * fbm(x / 8, y / 8, 32, 9) + 0.18 * dmg[n]) * 255; out[n * 4 + 2] = clamp((fbm(x / 16, y / 11, 16, 13) - 0.28) * 2.1) * 255; out[n * 4 + 3] = clamp((fbm(x / 2, y / 2, 128, 17) - 0.2) * 1.65) * 255; }
  return { out, at: (x: number, y: number) => dmg[clamp(Math.floor(y * FH / TALL), 0, FH - 1) * FW + ((Math.floor(x * FW / SEG) % FW) + FW) % FW] };
}

const START = { x: 0, z: 34, yaw: 0.50, pitch: 0.19 }, EYE = 1.66, BITS = 900, FALLEN = 260;
export function mountWall(canvas: HTMLCanvasElement, on: WallEvents): WallScene {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('WebGL is off in this browser');
  const deep = !!gl.getExtension('EXT_color_buffer_float'), wall = program(gl, FULL, WALL), box = program(gl, BOXV, BOXF), post = program(gl, FULL, POST), map = survey(), still = reducedMotion(), touch = coarse();
  const tex = (w: number, h: number, data: Uint8Array | null, filter: number, wrapT: number) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter === gl.LINEAR ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT); if (filter === gl.LINEAR) gl.generateMipmap(gl.TEXTURE_2D); return t; };
  const R0 = seeded(404), dice = tex(256, 256, Uint8Array.from({ length: 256 * 256 * 4 }, () => R0() * 256), gl.NEAREST, gl.REPEAT), field = tex(FW, FH, map.out, gl.LINEAR, gl.MIRRORED_REPEAT);

  /* ---- boxes: fallen blocks that stay, and loose bits that fly ---- */
  const cube: number[] = []; for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s * 0.5; p[(a + 1) % 3] = u * 0.5 * s; p[(a + 2) % 3] = v * 0.5; n[a] = s; cube.push(...p, ...n); }
  const empty = gl.createVertexArray(), vao = gl.createVertexArray(), cb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
  const inst = new Float32Array((BITS + FALLEN) * 12); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW); for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(4 + i, 1); }
  const big: { x: number; z: number; r: number }[] = [];
  { // rubble lies where the wall is broken, thick at its foot, thin toward you, with a few slabs that stand taller than a person
    const R = seeded(19); let n = 0; for (let tries = 0; n < FALLEN && tries < 9000; tries++) {
      const x = (R() - 0.5) * 170, far = R() ** 2.4, z = 1.6 + far * 21; if (R() > map.at(x, 1) * (1 - far * 0.6) + 0.05 * (1 - far)) continue; const slab = n < 26, s = slab ? 0.8 + R() * 1.1 : 0.10 + R() ** 3 * 0.75; const sx = s * (slab ? 1.0 + R() * 1.2 : 0.6 + R() * 0.8), sy = s * (slab ? 1.6 + R() * 2.2 : 0.6 + R() * 0.8), sz = s * (slab ? 0.5 + R() * 0.4 : 0.6 + R() * 0.8);
      if (slab && (z < 3 || Math.hypot(x - START.x, z - START.z) < 15 || Math.abs(x - z * 0.05 - 1.5) < 2.4 || (z > 9 && Math.abs(Math.atan2(x, START.z - z) - 0.56) < 0.22))) continue; const a = R() * 6.28, b = slab ? (R() < 0.5 ? -1 : 1) * (0.62 + R() * 0.55) : (R() < 0.6 ? 0 : (R() - 0.5) * 0.8), ca = Math.cos(a / 2), sa = Math.sin(a / 2), cb2 = Math.cos(b / 2), sb = Math.sin(b / 2); inst.set([x, sy * (slab ? 0.30 : 0.42) * Math.cos(b), z, -1, sx, sy, sz, R(), ca * sb, sa * cb2, -sa * sb, ca * cb2], n * 12); if (slab) big.push({ x, z, r: Math.max(sx, sz) * 0.55 + 0.45 + Math.abs(b) * sy * 0.3 }); n++; }
    for (; n < FALLEN; n++) inst.set([0, -50, 0, -1, 0.1, 0.1, 0.1, 0, 0, 0, 0, 1], n * 12); }
  let bits: Bit[] = [];

  /* ---- targets ---- */
  const fbo = gl.createFramebuffer(), zb = gl.createRenderbuffer(); let shot: WebGLTexture | null = null, w = 1, h = 1, sw = 1, sh = 1, scale = 1, enc = !deep, pinned = false;
  const size = () => {
    const d = Math.min(1.5, devicePixelRatio || 1); canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); const s = Math.min(1.2, devicePixelRatio || 1) * scale * Math.min(1, Math.sqrt(1.7e6 / (w * h * Math.min(1.2, devicePixelRatio || 1) ** 2))); sw = Math.max(64, Math.round(w * s)); sh = Math.max(64, Math.round(h * s));
    if (shot) gl.deleteTexture(shot); shot = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, shot); const lv = Math.floor(Math.log2(Math.max(sw, sh))) + 1; gl.texStorage2D(gl.TEXTURE_2D, lv, enc ? gl.RGBA8 : gl.R16F, sw, sh); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, zb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, sw, sh); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shot, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, zb);
  };
  const unfit = fit(canvas, 1.5, (a, b) => { w = a; h = b; size(); });

  /* ---- the walker's state ---- */
  const held = new Set<Dir>(); let x = START.x, z = START.z, vx = 0, vz = 0, base = START.yaw, yaw = START.yaw, pitch = START.pitch, aimX = 0, aimY = 0, edge = 0, idle = 0, stride = 0, amp = 0, foot = 0, first = true, crossed = false, since = 0, resting = false, T = 40, swellAt = 6, frozen = false;
  const press = Array.from({ length: 3 }, () => ({ x: 0, y: 6, r: 8, a: 0, t: 0, len: 0, top: 0, vx: 0, vy: 0 }));
  const nearness = () => clamp(1 - (z - 1) / 30) ** 1.7, pan = (wx: number) => { const dx = wx - x, a = Math.atan2(dx, Math.max(z, 1)) - yaw; return clamp(Math.sin(a), -1, 1); };

  const shed = (bx: number, by: number, n: number, force: number) => { const far = 1 - nearness(); for (let i = 0; i < n; i++) { if (bits.length >= BITS) bits.splice(0, 1); const s = (0.025 + Math.random() ** 3.4 * 0.20) * (1 + 1.9 * far), flat = Math.random(), a = Math.random() * 6.28, e = Math.random(), l = Math.sqrt(1 - e * e);
    bits.push({ p: [bx + (Math.random() - 0.5) * 1.1, Math.max(0.1, by + (Math.random() - 0.5) * 0.9), 0.7 + Math.random() * 0.8], v: [(Math.random() - 0.5) * 1.5 * force, (Math.random() - 0.38) * 1.5 * force, (1 + Math.random() * 3.4) * force * (1 + 0.8 * far)], s: [s * (flat < 0.3 ? 2.6 : 1), s * (flat > 0.75 ? 1.9 : 1), s * (flat < 0.55 ? 0.3 : 1)], q: [Math.sin(a) * l * 0.7, e * 0.7, Math.cos(a) * l * 0.7, 0.71], w: [(Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5], age: 0, life: 3 + Math.random() * 6, heat: (0.25 + Math.random() ** 1.6 * 1.9) * (1 + 1.6 * far), seed: Math.random() }); } };
  /** Pieces only leave where the wall is already damaged. Searches a few spots and takes the worst. */
  const spot = (near: number): V3 => { let best: V3 = [x, 2, -1]; for (let i = 0; i < 7; i++) { const sx = x + Math.sin(yaw) * z * 0.6 + (Math.random() - 0.5) * (46 - near * 38), sy = Math.random() ** 1.5 * (17 - near * 12) + 0.3, d = map.at(sx, sy); if (d > best[2]) best = [sx, sy, d]; } return best; };
  let drip = 0, blast = 2, massAt = 11, late = 0;
  const stir = (dt: number, near: number) => {
    drip -= dt; if (drip < 0) { drip = (0.20 - near * 0.11) * (0.4 + Math.random()); const s = spot(near); if (s[2] > 0.35) shed(s[0], s[1], 2 + Math.floor(Math.random() * (3 + near * 5)), 0.55 + near * 0.5); }
    blast -= dt; if (blast < 0) { blast = (still ? 14 : 7) * (1 - near * 0.6) * (0.4 + Math.random() * 1.3); const s = spot(near); if (s[2] > 0.4) { const v = 0.35 + near * 0.4 + Math.random() * 0.25; shed(s[0], s[1], Math.round(26 + v * 60), 0.9 + near * 0.5); on.burst(v, pan(s[0])); } }
    // now and then something very large passes behind the light, from one side of you to the other. It is only ever a shadow.
    massAt -= dt; if (massAt < 0) { massAt = 30 + Math.random() * 22; const m = press[0], d = Math.random() < 0.5 ? -1 : 1; m.r = 12 + Math.random() * 4 - near * 5; m.len = 20 + Math.random() * 6; m.vx = -d * (34 - near * 18) / m.len; m.x = x + Math.sin(yaw) * z * 0.75 + d * (17 - near * 9); m.y = 6 + Math.random() * 4; m.vy = (Math.random() - 0.3) * 0.15; m.t = 0; m.top = 1.25; on.swell(0.9, pan(m.x)); late = m.len * 0.42; }
    if (late > 0 && (late -= dt) <= 0) on.swell(1.3, pan(press[0].x));
    swellAt -= dt; if (swellAt < 0) { const p = press.find((q, i) => i > 0 && q.t >= q.len); swellAt = 9 + Math.random() * 13 - near * 4; if (p) { p.x = x + Math.sin(yaw) * z * 0.5 + (Math.random() - 0.5) * (34 - near * 22); p.y = 2 + Math.random() * 10; p.r = 4 + Math.random() * 5 - near; p.t = 0; p.len = 9 + Math.random() * 9; p.top = 0.7 + Math.random() * 0.4; p.vx = (Math.random() - 0.5) * 0.9; p.vy = (Math.random() - 0.4) * 0.3; on.swell(p.top * (0.5 + near * 0.5), pan(p.x)); } }
    for (const p of press) if (p.t < p.len) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; const u = clamp(p.t / p.len); p.a = p.top * Math.sin(Math.PI * u ** 0.75) ** 2; } else p.a = 0;
    for (const b of bits) { b.age += dt; const k = Math.exp(-dt * 0.75), u = b.age / b.life; b.v[0] *= k; b.v[1] = b.v[1] * k - dt * 0.10; b.v[2] *= k; const dx = x - b.p[0], dy = EYE - b.p[1], dz = z - b.p[2], d = Math.hypot(dx, dy, dz) + 0.3, pull = dt * near * 1.7 * clamp(1.6 - d / 7) * (1 - u); b.v[0] += dx / d * pull; b.v[1] += dy / d * pull; b.v[2] += dz / d * pull; if (d < 1.9) { const f = dt * 7 * (1.9 - d); b.v[0] -= dx / d * f; b.v[1] -= dy / d * f; b.v[2] -= dz / d * f; }
      for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt; if (b.p[1] < 0.03) { b.p[1] = 0.03; b.v[1] *= -0.2; b.w = b.w.map(q => q * 0.6) as V3; } const f = dt * 0.5 * (1 - u * 0.7), [qx, qy, qz, qw] = b.q, [a, c, e] = b.w; const n: [number, number, number, number] = [qx + f * (a * qw + c * qz - e * qy), qy + f * (c * qw + e * qx - a * qz), qz + f * (e * qw + a * qy - c * qx), qw - f * (a * qx + c * qy + e * qz)], l = Math.hypot(...n); b.q = [n[0] / l, n[1] / l, n[2] / l, n[3] / l]; }
    bits = bits.filter(b => b.age < b.life);
  };

  const draw = (near: number, t: number) => {
    const bob = still ? 0 : amp, sway = still ? 0 : 1, eye: V3 = [x + bob * 0.022 * Math.sin(stride * Math.PI), Math.max(0.6, EYE + bob * 0.032 * Math.cos(stride * Math.PI * 2) + sway * 0.010 * Math.sin(t * 1.13)), z];
    const shake = still ? 0 : near * near * 0.0022 + (crossed ? 0.012 : 0), yw = yaw + sway * (0.0045 * Math.sin(t * 0.61) + 0.003 * Math.sin(t * 0.97)) + shake * Math.sin(t * 31), pt = pitch + sway * 0.004 * Math.sin(t * 0.83) + bob * 0.003 * Math.sin(stride * Math.PI * 2) + shake * Math.sin(t * 37);
    const tall = w / h < 0.8, fov = (tall ? 1.18 : 1.05) + near * 0.10, tan = Math.tan(fov / 2), cp = Math.cos(pt), dir: V3 = [Math.sin(yw) * cp, Math.sin(pt), -Math.cos(yw) * cp], N = 0.06, F = 300, V = look(eye, [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]]), VP = mul(persp(fov, w / h, N, F), V);
    const common = (u: (n: string) => WebGLUniformLocation) => { gl.uniform1i(u('uN'), 0); gl.uniform1i(u('uF'), 1); gl.uniform1f(u('uT'), t); gl.uniform1f(u('uNear'), near); gl.uniform3fv(u('uCam'), eye); };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dice); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, field); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, sw, sh); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    { const { u } = wall; gl.useProgram(wall.p); common(u); gl.uniformMatrix3fv(u('uBasis'), false, [V[0], V[4], V[8], V[1], V[5], V[9], V[2], V[6], V[10]]); gl.uniform2f(u('uTan'), tan * w / h, tan); gl.uniform2f(u('uRes'), sw, sh); gl.uniform2f(u('uClip'), (F + N) / (F - N), -2 * F * N / (F - N)); gl.uniform4fv(u('uB[0]'), press.flatMap(p => [p.x, p.y, p.r, p.a])); gl.uniform1f(u('uPx'), 2 * tan / sh); gl.uniform1f(u('uSway'), still ? 0.3 : 1); gl.uniform1i(u('uSteps'), scale < 0.7 ? 36 : 52); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    { const { u } = box; bits.forEach((b, i) => { const k = b.age / b.life, s = smooth(1, 0.75, k) * smooth(0, 0.03, k) * smooth(0.4, 2.4, Math.hypot(b.p[0] - eye[0], b.p[1] - eye[1], b.p[2] - eye[2])); inst.set([...b.p, b.heat * (1 - k) ** 2.4, b.s[0] * s, b.s[1] * s, b.s[2] * s, b.seed, ...b.q], (FALLEN + i) * 12); }); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, (FALLEN + bits.length) * 12);
      gl.useProgram(box.p); common(u); gl.uniformMatrix4fv(u('uVP'), false, VP); gl.enable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.cullFace(gl.FRONT); gl.uniform1f(u('uFlip'), -1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, FALLEN + bits.length); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.cullFace(gl.BACK); gl.uniform1f(u('uFlip'), 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, FALLEN + bits.length); gl.disable(gl.CULL_FACE); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, shot); gl.generateMipmap(gl.TEXTURE_2D);
    { const { u } = post; gl.useProgram(post.p); common(u); gl.uniform1i(u('uS'), 2); gl.uniform2f(u('uRes'), sw, sh); gl.uniform2f(u('uOut'), canvas.width, canvas.height); gl.uniform1f(u('uTear'), still ? 0 : 0.10 + near * 0.9 + (crossed ? 1.5 : 0)); gl.uniform1f(u('uFlash'), crossed ? Math.min(0.5, since * 0.5) : 0); gl.uniform1f(u('uEnc'), enc ? 1 : 0); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  };

  let slow = 0, quick = 0, roof = 1;
  const frame = (_: number, dt: number) => {
    if (resting) return; if (frozen) { draw(nearness(), T); return; } T += dt * (still ? 0.35 : 1);
    // turning: where the pointer is decides where you look, and holding it at a side keeps you turning
    // for one turn at most, so a forgotten mouse never leaves the view spinning
    idle += dt; base += edge * 1.5 * dt * smooth(4.6, 3.8, idle); const ty = base + aimX, tp = clamp(START.pitch * (touch ? 1 : 0.35) + aimY, -0.95, 1.15); yaw = damp(yaw, first && !aimX && !aimY ? START.yaw : ty, 9, dt); pitch = damp(pitch, first && !aimX && !aimY ? START.pitch : tp, 9, dt);
    const run = held.has('run') ? 2 : 1, near = nearness(), thick = 1 - 0.55 * smooth(4, 0.8, z); let ix = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), iz = (held.has('up') ? 1 : 0) - (held.has('down') ? 0.7 : 0); const l = Math.max(1, Math.hypot(ix, iz)); ix /= l; iz /= l; const s = Math.sin(yaw), c = Math.cos(yaw), v = 2.5 * run;
    let gx = (s * iz + c * ix) * v, gz = (-c * iz + s * ix) * v; if (gz < 0) gz *= thick; if (crossed) { gx = 0; gz = -0.9; since += dt; } vx = damp(vx, gx, 6, dt); vz = damp(vz, gz, 6, dt); x = clamp(x + vx * dt, -78, 78); z = clamp(z + vz * dt, -2.4, 44); for (const b of big) { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < b.r && d > 0.001) { x = b.x + dx / d * b.r; z = b.z + dz / d * b.r; } }
    const sp = Math.hypot(vx, vz); amp = damp(amp, clamp(sp / 2), 7, dt); stride += dt * sp / (0.74 + 0.30 * clamp((sp - 2) / 2)); if (sp > 0.4 && first) { first = false; on.moved(); } if (Math.floor(stride) !== foot) { foot = Math.floor(stride); if (sp > 0.4 && !crossed) on.step(run > 1); }
    on.near(near); if (!crossed) stir(dt * (still ? 0.35 : 1), near); if (z < -0.15 && !crossed) { crossed = true; since = 0; held.clear(); on.cross(); }
    draw(near, T);
    // too slow for 40 frames: fewer pixels. Fast for a while: try one step back up, but never to a size that already failed.
    if (dt > 0.026) { quick = 0; if (++slow > 40 && scale > 0.45 && !pinned) { roof = scale * 0.99; scale = Math.max(0.45, scale * 0.8); slow = 0; size(); } } else { slow = Math.max(0, slow - 0.5); if (dt < 0.019 && scale < 1 && ++quick > 600) { quick = 0; if (scale / 0.8 <= roof) { scale = Math.min(1, scale / 0.8); size(); } } }
  };

  const aim = (e: PointerEvent) => { if (touch || e.pointerType === 'touch' || (!e.movementX && !e.movementY)) return; idle = 0; const r = canvas.getBoundingClientRect(), px = clamp((e.clientX - r.left) / r.width) - 0.5, py = clamp((e.clientY - r.top) / r.height) - 0.5; aimX = px * 1.9; aimY = -py * 1.7; edge = Math.abs(px) > 0.40 ? Math.sign(px) * (Math.abs(px) - 0.40) * 10 : 0; }, away = () => { edge = 0; };
  // On a touch screen a drag on the picture turns you. One finger looks while another holds an arrow.
  let finger = -1, lx = 0, ly = 0; const down = (e: PointerEvent) => { if (e.pointerType === 'mouse' || finger >= 0) return; finger = e.pointerId; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(finger); }, drag = (e: PointerEvent) => { if (e.pointerId !== finger) return; aimX -= (e.clientX - lx) / innerWidth * 2.2; aimY = clamp(aimY + (e.clientY - ly) / innerHeight * 2.2, -1, 1); lx = e.clientX; ly = e.clientY; }, lift = (e: PointerEvent) => { if (e.pointerId === finger) finger = -1; };
  const lost = (e: Event) => { e.preventDefault(); if (!gone) on.lost(); }; let gone = false; canvas.addEventListener('pointermove', aim); canvas.addEventListener('pointerleave', away); canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', drag); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('webglcontextlost', lost);
  const warm = () => { for (let i = 0; i < 100; i++) stir(0.045, 0); }; warm(); // so pieces are already in the air when you arrive
  const stop = loop(canvas, frame);
  /* Screenshots and tests only: stand anywhere, look anywhere, run the wall for `secs`, then hold still. */
  const win = window as unknown as { __wall?: unknown }; if (/^(localhost|127\.)/.test(location.hostname)) win.__wall = { pose(px: number, pz: number, y: number, p: number, secs = 6) { pinned = true; if (scale !== 1) { scale = 1; size(); } x = px; z = pz; yaw = y; pitch = p; for (let i = 0; i < secs * 30; i++) { T += 1 / 30; stir(1 / 30, nearness()); } frozen = true; }, free() { frozen = false; pinned = false; }, put(pz: number) { z = pz; base = -aimX; }, state: () => ({ x, z, yaw, pitch, T, crossed, bits: bits.length, scale, sw, sh, deep }), low(v: number) { scale = v; pinned = true; size(); } };
  return {
    walk(d, v) { if (v) held.add(d); else held.delete(d); }, rest(v) { resting = v; },
    reset() { x = START.x; z = START.z; vx = vz = 0; base = yaw = START.yaw; pitch = START.pitch; aimX = aimY = edge = 0; first = true; crossed = false; since = 0; bits = []; press.forEach(p => { p.t = p.len = p.a = 0; }); massAt = 11; late = 0; held.clear(); resting = false; warm(); },
    destroy() { gone = true; unfit(); stop(); canvas.removeEventListener('pointermove', aim); canvas.removeEventListener('pointerleave', away); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', drag); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('webglcontextlost', lost); delete win.__wall; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
