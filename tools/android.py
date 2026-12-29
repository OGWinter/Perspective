"""Bust for the home page: head bowed, neck fibres, thin wires. Writes android.glb"""
import os
from head import *
import sys,ras
MATS={'ceramic':((.86,.87,.85),.05,.32),'metal':((.10,.105,.12),.9,.38),'gold':((1.,.27,.03),.1,.4),'lens':((.012,.012,.02),.2,.05),'brain':((.20,.15,.30),.0,.42),'glass':((.75,.85,1.),0.,.03),'shell':((.030,.032,.042),.55,.30),'lash':((.012,.012,.015),0.,.45),'fibre':((.045,.047,.06),.25,.42),'suit':((.035,.036,.045),.1,.55),'wire_black':((.02,.02,.025),0.,.4),'wire_orange':((1.,.27,.03),0.,.4),'wire_lime':((.62,1.,.02),0.,.4),'wire_white':((.8,.8,.78),0.,.4)}
g=Glb(MATS,'perspective2077 android.py');r=np.random.default_rng(11);h=float(sys.argv[1]) if len(sys.argv)>1 else .0118
R=rot(2,.05)@rot(0,.17);piv=V(0,-.60,-.20);H=M4(R,piv-R@piv);W=lambda q:R@np.array(q,float)+H[:3,3]
bv,bn=put_head(g,'head',h,H)
ne=neurons(bv,bn,640)
# spine and throat
sp=catmull([W((0,-.30,-.42)),(0,-.95,-.47),(0,-1.35,-.52),(0,-1.75,-.62)],12);L=[]
for i,c in enumerate(sp[:-1]):
    T=(sp[i+1]-c);T/=np.linalg.norm(T);A=c-T*.036;B=c+T*.036;f=lambda p:np.minimum(cap(p,A,B,.115),np.minimum(cap(p,c+V(0,0,-.08),c+V(0,.02,-.24),.045,.028),cap(p,c+V(-.17,0,-.02),c+V(.17,0,-.02),.036)))
    v,t=mesh(f,c-.32,c+.32,.024);L.append((v,grad(f,v),t,np.zeros(len(v))))
v,n,t,_=merge(L);g.put('neck','metal',v,n,t,np.full(len(v),.62))
f=lambda p:cap(p,W((0,-.45,.02)),(0,-1.62,-.26),.165,.165)+.012*np.cos(p[...,1]*60);v,t=mesh(f,(-.5,-2,-.8),(.5,-.2,.4),.026);g.put('neck','suit',v,grad(f,v),t,np.full(len(v),.6))
L=[]
def strands(a,b,spread_a,spread_b,k,rad,bul):
    for i in range(k):
        u=(i+.5)/k-.5;j=r.normal(0,.008,3);p=np.array(a,float)+np.array(spread_a)*u+j;q=np.array(b,float)+np.array(spread_b)*u+j;m=(p+q)/2+np.array(bul)*(1-1.6*abs(u))+r.normal(0,.008,3)
        L.append(tube([p,m*.5+p*.5+np.array(bul)*.22,m,m*.5+q*.5+np.array(bul)*.22,q],np.interp(np.linspace(0,1,22),[0,.5,1],[rad*.75,rad*1.15,rad*.75]),6,22))
for s_ in(-1,1):
    strands(W((s_*.30,-.04,-.11)),(s_*.085,-1.60,.06),(0,.06,.22),(s_*.11,.02,-.02),15,.0150,(s_*.035,0,.05))
    strands(W((s_*.20,.10,-.42)),(s_*.36,-1.72,-.44),(s_*-.24,0,-.12),(s_*-.30,.03,-.14),15,.0150,(s_*-.05,0,0))
    strands(W((s_*.15,-.42,.18)),(s_*.10,-1.62,.06),(s_*.26,0,-.12),(s_*.20,0,-.10),9,.0115,(0,0,-.05))
v,n,t,_=merge(L);g.put('neck','fibre',v,n,t,np.clip(.45+.6*np.abs(v[:,0])+.2*(v[:,2]>-.1),.4,1))
# shoulders: overlapping plates over a ribbed suit, with a machined collar
def bust(p):
    s=sym(p);d=ell(p,(0,-2.40,-.34),(1.00,1.02,.58));d=su(d,ell(s,(.98,-2.10,-.36),(.40,.40,.40)),.16);d=su(d,cap(s,(.25,-1.66,-.38),(.95,-1.86,-.38),.17,.24),.22)
    d=su(d,ell(s,(.40,-2.22,.09),(.40,.32,.20)),.20);d=su(d,cap(s,(.10,-1.73,.13),(.80,-1.70,-.12),.036,.036),.075)
    return d
def region(p):
    """Which plate a point belongs to: a sternum piece, two chest plates, two shoulder caps. Returns distance to the nearest seam."""
    s=sym(p);x,y,z=s[...,0],p[...,1],p[...,2];cp=ln((s-V(.98,-2.10,-.36))*V(1.,1.,1.))-.455;st=x-(.105+.10*np.clip(-1.75-y,0,1));low=np.abs(y+2.62-.25*x)
    return np.minimum(np.minimum(np.abs(cp),np.where(z>0,np.abs(st),9.)),np.where(cp>0,low,9.)),cp,st
def plates(p):
    d=bust(p);e,cp,st=region(p);up=np.where(cp<0,.020,np.where((st<0)&(p[...,2]>0),-.012,0.))
    d=d-up*np.clip(e/.045,0,1);d=ss(d,ell(p,(0,-1.47,-.20),(.43,.42,.48)),.03);s=sym(p)
    return d
v,t=mesh(plates,(-1.50,-3.0,-1.02),(1.50,-1.28,.60),h*2.1);n=grad(plates,v,.003);v,n,t=clip(v,n,t,-(v[:,1]+2.98));A=ao(v,n,plates,((.03,1.),(.07,.8),(.15,.6)),.4);_,cp,st=region(v)
v1,n1,t1=clip(v,n,t,-cp);g.put('bust','ceramic',v1,n1,t1,ao(v1,n1,plates));v2,n2,t2=clip(v,n,t,cp);g.put('bust','shell',v2,n2,t2,ao(v2,n2,plates))
def collar(p):
    q=p-V(0,-1.60,-.21);r=np.sqrt((q[...,0]/1.0)**2+(q[...,2]/1.08)**2);a=np.arctan2(q[...,0],q[...,2]);y=q[...,1]+.10*np.cos(a)*(r/.4);d=np.maximum(np.abs(r-.405)-.034,np.abs(y)-.052);d=np.maximum(d,-np.maximum(np.abs(np.mod(a,np.pi/16)-np.pi/32)*r-.014,np.maximum(.012-np.abs(y-.0),-1)*0+np.maximum(.415-r,np.abs(y)-.030)));return d*.85
v,t=mesh(collar,(-.5,-1.85,-.72),(.5,-1.36,.30),.0125);n=grad(collar,v,.003);g.put('neck','shell',v,n,t,ao(v,n,lambda p:np.minimum(collar(p),plates(p))))
for y_,rr in((.058,.402),(-.058,.418)):
    a=np.linspace(0,2*np.pi,120);q=np.stack([rr*np.sin(a),-1.60+y_-.10*np.cos(a)*(rr/.4),-.21+1.08*rr*np.cos(a)],-1);v,n,t,_=tube(q,.0075,6,raw=True);g.put('neck','gold',v,n,t)
f=lambda p:np.maximum(bust(p)+.055+.010*np.cos(p[...,1]*70),-ell(p,(0,-1.38,-.20),(.36,.30,.40)));v,t=mesh(f,(-.6,-2.3,-.9),(.6,-1.40,.45),h*2.);n=grad(f,v);g.put('bust','suit',v,n,t,np.full(len(v),.5))
# the halo: a broken ring of machined blocks behind the head. Every wire is dressed to it, then fans out to the edges of the frame
HC=V(0,.02,-.66);HR=rot(0,-.10)@rot(2,.05);HP=lambda a,r,z=0:HC+HR@V(r*np.sin(a),r*np.cos(a),z)
for rr,rad,m in((1.215,.0105,'shell'),(1.395,.0085,'shell'),(1.305,.0045,'gold')):
    a=np.linspace(0,2*np.pi,220);v,n,t,_=tube(np.array([HP(x,rr) for x in a]),rad,8,raw=True);g.put('halo',m,v,n,t)
NB=36;gap={8,9,17,18,19,27,28};blk=[]
for i in range(NB):
    if i in gap: continue
    a=i/NB*2*np.pi;big=i%3==0;c=HP(a,1.305);Rb=HR@rot(2,-a);w,hh,dd=(.088,.104,.050) if big else (.070,.060,.034)
    f=lambda p:np.maximum(np.maximum(box(p,(0,0,0),(w,hh,dd),.012),-box(p,(0,hh*.35,dd),(w*.62,.012,.012),.003)),-cyl(p,(w*.55,-hh*.45,dd),.013,.012,2,.002))
    v,t=mesh(f,(-w-.02,-hh-.02,-dd-.02),(w+.02,hh+.02,dd+.02),.0165);n=grad(f,v,.002);g.put('halo','ceramic' if big else 'shell',v@Rb.T+c,n@Rb.T,t,ao(v,n,f,((.012,1.),(.03,.6)),.4))
    if big: f2=lambda p:cyl(p,(0,-hh-.012,0),.018,.03,1,.004);v,t=mesh(f2,(-.03,-hh-.05,-.03),(.03,-hh+.03,.03),.009);g.put('halo','gold',v@Rb.T+c,grad(f2,v)@Rb.T,t)
for a in(np.pi-.32,np.pi+.32): v,n,t,_=tube([HP(a,1.21),HP(a*.985+.047,.95)+V(0,-.02,-.02),V(.10*np.sign(np.sin(a)),-1.25,-.62)],.022,10,30);g.put('halo','metal',v,n,t)
# wires: hair-thin from the nape to the ring, thin again from the ring to the edges, and a few medium trunks down the spine
nape=W((0,-.03,-.875));f=lambda p:np.minimum(cyl((p-nape)@R,(0,0,0),.15,.05,2,.012),cyl((p-nape)@R,(0,0,-.05),.105,.05,2,.01));v,t=mesh(f,nape-.24,nape+.24,.014);g.put('neck','metal',v,grad(f,v),t)
col={k:[] for k in('wire_black','wire_orange','wire_lime','wire_white')};pickc=lambda:'wire_black' if r.random()<.60 else ['wire_orange','wire_lime','wire_white'][int(r.integers(0,3))]
sock=[i/NB*2*np.pi for i in range(NB) if i%3==0 and i not in gap]
for a in sock:
    for k in range(2):
        aa=a+r.normal(0,.035);o=r.uniform(.03,.10);b=r.uniform(0,6.28);st=nape+R@V(o*np.cos(b),o*np.sin(b),-.08);e=HP(aa,1.185,-.01);m=(st+e)/2+V(0,-.16-.10*r.random(),-.22-.12*r.random());c=pickc();col[c].append(tube([st,st+R@V(0,0,-.13),m,e+HR@(rot(2,-aa)@V(0,-.10,-.02)),e],r.uniform(.0050,.0082),6,54))
for i in range(NB):
    if i in gap: continue
    a=i/NB*2*np.pi;k=2 if i%3==0 else 1
    for j in range(k):
        aa=a+r.normal(0,.02);e=HP(aa,1.41 if i%3==0 else 1.37,-.01);u=HR@V(np.sin(aa),np.cos(aa),0);L=9.;sag=V(0,-.35-.5*r.random(),-.5);c=pickc();col[c].append(tube([e-u*.03,e+u*.25,e+u*1.5+sag*.35,e+u*4+sag*1.2+r.normal(0,.10,3),e+u*L+sag*1.2+r.normal(0,.5,3)],r.uniform(.0048,.0080),6,70))
for k,(x,cc) in enumerate(((-.07,'wire_black'),(.0,'wire_black'),(.07,'wire_orange'))):
    st=nape+R@V(x,-.06,-.07);col[cc].append(tube([st,st+R@V(0,-.02,-.16),(x*1.6,-.75,-1.10),(x*2.4,-1.45,-1.12),(x*4,-2.2,-1.25),(x*6,-3.4,-1.3)],.0185,8,70,24))
for c,L in col.items():
    if L: v,n,t,u=merge(L);g.put('wires',c,v,n,t,np.clip(.55+u*3,0,1),u)
g.save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/models/android.glb'),dict(neurons=ne));print(len(ne['p'])//3,'neurons',len(ne['e'])//2,'links')
ras.view(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/models/android.glb'),'../shots/andr.png',[(0,.05,220,0,-.55,0),(.6,.08,220,0,-.55,0),(2.6,.1,220,0,-.55,0)],skip=('glass',))
