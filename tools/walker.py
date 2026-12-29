"""The person you walk as: original techwear figure, metres, facing +z. Limbs are straight tubes the page bends."""
import os
from head import *
import ras,kit; kit.GRID=8192.
MT={'jacket':((.80,.79,.74),0.,.62),'panel':((.035,.036,.042),0.,.55),'cloth':((.045,.047,.055),0.,.78),'skin':((.62,.40,.30),0.,.50),'hair':((.020,.016,.018),0.,.36),'gear':((.06,.062,.07),.5,.38),'lash':((.02,.02,.02),0.,.5),'boot':((.03,.03,.034),0.,.42),'sole':((.55,.54,.50),0.,.7),'glow':((.70,1.,.05),0.,.4),'gold':((1.,.27,.03),.1,.4)}
g=Glb(MT,'perspective2077 walker.py')
def sm(f,lo,hi,h,node,mat,scene=None,cl=None):
    v,t=mesh(f,lo,hi,h);n=grad(f,v,h*.28)
    if cl is not None: v,n,t=clip(v,n,t,cl(v))
    g.put(node,mat,v,n,t,ao(v,n,scene,((.008,1.),(.025,.9),(.06,.7),(.12,.5)),.42) if scene else None)
# ---- torso: origin at the pelvis (0,0,0); shoulders at y .43
def body(p):
    s=sym(p);y=p[...,1];d=ell(p,(0,.30,.0),(.185,.235,.125));d=su(d,ell(p,(0,.10,.0),(.165,.15,.115)),.06);d=su(d,cap(s,(.0,.445,-.01),(.165,.420,-.01),.070,.062),.05)
    d=d+.0040*np.sin(y*62+s[...,0]*16+3*np.sin(p[...,0]*19+p[...,2]*11))*np.exp(-((y-.10)/.10)**2);return d
def jacket(p):
    d=body(p)-.012;y=p[...,1];hem=.030-y;d=np.maximum(d,hem);d=su(d,np.maximum(body(p)-.020,np.abs(y-.045)-.018),.008)
    for a in(.215,.335): d=d+.0045*np.exp(-((y-a-.02*np.abs(p[...,0])*3)/.0042)**2)     # quilting
    return ss(d,np.maximum(np.abs(p[...,0])-.0016,-p[...,2]+.02),.004)
def yoke(p): return np.maximum(body(p)-.0185,np.maximum(.385+.10*np.abs(p[...,0])-p[...,1],-9))
def collar(p):
    q=(p-V(0,.505,-.012))@rot(0,-.12).T;r=np.sqrt(q[...,0]**2+(q[...,2]*1.02)**2);d=np.maximum(np.abs(r-(.082+.12*q[...,1]))-.0085,np.abs(q[...,1])-.047);return ss(d,np.maximum(np.abs(q[...,0])-.012-.10*np.clip(q[...,1]+.04,0,1),-q[...,2]),.008)
def hood(p): q=p-V(0,.478,-.098);d=ell(q,(0,0,0),(.128,.062,.062));d=ss(d,ell(q,(0,.050,.012),(.092,.055,.044)),.02);return d+.0035*np.sin(q[...,0]*60+q[...,1]*50)
sc=lambda p:np.minimum(np.minimum(jacket(p),pack(p)),np.minimum(collar(p),hood(p)))
def pack(p): s=sym(p);d=box(p,(0,.255,-.158),(.108,.150,.042),.022);d=np.maximum(d,-box(s,(.066,.300,-.205),(.020,.070,.010),.004));d=np.maximum(d,-box(p,(0,.255,-.204),(.0135,.118,.008),.002));d=d+.004*np.exp(-((p[...,1]-.190)/.003)**2);return d
sm(jacket,(-.30,-.02,-.20),(.30,.56,.20),.0088,'torso','jacket',sc);sm(yoke,(-.30,.34,-.20),(.30,.56,.20),.0088,'torso','panel',sc);sm(collar,(-.13,.42,-.13),(.13,.59,.13),.0062,'torso','panel',sc);sm(hood,(-.16,.38,-.19),(.16,.57,-.01),.0072,'torso','jacket',sc);sm(pack,(-.14,.08,-.23),(.14,.43,-.09),.0062,'torso','gear',sc)
sm(lambda p:box(p,(0,.255,-.196),(.0095,.112,.007),.003),(-.03,.12,-.22),(.03,.39,-.17),.0045,'torso','glow')
for s_ in(-1,1):
    sm(lambda p:np.maximum(np.abs(body(p)-.021)-.0045,np.abs(p[...,0]*s_-.098)-.0165),(-.17,.15,-.16),(.17,.52,.17),.0072,'torso','panel')      # straps
    sm(lambda p:box(p,(s_*.066,.300,-.196),(.016,.060,.003),.002),(s_*.066-.03,.22,-.21),(s_*.066+.03,.38,-.18),.005,'torso','gold')
    v,n,t,_=tube([(s_*.060,.385,-.185),(s_*.10,.44,-.195),(s_*.135,.43,-.12),(s_*.150,.36,-.135)],.0052,7,26);g.put('torso','glow' if s_>0 else 'gold',v,n,t)
sm(lambda p:cap(p,(0,.44,-.01),(0,.60,.012),.050,.046),(-.08,.42,-.08),(.08,.64,.08),.008,'torso','skin')
# ---- hips
def hips(p):
    s=sym(p);d=ell(p,(0,-.015,0),(.158,.095,.118));d=su(d,cap(s,(.075,-.02,0),(.088,-.13,0),.104,.098),.05);return d
sm(hips,(-.24,-.20,-.17),(.24,.12,.17),.0095,'hips','cloth',hips);sm(lambda p:np.maximum(np.abs(hips(p)-.004)-.006,np.abs(p[...,1]-.035)-.019),(-.24,.0,-.17),(.24,.08,.17),.0075,'hips','gear')
sm(lambda p:box(p,(.150,-.055,-.03),(.030,.060,.045),.012),(.10,-.13,-.10),(.20,.02,.03),.0065,'hips','gear')
# ---- limbs: x,z = ring offset, uv.x = along
def limb(name,L,R,mats,k=22,m=46,seed=0):
    f=np.linspace(0,1,m);V_=[];N_=[];U=[]
    for i,u in enumerate(f):
        r0=np.interp(u,*zip(*R))
        for j in range(k):
            a=j/k*2*np.pi;w=1+.055*np.sin(u*52+2.2*np.sin(a+seed)+seed)*np.exp(-((u-.52)/.13)**2)+.030*np.sin(u*34+a*2+seed)*(u<.9)+.035*np.sin(u*70+a)*np.exp(-((u-.93)/.05)**2);V_.append((r0*w*np.cos(a),-u*L,r0*w*np.sin(a)));N_.append((np.cos(a),0,np.sin(a)));U.append(u)
    V_=np.array(V_,np.float32);N_=np.array(N_,np.float32);U=np.array(U)
    for mt,a0,a1 in mats:
        T=[(a,b,c) for i in range(m-1) if a0<=f[i]<a1 for j in range(k) for a,b,c in((i*k+j,i*k+(j+1)%k,i*k+j+k),(i*k+(j+1)%k,i*k+(j+1)%k+k,i*k+j+k))];g.put(name,mt,V_,N_,np.array(T),.72+.28*np.abs(N_[:,2]),U)
arm=[(0,.072),(.10,.070),(.30,.062),(.46,.057),(.54,.060),(.75,.052),(.90,.047),(.92,.040),(1.,.036)];leg=[(0,.086),(.12,.094),(.30,.088),(.46,.078),(.54,.080),(.72,.074),(.86,.068),(.93,.058),(1.,.050)]
for nm in 'LR':
    limb('sleeve_'+nm,.55,arm,(('panel',0,.13),('jacket',.13,.60),('panel',.60,.66),('jacket',.66,.905),('gear',.905,1.1)),seed=1 if nm=='L' else 3);limb('sleeve_leg'+nm,.84,leg,(('cloth',0,1.1),),k=24,m=54,seed=2 if nm=='L' else 5)
# ---- hands (right; mirrored for the left), fingers down -y, thumb forward +z
def hnd(p):
    d=ell(p,(0,-.045,0),(.020,.048,.038))
    for i,(z,L) in enumerate(((.028,.070),(.010,.080),(-.009,.074),(-.026,.058))): d=su(d,su(cap(p,(0,-.080,z),(-.006,-.080-L*.5,z*1.02),.0098,.009),cap(p,(-.006,-.080-L*.5,z*1.02),(-.022,-.080-L,z),.009,.0074),.004),.006)
    return su(d,cap(p,(-.004,-.030,.030),(-.016,-.085,.055),.0125,.0095),.012)
sm(hnd,(-.06,-.19,-.06),(.04,.02,.085),.0042,'hand','panel',hnd)
# ---- boot, origin at the ankle
def boot(p):
    d=cap(p,(0,.075,-.005),(0,-.02,-.004),.058,.050);d=su(d,cap(p,(0,-.045,-.015),(0,-.055,.115),.046,.040),.045);d=np.maximum(d,-.078-p[...,1]);return d+.003*np.exp(-((np.mod(p[...,1]*1.+p[...,2]*.6,.022)-.011)/.003)**2)*(p[...,1]>-.02)*(p[...,2]>.02)
sm(boot,(-.08,-.10,-.09),(.08,.15,.19),.0068,'boot','boot',boot)
sm(lambda p:np.maximum(np.maximum(np.minimum(np.hypot(p[...,0],p[...,2]+.012)-.055,np.minimum(np.hypot(p[...,0],p[...,2]-.115)-.050,np.maximum(np.abs(p[...,0])-.051,np.abs(p[...,2]-.05)-.065))),np.abs(p[...,1]+.083)-.016),-np.maximum(np.abs(np.mod(p[...,2],.030)-.015)-.004,p[...,1]+.090)),(-.08,-.11,-.09),(.08,-.05,.19),.0062,'boot','sole')
# ---- head in head units, scaled by the page
def face(p):
    s=sym(p);q=s-V(*EYE);d=su(soft(p),ln(q)-(ER+.017),.035);x=q[...,0];m=-.052+.030*(x/.11)**2          # eyes shut
    return ss(d,np.maximum(np.maximum(np.abs(q[...,1]-m)-.0035,np.abs(x)-.105),.05-q[...,2]),.010)
def hair(p):
    x,y,z=p[...,0],p[...,1],p[...,2];d=ell(p,(0,.36,-.17),(.735,.790,.920));d=su(d,ell(p,(0,-.12,-.36),(.63,.62,.60)),.22);a=np.arctan2(x,z+.18)
    d=np.maximum(d,-.56+.06*np.sin(a*5)-y);d=d+.022*np.sin(a*38+3*np.sin(y*3.5+a*3)+1.5*y)+.010*np.sin(a*91+y*6)
    back=z-(.12+.10*np.sin(y*2.2));fringe=(.235+.035*np.sin(x*11+1)-.05*np.abs(x))-y;return np.maximum(d,np.minimum(back,fringe))
S=lambda p:np.minimum(face(p),hair(p))
sm(face,(-.72,-.80,-.75),(.72,.62,.98),.024,'head','skin',S);sm(hair,(-.86,-.75,-1.2),(.86,1.25,.95),.021,'head','hair',S)
g.save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/models/walker.glb'),dict(neurons=dict(p=[0,0,0],e=[0,0])))
