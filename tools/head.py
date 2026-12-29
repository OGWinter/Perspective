"""The android's head, in head units (about 2 units tall, facing +z). Original design."""
from kit import *
def seg2(z,y,P):
    """Signed distance in the side view to the closed outline P (list of (z,y)). Negative inside."""
    d=np.full(z.shape,9.,np.float32);ins=np.zeros(z.shape,bool);n=len(P)
    for i in range(n):
        (az,ay),(bz,by)=P[i],P[(i+1)%n];ez,ey=bz-az,by-ay;wz,wy=z-az,y-ay;t=np.clip((wz*ez+wy*ey)/(ez*ez+ey*ey),0,1);d=np.minimum(d,np.hypot(wz-ez*t,wy-ey*t))
        c=((ay>y)!=(by>y));x=az+(y-ay)*ez/(ey if ey else 1e-9);ins^=c&(z<x)
    return np.where(ins,-d,d)
# the face is one porcelain plate laid over a dark skull: this is its edge, seen from the side
FACE=[(.13,.80),(.155,.30),(.215,.12),(.20,-.02),(.115,-.13),(.105,-.24),(.17,-.37),(.36,-.52),(.44,-.63),(.40,-.95),(1.5,-.95),(1.5,.80)]
plate2=lambda p:seg2(p[...,2],p[...,1],FACE)
# a slim service bay behind the cheek, where the works show
BAY=[(.075,.235),(.135,.10),(.12,-.03),(.045,-.12),(.03,-.24),(.075,-.345),(-.02,-.335),(-.115,-.22),(-.075,-.13),(-.045,.02),(-.03,.17)]
def soft(p):
    """The bare form, before any plates."""
    s=sym(p);x=s[...,0]
    d=ell(p,(0,.36,-.16),(.655,.74,.85))
    d=su(d,ell(p,(0,-.02,.165),(.490,.665,.570)),.24)
    d=su(d,ell(p,(0,-.600,.500),(.125,.100,.165)),.22)             # chin
    d=su(d,cap(s,(.395,-.245,.02),(.09,-.615,.47),.060,.062),.20)  # jaw
    d=su(d,ell(s,(.285,-.110,.520),(.150,.105,.125)),.20)          # cheek
    d=ss(d,ell(s,(.47,-.40,.66),(.12,.17,.12)),.30)
    d=ss(d,ell(s,(.215,.040,.848),(.150,.066,.125)),.105)          # socket
    d=su(d,cap(s,(.115,.175,.700),(.350,.172,.560),.020,.014),.105)# brow
    d=su(d,cap(p,(0,.175,.690),(0,-.140,.806),.021,.031),.090)     # bridge
    d=su(d,ell(p,(0,-.172,.812),(.038,.034,.042)),.042)            # tip
    d=su(d,ell(s,(.046,-.188,.764),(.026,.024,.044)),.030)         # wing
    d=ss(d,ell(s,(.0315,-.210,.780),(.0125,.0095,.024)),.012)       # nostril
    d=su(d,ell(p,(0,-.350,.622),(.170,.145,.108)),.13)
    d=ss(d,cap(p,(0,-.238,.762),(0,-.288,.748),.008),.032)         # philtrum
    q=s.copy();q[...,1]=q[...,1]+.80*x*x-.012*np.exp(-((x-.026)/.020)**2)
    d=su(d,ell(q,(0,-.326,.700),(.106,.029,.056)),.022)            # upper lip
    q=s.copy();q[...,1]=q[...,1]-1.0*x*x
    d=su(d,ell(q,(0,-.396,.697),(.086,.038,.062)),.022)            # lower lip
    my=MY(x);d=d+.0165*np.exp(-((p[...,1]-my)/.0125)**2)*np.clip((.122-x)/.07,0,1)*(p[...,2]>.45)
    d=ss(d,ell(s,(.120,-.361,.735),(.010,.008,.03)),.045)           # corners
    d=ss(d,ell(p,(0,-.466,.748),(.085,.020,.040)),.06)
    return d
MY=lambda x:-.3585-.30*x*x+.0055*np.exp(-(x/.028)**2)
def base(p):
    d=soft(p);f=plate2(p);lift=np.clip(.5-f/.016,0,1);return d-.013*lift*lift*(3-2*lift)+.010*np.exp(-(f/.0075)**2)
EYE=(.215,.036,.572);ER=.152
def lidlines(x):
    u=np.clip((x-.002)/.112,-1.25,1.25);return -.004+.030*(1-u*u)-.006*u,-.046+.024*u*u-.003*u
def lids(p):
    s=sym(p);q=s-V(*EYE);r=ln(q);x=q[...,0];up,lo=lidlines(x);u=np.clip(x/.112,-1.3,1.3)
    sh=np.abs(r-(ER+.013))-.0115
    a=si(sh,-(q[...,1]-up),.007);b=si(sh,(q[...,1]-lo),.007);d=np.minimum(a,b)
    d=d+.005*np.exp(-((q[...,1]-(.054+.026*(1-u*u)))/.013)**2)
    return np.maximum(d,-(q[...,2]+.02))
CUT=lambda p:(p[...,1]-(.400+.13*p[...,2]))   # >0 is glass
bowl=lambda p:base(p)+.060
EARC=(.505,-.02,-.215)
def earq(p):
    s=sym(p);R=rot(2,-.10)@rot(1,.10);return (s-V(*EARC))@R.T
def ear(p):
    """A layered sensor drum: housing, fins, inner cone, and a swept blade above it."""
    q=earq(p);r=np.hypot(q[...,1],q[...,2]);a=np.arctan2(q[...,1],q[...,2])
    d=cyl(q,(.075,0,0),.182,.095,0,.018);d=np.maximum(d,-cyl(q,(.185,0,0),.150,.055,0,.004))
    return d
def earcore(p):
    q=earq(p);r=np.hypot(q[...,1],q[...,2]);a=np.arctan2(q[...,1],q[...,2]);x=q[...,0]
    fins=np.maximum(np.maximum(np.abs(np.mod(a+r*2.2,np.pi/12)-np.pi/24)*r-.0052,r-.146),np.maximum(.066-r,np.abs(x-.142)-.020))
    d=np.minimum(fins,np.maximum(np.abs(r-.072)-.006,np.abs(x-.142)-.028));d=np.minimum(d,np.maximum(r-(.056-.55*np.clip(x-.13,0,1)),np.abs(x-.140)-.050));return np.minimum(d,np.maximum(r-.150,np.abs(x-.118)-.006))
def blade(p):
    q=earq(p);y,z=q[...,1],q[...,2];f=seg2(z,y,[(-.035,.13),(.055,.135),(.005,.33),(-.20,.62),(-.235,.63),(-.115,.36)]);return np.maximum(f,np.abs(q[...,0]-(.108+.02*y))-.013)-.004
def works(p):
    """What shows through the service bay: a piston, stacked boards, ribs and a loom."""
    s=sym(p);x,y,z=s[...,0],s[...,1],s[...,2];d=soft(p)+.075
    d=np.minimum(d,np.maximum(soft(p)+.045,np.abs(np.mod(y+z*.35,.034)-.017)-.0045))
    for (az,ay),(bz,by),r,o in (((.045,.17),(.02,-.30),.0135,.030),((.085,.10),(.055,-.27),.0075,.022),((.012,.10),(-.022,-.24),.0065,.022)):
        t=np.clip(((z-az)*(bz-az)+(y-ay)*(by-ay))/((bz-az)**2+(by-ay)**2),0,1);h=np.hypot(z-az-(bz-az)*t,y-ay-(by-ay)*t);d=np.minimum(d,np.hypot(h,soft(p)+o)-r*(1+.35*(np.mod(t*9,1)<.22)))
    return np.maximum(d,seg2(z,y,BAY)-.02)
def shell(p):
    d=base(p);s=sym(p);q=s-V(*EYE);up,lo=lidlines(q[...,0]);d=su(d,lids(p),.026)
    d=np.maximum(d,-np.maximum(ln(q)-(ER+.030),np.maximum(np.maximum(q[...,1]-up,lo-q[...,1]),.03-q[...,2])))
    bay=np.maximum(seg2(p[...,2],p[...,1],BAY),-(base(p)+.060));d=np.maximum(d,-bay)
    d=np.maximum(d,-(cyl(earq(p),(.12,0,0),.196,.20,0,.01)))
    d=np.maximum(d,CUT(p)+.012);d=np.maximum(d,-np.maximum(bowl(p),.10-p[...,1]))
    d=np.maximum(d,-cap(p,(0,-1.4,-.22),(0,-.26,-.20),.30,.24))
    return d
def rim(p): return np.maximum(np.maximum(np.abs(base(p)+.022)-.030,np.abs(CUT(p))-.020),-1)
def cradle(p): return np.maximum(np.abs(base(p)+.075)-.012,np.maximum(CUT(p)-.02,.06-p[...,1]))
dome=lambda p:base(p)+.012
def snoise(p):
    a=np.zeros(p.shape[:-1]);
    for k,(f,w,sd) in enumerate(((1,1,0),(2.07,.42,5))):
        q=p*f+sd;a+=w*(np.sin(q[...,0]*1.7+1.3*np.sin(q[...,1]*1.1+q[...,2]*.7))*np.cos(q[...,1]*1.9+1.1*np.sin(q[...,2]*1.3))+np.sin(q[...,2]*1.6+1.2*np.cos(q[...,0]*1.2-q[...,1]*.8)))*.5
    return a
def brain(p,fold=True):
    """Two folded hemispheres and a cerebellum. Folds follow the contour lines of a smooth noise field, like real gyri."""
    s=sym(p);q=s-V(0,.40,-.15)
    d=ell(s,(.245,.405,-.13),(.270,.375,.565));d=su(d,ell(s,(.27,.235,.05),(.235,.20,.34)),.08);d=su(d,ell(s,(.23,.33,-.42),(.23,.27,.27)),.10)
    if fold:
        w=q*V(2.5,2.9,2.3)+V(.4,1.1,2.0);w=w+.35*np.stack([np.sin(w[...,1]*2.1+w[...,2]),np.sin(w[...,2]*1.9+1),np.sin(w[...,0]*2.3+w[...,1]+2)],-1)
        g=np.abs(np.sin(snoise(w)*7.6+q[...,2]*2.2));d=d+0.034*np.exp(-(g/.36)**2)-.008*g
    d=np.maximum(d,.011-np.abs(p[...,0]))
    c=ell(s,(.13,.02,-.52),(.19,.15,.17));c=c+.009*np.cos(p[...,1]*95+s[...,0]*8)
    return su(d,c,.02)
def clip(v,n,t,val):
    """Keep the part of every triangle where val<=0, cut exactly."""
    v=list(v);n=list(n);val=list(val);memo={}
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in memo:
            f=val[a]/(val[a]-val[b]);v.append(v[a]+(v[b]-v[a])*f);q=n[a]+(n[b]-n[a])*f;n.append(q/max(np.linalg.norm(q),1e-9));val.append(0.);memo[k]=len(v)-1
        return memo[k]
    va=np.array(val);ins=(va[t]<=0).sum(1);T=[tuple(x) for x in t[ins==3]]
    for tri in t[(ins==1)|(ins==2)]:
        P=[]
        for k in range(3):
            a,b=tri[k],tri[(k+1)%3]
            if val[a]<=0:P.append(a)
            if (val[a]<=0)!=(val[b]<=0):P.append(mid(a,b))
        for k in range(1,len(P)-1):T.append((P[0],P[k],P[k+1]))
    return np.array(v,np.float32),np.array(n,np.float32),np.array(T)
def ring(off,m=150):
    """Closed curve where the skull crosses the cut, moved inward by off."""
    o=[]
    for a in np.linspace(0,2*np.pi,m,endpoint=False):
        lo,hi=.05,1.2
        for _ in range(26):
            r=(lo+hi)/2;x,z=r*np.sin(a),-.12+r*np.cos(a);y=.400+.13*z
            if base(V(x,y,z)[None])[0]+off<0:lo=r
            else:hi=r
        o.append((x,y,z))
    return np.array(o+o[:1])
def shell0(p):
    global CUT
    k=CUT;CUT=lambda q:np.full(q.shape[:-1],-9.);d=shell(p);CUT=k;return d
def put_head(g,node,h,M=None,hb=None):
    """Adds every head part under one node (or node-prefixed ones) and returns the brain mesh for wiring neurons."""
    sc=lambda p:np.minimum(np.minimum(shell(p),brain(p)),ear(p))
    for mt,sg,hh,z0,z1 in(('ceramic',1,h,.05,.98),('shell',-1,h*1.55,-1.1,.50)):
        v,t=mesh(shell0,(-.80,-.85,z0),(.80,.60,z1),hh);n=grad(shell0,v,.0028);v,n,t=clip(v,n,t,CUT(v));v1,n1,t1=clip(v,n,t,plate2(v)*sg);g.put(node,mt,v1,n1,t1,ao(v1,n1,sc),M=M)
    for f,mt,hh in((ear,'shell',.0095),(earcore,'metal',.0072)):
        for k in(-1,1):
            lo,hi=(.44,-.25,-.50),(.78,.66,.06);v,t=mesh(f,(lo[0] if k>0 else -hi[0],lo[1],lo[2]),(hi[0] if k>0 else -lo[0],hi[1],hi[2]),max(hh,h*.75));g.put(node,mt,v,grad(f,v,.0025),t,ao(v,grad(f,v),lambda p:np.minimum(ear(p),earcore(p)),((.02,1.),(.05,.9),(.1,.5))),M=M)
    for k in(-1,1):
        q=np.stack([np.zeros(60),.166*np.sin(np.linspace(0,6.2832,60)),.166*np.cos(np.linspace(0,6.2832,60))],-1);R=rot(2,-.10)@rot(1,.10);q=(q+V(.171,0,0))@R+V(*EARC);q[:,0]*=k;v,n,t,_=tube(q,.0058,6,raw=True);g.put(node,'gold',v,n,t,M=M)
        v,t=mesh(works,(-.62 if k<0 else .22,-.40,-.16),(-.22 if k<0 else .62,.27,.17),max(.0085,h*.7));g.put(node,'metal',v,grad(works,v,.0025),t,ao(v,grad(works,v),works,((.012,1.),(.03,.9),(.06,.6))),M=M)
        # lashes: a dark line along the edge of the upper lid, and a fine inlaid brow
        x=np.linspace(-.108,.116,40);up,lo=lidlines(x);r=ER+.024;z=np.sqrt(np.maximum(r*r-x*x-up*up,0));q=np.stack([k*(EYE[0]+x),EYE[1]+up+.001,EYE[2]+z],-1);v,n,t,_=tube(q,np.interp(x,[-.108,-.04,.08,.116],[.0012,.0044,.0052,.0014]),7,raw=True);g.put(node,'lash',v,n,t,M=M)
        x=np.linspace(.105,.345,40);y=.188+.030*np.sin((x-.105)/.24*2.2);pt=[]
        for xx,yy in zip(x,y):
            lo_,hi_=.3,1.
            for _ in range(20):
                m=(lo_+hi_)/2
                if base(V(xx,yy,m)[None])[0]<0:lo_=m
                else:hi_=m
            pt.append((k*xx,yy,lo_-.001))
        v,n,t,_=tube(np.array(pt),np.interp(x,[.105,.16,.345],[.0055,.0085,.0015]),7,raw=True);g.put(node,'lash',v,n,t,M=M)
    dm=lambda p:soft(p)-.004;v,t=mesh(dm,(-.80,.25,-1.1),(.80,1.16,.90),h*2.4);n=grad(dm,v);v,n,t=clip(v,n,t,-CUT(v));g.put(node+'_glass','glass',v,n,t,M=M)
    q=ring(.030);v,n,t,_=tube(q,.030,10,raw=True);g.put(node,'metal',v,n,t,np.full(len(v),.9),M=M);q=ring(-.002);v,n,t,_=tube(q,.0085,8,raw=True);g.put(node,'gold',v,n,t,M=M)
    v,t=mesh(brain,(-.62,-.2,-.80),(.62,.86,.50),hb or h*1.45);n=grad(brain,v,.004);bv,bn=v,n;g.put(node+'_brain','brain',v,n,t,ao(v,n,brain,((.02,1.),(.05,1.),(.1,.6)),.5),M=M)
    for k in(-1,1):
        f=lambda p:sph(p,(k*EYE[0],EYE[1],EYE[2]),ER-.001);v,t=mesh(f,(k*EYE[0]-.2,-.2,.35),(k*EYE[0]+.2,.25,.8),max(.022,h));g.put(node,'lens',v,grad(f,v),t,np.full(len(v),.7),M=M)
    return bv,bn
def neurons(v,n,count,seed=3):
    """Points spread evenly over the cortex, each wired to its nearest neighbours, plus a few long tracts."""
    r=np.random.default_rng(seed);c=r.choice(len(v),min(len(v),6000),replace=False);P=v[c]+n[c]*.016;P=P[P[:,1]>.12];pick=[0];d=ln(P-P[0])
    for _ in range(count-1): i=int(d.argmax());pick.append(i);d=np.minimum(d,ln(P-P[i]))
    P=P[pick];D=ln(P[:,None]-P[None]);E=set()
    for i in range(count):
        for j in np.argsort(D[i])[1:4]: E.add((min(i,int(j)),max(i,int(j))))
    for _ in range(count//9):
        i,j=r.integers(0,count,2)
        if .25<D[i,j]<.75: E.add((min(i,j),max(i,j)))
    return dict(p=np.round(P,3).ravel().tolist(),e=[int(x) for e in sorted(E) for x in e])
if __name__=='__main__':
    pass
