"""An original android pianist, bench and concert grand, in metres. Writes pianist.glb. He faces +x, treble is +z."""
from head import *
import ras
import os,kit; kit.GRID=8192.
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/models/pianist.glb')
MATS={'ceramic':((.86,.87,.85),.05,.32),'metal':((.10,.105,.12),.9,.38),'gold':((1.,.27,.03),.1,.4),'lens':((.012,.012,.02),.2,.05),'brain':((.20,.15,.30),0.,.42),'glass':((.75,.85,1.),0.,.03),'shell':((.030,.032,.042),.55,.30),'lash':((.012,.012,.015),0.,.45),
 'cloth':((.022,.022,.028),0.,.72),'lapel':((.03,.03,.038),0.,.35),'shirt':((.62,.62,.60),0.,.7),'lacquer':((.008,.008,.010),0.,.10),'brass':((.78,.50,.16),1.,.26),'wood':((.42,.20,.07),0.,.35),'felt':((.20,.01,.02),0.,.85),'ivory':((.80,.79,.74),0.,.22),'ebony':((.010,.010,.012),0.,.24),'string':((.55,.52,.46),1.,.3)}
g=Glb(MATS,'perspective2077 pianist.py')
# ---------- polygon helpers
def earclip(P):
    P=np.array(P,float);n=len(P);area=.5*sum(P[i-1][0]*P[i][1]-P[i][0]*P[i-1][1] for i in range(n));I=list(range(n)) if area>0 else list(range(n))[::-1];T=[]
    cr=lambda a,b,c:(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    while len(I)>3:
        for k in range(len(I)):
            a,b,c=I[k-1],I[k],I[(k+1)%len(I)]
            if cr(P[a],P[b],P[c])<=1e-12:continue
            if any(cr(P[a],P[b],P[m])>=0 and cr(P[b],P[c],P[m])>=0 and cr(P[c],P[a],P[m])>=0 for m in I if m not in(a,b,c)):continue
            T.append((a,b,c));I.pop(k);break
        else: I.pop(0)
    T.append(tuple(I));return np.array(T)
def slab(P,y0,y1,bev=.004):
    """Extrudes an (x,z) outline upward with a small bevel. Flat-shaded sides that follow the curve."""
    P=np.array(P,float);n=len(P);a=.5*np.sum(np.roll(P[:,0],1)*P[:,1]-P[:,0]*np.roll(P[:,1],1));P=P if a>0 else P[::-1];e=np.roll(P,-1,0)-P;N=np.stack([e[:,1],-e[:,0]],1);N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
    ns=[]
    for i in range(n):
        q=N[i-1]+N[i];m=np.linalg.norm(q);sharp=N[i-1]@N[i]<.8;ns.append((N[i-1] if sharp else q/m,N[i] if sharp else q/m,q/max(m,1e-6)*min(2,1/max(.35,m/2))))
    In=np.array([P[i]-ns[i][2]*bev for i in range(n)]);T=earclip(In);vs=[];nn=[];tt=[]
    def add(v,m,t): o=len(vs);vs.extend(v);nn.extend(m);tt.extend([[a+o for a in q] for q in t])
    add([(p[0],y1,p[1]) for p in In],[(0,1,0)]*n,[t[::-1] for t in T]);add([(p[0],y0,p[1]) for p in In],[(0,-1,0)]*n,T)
    for i in range(n):
        j=(i+1)%n;a,b=P[i],P[j];na,nb=ns[i][1],ns[j][0]
        add([(a[0],y0+bev,a[1]),(b[0],y0+bev,b[1]),(b[0],y1-bev,b[1]),(a[0],y1-bev,a[1])],[(na[0],0,na[1]),(nb[0],0,nb[1]),(nb[0],0,nb[1]),(na[0],0,na[1])],[(0,2,1),(0,3,2)])
        for y,yi,s in((y1-bev,y1,1),(y0+bev,y0,-1)):
            c,d=In[i],In[j];f=lambda m:(m[0]*.7,.7*s,m[1]*.7);add([(a[0],y,a[1]),(b[0],y,b[1]),(d[0],yi,d[1]),(c[0],yi,c[1])],[f(na),f(nb),f(nb),f(na)],[(0,2,1),(0,3,2)] if s>0 else [(0,1,2),(0,2,3)])
    return np.array(vs,np.float32),np.array(nn,np.float32),np.array(tt)
rect=lambda x0,x1,z0,z1:[(x0,z0),(x1,z0),(x1,z1),(x0,z1)]
def P(node,mat,S,a=None,M=None):
    v,n=S[0],S[1]
    if M is not None: v=(v@M[:3,:3].T+M[:3,3]).astype(np.float32);n=(n@M[:3,:3].T).astype(np.float32)
    g.put(node,mat,v,n,S[2],a if a is None or np.ndim(a) else np.full(len(v),a))
def lathe(prof,c,m=24):
    pr=catmull(prof,44);d=np.gradient(pr,axis=0);v=[];n=[];t=[]
    for i,(r,y) in enumerate(pr):
        for j in range(m): a=j/m*2*np.pi;v.append((c[0]+r*np.cos(a),y,c[1]+r*np.sin(a)));q=np.array([-d[i][1]*np.cos(a),d[i][0],-d[i][1]*np.sin(a)]);n.append(-q/max(np.linalg.norm(q),1e-9)*(-1 if pr[-1][1]<pr[0][1] else 1)*-1)
    for i in range(len(pr)-1):
        for j in range(m): a=i*m+j;b=i*m+(j+1)%m;t+=[(a,a+m,b),(b,a+m,b+m)]
    return np.array(v,np.float32),np.array(n,np.float32),np.array(t)
def sm(f,lo,hi,h,node,mat,scene=None,M=None,a=None):
    v,t=mesh(f,lo,hi,h);n=grad(f,v,h*.25);g.put(node,mat,v,n,t,ao(v,n,scene,((.006,1.),(.018,.9),(.04,.7),(.09,.5)),.40) if scene else (np.full(len(v),a) if a else None),M=M)
# ---------- piano
B=[(.16,-.74)]+[tuple(q) for q in catmull([(2.02,-.74),(2.17,-.68),(2.235,-.52),(2.215,-.34),(2.10,-.21),(1.90,-.11),(1.66,.02),(1.44,.20),(1.24,.43),(1.05,.62),(.84,.72),(.62,.74)],64)]+[(.16,.74)]
def inset(P,d):
    P=np.array(P);o=[]
    for i in range(len(P)): a=P[i]-P[i-1];b=P[(i+1)%len(P)]-P[i];na=np.array([a[1],-a[0]])/np.linalg.norm(a);nb=np.array([b[1],-b[0]])/np.linalg.norm(b);q=na+nb;m=np.linalg.norm(q);o.append(P[i]-q/m*d*min(2,2/m)*1.)
    return o
Bi=inset(B,.045)
def rimwall(y0,y1):
    n=len(B);v=[];nn=[];t=[]
    for (S,s) in((B,1),(Bi,-1)):
        S=np.array(S)
        for i in range(n):
            j=(i+1)%n;a,b=S[i],S[j];e=b-a;N=np.array([e[1],-e[0]])/np.linalg.norm(e);
            pa=S[i]-S[i-1];pb=S[(j+1)%n]-b;Na=np.array([pa[1],-pa[0]])/max(1e-9,np.linalg.norm(pa));Nb=np.array([pb[1],-pb[0]])/max(1e-9,np.linalg.norm(pb));qa=N if Na@N<.8 else (N+Na)/np.linalg.norm(N+Na);qb=N if Nb@N<.8 else (N+Nb)/np.linalg.norm(N+Nb)
            o=len(v);v+=[(a[0],y0,a[1]),(b[0],y0,b[1]),(b[0],y1,b[1]),(a[0],y1,a[1])];nn+=[(s*qa[0],0,s*qa[1]),(s*qb[0],0,s*qb[1]),(s*qb[0],0,s*qb[1]),(s*qa[0],0,s*qa[1])];t+=[(o,o+2,o+1),(o,o+3,o+2)]
    for i in range(n):
        j=(i+1)%n;o=len(v);v+=[(B[i][0],y1,B[i][1]),(B[j][0],y1,B[j][1]),(Bi[j][0],y1,Bi[j][1]),(Bi[i][0],y1,Bi[i][1])];nn+=[(0,1,0)]*4;t+=[(o,o+2,o+1),(o,o+3,o+2)]
    return np.array(v,np.float32),np.array(nn,np.float32),np.array(t)
P('piano','lacquer',rimwall(.655,.985));P('piano','lacquer',slab(B,.645,.665));P('piano','wood',slab(Bi,.850,.858,.001),.7)
P('piano','brass',slab(inset([q for q in B if q[0]>.42]+[(.42,.74)] if False else B,.075),.880,.888,.003),.75)
for i in range(6): z=-.60+i*.20;P('piano','brass',slab([(.44,z-.012),(.44,z+.012),(1.95-.17*i-.02*i*i,z*.86-.03+.012),(1.95-.17*i-.02*i*i,z*.86-.03-.012)],.888,.916,.004),.85)
L=[]
for i in range(74): z=-.66+i*.0178;x1=np.interp(z,[-.66,-.35,-.1,.1,.3,.5,.66],[2.05,1.98,1.75,1.45,1.20,1.0,.80]);L.append(tube([(.42,.905,z),(x1,.905,z*.93-.02)],.0012,4,2,raw=True))
v,n,t,_=merge(L);g.put('piano','string',v,n,t,np.full(len(v),.9))
P('piano','lacquer',slab(rect(-.028,.17,-.74,.74),.640,.700));P('piano','lacquer',slab(rect(-.030,-.004,-.74,.74),.690,.722,.005))
for s_ in(-1,1): P('piano','lacquer',slab(rect(-.010,.17,min(s_*.616,s_*.70),max(s_*.616,s_*.70)),.70,.752,.005));f=lambda p:np.maximum(box(p,(.07,.83,s_*.72),(.10,.155,.0205),.012),(p[...,1]-(.80+.185*np.clip((p[...,0]+.03)/.15,0,1)**.55)));sm(f,(-.05,.65,s_*.72-.05),(.20,1.0,s_*.72+.05),.0085,'piano','lacquer')
P('piano','felt',slab(rect(.146,.160,-.613,.613),.735,.742,.001));P('piano','lacquer',slab([(-.0,-.612),(-.0,.612),(.013,.612),(.013,-.612)],-.0,.125,.003),M=M4(rot(2,-.16),(.158,.738,0)))
P('piano','brass',slab(rect(.1535,.1555,-.60,.60),.744,.7455,.0003))
P('piano','lacquer',slab(rect(.16,.56,-.74,.74),.988,1.010,.005));P('piano','lacquer',slab(rect(.17,.545,-.73,.73),1.012,1.032,.005))
# music desk
P('piano','lacquer',slab([(0,-.34),(0,.34),(.012,.34),(.012,-.34)],0,.235,.004),M=M4(rot(2,-.28),(.27,1.034,0)));P('piano','lacquer',slab(rect(.225,.30,-.36,.36),1.032,1.044,.003))
P('sheet','shirt',slab([(0,-.215),(0,-.004),(.0015,-.004),(.0015,-.215)],0,.225,.0003),M=M4(rot(2,-.28),(.262,1.046,0)));P('sheet','shirt',slab([(0,.004),(0,.215),(.0015,.215),(.0015,.004)],0,.225,.0003),M=M4(rot(2,-.28),(.262,1.046,0)))
# lid, raised about the bass side
Lp=[(x,z+.74) for x,z in B if x>.56];Lp=[(.565,0)]+Lp+[(.565,1.48)];S=slab(Lp,0,.022,.006);Mh=M4(rot(0,-.70),(0,1.0,-.74));P('piano','lacquer',S,M=Mh)
v,n,t,_=tube([(.98,.98,.60),(.90,1.0+1.02*np.sin(.70),-.74+1.02*np.cos(.70)+.0)],.013,10,2,raw=True);g.put('piano','lacquer',v,n,t)
for x in(.62,1.2,1.8): P('piano','brass',slab(rect(x-.05,x+.05,-.752,-.738),.965,1.004,.002))
leg=[(.001,.64),(.085,.64),(.088,.60),(.060,.57),(.066,.50),(.050,.36),(.040,.20),(.034,.115),(.046,.095),(.030,.075),(.028,.06),(.001,.058)]
for x,z in((.24,-.60),(.24,.60),(1.86,-.42)): P('piano','lacquer',lathe(leg,(x,z)));P('piano','brass',lathe([(.001,.062),(.024,.060),(.030,.045),(.030,.02),(.022,0.002),(.001,0)],(x,z),16))
# lyre and pedals
for z in(-.045,.045): v,n,t,_=tube([(.30,.65,z*1.6),(.30,.40,z),(.30,.10,z)],.011,10,14);g.put('piano','lacquer',v,n,t)
P('piano','lacquer',slab(rect(.255,.345,-.115,.115),.065,.115,.008))
for i,z in enumerate((-.062,0,.062)): f=lambda p:su(cap(p,(.27,.082,z),(.18,.066,z),.008,.010),ell(p,(.155,.060,z),(.036,.007,.018)),.012);sm(f,(.10,.03,z-.04),(.30,.11,z+.04),.005,f'pedal_{i}','brass')
# keys: uv.x is the MIDI number; the page presses them
wi=[m for m in range(21,109) if m%12 in(0,2,4,5,7,9,11)];Zw={m:(i-25.5)*.0235 for i,m in enumerate(wi)};off={1:-.0028,3:.0028,6:-.0034,8:0,10:.0034}
def keys(mats,ms,shape):
    vs=[];ns=[];ts=[];us=[];o=0
    for m in ms: v,n,t=shape(m);vs.append(v);ns.append(n);ts.append(t+o);us.append(np.full(len(v),m));o+=len(v)
    g.put('keys',mats,np.concatenate(vs),np.concatenate(ns),np.concatenate(ts),np.full(o,1.),np.concatenate(us))
keys('ivory',wi,lambda m:slab(rect(.0,.150,Zw[m]-.0112,Zw[m]+.0112),.712,.735,.0016))
def black(m):
    z=(Zw[m-1]+Zw[m+1])/2+off[m%12];v,n,t=slab(rect(.052,.150,z-.0062,z+.0062),.725,.7475,.0022);v=v.copy();k=(v[:,0]<.06)&(v[:,1]>.735);v[k,0]+=.007;return v,n,t
keys('ebony',[m for m in range(21,109) if m not in Zw],black)
# ---------- bench
P('bench','felt',slab([tuple(q) for q in rect(-.68,-.36,-.29,.29)],.432,.486,.016));P('bench','lacquer',slab(rect(-.69,-.35,-.30,.30),.385,.434,.004))
for x in(-.655,-.385):
    for z in(-.265,.265): P('bench','lacquer',slab(rect(x-.018,x+.018,z-.018,z+.018),0,.39,.004))
# ---------- body, sculpted in place
def torso(p):
    s=p.copy();s[...,2]=np.abs(s[...,2]);d=ell(p,(-.505,.545,0),(.130,.10,.158));d=su(d,ell(p,(-.482,.70,0),(.098,.17,.128)),.05);d=su(d,ell(p,(-.436,.905,0),(.112,.17,.158)),.06)
    d=su(d,cap(s,(-.405,1.035,0),(-.402,1.012,.160),.060,.052),.05);d=su(d,cap(p,(-.40,1.04,0),(-.372,1.095,0),.058,.050),.03)
    y=p[...,1];d=d+.0025*np.sin(y*95+s[...,2]*30+6*p[...,0])*np.exp(-((y-.66)/.06)**2)               # folds where he bends
    d=ss(d,np.maximum(np.abs(p[...,2])-.0012,(p[...,0]+.44)),.004);return d
def collar(p):
    q=(p-V(-.366,1.115,0))@rot(2,-.30);r=np.sqrt(q[...,0]**2+q[...,2]**2);d=np.maximum(np.abs(r-(.060+.10*np.clip(q[...,1],-1,1)))-.0062,np.abs(q[...,1]-.012)-.040);return np.maximum(d,np.where(q[...,0]>0,.020+.35*np.clip(q[...,1]+.02,0,1)-np.abs(q[...,2]),-1))
sc=lambda p:np.minimum(torso(p),collar(p))
sm(torso,(-.68,.42,-.24),(-.26,1.18,.24),.0085,'torso','cloth',sc);sm(collar,(-.46,1.04,-.10),(-.27,1.20,.10),.0034,'torso','lapel',sc)
for s_ in(-1,1):
    f=lambda p:np.maximum(np.maximum(np.abs(torso(p)-.004)-.0045,np.abs((p[...,2]*s_)-(.052+.05*np.sin((p[...,1]-.80)*9)))-.024),np.maximum(np.maximum(.80-p[...,1],p[...,1]-1.08),-.40-p[...,0]+.0));sm(f,(-.42,.78,-.12),(-.24,1.10,.12),.0052,'torso','lapel')
    for y in(.70,.76,.82): f=lambda p:sph(p,(-.379+(.82-y)*-.09,y,s_*.045),.0075);sm(f,(-.42,y-.02,s_*.045-.02),(-.35,y+.02,s_*.045+.02),.0035,'torso','brass')
f=lambda p:cap(p,(-.375,1.06,0),(-.336,1.165,0),.040,.036)+.0022*np.cos(p[...,1]*420);sm(f,(-.44,1.0,-.07),(-.27,1.22,.07),.0065,'torso','metal',a=.7)
def legs(p):
    d=1e9*np.ones(p.shape[:-1]);
    for s_,kn,an in((-1,(-.045,.545,-.125),(-.060,.095,-.130)),(1,(-.030,.545,.115),(.085,.085,.075))):
        a=cap(p,(-.49,.545,s_*.080),kn,.080,.056);a=su(a,cap(p,kn,an,.055,.044),.03);a=a+.0022*np.sin(p[...,1]*70+p[...,0]*40)*np.exp(-((p[...,1]-.50)/.10)**2);d=np.minimum(d,a)
    return np.maximum(su(d,ell(p,(-.505,.540,0),(.125,.085,.155)),.03),.085-p[...,1])
sm(legs,(-.66,.06,-.24),(.16,.66,.24),.0092,'legs','cloth',legs)
for (hx,hz),(tx,tz) in(((-.075,-.130),(.115,-.140)),((.075,.072),(.250,.055))):
    y=.028 if tx<.2 else .040;f=lambda p:np.maximum(su(su(cap(p,(hx,.050,hz),(tx,y,tz),.034,.024),ell(p,((hx+tx)/2+.03,.035,(hz+tz)/2),(.085,.030,.038)),.02),cap(p,(hx,.05,hz),(hx+.01,.105,hz),.034,.036),.03),.004-p[...,1]);sm(f,(hx-.06,-.01,min(hz,tz)-.06),(tx+.05,.15,max(hz,tz)+.06),.0062,'legs','lacquer')
# coat tails: two cloth sheets over the back of the bench. uv.x says how freely each point swings
for s_ in(-1,1):
    c=catmull([(-.585,.66),(-.655,.575),(-.712,.500),(-.735,.38),(-.752,.24),(-.775,.10)],36);nu=16;vs=[];us=[]
    for off_ in(0,.006):
        for i,(x,y) in enumerate(c):
            f=i/35
            for j in range(nu): w=j/(nu-1);z=s_*(.004+w*(.140-.055*f**1.6)+.012*f*np.sin(w*7+1));rip=.022*f**.8*np.sin(w*12+f*3.2+s_)+.010*f*np.sin(w*23+s_*2);vs.append((x-off_*.9-rip+.05*w*w*(1-f*.3),y+.10*f**2*(w-.15)*(w>.15),z));us.append(f)
    vs=np.array(vs,np.float32);t=[]
    for k in(0,1):
        for i in range(35):
            for j in range(nu-1): a=k*36*nu+i*nu+j;q=[(a,a+nu,a+1),(a+1,a+nu,a+nu+1)];t+=q
    t=np.array(t);nn=np.zeros_like(vs);fn=np.cross(vs[t[:,1]]-vs[t[:,0]],vs[t[:,2]]-vs[t[:,0]]);[np.add.at(nn,t[:,k],fn) for k in range(3)];nn/=np.maximum(ln(nn),1e-12)[:,None];nn*=np.where(nn[:,:1]>0,-1,1)
    g.put('tails','cloth',vs,nn,t,np.full(len(vs),.8),np.array(us))
# ---------- head at 1/8.4 scale. The page nods this node.
S=.119;Mh=M4(rot(1,np.pi/2)@rot(0,.42),(-.318,1.262,0),S)
gr=kit.GRID;kit.GRID=1024.;bv,bn=put_head(g,'head',.0155,Mh,.024);kit.GRID=gr;ne=neurons(bv,bn,420)
# ---------- sleeves: straight tubes the page bends from shoulder to elbow to wrist. uv = (along, 0)
def sleeve():
    m=40;k=22;v=[];n=[];u=[];t=[];R=[(0,.058),(.12,.056),(.30,.049),(.46,.046),(.52,.048),(.62,.046),(.80,.039),(.93,.036),(.94,.040),(.995,.0405),(1.,.036)]
    for i in range(m):
        f=i/(m-1);r0=np.interp(f,*zip(*R))
        for j in range(k): a=j/k*2*np.pi;fo=1+.05*np.sin(f*46+2*np.sin(a*1.+.5))*np.exp(-((f-.5)/.11)**2)+.022*np.sin(f*30+a*2)*(f<.92);v.append((r0*fo*np.cos(a),-f*.56,r0*fo*np.sin(a)));n.append((np.cos(a),0,np.sin(a)));u.append(f)
    for i in range(m-1):
        for j in range(k): a=i*k+j;b=i*k+(j+1)%k;t+=[(a,b,a+k),(b,b+k,a+k)]
    return np.array(v,np.float32),np.array(n,np.float32),np.array(t),np.array(u)
v,n,t,u=sleeve();
for s_,nm in((-1,'L'),(1,'R')): g.put('sleeve_'+nm,'cloth',v,n,t,None,u,M4(None,(-.40,1.01,s_*.19)))
f=lambda p:np.maximum(np.abs(cap(p,(-.03,0,0),(.0,0,0),.030)),0)-.0035;sm(lambda p:np.maximum(f(p),p[...,0]-.004),(-.04,-.05,-.05),(.02,.05,.05),.0042,'cuff','shirt')
# ---------- right hand; the left is its mirror. +x forward, +y up, joints at each origin
MCP=dict(i=(.088,.003,-.028),m=(.092,.006,-.0085),r=(.087,.004,.0115),p=(.077,-.001,.0300))
def palm(p):
    d=ell(p,(.012,0,0),(.030,.020,.026));k=1e9
    for c in MCP.values(): d=su(d,cap(p,(.012,0,c[2]*.55),(c[0]-.007,c[1],c[2]),.0125,.0105),.012)
    d=su(d,ell(p,(.035,-.010,-.026),(.030,.014,.015)),.012);d=ss(d,ell(p,(.050,-.030,.004),(.036,.018,.024)),.012);return d
sm(palm,(-.03,-.035,-.055),(.11,.035,.055),.0030,'palm','ceramic',palm)
sm(lambda p:np.minimum(cap(p,(-.030,0,0),(.0,0,0),.0175),cyl(p,(-.008,0,0),.0195,.028,2,.004)),(-.06,-.03,-.04),(.03,.03,.04),.0034,'palm','metal',a=.8)
def phal(L,r0,r1,tip):
    def f(p):
        d=cap(p,(.0045,0,0),(L-(.004 if not tip else r1),0,0),r0,r1);d=su(d,ell(p,(L*.5,-.0018,0),(L*.40,r0*.92,r0*.96)),.004)
        if tip:d=su(d,ell(p,(L-.010,-.0022,0),(.0105,r1*.92,r1*1.04)),.004);d=ss(d,box(p,(L-.006,r1+.0010,0),(.0068,.0022,r1*.70),.001),.0012)
        return np.maximum(d,-cyl(p,(0,0,0),r0*1.02,.03,2,.001))
    return f
for nm,Ln,a,b,tip in(('ph0',.046,.0090,.0082,0),('ph1',.029,.0083,.0076,0),('ph2',.0245,.0077,.0062,1)):
    f=phal(Ln,a,b,tip);sm(f,(-.012,-.014,-.014),(Ln+.012,.014,.014),.0021,nm,'ceramic',f);sm(lambda p:cyl(p,(0,0,0),a*.90,a*.86,2,.0015),(-.012,-.012,-.012),(.012,.012,.012),.0022,nm,'metal',a=.85)
g.save(OUT,dict(neurons=ne,zw={str(k):round(v,5) for k,v in Zw.items()}))
if os.environ.get('PREVIEW'): # PREVIEW=some/folder also saves two quick pictures there
    D=os.environ['PREVIEW'];H=('palm','ph','cuff')
    ras.view(OUT,os.path.join(D,'pianist.png'),[(0,.12,300,.65,.85,0),(-.75,.35,300,.65,.85,0),(-1.4,.9,420,.3,.85,0)],W=900,H=640,skip=('glass',),hide=H);ras.view(OUT,os.path.join(D,'hand.png'),[(0,.6,4200,.04,0,0)],W=700,H=500,hide=[n['name'] for n in g.J['nodes'] if not n['name'].startswith(H)])
