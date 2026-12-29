import { clamp, damp, fit, loop, pointer, reducedMotion } from '../lib/env';
import { createGaze, type Face } from './gaze';
import { look, mul, ortho, persp, program, type M4 } from './gl';
import { loadModel } from './stage';

/* The watcher: a hooded head whose eyes are the only living thing on a black page.
   All light is worked out in the head's own space (millimetres, eyeball centres at x = +-32). */

/* ---- moving skin: every lid point knows its open and its shut place and swings between them around the eyeball ---- */
const MOVE = `uniform vec4 uLid;uniform vec3 uGz[2];uniform float uBrow;
vec2 turn(vec2 yz,float a){float s=sin(a),c=cos(a);return vec2(yz.x*c+yz.y*s,yz.y*c-yz.x*s);}
float lidT(vec3 p,float up){return p.x>0.?mix(uLid.y,uLid.x,up):mix(uLid.w,uLid.z,up);}
vec3 frown(vec3 p){float w=exp(-pow((p.y-20.)/9.,2.))*smoothstep(4.,13.,p.y);p.y+=uBrow*w*1.5;p.x-=min(uBrow,0.)*sign(p.x)*-1.*w*smoothstep(34.,8.,abs(p.x))*.9;return p;}
vec3 bulge(vec3 u,vec3 g,float k){float l=length(u);vec3 d=u/l;float a=acos(clamp(dot(d,g),-1.,1.))/.46;return u+d*1.24*exp(-a*a)*k;}
void swing(inout vec3 p,vec3 d,inout vec3 n,vec3 dn,float t,float prox){vec3 c=vec3(p.x>0.?32.:-32.,0.,0.),g=p.x>0.?uGz[0]:uGz[1],u=p-c,v=u+d;float r0=length(u.yz),r1=length(v.yz),w0=atan(u.y,u.z),dw=atan(v.y,v.z)-w0;dw-=6.2831853*floor(dw/6.2831853+.5);
float w=w0+t*dw,r=mix(r0,r1,t),k=smoothstep(4.,8.,min(r0,r1));vec3 q=mix(mix(u,v,t),vec3(mix(u.x,v.x,t),r*sin(w),r*cos(w)),k);vec3 a=n,b=n+dn;a.yz=turn(a.yz,t*dw*k);b.yz=turn(b.yz,(t-1.)*dw*k);n=normalize(mix(a,b,clamp(t,0.,1.)));p=c+bulge(q,g,prox);}`;
const VS = `in vec3 aP;in vec3 aN;in vec4 aC;in vec2 aU;layout(location=4) in vec3 aD;layout(location=5) in vec3 aE;layout(location=6) in vec2 aL;uniform mat4 uVP,uL;uniform int uMorph,uIsEye;uniform mat3 uE;uniform vec3 uEc;uniform float uOff;out vec3 vP,vN,vO;out vec4 vS,vC;out vec2 vU,vL;${MOVE}
void main(){vec3 p=aP,n=aN;vC=aC;vL=aL;if(uMorph==1){float t=lidT(p,aL.x);swing(p,aD,n,aE,t,aL.y);p=frown(p);vC.r=mix(aC.r,aC.a,clamp(t,0.,1.));}if(uIsEye==1){p=uE*p;p.x+=sign(p.x)*1.75*smoothstep(7.8,12.2,abs(p.x));p+=uEc;n=uE*n;}vO=aP;vP=p;vN=n;vU=aU;vS=uL*vec4(p+normalize(n)*uOff,1.);gl_Position=uVP*vec4(p,1.);}`;
/* Hair is a ribbon turned to face the camera. Thin hairs keep one pixel of width and fade instead of breaking up. */
const HV = `in vec3 aP;in vec3 aN;in vec4 aC;in vec2 aU;layout(location=4) in vec3 aD;layout(location=6) in vec2 aL;uniform mat4 uVP,uL;uniform vec3 uCam;uniform float uPx;out vec3 vP,vT;out vec4 vS,vC;out float vA,vX;${MOVE}
void main(){vec3 T=normalize(aN),B=cross(T,vec3(0,0,1));B/=max(length(B),1e-5);vec3 m=aP-B*aU.x*aU.y,c=vec3(aP.x>0.?32.:-32.,0.,0.),u=aP-c,v=u+aD;float dw=atan(v.y,v.z)-atan(u.y,u.z);dw-=6.2831853*floor(dw/6.2831853+.5);dw*=lidT(aP,aL.x);vec3 q=m-c;q.yz=turn(q.yz,dw);T.yz=turn(T.yz,dw);vec3 g=aP.x>0.?uGz[0]:uGz[1];q=c+bulge(q,g,aL.y);q=frown(q);
vec3 V=normalize(uCam-q);float px=uPx*length(uCam-q),w=max(aU.y,px*.62);vA=min(1.,aU.y/w);vec3 S=normalize(cross(T,V));q+=S*aU.x*w;vP=q;vT=T;vC=aC;vX=aU.x;vS=uL*vec4(q,1.);gl_Position=uVP*vec4(q,1.);}`;
const DV = VS.replace(/out vec3 vP,vN,vO;out vec4 vS,vC;out vec2 vU,vL;/, 'vec3 vP,vN,vO;vec4 vS,vC;vec2 vU,vL;');

const LIGHT = `uniform vec3 uCam,uKey,uKeyC;uniform vec3 uLine[8];uniform float uShT,uClay,uFade,uSeed;uniform highp sampler2DShadow uSh;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float shade(vec4 S,float rad){vec3 s=S.xyz*.5+.5;if(s.z>1.||abs(S.x)>1.||abs(S.y)>1.)return 1.;float a=0.,r=hash(gl_FragCoord.xy)*6.283;for(int i=0;i<14;i++){float t=float(i)*2.39996+r,q=sqrt((float(i)+.5)/14.);a+=texture(uSh,vec3(s.xy+vec2(cos(t),sin(t))*q*rad*uShT,s.z-.0011-.00022*rad*q));}return a/14.;}
float bx(vec3 r,vec3 d,vec2 z,float s){vec3 x=normalize(cross(vec3(0,1,0),d)),y=cross(d,x);float k=dot(r,d);vec2 q=vec2(dot(r,x),dot(r,y))/max(k,.001);return k>0.?smoothstep(z.x+s,z.x-s,abs(q.x))*smoothstep(z.y+s,z.y-s,abs(q.y)):0.;}
/* What a shiny thing sees: one tall soft window at the key, a faint bounce, and black. */
vec3 room(vec3 r,float ro){float s=.03+ro*.9,m=1./(1.+ro*5.);vec3 K=normalize(uKey);vec3 c=uKeyC*32.*bx(r,K,vec2(.18,.46),s)*m*(.75+.25*r.y);if(ro>.05)c*=.15;c+=uKeyC*.06*bx(r,normalize(vec3(-.25,.75,.6)),vec2(.7,.25),.35+s)*m;c+=vec3(.010,.011,.012)*(.35+.65*smoothstep(-.4,.9,r.y));return c;}
vec3 spill(vec3 p,vec3 n,float wrap){vec3 c=vec3(0);for(int i=0;i<8;i++){vec3 d=uLine[i]-p;float q=dot(d,d);c+=max((dot(n,d)/sqrt(q)+wrap)/(1.+wrap),0.)/(q+9.);}return vec3(.50,1.,.012)*c*uFade;}
float ggx(float nh,float nl,float nv,float ro){float a=ro*ro,a2=a*a,d=nh*nh*(a2-1.)+1.,k=(ro+1.)*(ro+1.)/8.;return min(a2/(3.1416*d*d)/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.),60.);}
vec3 film(vec3 c){c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
vec4 done(vec3 c){float g=hash(gl_FragCoord.xy+uSeed)-.5;c=film(c);return vec4(c+g*(.006+.012*c.g*(1.-c.g))*step(.0005,c.g+c.r),1.);}
vec3 clay(vec3 N,vec3 V,float ao,float sh){float h=max(dot(N,normalize(uKey)),0.)*sh;return vec3(.62)*(ao*(.14+.12*max(N.y+.4,0.))+h*.85)+.04*pow(max(dot(reflect(-V,N),normalize(uKey)),0.),20.);}`;

const SKIN = `in vec3 vP,vN,vO;in vec4 vS,vC;in vec2 vU,vL;out vec4 o;uniform sampler2D uAlb,uDet;uniform vec4 uLid;${LIGHT}
void main(){vec3 N=normalize(vN),V=normalize(uCam-vP),K=normalize(uKey);if(dot(N,V)<0.)N=-N;float ao=vC.r,sh=shade(vS,5.);ao=mix(ao,max(ao,.5),vC.g);sh=mix(sh,.2+.8*sh,vC.g);
if(uClay>.5){o=done(clay(N,V,ao,sh));return;}
vec3 al=texture(uAlb,vU).rgb,dt=texture(uDet,vU).rgb;vec2 b=(dt.xy-.5)*2.;vec3 px=dFdx(vP),py=dFdy(vP);vec2 ux=dFdx(vU),uy=dFdy(vU);vec3 T=normalize(px*uy.y-py*ux.y+1e-7),B=normalize(py*ux.x-px*uy.x+1e-7);float dtm=sign(ux.x*uy.y-ux.y*uy.x);T*=dtm;B*=dtm;T=normalize(T-N*dot(N,T));B=normalize(B-N*dot(N,B));
float wet=vC.g,t=clamp(vO.x>0.?uLid.x:uLid.z,0.,1.)*vL.x*vL.y;float str=.72*(1.-wet*.8)*(1.-.45*t);vec3 D=normalize(N+(T*b.x+B*b.y)*str);
al=mix(al,vec3(.36,.165,.140),wet*.85);
/* light goes in, spreads and comes out red: each colour sees its own, softer version of the surface */
vec3 Nr=normalize(mix(D,N,.80)),Ng=normalize(mix(D,N,.38));vec3 dif=vec3((dot(Nr,K)+.22)/1.22,(dot(Ng,K)+.12)/1.12,(dot(D,K)+.07)/1.07);dif=max(dif,0.);dif=pow(dif,vec3(1.25));vec3 ss=vec3(pow(sh,.76),pow(sh,.94),sh);
vec3 aoc=pow(vec3(ao),vec3(.93,1.03,1.05));vec3 c=al*dif*ss*uKeyC*mix(vec3(1.),aoc,.55);
vec3 am=mix(vec3(.010,.011,.013),vec3(.036,.038,.040),.5+.5*N.y);am+=uKeyC*.018*max(dot(N,normalize(vec3(.55,.1,.8))),0.);c+=al*am*aoc*1.5;
float nv=max(dot(D,V),.03),nl=max(dot(D,K),0.);vec3 H=normalize(K+V);float nh=max(dot(D,H),0.),cav=smoothstep(.12,.62,dt.b),F=.028+.972*pow(1.-max(dot(H,V),0.),5.);
float s=ggx(nh,nl,nv,.50)*.72+ggx(nh,nl,nv,.30)*.34;s*=mix(cav,1.,wet)*(1.+.35*vL.y);c+=uKeyC*F*s*nl*sh*.62;
if(wet>.02){c+=room(reflect(-V,normalize(N+vec3(noise(vO.xy*3.)-.5,noise(vO.yx*3.+7.)-.5,0.)*.35)),.10)*(.03+.5*pow(1.-nv,5.))*wet*sh*1.6;}
c+=room(reflect(-V,N),.7)*(.02+.35*pow(1.-max(dot(N,V),0.),4.))*ao*mix(.25,1.,sh);
c+=al*spill(vP,normalize(mix(D,N,.5)),.35)*9.*ao;
c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.86);o=done(c*uFade);}`;

const EYE = `in vec3 vP,vN,vO;in vec4 vS,vC;in vec2 vU,vL;out vec4 o;uniform sampler2D uIris,uIrisH,uScl;uniform mat3 uE;uniform vec3 uEc;uniform vec4 uTab[48];uniform vec4 uLid;uniform float uPupil,uFix;${LIGHT}
const float R=12.2,CZ=5.61,CR=7.8;
/* the exact eyeball: a sphere with a smaller, steeper sphere (the cornea) growing out of it */
vec2 prof(float a){float s=sin(a),c=cos(a),b=CZ*c,q=sqrt(max(CR*CR-CZ*CZ+b*b,.01)),r=b+q,dr=-CZ*s*(1.+b/q),h=clamp(.5+.5*(r-R)/.35,0.,1.);return vec2(mix(R,r,h)+.35*h*(1.-h),dr*h);}
void main(){vec3 V=normalize(uCam-vP),K=normalize(uKey),d=vP-uEc,e=uFix>.5?d*uE:vO;float l=length(e),a=acos(clamp(e.z/l,-1.,1.)),rr=length(e.xy);vec2 az=e.xy/max(rr,1e-4),pr=prof(a);vec3 rad=e/l,tan_=vec3(az*cos(a),-sin(a)),n=normalize(rad*pr.x-tan_*pr.y);vec3 N=uE*n,p=rad*pr.x;float sh=shade(vS,5.);
/* where the lids are, in millimetres above and below this point */
float sd=uEc.x>0.?1.:-1.,lx=clamp((d.x*sd+15.)/28.*23.,0.,22.999),el=atan(d.y,d.z);int i0=int(lx)+(sd>0.?0:24);vec4 tb=mix(uTab[i0],uTab[i0+1],smoothstep(0.,1.,fract(lx)));vec2 ld=sd>0.?uLid.xy:uLid.zw;float du=(mix(tb.x,tb.y,ld.x)-el)*12.2,dl=(el-mix(tb.z,tb.w,ld.y))*12.2;du=max(du,0.);dl=max(dl,0.);
float ao=(1.-.70*exp(-du/1.6))*(1.-.50*exp(-dl/1.0))*(1.-.35*exp(-du/5.))*smoothstep(-16.5,-9.,d.x*sd)*mix(.4,1.,smoothstep(13.5,9.,d.x*sd));
if(uClay>.5){o=done(clay(N,V,ao,sh));return;}
/* ---- white ---- */
vec2 su=az*a/1.7453*vec2(sd,1.)*.5+.5;vec3 al=texture(uScl,su).rgb;vec3 wob=vec3(noise(su*90.)-.5,noise(su*90.+31.)-.5,0.)*.05*smoothstep(.5,.75,a);vec3 Ns=normalize(N+wob);
al=mix(al,vec3(.44,.24,.205),max(smoothstep(-9.,-13.4,d.x*sd)*.75,smoothstep(8.,13.4,d.x*sd)*.50));vec3 dif=max(vec3((dot(N,K)+.42)/1.42,(dot(N,K)+.30)/1.30,(dot(N,K)+.24)/1.24),0.);float sg=.16+.84*sh;vec3 ssh=vec3(pow(sg,.85),pow(sg,.95),sg);vec3 am=vec3(.034,.036,.039);vec3 aoc=pow(vec3(ao),vec3(.8,1.,1.05));vec3 c=al*(dif*ssh*uKeyC*.80+am*1.6)*aoc;
/* ---- iris, seen through the cornea: the view ray bends, then lands on a slightly domed disc three millimetres down ---- */
vec3 ve=V*uE,le=K*uE;vec3 rd=refract(-ve,n,1./1.336);float zi=10.05,t=(zi-p.z)/min(rd.z,-.05);vec2 h=p.xy+rd.xy*t;float hr=length(h);t=(zi+.35*(1.-smoothstep(0.,5.9,hr))-.10-p.z)/min(rd.z,-.05);h=p.xy+rd.xy*t;hr=length(h);
vec2 hd=h/max(hr,1e-4);float ir=hr/5.95,pp=uPupil/5.95,q=clamp((ir-pp)/(1.-pp),0.,1.),tr=mix(.17,.985,pow(q,.92));vec2 iu=hd*tr*vec2(sd,1.)*.5+.5;vec3 ia=texture(uIris,iu).rgb;ia=mix(vec3(dot(ia,vec3(.3,.59,.11))),ia,.72)*vec3(.92,.90,.88);float e1=.0035,h0=texture(uIrisH,iu).r,hx=texture(uIrisH,iu+vec2(e1,0.)).r,hy=texture(uIrisH,iu+vec2(0.,e1)).r;vec2 gr=vec2(hx-h0,hy-h0)*vec2(sd,1.);
vec3 li=normalize(vec3(le.xy*.72,max(le.z,.12)+.25)),ni=normalize(vec3(-gr*5.5+hd*.10,1.));float dn=max(dot(ni,li),0.);vec2 lh=normalize(le.xy+1e-4);float ca=.62+1.15*smoothstep(-.35,.95,dot(hd*min(ir,1.),-lh));float wall=1.-.55*smoothstep(.45,1.,dot(hd,lh)*ir);
float ph=smoothstep(.0,.35,h0);vec3 ic=ia*(dn*ca*wall*uKeyC*1.5*mix(.35,1.,sh)+am*2.4)*mix(.55,1.1,ph);ic*=mix(1.,.10,smoothstep(.74,1.02,ir));ic*=mix(.55,1.,smoothstep(0.,.10,q));
float w=max(fwidth(ir),.012);float pu=1.-smoothstep(pp-w*1.2,pp+w*1.2,ir+.010*(h0-.5));ic=mix(ic,vec3(.0012,.0012,.0014),pu);ic*=mix(ao,1.,.25);
float lim=smoothstep(5.35,6.35,rr+.10*(noise(az*4.+9.)-.5));vec3 edge=mix(ic,c*vec3(.50,.52,.56),.30);c=mix(mix(ic,edge,smoothstep(.0,.45,lim)),c,smoothstep(.18,1.,lim));c*=1.-.30*exp(-pow((rr-6.05)/.45,2.));
/* ---- the tear film over everything ---- */
float men=smoothstep(.34,.02,dl);vec3 Nw=normalize(mix(Ns,N,1.-lim)+vec3(0.,1.,.25)*men*.9);vec3 Rv=reflect(-V,Nw);float nv=max(dot(Nw,V),0.),F=.024+.976*pow(1.-nv,5.);
float lash=.55+.45*sin(d.x*5.2+2.*sin(d.x*1.7))*sin(d.x*3.1+1.);float blk=smoothstep(.10,.75,Rv.y*.9+1.0*exp(-du/2.4)-.25*lash);float vis=(1.-blk*.96)*mix(.12,1.,sh);
vec3 sp=room(Rv,.02)*F*vis*(.35+.65*ao)*mix(1.,.55,lim)*(1.-.55*men);sp+=uKeyC*ggx(max(dot(Nw,normalize(K+V)),0.),max(dot(Nw,K),0.),max(nv,.05),.16)*F*.05*sh*lim*ao;c=c*(1.-F)+sp;
vec3 sl=spill(vP,N,.2);c+=al*sl*6.*ao*lim+ia*sl*3.*(1.-lim);
c=mix(c,c*vec3(1.05,.80,.74)+vec3(.010,.003,.002)*dif,smoothstep(.55,.0,min(du,dl))*.55);o=done(c*uFade);}`;

const WORN = `in vec3 vP,vN,vO;in vec4 vS,vC;in vec2 vU,vL;out vec4 o;uniform vec3 uCol;uniform int uKind;uniform float uMet,uRou,uVar;${LIGHT}
vec2 flat_(vec3 p){vec3 d=normalize(p-vec3(0,5,-60));float a=acos(clamp(d.z,-1.,1.));return d.xy/max(length(d.xy),1e-4)*a*85.;}
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
/* cuts and engraved lines on the plates, in millimetres; negative is inside a cut */
float cuts(vec2 q){float g=9.;if(uKind==1){vec2 v=q-vec2(-54.,-76.);float c=.93,s=-.36;v=vec2(v.x*c+v.y*s,-v.x*s+v.y*c);float i=clamp(floor(v.y/3.3+.5),-2.,2.);v.y-=i*3.3;g=min(g,length(vec2(max(abs(v.x+i*1.1)-6.5,0.),v.y))-.62);}return g;}
float lines(vec2 q){float g=9.;if(uKind==2){g=min(g,seg(q,vec2(4.,-33.),vec2(26.,-37.)));g=min(g,seg(q,vec2(26.,-37.),vec2(35.,-47.)));g=min(g,abs(length(q-vec2(24.,-72.))-1.5));}if(uKind==1){g=min(g,seg(q,vec2(-94.,-30.),vec2(-60.,-41.)));g=min(g,seg(q,vec2(-60.,-41.),vec2(-34.,-38.)));g=min(g,seg(q,vec2(62.,-34.),vec2(99.,-26.)));g=min(g,seg(q,vec2(58.,-88.),vec2(84.,-73.)));}return g;}
void main(){vec3 N=normalize(vN),V=normalize(uCam-vP),K=normalize(uKey);if(dot(N,V)<0.)N=reflect(N,V);float ao=vC.r,sh=shade(vS,2.6);if(uClay>.5){o=done(clay(N,V,ao,sh));return;}
vec3 al=uCol;float ro=uRou,F0=.04,cl=0.;vec2 q=flat_(vO);
if(uKind==1||uKind==2||uKind==5){
 float n1=noise(q*.9)*.6+noise(q*3.1)*.4,n2=noise(q*9.);
 if(uKind!=5){float g=cuts(q),wd=max(fwidth(g),.05);vec3 gx=dFdx(vP),gy=dFdy(vP);vec2 gg=vec2(dFdx(g),dFdy(g));vec3 dir=(gx*gg.x/max(dot(gx,gx),1e-5)+gy*gg.y/max(dot(gy,gy),1e-5));float lip=smoothstep(.75,.0,abs(g-.25));N=normalize(N+dir*lip*-1.1*step(g,3.));float in_=1.-smoothstep(-wd,wd,g);al*=1.-.97*in_;ao*=1.-.97*in_;
 float ln=lines(q),lw=max(fwidth(ln),.02);float li=1.-smoothstep(.16,.16+lw*1.3,ln);al*=1.-.8*li;ao*=1.-.7*li;
 /* wear: edges rubbed thin, a few chips and hair scratches */
 float ed=vU.y,ch=smoothstep(.6,.15,ed);if(uKind==1)al=mix(al,vec3(.11,.108,.105),ch*.45);else al=mix(al,vec3(.13,.12,.105),ch*.7);
 float sc=smoothstep(.985,1.,noise(vec2(q.x*.35+q.y*1.9,q.y*.10-q.x*.05)*3.))*.5;ro=mix(ro+.10*(n1-.5),.55,sc*.5);if(uKind==2)al*=.90+.13*n1-.10*smoothstep(5.,0.,ed)*n2;else al*=.93+.14*n1;}
 cl=uKind==5?0.:.8;}
if(uKind==3||uKind==4){/* cloth: a tight twill, rolled edges, two rows of stitches */
 vec2 w=q*(uVar>.5?1.9:1.45);w.x+=w.y;float tw=sin(w.x*6.283*.62)*.5+.5,wf=sin((w.x*.5-w.y*2.)*6.283*.62);float fd=1.-smoothstep(.12,.40,length(fwidth(w)));float hgt=(tw*.7+wf*.3)*fd;vec3 tx=normalize(cross(vec3(0,1,0),N)),ty=cross(N,tx);N=normalize(N+tx*(cos(w.x*6.283*.62)*.22)*fd+ty*(cos((w.x*.5-w.y*2.)*3.9)*.14)*fd+(tx*(noise(q*.23)-.5)+ty*(noise(q*.23+40.)-.5))*.22);al*=.72+.55*hgt*fd+.25*(1.-fd)+.18*(noise(q*2.7)-.5);
 if(uKind==3){float ed=vU.y;for(int k=0;k<1;k++){float y=ed-2.6,x=fract(vU.x/3.1+float(k)*.5)*3.1-1.55;float st=length(vec2(max(abs(x)-.92,0.),y));float on=1.-smoothstep(.20,.20+max(fwidth(ed),.05),st);float dip=smoothstep(1.1,.2,abs(y));ao*=1.-.35*dip*(1.-on);al=mix(al,vec3(.062,.062,.060),on*.8);N=normalize(N+vec3(0.,.35,0.)*on*sign(y));}}
 if(uVar>.5){ro=.52;F0=.045;cl=.22;}}
float nv=max(dot(N,V),.03),nl=max(dot(N,K),0.);vec3 H=normalize(K+V);float nh=max(dot(N,H),0.),fr=pow(1.-max(dot(H,V),0.),5.);vec3 f0=mix(vec3(F0),al,uMet),F=f0+(1.-f0)*fr;
vec3 c=al*(1.-uMet)*nl*sh*uKeyC*mix(1.,ao,.4)+F*ggx(nh,nl,nv,ro)*nl*sh*uKeyC*.8;
c+=(al*(1.-uMet)*vec3(.030,.031,.034)*(.5+.5*N.y)+room(reflect(-V,N),ro)*(f0+(1.-f0)*pow(1.-nv,5.)*(1.-ro*.6))*mix(.12,1.,sh)*(uMet>.5?.8:.55))*ao;
if(cl>0.)c+=(room(reflect(-V,N),.13)*(.035+.6*pow(1.-nv,5.))*mix(.08,1.,sh))*ao*cl;
if(uKind==3||uKind==4){float f=pow(1.-nv,3.);c+=vec3(.05,.051,.05)*f*uKeyC*max(dot(N,K)+.25,0.)*sh*ao*.35;}
c+=(al+.03)*spill(vP,N,.1)*(uMet>.5?18.:11.)*mix(ao,1.,.3);
if(uKind<3)c*=smoothstep(.0,.16,nv);
if(uKind==6)c=vec3(.42,1.,.010)*2.1*(.6+.4*max(dot(N,V),0.));
c*=smoothstep(-205.,-96.,vP.y);o=done(c*uFade);}`;
const WET_ = SKIN.replace(/vec3 al=texture[\s\S]*?al=mix\(al,vec3\([^;]*wet\*\.85\);/, 'float wet=1.;vec3 dt=vec3(.5,.5,.6);vec3 D=normalize(N+vec3(noise(vO.xy*4.)-.5,noise(vO.yx*4.+3.)-.5,0.)*.5),al=mix(vec3(.42,.15,.125),vec3(.56,.30,.25),noise(vO.xy*2.3));float lx=abs(vO.x)-32.;al=mix(vec3(.40,.19,.165),al*.8,.35);al=mix(al,vec3(.36,.27,.24)*mix(1.,.36,step(0.,lx)),vU.x);ao=max(ao,.65);sh=.32+.68*sh;');
const WET = WET_.replace('*wet*sh*1.6', '*wet*sh*.35');
const HAIR = `in vec3 vP,vT;in vec4 vS,vC;in float vA,vX;out vec4 o;uniform vec3 uCol;${LIGHT}
void main(){vec3 T=normalize(vT),V=normalize(uCam-vP),K=normalize(uKey);float sh=shade(vS,2.);float tl=dot(T,K),tv=dot(T,V),sl=sqrt(max(1.-tl*tl,0.)),sv=sqrt(max(1.-tv*tv,0.));float d=sl,s=pow(max(sl*sv-tl*tv,0.),38.),s2=pow(max(sl*sv-(tl+.12)*(tv+.12),0.),9.);
vec3 al=uCol*(.7+.8*vC.g);vec3 c=al*d*uKeyC*.55*mix(.25,1.,sh)+uKeyC*(s*.050+s2*.055*al/max(uCol.r*8.,.02)*.12)*mix(.1,1.,sh)+al*.05;if(uClay>.5)c=vec3(.10)+.2*d*sh;c+=al*spill(vP,normalize(V-T*tv),.4)*5.;
float a=vA*(1.-smoothstep(.55,1.,abs(vX))*.6)*mix(1.,.35,smoothstep(.75,1.,vC.r));vec3 f=done(c*mix(vC.a,1.,.4)*uFade).rgb;o=vec4(f*a,a);}`;

export interface WatcherScene { destroy(): void }
interface Part { node: string; mat: string; vao: WebGLVertexArrayObject; n: number; type: number; col: number[]; met: number; rou: number; morph: boolean; vary: number }
interface Pose { gaze?: [number, number]; far?: number; upper?: number; lower?: number; blink?: number; pupil?: number; head?: [number, number, number]; brow?: number; zoom?: { x: number; y: number; mm: number; yaw?: number; pitch?: number }; clay?: boolean }
const KINDS: Record<string, number> = { ceramic: 1, bone: 2, cloth: 3, liner: 4, metal: 5, light: 6 };

/** Loads the head and brings it to life in `canvas`. Rejects when WebGL2 or the file is missing, so the page can carry on without it.
    `gone` runs if the browser takes the graphics memory back later. `leave` stops the download when the visitor has moved on. */
export async function mountWatcher(canvas: HTMLCanvasElement, url: string, shown: () => void, gone: () => void, leave: AbortSignal): Promise<WatcherScene> {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('This browser has no WebGL2');
  const free = () => gl.getExtension('WEBGL_lose_context')?.loseContext(), model = await loadModel(url, 6e6, () => {}, leave).catch(e => { free(); throw e; }); const J = model.J as unknown as { nodes: { name: string; mesh: number }[]; meshes: { primitives: { attributes: Record<string, number>; targets?: Record<string, number>[]; indices: number; material: number }[] }[]; materials: { name: string; pbrMetallicRoughness: { baseColorFactor: number[]; metallicFactor: number; roughnessFactor: number } }[]; accessors: { bufferView: number; componentType: number; count: number; type: string; normalized?: boolean }[]; bufferViews: { byteOffset: number; byteLength: number; byteStride?: number }[]; images: { name: string; mimeType: string; bufferView: number }[]; extras: { lid_l: number[]; lid_r: number[]; lightpath: number[] } }, bin = model.bin;
  const pics = await Promise.all(J.images.map(async i => { const v = J.bufferViews[i.bufferView]; return createImageBitmap(new Blob([bin.slice(v.byteOffset, v.byteOffset + v.byteLength)], { type: i.mimeType }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }));
  const rm = reducedMotion(); let dead = false; const trash: (() => void)[] = [];
  const mk = (v: string, f: string) => { const p = program(gl, v, f); trash.push(() => gl.deleteProgram(p.p)); return p; };
  const skin = mk(VS, SKIN), eye = mk(VS, EYE), worn = mk(VS, WORN), wet = mk(VS, WET), hair = mk(HV, HAIR), depth = mk(DV, 'void main(){}'); type Prog = typeof skin;

  /* ---- buffers ---- */
  const buf = (target: number, i: number) => { const v = J.bufferViews[i], b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, bin.subarray(v.byteOffset, v.byteOffset + v.byteLength), gl.STATIC_DRAW); trash.push(() => gl.deleteBuffer(b)); };
  const size: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, parts: Part[] = [];
  J.nodes.forEach(nd => J.meshes[nd.mesh].primitives.forEach((pr, k) => {
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); trash.push(() => gl.deleteVertexArray(vao));
    const put = (slot: number, ai: number | undefined) => { if (ai === undefined) return; const a = J.accessors[ai], v = J.bufferViews[a.bufferView]; buf(gl.ARRAY_BUFFER, a.bufferView); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, size[a.type], a.componentType, !!a.normalized, v.byteStride ?? 0, 0); };
    const at = pr.attributes, tg = pr.targets?.[0]; [at.POSITION, at.NORMAL, at.COLOR_0, at.TEXCOORD_0, tg?.POSITION, tg?.NORMAL, at.TEXCOORD_1].forEach((a, i) => put(i, a));
    const ia = J.accessors[pr.indices]; buf(gl.ELEMENT_ARRAY_BUFFER, ia.bufferView); const m = J.materials[pr.material], q = m.pbrMetallicRoughness; parts.push({ node: nd.name, mat: m.name, vao, n: ia.count, type: ia.componentType, col: q.baseColorFactor.slice(0, 3), met: q.metallicFactor, rou: q.roughnessFactor, morph: !!tg, vary: nd.name === 'whites' ? 1 - k * 2 : nd.name === 'hood' && (k === 0 || k === 3) ? 1 : 0 });
  })); gl.bindVertexArray(null);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), tex: Record<string, WebGLTexture> = {};
  pics.forEach((im, i) => { const name = J.images[i].name, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); const linear = name === 'skin_detail' || name === 'iris_height'; gl.texImage2D(gl.TEXTURE_2D, 0, linear ? gl.RGBA8 : gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); im.close(); tex[name] = t; trash.push(() => gl.deleteTexture(t)); });
  const SM = 2048, st = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, st); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); trash.push(() => { gl.deleteTexture(st); gl.deleteFramebuffer(fb); });
  const lp = J.extras.lightpath, line = new Float32Array(24); for (let i = 0; i < 8; i++) { const f = (i + 0.5) / 8 * (lp.length / 3 - 1), a = Math.floor(f), t = f - a; for (let k = 0; k < 3; k++) line[i * 3 + k] = lp[a * 3 + k] * (1 - t) + lp[(a + 1) * 3 + k] * t; }
  const table = new Float32Array([...J.extras.lid_l, ...J.extras.lid_r]);

  /* ---- framing: the head sits right of centre with black beside it; on a phone the eyes fill the upper half ---- */
  let W = 1, H = 1, mm = 0.2, sx = 0, sy = 0, turn0 = -0.2, eyeX = 0, eyeY = 0, cap = 1.75, stop = () => {}; const CAM = 1150;
  const frame = (w: number, h: number) => { W = w; H = h; const wide = w > h * 1.05; mm = wide ? Math.max(178 / h, 158 / (w * 0.60)) : Math.max(122 / w, 210 / h); eyeX = wide ? 0.655 : 0.462; eyeY = wide ? 0.44 : 0.335; sx = eyeX * 2 - 1; sy = 1 - eyeY * 2; turn0 = wide ? -0.20 : -0.13; };
  const size0 = () => { stop(); stop = fit(canvas, cap, frame); }; size0();

  /* ---- one frame ---- */
  const think = createGaze(rm); let face: Face = think(0.016, { at: null, still: 9 }), lit = 0, on = false, pose: Pose | null = null, only = false, slow = 0; const KEY: [number, number, number] = [-0.74, 0.385, 0.55];
  const rotY = (a: number): M4 => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]), rotX = (a: number): M4 => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]), rotZ = (a: number): M4 => new Float32Array([Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), move = (x: number, y: number, z: number): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const back = (M: M4, v: number[], w: number) => { const p = [v[0] - w * M[12], v[1] - w * M[13], v[2] - w * M[14]]; return [0, 1, 2].map(i => M[i * 4] * p[0] + M[i * 4 + 1] * p[1] + M[i * 4 + 2] * p[2]); };
  const rad = Math.PI / 180;
  const draw = () => {
    const f = face, p = pose, g = p?.gaze ?? [f.x, f.y], far = p?.far ?? f.far, hd = p?.head ?? [f.headX, f.headY, f.headZ], bl = p?.blink ?? 0, z = p?.zoom;
    const up = p?.upper ?? f.upper, lo = p?.lower ?? f.lower, u0 = up + (1 - up) * bl, l0 = lo + (1 - lo) * bl;
    // The head turns about the top of the neck, never about its nose.
    const M = mul(move(0, -70, -75), mul(mul(rotY(turn0 + hd[0] * rad), rotX(-hd[1] * rad + 0.02)), mul(rotZ(hd[2] * rad), move(0, 70, 75))));
    const asp = W / H, tall = (z ? z.mm / W : mm) * H, P = persp(2 * Math.atan(tall / 2 / CAM), asp, 500, 2200), cy = z?.yaw ?? 0, cp = z?.pitch ?? 0, mid: [number, number, number] = [M[12] + M[8] * 6, M[13] + M[9] * 6, M[14] + M[10] * 6]; let tx = mid; if (z) { const v = [z.x, z.y, 8]; tx = [0, 1, 2].map(i => M[i] * v[0] + M[4 + i] * v[1] + M[8 + i] * v[2] + M[12 + i]) as [number, number, number]; } else { P[8] = -sx; P[9] = -sy; }
    const cam: [number, number, number] = [tx[0] + CAM * Math.sin(cy) * Math.cos(cp), tx[1] + CAM * Math.sin(cp), tx[2] + CAM * Math.cos(cy) * Math.cos(cp)], VP = mul(mul(P, look(cam, tx)), M), camH = back(M, cam, 1), keyH = back(M, KEY, 0);
    // Both eyes aim at one real point in front of the page, so they converge.
    const vis = z ? [mid[0], mid[1], mid[2] + CAM] : cam, dist = CAM * (1 + far * 2.2), ax = g[0] * rad, ay = g[1] * rad, goal = back(M, [mid[0] + (vis[0] - mid[0]) + Math.tan(ax) * dist, mid[1] + (vis[1] - mid[1]) + Math.tan(ay) * dist, mid[2] + dist], 1);
    const gz = [32, -32].map(x => { const d = [goal[0] - x, goal[1], goal[2]], l = Math.hypot(...d), yaw = clamp(Math.atan2(d[0], d[2]), -0.62, 0.62), pit = clamp(Math.asin(d[1] / l), -0.5, 0.42); return [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)]; });
    const lids = [u0, l0, u0 + 0.012 * (1 - bl), l0], gza = new Float32Array(gz.flat()), brow = p?.brow ?? f.brow;
    const LM = mul(mul(ortho(142, 200, 640), look([KEY[0] * 420, KEY[1] * 420 - 18, KEY[2] * 420 - 30], [0, -18, -30])), M);
    const basis = (d: number[]) => { const h = Math.hypot(d[0], d[2]), x = [d[2] / h, 0, -d[0] / h], y = [d[1] * x[2], d[2] * x[0] - d[0] * x[2], -d[1] * x[0]]; return new Float32Array([...x, ...y, ...d]); };
    const moveU = (pg: Prog, m: Part) => { gl.uniform4fv(pg.u('uLid'), lids); gl.uniform3fv(pg.u('uGz[0]'), gza); gl.uniform1f(pg.u('uBrow'), brow); if (pg !== hair) { gl.uniform1i(pg.u('uMorph'), m.morph ? 1 : 0); gl.uniform1i(pg.u('uIsEye'), 0); gl.uniform1f(pg.u('uOff'), pg === worn ? 0.7 : 0.14); } };
    const go = (m: Part) => { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, m.type, 0); };
    /* shadow map */
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SM, SM); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(depth.p); gl.uniformMatrix4fv(depth.u('uVP'), false, LM); gl.uniformMatrix4fv(depth.u('uL'), false, LM);
    for (const m of parts) { if (m.mat === 'light' || m.mat === 'eye') continue; if (m.mat === 'lash' || m.mat === 'brow') gl.disable(gl.CULL_FACE); moveU(depth, m); go(m); }
    /* picture */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st);
    const use = (pg: Prog) => { gl.useProgram(pg.p); gl.uniformMatrix4fv(pg.u('uVP'), false, VP); gl.uniformMatrix4fv(pg.u('uL'), false, LM); gl.uniform3fv(pg.u('uCam'), camH); gl.uniform3fv(pg.u('uKey'), keyH); gl.uniform3f(pg.u('uKeyC'), 1.50, 1.50, 1.45); gl.uniform3fv(pg.u('uLine[0]'), line); gl.uniform1f(pg.u('uShT'), 1 / SM); gl.uniform1i(pg.u('uSh'), 0); gl.uniform1f(pg.u('uClay'), p?.clay ? 1 : 0); gl.uniform1f(pg.u('uFade'), lit); gl.uniform1f(pg.u('uSeed'), p ? 0 : Math.random() * 9); };
    const bind = (pg: Prog, list: [string, string][]) => list.forEach(([u, t], i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, tex[t]); gl.uniform1i(pg.u(u), i + 1); });
    use(skin); bind(skin, [['uAlb', 'skin'], ['uDet', 'skin_detail']]); for (const m of parts) if (m.mat === 'skin') { moveU(skin, m); go(m); }
    use(wet); for (const m of parts) if (m.mat === 'wet') { moveU(wet, m); go(m); }
    use(worn); for (const m of parts) { const k = KINDS[m.mat]; if (!k) continue; moveU(worn, m); gl.uniform3fv(worn.u('uCol'), m.col); gl.uniform1f(worn.u('uMet'), m.met); gl.uniform1f(worn.u('uRou'), m.rou); gl.uniform1i(worn.u('uKind'), k); gl.uniform1f(worn.u('uVar'), m.vary); go(m); }
    use(eye); bind(eye, [['uIris', 'iris'], ['uIrisH', 'iris_height'], ['uScl', 'sclera']]); gl.uniform4fv(eye.u('uTab[0]'), table); gl.uniform1f(eye.u('uPupil'), p?.pupil ?? f.pupil); for (const m of parts) if (m.mat === 'eye') [32, -32].forEach((x, i) => { if (m.vary * x < 0) return; moveU(eye, m); gl.uniform1i(eye.u('uIsEye'), m.vary ? 0 : 1); gl.uniform1f(eye.u('uFix'), m.vary ? 1 : 0); gl.uniformMatrix3fv(eye.u('uE'), false, basis(gz[i])); gl.uniform3f(eye.u('uEc'), x, 0, 0); go(m); });
    use(hair); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(hair.u('uPx'), tall / CAM / canvas.height); for (const m of parts) if (m.mat === 'lash' || m.mat === 'brow') { moveU(hair, m); gl.uniform3fv(hair.u('uCol'), m.col); go(m); } gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    if (!on) { on = true; shown(); }
  };
  const quit = loop(canvas, (_, dt) => {
    if (dead || only) return; const r = canvas.getBoundingClientRect(), seen = pointer.x >= 0 && pointer.moved > 0; let at: [number, number] | null = null;
    if (seen) { const px = (pointer.x - r.left - eyeX * W) * mm, py = (r.top + eyeY * H - pointer.y) * mm; at = [clamp(Math.atan(px / 520) / rad, -15, 15), clamp(Math.atan(py / 520) / rad, -10, 9)]; }
    face = think(dt, { at, still: seen ? (performance.now() - pointer.moved) / 1000 : 9, light: clamp(-face.x / 14) }); lit = rm ? 1 : damp(lit, 1, 1.6, dt); draw();
    // On a machine that cannot keep up, spend fewer pixels rather than drop frames.
    if (dt > 0.034) { const d = devicePixelRatio || 1, now = Math.min(cap, d), least = d < 1.5 ? 0.75 : 1; if (++slow > 50 && now > least) { slow = 0; cap = Math.max(least, now * 0.78); size0(); } } else slow = Math.max(0, slow - 1);
  });
  const lost = (e: Event) => { e.preventDefault(); dead = true; canvas.style.visibility = 'hidden'; gone(); }; canvas.addEventListener('webglcontextlost', lost);
  const dbg = window as unknown as { __watcher?: unknown }; if (/^(localhost|127\.)/.test(location.hostname)) dbg.__watcher = { pose: (p: Pose) => { pose = p; only = true; lit = 1; draw(); return gl.getError(); }, play: () => { pose = null; only = false; }, face: () => ({ ...face }), tris: parts.reduce((a, m) => a + m.n / 3 * (m.mat === 'eye' ? 2 : 1), 0) };
  return { destroy() { if (dbg.__watcher) delete dbg.__watcher; quit(); stop(); dead = true; canvas.removeEventListener('webglcontextlost', lost); trash.forEach(f => f()); free(); } };
}
