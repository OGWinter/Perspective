"""The netrunner: an original woman in her forties, sculpted as one distance field, then dressed, wired and written to netrunner.glb.
Everything here is in centimetres: x to her left, y up, z forward; the origin sits between her pupils, above the ear canals. The file is written at a tenth of that."""
import sys,os
import numpy as np, numba as nb, warnings
warnings.filterwarnings('ignore',category=nb.NumbaWarning)
from numba import njit,prange
from math import sqrt,exp,sin,cos,atan2,pi,floor
J=dict(fastmath=True)
# ---------------------------------------------------------------- small shapes
@njit(**J)
def ell(x,y,z,a,b,c):
    k0=sqrt((x/a)**2+(y/b)**2+(z/c)**2);k1=sqrt((x/a/a)**2+(y/b/b)**2+(z/c/c)**2);return k0*(k0-1)/max(k1,1e-6)
@njit(**J)
def cap(x,y,z,ax,ay,az,bx,by,bz,r0,r1):
    dx,dy,dz=bx-ax,by-ay,bz-az;px,py,pz=x-ax,y-ay,z-az;t=min(max((px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz),0.),1.);return sqrt((px-t*dx)**2+(py-t*dy)**2+(pz-t*dz)**2)-(r0+(r1-r0)*t)
@njit(**J)
def su(a,b,k): h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25
@njit(**J)
def ss(a,b,k): h=max(k-abs(a+b),0.)/k;return max(a,-b)+h*h*k*.25
@njit(**J)
def si(a,b,k): h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25
@njit(**J)
def st(a,b,x): t=min(max((x-a)/(b-a),0.),1.);return t*t*(3-2*t)
@njit(**J)
def g1(x,w): return exp(-(x/w)**2)
@njit(**J)
def blob(x,y,z,cx,cy,cz,a,b,c): return exp(-(((x-cx)/a)**2+((y-cy)/b)**2+((z-cz)/c)**2))
@njit(**J)
def line(x,y,z,ax,ay,az,bx,by,bz,w):
    """A soft stroke from a to b that fades at both ends: the sculptor's thumb."""
    dx,dy,dz=bx-ax,by-ay,bz-az;px,py,pz=x-ax,y-ay,z-az;t=(px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz);d2=(px-t*dx)**2+(py-t*dy)**2+(pz-t*dz)**2;return exp(-d2/(w*w))*st(-.15,.3,t)*st(1.15,.7,t)
# ---------------------------------------------------------------- the face
EX=3.12
@njit(**J)
def mouthY(x): a=abs(x);return -6.25+.035*g1(a-.55,.42)-.055*g1(a,.32)+.02*st(1.0,2.2,a)
@njit(**J)
def warp(x,y,z):
    """Nobody is symmetrical: a nose that leans, one brow and one mouth corner a little higher."""
    f=st(4.,8.,z);x=x+f*(.05*blob(0,y,0,0,-2.6,0,1,2.2,1)-.015*g1(y+6.3,1.2));s=x/(abs(x)+1.2)
    return x*(1+.006*s*f),y+f*s*.028*g1(y+6.3,1.),z
MW=2.22       # half the width of the mouth
@njit(**J)
def lipU(x): a=abs(x);return .02+(.43+.13*g1(a-.50,.40)-.035*g1(a,.24))*max(1-(a/MW)**2,0.)**.85
@njit(**J)
def lipL(x): return .02+.92*max(1-(x/MW)**2,0.)**.72
# The skull and the flesh over it, as measured points on her left half. A smooth surface is stretched through them.
C0=np.array([0.,-1.5,1.2])
PTS=np.array([
 0,10.3,-1.2, 0,9.75,3., 0,8.35,6., 0,6.6,8.1, 0,4.6,9.05, 0,3.1,9.3, 0,1.75,9.18, 0,.35,8.85, 0,-.45,9.20, 0,-1.2,9.62, 0,-2.2,10.02, 0,-3.25,10.30, 0,-4.15,9.66, .48,.3,8.45, .40,-1.2,9.10, 1.0,-1.2,8.25, .43,-2.2,9.50, 1.12,-2.3,8.72, 1.32,-3.1,8.78, 0,-5.2,9.58, 0,-6.3,9.42, 0,-7.75,9.05, 0,-9.3,9.10, 0,-10.1,8.75, 0,-10.62,7.8, 0,-10.35,6., 0,-10.1,4., 0,-9.2,1., 0,-7.5,-4.,
 0,9.2,-5.4, 0,6.6,-8.6, 0,2.5,-9.7, 0,-1.5,-9.1, 0,-4.6,-7.2,
 2.4,6.5,7.55, 4.5,6.5,5.8, 6.0,6.4,3., 6.8,6.2,-1.2, 6.2,6.2,-5., 2.8,8.4,4.9, 4.7,8.25,1.7, 5.2,8.2,-2.2, 3.8,8.3,-5.6,
 2.3,4.2,8.75, 3.8,4.0,7.95, 5.0,3.9,6.5, 5.9,3.9,4.4, 6.8,3.8,1.2, 7.2,3.8,-2.2, 6.6,3.5,-5.6, 4.2,3.2,-8.5,
 1.2,1.6,8.82, 2.4,1.9,8.58, 3.7,2.0,8.02, 4.7,1.8,7.05, 5.35,1.5,6.15, 5.8,1.5,4.5, 6.5,1.6,2., 7.1,1.5,-2., 6.5,1.,-6., 4.,.5,-8.6,
 1.05,.35,8.0, 1.65,-.1,7.35, 3.1,0,7.0, 4.5,0,6.55, 5.05,0,6.25, 5.6,-.2,5.0, 6.15,-.5,3., 6.6,-.5,1.,
 1.9,1.0,7.95, 3.1,1.05,7.75, 4.3,.95,7.15, 1.75,-1.35,7.9, 3.1,-1.5,7.7, 4.4,-1.3,6.95,
 3.3,-2.6,7.8, 4.5,-2.45,7.28, 5.25,-2.3,6.22, 5.85,-2.1,4.5, 6.4,-1.9,2.6, 6.7,-1.9,.8,
 1.70,-2.6,8.35, 2.0,-3.8,8.45, 3.2,-4.2,7.92, 4.25,-4.4,6.74, 4.95,-4.4,5.22, 5.42,-4.3,3.3, 5.85,-4.0,1.2,
 1.2,-6.3,9.08, 2.3,-6.3,8.42, 3.4,-6.4,7.5, 4.05,-6.7,6.0, 4.55,-6.7,4.3, 4.88,-6.7,2.4, 4.95,-6.6,.9,
 1.2,-7.8,8.66, 2.15,-8.0,7.9, 3.05,-8.4,6.6, 3.85,-8.2,4.8, 4.4,-7.9,3.,
 .80,-9.25,8.88, 1.55,-9.35,8.28, 2.35,-9.5,7.15, 3.1,-9.3,5.5,
 1.0,-10.35,7.6, 2.0,-10.05,6.4, 3.1,-9.8,4.9, 4.0,-8.9,3.2, 4.75,-7.9,1.5, 1.5,-10.1,4.4, 2.7,-9.3,3.3,
 6.3,-1.5,-2., 5.7,-2.5,-5., 3.5,-2.5,-7.8, 5.2,-5.5,-2., 3.4,-5.5,-5.6]).reshape(-1,3)
NA,NB_=720,360
def skin_table():
    """Radius from C0 for every direction, plus the slope that turns a radial gap into a true distance."""
    L=PTS.copy();M=L[L[:,0]>0]*[-1,1,1];L=np.vstack([L,M])-C0;r=np.linalg.norm(L,axis=1);U=L/r[:,None];n=len(U)
    K=lambda A,B:np.linalg.norm(A[:,None]-B[None],axis=-1)**3
    A=np.block([[K(U,U)-np.eye(n)*2e-5,np.ones((n,1)),U],[np.ones((1,n)),np.zeros((1,4))],[U.T,np.zeros((3,4))]]);w=np.linalg.solve(A,np.r_[r,np.zeros(4)])
    a=np.arange(NA)/NA*2*pi;b=(np.arange(NB_)/(NB_-1)-.5)*pi;R=np.zeros((NA,NB_))
    for i,x in enumerate(a): D=np.stack([np.sin(b),np.cos(b)*np.sin(x),np.cos(b)*np.cos(x)],-1);R[i]=K(D,U)@w[:n]+w[n]+D@w[n+1:]
    ga=(np.roll(R,-1,0)-np.roll(R,1,0))/(4*pi/NA)/np.maximum(np.cos(b),.08);gb=np.gradient(R,b,axis=1);return np.stack([R,1/np.sqrt(1+(ga**2+gb**2)/R**2)],-1)
TAB=skin_table()
@njit(**J)
def bs(t): return (1-t)**3/6,(3*t**3-6*t*t+4)/6,(-3*t**3+3*t*t+3*t+1)/6,t**3/6
@njit(**J)
def base(x,y,z):
    X,Y,Z=x-C0[0],y-C0[1],z-C0[2];r=sqrt(X*X+Y*Y+Z*Z)+1e-9;a=atan2(Y,Z)/(2*pi)*NA;b=(np.arcsin(min(max(X/r,-1.),1.))/pi+.5)*(NB_-1);i=int(floor(a));j=int(floor(b));u=bs(a-i);v=bs(b-j);R=0.;S=0.
    for k in range(4):
        for l in range(4):
            w=u[k]*v[l];q=min(max(j+l-1,0),NB_-1);R+=w*TAB[(i+k-1)%NA,q,0];S+=w*TAB[(i+k-1)%NA,q,1]
    return (r-R)*S
@njit(**J)
def face(x0,y0,z0):
    x0,y,z=warp(x0,y0,z0);x=sqrt(x0*x0+.004);d=base(x0,y,z)
    if d>4: return d
    # nose
    d=su(d,ell(x-.12,y+3.42,z-10.0,.43,.46,.66),.65)                 # tip
    d=su(d,cap(x,y,z,.62,-3.44,9.56,1.03,-3.42,8.90,.29,.39),.8)     # wing
    d=su(d,cap(x,y,z,0.,-3.82,9.90,0.,-4.18,9.25,.22,.28),.8)        # columella
    d+=.14*line(x,y,z,1.44,-2.5,8.9,1.74,-3.80,8.58,.24)             # behind the wing
    d+=.018*line(x,y,z,.84,-2.5,9.6,.88,-3.7,9.6,.34)
    d=ss(d,ell(x-.52-.32*(9.3-z),y+3.96-.10*(z-9.15),z-9.22,.22,.29,.54),.16)
    # mouth
    my=mouthY(x0);v=y-my;fr=st(6.2,7.6,z);e=max(1-(x/MW)**2,0.)
    d+=.045*line(x,y,z,.0,-4.2,9.8,0.,-5.35,9.6,.32)*fr-.015*line(x,y,z,.38,-4.2,9.7,.42,-5.4,9.6,.17)*fr
    hu,hl=lipU(x),lipL(x);t=v/hu if v>0 else -v/hl
    if v>0 and t<1.2: d-=.155*(.35+.65*e)*st(0,.25,e)*(.42+.58*sqrt(t))*(1-st(.30,1.15,t))*1.50*fr*(1+.06*g1(x,.35))
    if v<=0 and t<1.5: d-=.245*(.35+.65*e)*st(0,.25,e)*(.38+.62*sqrt(t))*(1-st(.25,1.35,t))*1.5*fr*(1+.08*g1(x-.5,.4))
    d-=.022*g1(v-hu-.03,.10)*e*fr
    d+=(.060-.050*st(.4,1.9,x))*g1(v,.065)*(1-st(1.7,2.2,x))*fr
    d+=.05*blob(x,y,z,2.32,-6.28,8.2,.38,.36,.8)
    d+=.13*blob(x,y,z,0.,-7.6,9.2,1.3,.42,.8)                        # under the lip
    d+=.095*line(x,y,z,1.85,-3.5,8.9,2.95,-6.1,8.0,.42)              # smile fold
    d-=.07*line(x,y,z,2.4,-3.2,8.6,3.5,-6.0,7.6,.75)
    d-=.045*blob(x,y,z,3.1,-8.6,6.5,.9,.9,1.3)                       # the start of a jowl
    return d
# ---------------------------------------------------------------- the visor: a slim shell over both eyes, a soft pad where it meets her, a strap over the ears
@njit(**J)
def vedge(x,z):
    """Top and bottom edge of the band. It is not symmetrical: a notch over her right brow, a lower corner under her left eye."""
    t=st(5.4,2.4,z);T=2.72-.022*x*x-.42*st(-2.3,-2.75,x);B=-1.42+1.42*g1(x,1.25)-.36*st(1.2,3.6,x)*st(6.2,4.0,x)+.018*x*x;return T+(1.72-T)*t,B+(.30-B)*t
@njit(**J)
def vwrap(x,y,z):
    """Distance outward from the curve the shell follows, wrapped once around the front of the head."""
    a=abs(x)/6.62;b=max(z-1.3,0.)/8.72;r=(a**2.35+b**2.35)**(1/2.35);return (r-1)*7.6+.030*(y-.7)**2
@njit(**J)
def vband(x,y,z): T,B=vedge(x,z);return max(max(y-T,B-y)*.96,2.1-z)
@njit(**J)
def visor(x,y,z):
    if z<1.5 or y>4 or y<-3: return min(sqrt(max(1.5-z,0.)**2+max(y-4,0.)**2+max(-3-y,0.)**2)+.9,vstrap(x,y,z))
    return min(min(vshell(x,y,z),vpad(x,y,z)),vstrap(x,y,z))
@njit(**J)
def vshell(x,y,z):
    w=vwrap(x,y,z);e=vband(x,y,z);o=w+.16*st(-.55,0.,e)**2;return si(max(o,-(w+.34)),e,.16)*.85
@njit(**J)
def vpad(x,y,z):
    w=vwrap(x,y,z);e=vband(x,y,z);d=base(x,y,z);return si(si(max(w+.22,-(d+.12)),abs(e+.12)-.27,.22),3.0-z,.2)*.85
@njit(**J)
def vstrap(x,y,z):
    d=base(x,y,z);c=1.02+1.12*st(3.2,-.4,z)-.55*st(-4.,-9.5,z);h=.52+.10*st(1.,4.,z);return max(si(abs(d-.13)-.12,abs(y-c)-h,.06),z-3.6)*.9
@njit(**J)
def f_vis(x,y,z,k): X,Y,Z=tohead(x,y,z);return vshell(X,Y,Z)*HS
@njit(**J)
def f_pad(x,y,z,k): X,Y,Z=tohead(x,y,z);return vpad(X,Y,Z)*HS
@njit(**J)
def f_strap(x,y,z,k): X,Y,Z=tohead(x,y,z);return vstrap(X,Y,Z)*HS
# ---------------------------------------------------------------- ears
def catmull(P,m):
    P=np.array(P,float);P=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]);n=len(P)-3;x=np.linspace(0,n,m);i=np.minimum(x.astype(int),n-1);f=(x-i)[:,None];a,b,c,d=P[i],P[i+1],P[i+2],P[i+3]
    return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f**3)
# u runs backwards, v up, w away from the skull; the fourth number is the thickness there
HELIX=catmull([(-.45,-.25,.05,.13),(-.95,.25,.22,.20),(-1.25,1.05,.36,.24),(-1.0,2.05,.46,.26),(-.15,2.75,.52,.27),(.85,2.60,.54,.26),(1.50,1.75,.52,.25),(1.68,.65,.46,.23),(1.45,-.45,.36,.21),(1.02,-1.35,.25,.18),(.62,-1.95,.12,.16)],34)
ANTI=catmull([(-.02,-1.32,.28,.24),(.42,-1.18,.30,.22),(.80,-.55,.34,.25),(.92,.25,.38,.27),(.72,1.0,.38,.27),(.42,1.65,.32,.24),(.18,2.15,.24,.18)],20)
ANTI2=catmull([(.74,.95,.36,.25),(.20,1.28,.30,.20),(-.45,1.42,.22,.16),(-.9,1.40,.2,.12)],10)
@njit(**J)
def chain(u,v,w,C):
    m=9.
    for i in range(len(C)-1):
        q=cap(u,v,w,C[i,0],C[i,1],C[i,2],C[i+1,0],C[i+1,1],C[i+1,2],C[i,3],C[i+1,3])
        if q<m: m=q
    return m
@njit(**J)
def ear(x,y,z):
    X,Y,Z=(x-6.62)*1.06,(y+1.75)*1.06,(z+1.05)*1.06;c,s=cos(.42),sin(.42);U=X*s-Z*c;w=X*c+Z*s;c,s=cos(.20),sin(.20);u=U*c-Y*s;v=U*s+Y*c
    if u*u+v*v+w*w>30: return sqrt(u*u+v*v+w*w)-2.48
    d=ell(u-.20,v-.55,w-.10+.10*(u-.2),1.55,2.35,.24);d=su(d,ell(u+.05,v+1.95,w-.05,.66,.92,.25),.6)
    d=ss(d,ell(u+.10,v+.25,w-.54,.70,.95,.46),.30);d=ss(d,ell(u-1.2,v-1.0,w-.42,.26,1.5,.22),.2)
    d=su(d,chain(u,v,w,HELIX),.16);d=su(d,chain(u,v,w,ANTI),.22);d=su(d,chain(u,v,w,ANTI2),.2)
    d=su(d,ell(u+1.02,v+.52,w-.22,.30,.48,.30),.28);return d
# ---------------------------------------------------------------- head, bowed on the neck
BOW,TILT,PIV,HS=.115,.035,(0.,-6.,-2.),1.20
def headR():
    c,s=cos(BOW),sin(BOW);X=np.array([[1,0,0],[0,c,-s],[0,s,c]]);c,s=cos(TILT),sin(TILT);return np.array([[c,-s,0],[s,c,0],[0,0,1]])@X
HR=headR()
@njit(**J)
def tohead(x,y,z): x=(x-PIV[0])/HS;y=(y-PIV[1])/HS;z=(z-PIV[2])/HS;return HR[0,0]*x+HR[1,0]*y+HR[2,0]*z+PIV[0],HR[0,1]*x+HR[1,1]*y+HR[2,1]*z+PIV[1],HR[0,2]*x+HR[1,2]*y+HR[2,2]*z+PIV[2]
hw=lambda P:(np.asarray(P)-PIV)*HS@HR.T+PIV      # head space to world, for arrays
@njit(**J)
def headonly(x,y,z):
    d=face(x,y,z)
    if abs(x)>4.5: d=su(d,ear(abs(x),y,z),.38+.34*st(-2.0,-3.4,y))
    return d
@njit(**J)
def neck(x,y,z):
    a=abs(x);d=cap(x,y,z*.94,0.,-3.,-2.6,0.,-19.,-4.2,4.35,4.9)
    d=su(d,cap(x,y,z,0.,-10.4,1.2,0.,-18.,.2,1.7,1.3),2.2)                       # windpipe
    d=su(d,ell(x,y+12.4,z-2.35,.62,.8,.7),.9)
    d=su(d,cap(a,y,z,4.7,-3.6,-2.6,1.35,-17.6,1.5,.80,.55),2.6)                  # the long neck muscle
    d=su(d,cap(a,y,z,2.2,-6.5,-6.4,7.0,-19.,-7.0,1.3,1.7),2.4)
    d=ss(d,ell(x,y+18.2,z-2.6,.95,1.1,1.1),1.)                                   # notch between the collarbones
    d+=.10*line(a,y,z,1.4,-11.5,3.0,3.8,-9.4,2.4,.5);return d
@njit(**J)
def skin(x,y,z):
    X,Y,Z=tohead(x,y,z);d=headonly(X,Y,Z)*HS
    if y<1: d=su(d,neck(x,y,z),.5+1.5*st(-4.5,-9.,Y))
    return d
# ---------------------------------------------------------------- the jacket
@njit(**J)
def torso(x,y,z):
    a=sqrt(x*x+.3);d=ell(x,y+37.,z+4.6,18.2,22.,11.6);d=su(d,cap(a,y,z,4.,-18.,-6.,15.6,-21.4,-5.6,4.2,4.8),3.5);d=su(d,cap(a,y,z,16.6,-22.4,-5.6,19.0,-42.,-4.,4.9,4.5),2.);return su(d,ell(a-7.5,y+31.,z-3.,7.5,7.,4.6),4.)
@njit(**J)
def quilt(x,y,z):
    """Stitch coordinates for a point on the jacket: two families of lines, spaced one unit apart. The rows sag and bunch a little."""
    y+=.40*sin(x*.21+1.)*sin(y*.17+.4)+.25*sin(x*.47+y*.31+2.)+.28*sin(z*.35+x*.1)
    a=abs(x);arm=a-14.2-.08*(y+24)
    if arm>0: t=((a-16.6)*.122-(y+22.4)*.992);p=atan2(z+5.2,(a-16.6)*.992+.4)*5.6;return (t+p*.62)/6.2,(t-p*.62)/6.2,arm
    h=y-.45*max(-(z+2.),0.)+.35*(z-4.);return (a+h*1.0)/7.4,(a-h*1.0)/7.4,arm
@njit(**J)
def pillow(u): f=abs(u-floor(u)-.5)*2;return sqrt(max(1-f**3.2,0.))
@njit(**J)
def nz(x,y,z): return sin(x*1.7+1.3*sin(y*1.1+z*.7))*cos(y*1.9+1.1*sin(z*1.3))+.5*sin(z*2.6+1.2*cos(x*2.2-y*.8))
JS,JY=.90,.2
@njit(**J)
def flap(x,y,z):
    """Signed distance to the edge of the storm flap (front closure) in the front view, negative inside."""
    e=-1.6-.05*(y+20);w=8.2+.9*st(-19.,-15.,y);return max(abs(x-(e+w*.5))-w*.5,-(z-1.))
@njit(**J)
def yoke(x,y,z):
    """The loose cape piece over both shoulders."""
    a=abs(x);return max(-(y+26.2+.10*a+.004*a*a-.8*g1(x,3.)),a-13.8-.08*(y+24))
@njit(**J)
def jacket(x,y,z):
    d=torso(x,y,z)
    if d>4: return d-1.
    u,v,arm=quilt(x,y,z);k=pillow(u)*pillow(v);wr=.10*nz(x*.35,y*.35,z*.35)+.05*nz(x*.9+3,y*.55,z*.9)
    q=.15+(.50+.22*sin(x*.33+y*.21)*sin(y*.4+z*.2))*k+wr*1.5+.045*sin((u-v)*31.)*(1-k)
    q=q-.35*g1(arm,.30);e=yoke(x,y,z);yk=1.02+wr*1.3+.10*st(-1.2,0.,e)-.14*g1(e+.55,.09)
    f=flap(x,y,z);fl=1.30+wr*.9+.06*st(-1.,0.,f)-.14*g1(f+.5,.09)
    k=st(.16,-.16,e);h=q*(1-k)+yk*k;k=st(.16,-.16,f);h=h*(1-k)+(fl+.22)*k;return (d-h)*.8
@njit(**J)
def collar(x,y,z):
    """A standing, padded collar: rolls stacked around the neck, open at the front, one side longer than the other."""
    cy=y+17.8;zc=z+3.6-.10*cy;R=7.3-.09*cy;a=atan2(x,zc);r=sqrt((x/1.02)**2+(zc*.98)**2);fr=cos(a);top=8.4-2.9*st(-.2,1.,fr);lean=.9*st(.55,1.,fr)*st(2.,6.,cy);r-=lean
    wr=.12*nz(x*.5,y*.5,z*.5);n=cy/2.35;ro=pillow(n);th=.52+.55*ro+wr*.5+.04*sin(a*46.)*(1-ro)
    d=abs(r-R)-th;d=si(d,abs(cy-top*.5+1.)-top*.5-1.,.55);gap=.30+.035*cy if a<0 else .16+.055*cy;d=si(d,(gap-abs(a))*R,.6);return d*.8
@njit(**J)
def cloth(x,y,z):
    x/=JS;y=(y-JY)/JS;z=(z+4.)/JS-4.;return min(jacket(x,y,z),collar(x,y,z))*JS
# ---------------------------------------------------------------- hair: long on top, pulled into one short coil; clipped at the sides
KNOT=np.array([.2,7.7,-7.9])      # where every strand is heading, in head space
@njit(**J)
def hairline(x,z):
    """Height above which the hair is long."""
    q=atan2(x,z+1.);a=abs(q);j=.22*sin(q*7.+.7)+.17*sin(q*19.+2.)+.11*sin(q*43.);A=(0.,.32,.62,.85,1.15,1.6,2.4,3.2);B=(5.75,6.0,6.85,6.45,5.25,4.8,4.1,3.6)
    for i in range(7):
        if a<=A[i+1]: return j+B[i]+(B[i+1]-B[i])*st(A[i],A[i+1],a)
    return 3.6+j
KA=np.array([.06,.62,-.78])/np.linalg.norm([.06,.62,-.78]);KX=np.array([1.,0,0])-KA*KA[0];KX/=np.linalg.norm(KX);KZ=np.cross(KX,KA)      # the knot leans back
def coil():
    t=np.linspace(0,1,44);a=.6+t*2*pi*1.5;r=1.9-1.15*t**1.4;return np.c_[KNOT+KX*(r*np.sin(a))[:,None]+KZ*(r*np.cos(a))[:,None]+KA*(1.1+2.0*t)[:,None],1.62-.40*t]
COIL=coil()
@njit(**J)
def bun(x,y,z):
    r2=(x-.35)**2+(y-9.0)**2+(z+9.5)**2
    if r2>42: return sqrt(r2)-5.08
    return su(chain(x,y,z,COIL),sqrt((x-.3)**2+(y-8.7)**2+(z+9.1)**2)-2.0,.5)
@njit(**J)
def shell(x,y,z):
    """The combed-back mass on top, as a skin half a centimetre thick over the skull."""
    d=base(x,y,z);k=(x-KNOT[0])**2+(y-KNOT[1])**2+(z-KNOT[2])**2;d=su(d-.42,cap(x,y,z,.2,6.4,-6.3,.3,8.4,-8.8,2.3,1.5),2.6)
    b=hairline(x,z)-y;return si(d+.395*(1-st(.3,5.0,-b)),b*.9,.03)
@njit(**J)
def hair(x,y,z): return min(shell(x,y,z),bun(x,y,z))
@njit(**J)
def body(x,y,z,k):
    """Everything that is her, clothes and hair included. The cables are checked against this."""
    X,Y,Z=tohead(x,y,z);return min(min(skin(x,y,z),min(hair(X,Y,Z),visor(X,Y,Z))*HS),cloth(x,y,z))
@njit(**J)
def clay(x,y,z,k):
    X,Y,Z=tohead(x,y,z);d=skin(x,y,z)
    if k>0: d=min(d,min(cloth(x,y,z),min(visor(X,Y,Z),hair(X,Y,Z))*HS))
    return d
# ---------------------------------------------------------------- clay previews, straight from the field
@njit(parallel=True,fastmath=True)
def trace(f,W,H,yaw,pit,sc,cx,cy,cz,lx,ly,lz,k):
    im=np.zeros((H,W,3),np.float32);sy,cy_,sp,cp=sin(yaw),cos(yaw),sin(pit),cos(pit)
    F=np.array([sy*cp,sp,cy_*cp]);R=np.array([cy_,0.,-sy]);U=np.array([-sy*sp,cp,-cy_*sp]);ll=sqrt(lx*lx+ly*ly+lz*lz);Lk=(R*lx+U*ly+F*lz)/ll
    for j in prange(H):
        for i in range(W):
            a,b=(i-W/2)/sc,(H/2-j)/sc;ox,oy,oz=cx+R[0]*a+U[0]*b+F[0]*40,cy+U[1]*b+F[1]*40+R[1]*a,cz+R[2]*a+U[2]*b+F[2]*40;t=0.;hit=False
            for n in range(170):
                d=f(ox-F[0]*t,oy-F[1]*t,oz-F[2]*t,k)
                if d<.004: hit=True;break
                t+=d*.65
                if t>80: break
            if not hit: im[j,i,:]=.10;continue
            x,y,z=ox-F[0]*t,oy-F[1]*t,oz-F[2]*t;e=.02;nx=f(x+e,y,z,k)-f(x-e,y,z,k);ny=f(x,y+e,z,k)-f(x,y-e,z,k);nz=f(x,y,z+e,k)-f(x,y,z-e,k);l=sqrt(nx*nx+ny*ny+nz*nz)+1e-9;nx/=l;ny/=l;nz/=l
            ao=0.;w=1.
            for s in (.25,.6,1.3,2.4): ao+=w*max(s-f(x+nx*s,y+ny*s,z+nz*s,k),0.)/s;w*=.7
            ao=max(1-ao*.42,.1);sh=1.;t=.15
            for n in range(28):
                h=f(x+nx*.05+Lk[0]*t,y+ny*.05+Lk[1]*t,z+nz*.05+Lk[2]*t,k);sh=min(sh,max(7*h/t,0.));t+=max(h,.08)
                if sh<.01 or t>14: break
            kd=max(nx*Lk[0]+ny*Lk[1]+nz*Lk[2],0.);hx,hy,hz=Lk[0]+F[0],Lk[1]+F[1],Lk[2]+F[2];hl=sqrt(hx*hx+hy*hy+hz*hz);sp_=max((nx*hx+ny*hy+nz*hz)/hl,0.)**40*.12
            v=(.62*kd+sp_)*sh+ao*(.13+.07*ny)+.10*ao*max(nx*R[0]+nz*R[2],0.);im[j,i,0]=v*.86;im[j,i,1]=v*.90;im[j,i,2]=v
    return im
def shot(f,name,views,W=420,H=540,L=(-.55,.65,.75),k=0.):
    if not SHOTS: sys.exit('add --out=<folder> to save previews')
    import cv2;ims=[trace(f,W,H,a,b,s,x,y,z,*L,k) for a,b,s,x,y,z in views];cv2.imwrite(f'{SHOTS}/{name}.png',(np.clip(np.hstack(ims),0,1)**(1/2.2)*255).astype('u1'))
SHOTS=next((a[6:] for a in sys.argv if a.startswith('--out=')),'')      # where previews go; nothing is written without it
# ---------------------------------------------------------------- meshing on a grid that is fine only where the eye looks
@njit(parallel=True,fastmath=True)
def fgrid(f,X,Y,Z,k):
    o=np.zeros((len(X),len(Y),len(Z)),np.float32)
    for i in prange(len(X)):
        for j in range(len(Y)):
            for l in range(len(Z)): o[i,j,l]=f(X[i],Y[j],Z[l],k)
    return o
@njit(parallel=True,fastmath=True)
def feval(f,P,k):
    o=np.zeros(len(P))
    for i in prange(len(P)): o[i]=f(P[i,0],P[i,1],P[i,2],k)
    return o
@njit(parallel=True,fastmath=True)
def fgrad(f,P,e,k):
    o=np.zeros((len(P),3))
    for i in prange(len(P)):
        x,y,z=P[i,0],P[i,1],P[i,2];a=f(x+e,y,z,k)-f(x-e,y,z,k);b=f(x,y+e,z,k)-f(x,y-e,z,k);c=f(x,y,z+e,k)-f(x,y,z-e,k);l=sqrt(a*a+b*b+c*c)+1e-12;o[i,0]=a/l;o[i,1]=b/l;o[i,2]=c/l
    return o
@njit(parallel=True,fastmath=True)
def fao(f,P,N,k,steps,amt):
    o=np.zeros(len(P))
    for i in prange(len(P)):
        a=0.;w=1.
        for s in steps: a+=w*min(max(s-f(P[i,0]+N[i,0]*s,P[i,1]+N[i,1]*s,P[i,2]+N[i,2]*s,k),0.)/s,1.);w*=.78
        o[i]=min(max(1-a*amt,.05),1.)
    return o
def axis(lo,hi,H,fine):
    """Grid lines from lo to hi: spacing H, eased down to h inside every (a,b,h) of fine."""
    o=[lo]
    while o[-1]<hi:
        x=o[-1];h=H
        for a,b,g in fine: h=min(h,g+max(max(a-x,x-b),0.)*.16)
        o.append(x+h)
    return np.array(o)
def surf(f,X,Y,Z,k=0.):
    from skimage.measure import marching_cubes
    v,t,_,_=marching_cubes(fgrid(f,X,Y,Z,k),0);v=np.stack([np.interp(v[:,i],np.arange(len(A)),A) for i,A in enumerate((X,Y,Z))],-1)
    for _ in range(2): v=v-fgrad(f,v,.01,k)*np.clip(feval(f,v,k),-.05,.05)[:,None]
    q=v[t];keep=np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)>1e-7;return v,t[keep][:,::-1]
@njit(**J)
def f_skin(x,y,z,k): return skin(x,y,z)
@njit(**J)
def f_cloth(x,y,z,k): return max(cloth(x,y,z),-(y+44.))
@njit(**J)
def f_shell(x,y,z,k): X,Y,Z=tohead(x,y,z);return hair(X,Y,Z)*HS
@njit(**J)
def f_body(x,y,z,k): return body(x,y,z,0.)
# ---------------------------------------------------------------- finding places on her
TH=lambda P:np.c_[tuple(tohead_n(np.asarray(P,float)))]
def tohead_n(P): q=(P-PIV)@HR/HS+PIV;return q[:,0],q[:,1],q[:,2]
@njit(**J)
def f_head(x,y,z,k): return headonly(x,y,z)
@njit(**J)
def f_base(x,y,z,k): return base(x,y,z)
@njit(**J)
def f_hair(x,y,z,k): return shell(x,y,z)
@njit(parallel=True,fastmath=True)
def march(f,O,D,t0,t1,k):
    """First surface met from each O along D; head space."""
    o=np.zeros(len(O))
    for i in prange(len(O)):
        t=t0
        for n in range(400):
            d=f(O[i,0]+D[i,0]*t,O[i,1]+D[i,1]*t,O[i,2]+D[i,2]*t,k);t+=min(max(d,-.05)*.6,.6)
            if abs(d)<.002 or t>t1: break
        o[i]=t
    return o
def front(x,y,f=f_head):
    O=np.c_[x,y,np.full(len(x),13.)];D=np.tile([0.,0.,-1.],(len(x),1));t=march(f,O,D,0.,16.,0.);return O+D*t[:,None]
# ---------------------------------------------------------------- paint: one map wrapped around the head
TW,THH=2048,1024;TY0,TY1=-17.,12.;TZ=-.5
@njit(**J)
def stub(x,y,z):
    """How much clipped hair grows here, 0 to 1."""
    if y<-7.5: return 0.
    a=abs(atan2(x,z+1.));h=hairline(x,z);lo=(h-2.6 if a<1.02 else 0.)
    if a>=1.02: lo=h-2.6+(-2.3-h+2.6)*st(1.02,1.16,a)
    if a>1.35: lo=-2.3+(2.6)*st(1.35,1.5,a)-(6.8)*st(1.75,2.5,a)
    j=.25*sin(x*9.+z*5.)*sin(y*7.+z*8.);return max(st(lo-.7,lo+1.5,y+j)*st(.74,1.10,a),.62*st(h-.5,h+1.6,y+j))
@njit(parallel=True,fastmath=True)
def masks(P):
    """lip, lip line, lid shade, warm zones, brow bed, stubble"""
    o=np.zeros((len(P),8))
    for i in prange(len(P)):
        x0,y0,z0=P[i,0],P[i,1],P[i,2];x,y,z=warp(x0,y0,z0);a=abs(x);my=mouthY(x);e=max(1-(a/MW)**2,0.);v=y-my;fr=st(6.4,7.6,z)
        hu,hl=lipU(x),lipL(x);t=v/hu if v>0 else -v/(hl*.93)
        o[i,0]=(1-st(.86,1.10,t))*fr*st(0.,.06,e);o[i,1]=g1(v,.07)*fr*(1-st(1.5,2.2,a))
        u=a-EX;o[i,3]=blob(u,y+1.2,0,-.35,0,0,1.35,.5,1.)*st(4.5,6.,z)
        o[i,4]=1.0*blob(x,y,z,0,-3.2,10.3,1.5,1.0,1.8)+.75*blob(a,y,z,3.6,-3.0,7.4,1.7,1.35,2.)+.55*blob(x,y,z,0,-9.6,9.3,1.5,1.0,1.5)+.6*blob(a,y,z,1.6,-3.8,8.7,.5,.6,.8)+.9*st(6.55,7.2,a)*st(3.,0.,abs(y+1.7))*(1. if z<.8 else 0.)+.25*blob(x,y,z,0,4,9,3,1.5,3)
        o[i,5]=stub(x0,y0,z0);d=ell(a-.52-.32*(9.3-z),y+3.96-.10*(z-9.15),z-9.22,.22,.29,.54);o[i,6]=st(.10,-.10,d);o[i,7]=st(-7.5,-12.,y)
    return o
def paint():
    import cv2
    from scipy.ndimage import gaussian_filter as G
    r=np.random.default_rng(4);h,w=THH//2,TW//2;th=((np.arange(w)+.5)/w-.5)*2*pi;yy=TY1-(np.arange(h)+.5)/h*(TY1-TY0);A,Y=np.meshgrid(th,yy)
    D=np.c_[-np.sin(A).ravel(),0*A.ravel(),-np.cos(A).ravel()];O=-D*16+np.c_[0*A.ravel(),Y.ravel(),0*A.ravel()+TZ];P=O+D*march(f_head,O,D,0.,15.9,0.)[:,None]
    M=masks(P).reshape(h,w,8).astype(np.float32);M=cv2.resize(M,(TW,THH),interpolation=cv2.INTER_CUBIC).clip(0,1);P=cv2.resize(P.reshape(h,w,3).astype(np.float32),(TW,THH));lip,line_,lid,bag,warm,stb,nos,nk=[M[...,i] for i in range(8)]
    ns=lambda s,q=0:(lambda n:n/n.std())(G(r.standard_normal((THH,TW)),(s,s*(1+q)),mode=('nearest','wrap')))
    UV=lambda q:np.c_[(np.arctan2(q[:,0],q[:,2]-TZ)/(2*pi)+.5)*TW,(TY1-q[:,1])/(TY1-TY0)*THH]
    def strokes(lines,width,blur):
        c=np.zeros((THH,TW),np.float32)
        for pts,amp in lines:
            q=catmull(np.c_[np.array(pts,float),np.zeros(len(pts))],40);q=UV(front(q[:,0],q[:,1]));n=len(q)
            for i in range(n-1):
                k=amp*min(1,3.*sin(pi*(i+.5)/(n-1)));L=np.zeros_like(c) if False else None
                a_,b_=(q[i]*16).astype(int),(q[i+1]*16).astype(int);x0,y0=np.maximum(np.minimum(a_,b_)//16-6,0);x1,y1=np.maximum(a_,b_)//16+7;sub=np.zeros((y1-y0,x1-x0),np.float32);cv2.line(sub,tuple(int(v) for v in a_-[x0*16,y0*16]),tuple(int(v) for v in b_-[x0*16,y0*16]),float(k),width,cv2.LINE_AA,4);c[y0:y1,x0:x1]=np.maximum(c[y0:y1,x0:x1],sub[:c.shape[0]-y0,:c.shape[1]-x0])
        return G(c,blur)
    x,y,z=P[...,0],P[...,1],P[...,2];ax=np.abs(x);face=np.clip((z-2)/3,0,1)*np.clip((y+12)/1.5,0,1)
    # ---- relief, in centimetres
    n=ns(1.15);pore=-np.clip(n-.9,0,2)*(.0038+.0046*np.exp(-((ax-1.7)/1.8)**2-((y+2.7)/1.9)**2)+.0012*np.exp(-(x/3)**2-((y-3)/2)**2))*(1-lip)*(1-lid*.8)
    hgt=pore*face+.0019*ns(.9,.8)*(1-lip)+.0012*ns(4.5)*(1-lip)*(.4+.6*face)+.006*ns(16)*face*(1-lip)*(1-lid)
    cr=[]
    for k in(-1,1):
        for (dx,dy,l,b,am) in((.0,.02,1.15,.35,1.),(.05,-.22,1.05,-.10,.9),(-.03,-.46,.95,-.42,.7),(.12,.24,.8,.5,.6),(.35,-.10,.8,.1,.5)): X0=k*(4.72+dx);cr.append(([(X0,.05+dy),(X0+k*l*.5,.05+dy+b*.42),(X0+k*l*.92,.05+dy+b)],am*(1 if k>0 else .85)))
        for (o_,am) in((.62,.9),(.86,.7),(1.10,.45)): cr.append(([(k*1.75,-.30-o_*.55),(k*2.5,-.48-o_*.85),(k*3.4,-.52-o_*.9),(k*4.3,-.30-o_*.72)],am))
        cr.append(([(k*.55,1.0),(k*.62,1.7),(k*.50,2.5)],.8 if k>0 else 1.1));cr.append(([(k*2.30,-6.5),(k*2.55,-7.2),(k*2.55,-8.0)],.45));cr.append(([(k*1.95,-3.8),(k*2.5,-4.9),(k*2.85,-6.0)],1.3))
    for (y_,a0,a1,am) in((3.35,-3.6,2.6,.8),(4.25,-3.0,3.7,1.),(5.05,-2.2,3.1,.65)): cr.append(([(q,y_+.12*np.sin(q*1.3+y_)+.05*np.cos(q*3)-.018*q*q) for q in np.linspace(a0,a1,8)],am))
    cre=strokes(cr,1,1.3);hgt-=.028*cre*(1+.35*ns(5));hgt-=.010*G(cre,3.5)*2.
    if1=np.sin(x*17+1.2*np.sin(x*5+y*2)+.8*ns(7))*np.exp(-((y+6.3)/1.2)**2);hgt+=lip*(.0060*np.abs(if1)+.0012*ns(1.2,0))
    scar=strokes([([(2.95,4.75),(3.25,3.9),(3.45,3.0),(3.55,2.2)],1.),([(3.75,-.6),(3.95,-1.5),(3.98,-2.3),(4.18,-3.15)],1.)],3,1.1);scar=np.clip(scar*1.4,0,1);hgt+=scar*.012-.012*G(scar,2.5)+scar*.004*ns(2.)
    # ---- colour, as melanin and blood over a pale base
    mel=.44+.045*ns(38)+.045*ns(9)*(.5+.5*face)+.018*ns(2.2);hb=.185+.050*ns(22)+.05*ns(6)+.025*ns(2.);hb+=.30*warm*(1+.18*ns(8));mel+=.05*np.exp(-((y-4)/2.5)**2)*face
    mel+=.09*bag;hb+=.12*bag
    fk=np.zeros((THH,TW),np.float32)
    for i in range(1500):
        u,v=r.uniform(.24,.76)*TW,r.uniform(.33,.72)*THH;X,Yy=P[int(v),int(u),0],P[int(v),int(u),1];p=np.exp(-((abs(X)-2.7)/2.0)**2-((Yy+2.3)/1.5)**2)+.55*np.exp(-(X/1.)**2-((Yy+1.9)/1.6)**2)+.12
        if r.random()<p: cv2.circle(fk,(int(u*16),int(v*16)),int(16*r.uniform(.7,2.3)),float(r.uniform(.25,1.)*(.5+.5*p)),-1,cv2.LINE_AA,4)
    mel+=.62*G(fk,.8)*(1-lip)*(1-stb)
    for X,Yy,rr in((-1.75,-7.7,2.4),(4.35,-3.9,2.2)): q=UV(front(np.array([X]),np.array([Yy])))[0];m_=np.zeros_like(fk);cv2.circle(m_,(int(q[0]*16),int(q[1]*16)),int(16*rr),1.,-1,cv2.LINE_AA,4);m_=G(m_,.7);mel+=1.2*m_;hgt+=.020*G(m_,1.2)
    mel+=lip*(.13+.10*ns(5)+.10*np.abs(if1))+.25*line_;hb+=lip*(.66+.09*ns(4))+.25*line_;mel+=.10*cre;hb+=.12*cre;hb+=.12*scar;mel=mel*(1-.55*scar)-.0*scar
    mel+=2.2*nos;hb+=.8*nos;mel+=.06*nk;hb+=.10*nk*np.clip(ns(12),0,2)
    base_=np.array([.66,.545,.475]);col=base_*np.exp(-mel[...,None]*np.array([.52,.76,.98])-hb[...,None]*np.array([.12,.55,.47]))
    # clipped sides: thousands of short strokes, dark root and silver tip, all lying backwards and down
    s1=np.zeros((THH*2,TW*2),np.float32);s2=np.zeros_like(s1);K=330000;U_=r.uniform(0,TW,K);V_=r.uniform(.12,.80,K)*THH;ok=stb[V_.astype(int),U_.astype(int)]>r.random(K)*.95+.03;L_=r.uniform(2.5,5.,K)
    for i in np.nonzero(ok)[0]:
        sg=1 if U_[i]>TW/2 else -1;a_=(int(U_[i]*32),int(V_[i]*32));fr_=abs(U_[i]/TW-.5)<.12;an=(-1.45 if fr_ else .75)+r.normal(0,.22);b_=(int((U_[i]+sg*L_[i]*cos(an))*32),int((V_[i]+L_[i]*sin(an))*32));cv2.line(s1 if r.random()<.62 else s2,a_,b_,float(r.uniform(.5,1.)),1,cv2.LINE_AA,4)
    s1,s2=[cv2.resize(q,(TW,THH),interpolation=cv2.INTER_AREA) for q in(s1,s2)];col*=(1-.50*stb*(1-.25*np.clip(ns(20),-1,1)))[...,None]
    col=col*(1-np.clip(s1*1.3,0,.85))[...,None]+np.array([.030,.028,.030])*np.clip(s1*1.3,0,.85)[...,None];k_=np.clip(s2*1.2,0,.8)[...,None];col=col*(1-k_)+np.array([.36,.37,.40])*k_;hgt+=.012*(s1+s2)
    ro=.52+.045*ns(14)+.03*ns(3)-.10*np.exp(-(x/1.3)**2-((y+2.5)/2.6)**2)*face-.07*np.exp(-(x/3)**2-((y-3.5)/2)**2)*face-.12*lip-.10*lid+.10*stb-.12*scar+.05*np.clip(n,0,2)*face
    gx=np.gradient(hgt,axis=1)/(2*pi*8.2/TW);gy=-np.gradient(hgt,axis=0)/((TY1-TY0)/THH);NM=np.stack([.5-np.clip(gx,-.6,.6)/1.2,.5-np.clip(gy,-.6,.6)/1.2,np.clip(ro,.05,1)],-1)
    srgb=np.where(col<.0031308,col*12.92,1.055*np.maximum(col,1e-6)**(1/2.4)-.055).clip(0,1)
    enc=lambda im,q:cv2.imencode('.jpg',(im[...,::-1]*255+.5).astype('u1'),[cv2.IMWRITE_JPEG_QUALITY,q,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,0x111111])[1].tobytes()
    a_,b_=enc(srgb,86),enc(NM,84);print('maps KB',len(a_)//1000,len(b_)//1000);return a_,b_
# ---------------------------------------------------------------- the rack behind her, its ports and what is plugged in
def bez(P,n): t=np.linspace(0,1,n)[:,None];P=[np.array(p,float) for p in P];return (1-t)**3*P[0]+3*t*(1-t)**2*P[1]+3*t*t*(1-t)*P[2]+t**3*P[3]
SPINE=catmull([(0,-36,-18.6),(0,-28,-20.2),(0,-20,-20.4),(0,-12.5,-18.8),(0,-7.5,-16.4)],26)
def rib(h,w,rise,z,fwd,n=17): x=np.linspace(-w,w,n);q=(x/w)**2;return np.c_[x,h+rise*q,z+fwd*q]
RIBS=[rib(-9.6,14.5,4.6,-18.6,1.6),rib(-15.2,19.0,3.4,-20.2,2.2),rib(-22.5,21.0,1.6,-20.8,2.4)]
def seglist():
    o=[]
    for i in range(len(SPINE)-1): o.append([*SPINE[i],*SPINE[i+1],1.0,0])
    for k,B in enumerate(RIBS):
        for i in range(len(B)-1):
            o.append([*B[i],*B[i+1],.62,1]);u=np.array([0,-1.75,.25]);o.append([*(B[i]+u),*(B[i+1]+u),.34,1])
        for i in range(1,len(B)-1,3): o.append([*B[i],*(B[i]+[0,-1.75,.25]),.42,1])
    for i in (3,13):      # uprights that tie the ribs together
        for a,b in ((0,1),(1,2)): o.append([*RIBS[a][i],*RIBS[b][i],.40,1])
    for x,y in ((-5.2,-15.),(5.2,-15.),(-5.2,-24.),(5.2,-24.)): o.append([x,y,-19.6,x*.9,y+.3,-12.6,.55,2])      # stand-offs down to the harness
    return np.array(o,float)
SEG=seglist()
@njit(**J)
def rack(x,y,z,k):
    d=9.
    for i in range(len(SEG)):
        q=SEG[i];c=cap(x,y,z,q[0],q[1],q[2],q[3],q[4],q[5],q[6],q[6])
        if q[7]==0: c=max(c-.25,abs(z+.0-(q[2]+q[5])*.5)-1.3) if False else c
        if c<d: d=c
    for i in range(0,len(SPINE),2):                                  # vertebrae: a clamp on every second joint
        X,Y,Z=abs(x)-0.,y-SPINE[i,1],z-SPINE[i,2];b=max(max(X-1.75,abs(Y)-.62),abs(Z)-1.35);b=max(b,(X+abs(Z)-2.35)*.707);d=min(d,b)
    for r in range(3):
        for sx in (-1.,1.):
            X,Y,Z=x-sx*RW[r],y-RY[r],z-RZ[r];b=max(max(abs(X)-.55,abs(Y+.8)-1.75),abs(Z)-.85);d=min(d,b)
    return d-.06
RW=np.array([B[-1][0] for B in RIBS]);RY=np.array([B[-1][1] for B in RIBS]);RZ=np.array([B[-1][2] for B in RIBS])
def ribpt(k,x): B=RIBS[k];return np.array([np.interp(x,B[:,0],B[:,i]) for i in range(3)])
nrm=lambda v:np.asarray(v,float)/np.linalg.norm(v)
# rib, x on the rib, plug direction, hose radius, where it ends far away, sag
HOSES=[(0,-11.6,(-.80,.42,-.42),1.25,(-92,34,-46),30),(0,-5.6,(-.42,.80,-.45),.95,(-44,86,-58),7),(0,5.6,(.40,.84,-.40),1.05,(38,88,-66),6),(0,11.6,(.80,.46,-.40),1.35,(96,30,-40),31),
 (1,-16.6,(-.92,.12,-.36),1.45,(-104,-2,-62),26),(1,-9.6,(-.72,.40,-.58),.85,(-88,58,-92),30),(1,9.6,(.70,.44,-.58),.90,(84,64,-88),32),(1,16.6,(.93,.10,-.34),1.15,(108,6,-74),28),
 (2,-19.2,(-.92,-.10,-.36),1.10,(-90,-20,-34),18),(2,19.2,(.93,-.08,-.34),1.40,(98,-16,-38),20)]
LINES=[(0,-8.6,(-.5,.7,-.5),.17,(-70,72,-60),12),(0,-2.9,(-.2,.85,-.5),.15,(-16,92,-62),2),(0,2.9,(.3,.85,-.45),.19,(20,90,-52),2),(0,8.6,(.55,.68,-.48),.16,(74,66,-70),13),(1,-13.2,(-.8,.35,-.48),.18,(-100,16,-52),34),(1,13.2,(.8,.35,-.48),.16,(100,20,-58),36)]
def route(c,L0,L1):
    k,x,d,r,T,sag=c;p=ribpt(k,x);d=nrm(d);T=np.array(T,float);a=p+d*L0;R_=np.linalg.norm(T-a);b=a+d*R_*.24;m=a*.38+T*.62-np.array([0,sag,0]);m[0]+=np.sign(x)*(9. if r<.3 else 0.);return p,d,bez([a,b,m,T],L1)
def lathe(prof,n=14):
    """Turn a (radius, along) outline about +y. Hard corners get their own normals."""
    V_,N_,T_=[],[],[];a=np.arange(n)/n*2*pi
    for (r0,h0),(r1,h1) in zip(prof[:-1],prof[1:]):
        q=nrm([h1-h0,r0-r1]) if (r0,h0)!=(r1,h1) else (1,0);o=len(V_)*0+sum(len(v) for v in V_)
        for r_,h_ in ((r0,h0),(r1,h1)): V_.append(np.c_[r_*np.cos(a),np.full(n,h_),r_*np.sin(a)]);N_.append(np.c_[q[0]*np.cos(a),np.full(n,q[1]),q[0]*np.sin(a)])
        for j in range(n): k=(j+1)%n;T_+=[[o+j,o+n+j,o+k],[o+k,o+n+j,o+n+k]]
    return np.concatenate(V_),np.concatenate(N_),np.array(T_)
def aim(p,d,s=1.):
    d=nrm(d);u=nrm(np.cross(d,[.13,.2,1.]));w=np.cross(u,d);M=np.stack([u,d,w],1);return lambda V_,N_:(V_@M.T*s+p,N_@M.T)
def pipe(Q,r,ns):
    """A tube that also knows how far along it you are, in cm, and which way is around."""
    T=np.gradient(Q,axis=0);T/=np.linalg.norm(T,axis=1)[:,None];u=nrm(np.cross(T[0],[.3,.2,1.]));L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))];V_=[];N_=[];U_=[]
    for i in range(len(Q)):
        u=nrm(u-T[i]*(u@T[i]));w=np.cross(T[i],u)
        for j in range(ns+1): a=j/ns*2*pi;n=u*cos(a)+w*sin(a);V_.append(Q[i]+n*r);N_.append(n);U_.append((L[i],j/ns))
    I=[]
    for i in range(len(Q)-1):
        for j in range(ns): a=i*(ns+1)+j;b=a+1;I+=[[a,b,a+ns+1],[b,b+ns+1,a+ns+1]]
    return np.array(V_),np.array(N_),np.array(I),np.array(U_),T,L
# ---------------------------------------------------------------- hairs: flat ribbons the shader turns to face you
class Rib:
    def __init__(s): s.p=[];s.n=[];s.d=[];s.u=[];s.c=[];s.t=[];s.k=0
    def add(s,Q,N,w,shade,ao=1.):
        """Q centre points, N outward normals, w half widths"""
        m=len(Q);T=np.gradient(Q,axis=0);T/=np.linalg.norm(T,axis=1)[:,None]+1e-9;S=np.cross(T,N);S/=np.linalg.norm(S,axis=1)[:,None]+1e-9;f=np.linspace(0,1,m);w=np.broadcast_to(w,(m,));ao=np.broadcast_to(ao,(m,))
        for sd in(-1,1): s.p.append(Q+S*(sd*w)[:,None]);s.n.append(N);s.d.append(T);s.u.append(np.c_[sd*w,f]);s.c.append(np.c_[ao,np.full(m,shade),f*0+(s.k*.618)%1])
        a=np.arange(m-1);o=s.k;s.t.append(np.stack([np.c_[o+a,o+a+m,o+a+1],np.c_[o+a+1,o+a+m,o+a+m+1]],1).reshape(-1,3));s.k+=2*m
    def out(s): return [np.concatenate(q) for q in(s.p,s.n,s.d,s.u,s.c,s.t)]
def unit(q): return q/(np.linalg.norm(q,axis=-1,keepdims=True)+1e-9)
def radial(f,D,t1=16.):
    O=np.tile(C0,(len(D),1))+D*t1;return t1-march(f,O,-D,0.,t1-1,0.)
def strands(r):
    H=Rib();S=Rib();DK=unit(KNOT+KA*.6-C0)
    # roots: crowded along the hairline, sparser on top
    D=unit(r.normal(size=(60000,3)));D=D[D[:,1]>.1];rad=radial(f_base,D);P=C0+D*rad[:,None];hl=np.array([hairline(a,c) for a,_,c in P]);over=P[:,1]-hl
    keep=(over>-.6)&(r.random(len(P))<np.where(over<1.7,.10+.90*np.clip((over+.6)/1.9,0,1)**1.4,.20))&(P[:,1]<10.8);P,D,over=P[keep],D[keep],over[keep];i=r.permutation(len(P))[:1950];P,D=P[i],D[i]
    m=7;ang=np.arccos((D@DK).clip(-1,1));ts=np.linspace(0,1,m)**1.25
    QD=[]
    for t in ts: a=ang*(1-t*.93);s0=np.sin(a)/np.sin(ang);s1=np.sin(ang-a)/np.sin(ang);QD.append(D*s0[:,None]+DK*s1[:,None])
    QD=np.stack(QD,1);wob=(np.sin(P[:,0]*1.9+P[:,2]*1.3)*.02+r.normal(0,.013,len(P)))[:,None]*np.sin(ts*pi);side=unit(np.cross(QD,DK));QD=unit(QD+side*wob[...,None])
    rs=radial(f_hair,QD.reshape(-1,3)).reshape(len(P),m);rb=radial(f_base,QD.reshape(-1,3)).reshape(len(P),m);arc=ang[:,None]*ts*9.
    lift=r.uniform(-.03,.10,(len(P),1))+.05*np.sin(ts*5+r.uniform(0,6,(len(P),1)));g=np.clip(arc/1.6,0,1);g=g*g*(3-2*g);R_=rb*(1-g)+np.maximum(rs,rb+.04)*g+.012+lift*np.clip((arc-1.2)/5.,.0,1);Q=C0+QD*R_[...,None]
    for q,nn in zip(Q,QD): sh=np.clip(r.normal(.55,.2),0,1);H.add(hw(q),nn@HR.T,r.uniform(.010,.030)*np.interp(ts,[0,.10,.25,1],[.15,.45,1,.85]),sh,np.interp(ts,[0,.12,1],[.8,1,.95]))
    # loose hairs at the edge and over the ears
    for _ in range(170):
        j=r.integers(len(Q));q=Q[j].copy();f=np.linspace(0,1,m)[:,None];q=q[0]+(q-q[0])*r.uniform(.25,.6);q=q+QD[j]*(f*r.uniform(.02,.22)+.01)+r.normal(0,.22,3)*f**1.5;H.add(hw(q),QD[j]@HR.T,.0055*(1-.6*ts),r.uniform(.5,1.))
    # the coil itself
    t=np.linspace(0,1,44);CT=np.gradient(COIL[:,:3],axis=0);CT/=np.linalg.norm(CT,axis=1)[:,None]
    for _ in range(360):
        a0=r.uniform(-.05,.72);ln_=r.uniform(.22,.42);tt=np.linspace(a0,a0+ln_,10).clip(0,1);tt=tt+np.linspace(0,.002,10);c=np.stack([np.interp(tt,t,COIL[:,i]) for i in range(4)],-1);T=unit(np.stack([np.interp(tt,t,CT[:,i]) for i in range(3)],-1));u=unit(np.cross(T,KA));w=np.cross(T,u);ph=r.uniform(0,2*pi)+tt*5.5;n=u*np.cos(ph)[:,None]+w*np.sin(ph)[:,None]
        q=c[:,:3]+n*(c[:,3]*(1.0+.02*r.normal())+.03)[:,None];H.add(hw(q),n@HR.T,r.uniform(.016,.040)*np.sin(np.linspace(.25,pi-.25,10))**.5,np.clip(r.normal(.55,.2),0,1),.95)
    for _ in range(60):      # ends that escaped the knot
        n=unit(KA*r.uniform(.2,1.)+r.normal(0,.7,3));p=COIL[-8,:3]*.55+COIL[18,:3]*.45+n*1.7;f=np.linspace(0,1,7)[:,None];q=p+n*f*r.uniform(.5,1.9)+np.array([0,-1.,0])*f**2*r.uniform(.1,.9)+r.normal(0,.25,3)*f;H.add(hw(q),np.tile(unit(np.cross(n,[.3,.2,.9])),(7,1))@HR.T,.0065*(1-.7*f[:,0]),r.uniform(.5,1.))
    # clipped sides, standing off the skin by two or three millimetres so the outline is soft
    D=unit(r.normal(size=(60000,3)));D=D[D[:,1]>-.75];P=C0+D*radial(f_base,D)[:,None];w=np.array([stub(*p) for p in P]);ear_=(np.abs(np.abs(P[:,0])-6.6)<1.4)&(np.hypot(P[:,1]+1.6,P[:,2]+.9)<2.9);k=(r.random(len(P))<w)&~ear_;P,D=P[k][:3800],D[k][:3800];N=fgrad(f_base,P,.05,0.)
    g=np.c_[0*P[:,0],-.55+0*P[:,0],-1.+0*P[:,0]]+r.normal(0,.35,P.shape);g=unit(g-N*(g*N).sum(1)[:,None])
    for p,n,d in zip(P,N,g): l=r.uniform(.14,.27);q=np.stack([p-n*.01,p+d*l*.6+n*l*.38]);S.add(hw(q),np.tile(n,(2,1))@HR.T,np.array([.0055,.003]),r.random())
    return H,S
# ---------------------------------------------------------------- packing it all
def bevel(h,b=.12):
    """A box with its edges broken."""
    V_=[];N_=[];T_=[];h=np.array(h,float)
    def quad(P,n):
        o=len(V_);c=np.cross(P[1]-P[0],P[2]-P[0]);V_.extend(P);N_.extend([n]*len(P));f=c@n>0
        for i in range(1,len(P)-1): T_.append([o,o+i,o+i+1] if f else [o,o+i+1,o+i])
    for a in range(3):
        i,j=[q for q in range(3) if q!=a]
        for s_ in(-1,1): n=np.zeros(3);n[a]=s_;quad([n*h+np.eye(3)[i]*x*(h[i]-b)+np.eye(3)[j]*y*(h[j]-b) for x,y in((-1,-1),(1,-1),(1,1),(-1,1))],n)
        for x in(-1,1):
            for y in(-1,1): I_,J_,K_=np.eye(3)[i],np.eye(3)[j],np.eye(3)[a];n=nrm(I_*x+J_*y);quad([I_*x*h[i]+J_*y*(h[j]-b)+K_*(h[a]-b)*q for q in(-1,1)]+[I_*x*(h[i]-b)+J_*y*h[j]+K_*(h[a]-b)*q for q in(1,-1)],n)
    return np.array(V_),np.array(N_),np.array(T_)
class Bag:
    def __init__(s): s.L=[];s.k=0
    def add(s,v,n,t,u=None,c=(1,0,0,0)):
        m=len(v);s.L.append((v,n,t+s.k,np.zeros((m,2)) if u is None else u,np.broadcast_to(np.array(c,float),(m,4))));s.k+=m
    def out(s): return [np.concatenate(q) for q in zip(*s.L)]
CAM=dict(yaw=.47,pitch=.012,dist=176.,at=(0.,-5.4,-3.),fov=.297)
def eyepos(yaw,pitch=CAM['pitch']): return np.array(CAM['at'])+CAM['dist']*np.array([sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)])
def build(q=1.):
    import kit
    class G(kit.Glb):
        def add(s,node,mat,t,**at):
            s.tri+=len(t);n=len(at['POSITION']);A={}
            for k,v in at.items():
                v=np.asarray(v)
                if k=='POSITION': A[k]=s.acc((np.round(v*409.6)/4096).astype('<f4'),5126,'VEC3',34962,mm=True)
                elif k in('NORMAL','_SOFT','_DIR'): w=np.zeros((n,4),np.int8);w[:,:3]=np.round(v.clip(-1,1)*127);A[k]=s.acc(w,5120,'VEC3',34962,True)
                elif k=='COLOR_0': w=np.zeros((n,4));w[:,:v.shape[1]]=v;A[k]=s.acc(np.round(w.clip(0,1)*255).astype(np.uint8),5121,'VEC4',34962,True)
                else: A[k]=s.acc(v.astype('<f4'),5126,'VEC2',34962)
            ix=np.asarray(t).astype('<u2' if n<65536 else '<u4').ravel();s.J['meshes'].append(dict(name=node,primitives=[dict(attributes=A,indices=s.acc(ix,5123 if n<65536 else 5125,'SCALAR',34963),material=s.m.index(mat))]));s.J['nodes'].append(dict(name=node,mesh=len(s.J['meshes'])-1));s.J['scenes'][0]['nodes'].append(len(s.J['nodes'])-1);print(f'  {node:10s} {len(t):6d} tris')
        def image(s,name,data):
            while len(s.B)%4:s.B.append(0)
            s.J['bufferViews'].append(dict(buffer=0,byteOffset=len(s.B),byteLength=len(data)));s.B.extend(data);s.J.setdefault('images',[]).append(dict(name=name,mimeType='image/jpeg',bufferView=len(s.J['bufferViews'])-1));s.J.setdefault('textures',[]).append(dict(source=len(s.J['images'])-1))
    M=dict(skin=((.62,.40,.30),0,.5),hair=((.50,.49,.475),0,.4),canvas=((.055,.062,.075),0,.7),lining=((.10,.085,.07),0,.8),steel=((.17,.18,.20),.9,.38),dark=((.03,.032,.038),.5,.45),ember=((1.,.29,.08),0,.5),hose=((.03,.031,.035),0,.5),line=((.05,.05,.06),0,.4),visor=((.012,.014,.026),.1,.5),pad=((.020,.021,.030),0,.85),strap=((.016,.017,.024),0,.75))
    g=G(M,'perspective2077 netrunner.py');r=np.random.default_rng(7)
    # skin
    def patch(box,h):
        c=hw(np.array([[a,b,c] for a in box[0] for b in box[1] for c in box[2]]));v,t=surf(f_skin,*[axis(c[:,i].min()-.2,c[:,i].max()+.2,h*q,[]) for i in range(3)]);return v,t[inside(v,box)[t].any(1)]
    def inside(v,box,m=0.): P=tohead_n(v);return np.all([(P[i]>box[i][0]+m)&(P[i]<box[i][1]-m) for i in range(3)],0)
    BX=[(((-2.9,2.9),(-7.9,-1.9),(7.2,12.)),.125),(((5.95,9.2),(-4.6,1.7),(-3.9,1.1)),.15),(((-9.2,-5.95),(-4.6,1.7),(-3.9,1.1)),.18)]
    v,t=surf(f_skin,axis(-10.6,10.6,.75*q,[(-5.8,5.8,.30*q)]),axis(-17.5,14,.75*q,[(-12.2,3.2,.30*q)]),axis(-14,14.5,.75*q,[(5.4,14,.32*q)]))
    for b,_ in BX: t=t[~inside(v,b,.30)[t].all(1)]
    Vs,Ts,o=[v],[t],len(v)
    for b,h in BX: a_,b_=patch(b,h);Vs.append(a_);Ts.append(b_+o);o+=len(a_)
    v,t=np.concatenate(Vs),np.concatenate(Ts);us=np.unique(t);mp=np.zeros(len(v),int);mp[us]=np.arange(len(us));v,t=v[us],mp[t]
    n=fgrad(f_skin,v,.03,0.);EC=np.c_[tohead_n(v)];sf=unit(fgrad(f_skin,v,.55,0.)+.25*n);ao=fao(f_body,v,n,0.,(.18,.45,1.,2.2,4.),.36);ao=ao*(1-.92*np.exp(-(((EC[:,1]+2.15)/.42)**2+((EC[:,2]+.75)/.42)**2))*(np.abs(EC[:,0])>5.4)*(np.abs(EC[:,0])<7.3));thin=np.zeros(len(v))
    for d,w in((.35,.35),(.6,.35),(1.0,.3)): thin+=w*(feval(f_skin,v-n*d,0.)>-.02)
    X,Y,Z=tohead_n(v);thin*=(np.abs(X)>5.6);thin*=np.hypot(Y+2.1,Z+.6)>1.05      # not in the ear canal
    X,Y,Z=tohead_n(v);rim=0*X;w=0*X
    vb=np.array([vband(*q) for q in np.c_[X,Y,Z]]);t=t[~((vb[t]<-.62)&(Z[t]>4.)).all(1)]          # skin that the visor hides
    g.add('skin','skin',t,POSITION=v,NORMAL=n,_SOFT=sf,COLOR_0=np.c_[ao,thin,rim,w])
    # visor, pad, strap, and the flat lead that runs from it to the rack
    for nm,f,h in(('visor',f_vis,.155),('pad',f_pad,.17),('strap',f_strap,.27)):
        c=hw(np.array([[a,b,c] for a in(-7.6,7.6) for b in(-2.4,3.4) for c in((1.2,10.9) if nm!='strap' else (-11.5,4.))]));v,t=surf(f,*[axis(c[:,i].min()-.2,c[:,i].max()+.2,h*q,[]) for i in range(3)]);n=fgrad(f,v,.03,0.);H_=np.c_[tohead_n(v)];Hn=n@HR;ra=unit(H_*[1,0,1]+[0,0,-1.5]);k=(Hn*ra).sum(1)>-.25;t=t[k[t].any(1)] if nm!='strap' else t;g.add(nm,nm,t,POSITION=v,NORMAL=n,COLOR_0=np.c_[fao(f_body,v,n,0.,(.15,.4,1.,2.),.30),0*v])
    Q=catmull(np.vstack([hw([(6.55,1.55,3.0),(7.05,1.95,1.2),(7.35,2.15,-1.4),(7.05,1.5,-4.6)]),[(8.4,-1.6,-13.0),(7.6,-6.2,-17.4),(6.9,-7.9,-18.4)]]),44);T=unit(np.gradient(Q,axis=0));a_=np.array([1.,.1,0]);S_=unit(np.cross(T,np.tile(a_,(len(Q),1))));O_=np.cross(S_,T);V_=[];N_=[];U_=[];L_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]
    ring=[(.42,.05,.5,.86),(.36,.12,.1,1),(-.36,.12,-.1,1),(-.42,.05,-.5,.86),(-.42,-.05,-.5,-.86),(-.36,-.12,-.1,-1),(.36,-.12,.1,-1),(.42,-.05,.5,-.86)]
    for i in range(len(Q)):
        for a,b,c,d in ring: V_.append(Q[i]+S_[i]*a+O_[i]*b);N_.append(S_[i]*c+O_[i]*d);U_.append((L_[i],a))
    I=np.array([x for i in range(len(Q)-1) for j in range(8) for x in((i*8+j,i*8+(j+1)%8,i*8+8+j),(i*8+(j+1)%8,i*8+8+(j+1)%8,i*8+8+j))]);V_=np.array(V_);N_=np.array(N_);U_=np.array(U_)
    if ((np.cross(V_[I[:,1]]-V_[I[:,0]],V_[I[:,2]]-V_[I[:,0]])*N_[I[:,0]]).sum(1)).sum()<0: I=I[:,::-1]
    g.add('lead','strap',I,POSITION=V_,NORMAL=unit(N_),TEXCOORD_0=U_,COLOR_0=np.c_[fao(f_body,V_,unit(N_),0.,(.4,1.,2.),.3),0*V_])
    def ribs(node,mat,R_):
        p,n,d,u,c,t=R_.out();u=u*[.1,1];bw=np.zeros(len(p))
        g.add(node,mat,t,POSITION=p,NORMAL=n,_DIR=d,TEXCOORD_0=u,COLOR_0=np.c_[c,bw])
    H,S=strands(r);ribs('hair','hair',H)
    v,t=surf(f_shell,axis(-10.4,10.4,.60*q,[]),axis(2,20,.58*q,[]),axis(-20,13,.60*q,[]));n=fgrad(f_shell,v,.05,0.);X,Y,Z=tohead_n(v);d=unit(np.c_[X,Y,Z]-C0);DK=unit(KNOT+KA*.6-C0);tn=unit(DK-d*(d@DK)[:,None]);inb=np.array([bun(*p)<.08 for p in np.c_[X,Y,Z]])
    j=np.argmin(((np.c_[X,Y,Z][:,None]-COIL[None,:,:3])**2).sum(-1),1);CT=unit(np.gradient(COIL[:,:3],axis=0));tn=np.where(inb[:,None],CT[j],tn);side=np.cross(DK,[0,1.,0.]);side/=np.linalg.norm(side);up=np.cross(side,DK);ang=np.arctan2(d@side,d@up);g.add('hair_cap','hair',t,POSITION=v,NORMAL=n,_DIR=unit(tn)@HR.T,TEXCOORD_0=np.c_[np.where(inb,(np.c_[X,Y,Z]-COIL[j,:3])@KA*1.2+j*.3,ang*9),np.where(inb,j*.4,np.arccos((d@DK).clip(-1,1))*9)],COLOR_0=np.c_[fao(f_body,v,n,0.,(.3,.8,1.8),.30),inb*1.,np.where(inb,1.,np.clip((Y-np.array([hairline(a,c) for a,c in zip(X,Z)]))/1.8,0,1)),0*X])
    # clothes
    @njit(**J)
    def f_jacket(x,y,z,k): return max(jacket(x/JS,(y-JY)/JS,(z+4.)/JS-4.)*JS,-(y+42.))
    @njit(**J)
    def f_collar(x,y,z,k): return collar(x/JS,(y-JY)/JS,(z+4.)/JS-4.)*JS
    for nm,f,ax in(('jacket',f_jacket,(axis(-25,25,.68*q,[]),axis(-42.6,-11,1.1*q,[(-31,-11,.64*q)]),axis(-20,10.5,.75*q,[(-7,11,.66*q)]))),('collar',f_collar,(axis(-11,11,.52*q,[]),axis(-19.5,-5,.42*q,[]),axis(-15,8,.55*q,[])))):
        v,t=surf(f,*ax);n=fgrad(f,v,.10,0.);ao=fao(f_body,v,n,0.,(.3,.8,1.8,3.6,6.),.30);k=v[t].mean(1)[:,1]>-41.8;g.add(nm,'canvas',t[k],POSITION=v,NORMAL=n,COLOR_0=np.c_[ao,ao*0,ao*0,ao*0])
    # rack
    S_=Bag();D_=Bag();E_=Bag()
    for i,B_ in enumerate([SPINE]): a,b,c,u,_,_=pipe(B_,1.0,10);D_.add(a,b,c,u)
    for B_ in RIBS:
        a,b,c,u,_,_=pipe(B_,.62,10);S_.add(a,b,c,u);a,b,c,u,_,_=pipe(B_+[0,-1.75,.25],.34,8);D_.add(a,b,c,u)
        for i in range(1,len(B_)-1,3): a,b,c=bevel((.42,1.35,.62),.14);S_.add(a+B_[i]+[0,-.85,.1],b,c)
        for i in(0,-1): a,b,c=bevel((.62,1.8,.95),.2);D_.add(a+B_[i]+[0,-.85,.1],b,c)
    for i in(3,13):
        for p,q_ in((0,1),(1,2)): a,b,c,u,_,_=pipe(np.linspace(RIBS[p][i],RIBS[q_][i],2),.36,8);S_.add(a,b,c,u)
    for x,y in((-5.2,-15.),(5.2,-15.),(-5.2,-24.),(5.2,-24.)): a,b,c,u,_,_=pipe(np.linspace([x,y,-20.],[x*.9,y+.3,-13.],2),.6,10);D_.add(a,b,c,u)
    for i in range(1,len(SPINE)-1,2): T_=nrm(SPINE[i+1]-SPINE[i-1]);a,b,c=bevel((1.7-.02*abs(i-12),.62,1.25),.25);f=aim(SPINE[i],T_);X_=np.array([1.,0,0]);Zz=np.cross(X_,T_);M_=np.stack([X_,T_,Zz],1);S_.add(a@M_.T+SPINE[i],b@M_.T,c)
    # plugs, hoses, lines
    HO=Bag();HT=[];LI=Bag();C_=[];prt=[]
    def tint(m,ph,sw): return (m,ph,0,sw)
    for hi,c in enumerate(HOSES):
        r_=c[3];p,d,Q=route(c,4.0,56);f=aim(p,d);ph=(hi*.618)%1;w=r_
        S_.add(*(lambda A:(*f(A[0],A[1]),A[2]))(lathe([(0,-.2),(w+.75,-.2),(w+.85,-.05),(w+.85,.45),(w+.70,.6),(w+.42,.62),(w+.42,1.15)])));E_.add(*(lambda A:(*f(A[0],A[1]),A[2]))(lathe([(w+.40,.95),(w+.52,1.0),(w+.52,1.32),(w+.40,1.36)])),c=(1,ph,0,0))
        S_.add(*(lambda A:(*f(A[0],A[1]),A[2]))(lathe([(w+.42,1.2),(w+.78,1.25),(w+.88,1.4),(w+.88,2.25),(w+.72,2.45),(w+.34,2.5)],6 if hi%2 else 14)));D_.add(*(lambda A:(*f(A[0],A[1]),A[2]))(lathe([(w+.32,2.4),(w+.32,4.3),(w+.02,4.75)])))
        full=np.vstack([p+d*np.linspace(2.5,3.6,2)[:,None],Q]);a,b,t,u,T_,Ls=pipe(full,w,10);sw=np.clip((u[:,0]-8)/70,0,1)**1.3;HO.add(a,b,t,u);HT.append(np.repeat(T_,11,0));HO.L[-1]=(*HO.L[-1][:4],np.c_[np.ones(len(a)),np.full(len(a),ph),np.full(len(a),[0,.5,1][hi%3]),sw]);C_.append((full,w))
        for l0 in(11+3*(hi%3),30+5*(hi%2),58):
            i=np.searchsorted(Ls,l0);sw0=np.clip((l0-8)/70,0,1)**1.3;f2=aim(full[i],T_[i]);A=lathe([(w,-.95),(w+.26,-.85),(w+.26,-.3),(w+.16,-.22),(w+.16,.22),(w+.26,.3),(w+.26,.85),(w,.95)],12);S_.add(*f2(A[0],A[1]),A[2],c=(1,ph,0,sw0));A=bevel((.32,.55,.5),.1);S_.add(*f2(A[0]+[w+.42,0,0],A[1]),A[2],c=(1,ph,0,sw0))
        prt.append((p+d*1.1).tolist())
    for li,c in enumerate(LINES):
        p,d,Q=route(c,1.4,52);f=aim(p,d);ph=(li*.618+.3)%1;A=lathe([(0,-.1),(.55,-.1),(.55,.5),(.38,.6),(.38,1.3),(.2,1.5)],12);S_.add(*f(A[0],A[1]),A[2]);full=np.vstack([p+d*.9,Q]);a,b,t,u,T_,Ls=pipe(full,c[3],6);sw=np.clip((u[:,0]-4)/60,0,1)**1.2;LI.add(a,b,t,u);LI.L[-1]=(*LI.L[-1][:4],np.c_[np.ones(len(a)),np.full(len(a),ph),np.full(len(a),li/8),sw]);C_.append((full,c[3]))
    @njit(**J)
    def f_all(x,y,z,k): return min(body(x,y,z,0.),rack(x,y,z,0.))
    for nm,mt,bg in(('rack','steel',S_),('rack_dark','dark',D_),('ports','ember',E_),('hoses','hose',HO),('lines','line',LI)):
        v,n,t,u,c=bg.out();c=c.copy();c[:,0]=fao(f_all,v,n,0.,(.5,1.4,3.2),.33) if nm!='ports' else 1;g.add(nm,mt,t,POSITION=v,NORMAL=n,TEXCOORD_0=u,COLOR_0=c,**(dict(_DIR=np.concatenate(HT)) if nm=='hoses' else {}))
    # clearance
    print('cables clear of her:');lo=9e9
    for i,(Q,w) in enumerate(C_):
        F_=catmull(Q,900);m=(feval(f_body,F_,0.)-w).min();lo=min(lo,m);print(f"  {'hose' if i<len(HOSES) else 'line'} {i:2d} radius {w:.2f}  nearest gap {m:6.2f} cm")
    print('  smallest gap',round(lo,2),'cm')
    bad={}
    for yaw in(CAM['yaw'],-.55,0.,.8,1.0):
        e=eyepos(yaw);k=0
        for Q,w in C_:
            F_=catmull(Q,500);F_=F_[np.linalg.norm(F_-CAM['at'],axis=1)<90]
            for off in np.array([[0,0,0],[0,1,0],[0,-1,0],[1,0,0],[-1,0,0]])*w:
                P=F_+off;R_=P-e;l=np.linalg.norm(R_,axis=1);D=R_/l[:,None];hit=march(f_body,np.tile(e,(len(P),1)),D,100.,310.,0.);onher=(hit<300)&(np.abs(feval(f_body,np.tile(e,(len(P),1))+D*hit[:,None],0.))<.02);k+=int((onher&(l<hit)).sum())
        bad[yaw]=k
    print('  samples drawn in front of her, by camera turn (radians):',bad)
    for nm,d in zip(('skin_colour','skin_relief'),paint()): g.image(nm,d)
    g.J['materials'][0]['pbrMetallicRoughness']['baseColorTexture']=dict(index=0)
    R4=np.eye(4);R4[:3,:3]=HR.T/HS;R4[:3,3]=(np.array(PIV)-HR.T@np.array(PIV)/HS)/10
    g.save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/models/netrunner.glb'),dict(toHead=R4.T.ravel().round(6).tolist(),pivot=[q_/10 for q_ in PIV],ports=(np.array(prt)/10).round(4).ravel().tolist(),map=[TZ/10,TY0/10,TY1/10],cloth=[JS,JY/10],cam=dict(yaw=CAM['yaw'],pitch=CAM['pitch'],dist=CAM['dist']/10,at=[q_/10 for q_ in CAM['at']],fov=CAM['fov'])))
if __name__=='__main__':
    ARG=[a for a in sys.argv[1:] if not a.startswith('--')];m=ARG[0] if ARG else 'build'
    if m=='clay': s=19.;c=(0,-1.2,1.);shot(clay,'clay',[(0,0,s,*c),(.65,0,s,*c),(1.571,0,s,*c)])
    if m=='zoom': shot(clay,'zoom',[(0,0,36,0,-4,3),(.47,.0,36,0,-4,3),(1.571,0,36,0,-4,5)],560,680,k=float(ARG[1]) if len(ARG)>1 else 0.)
    if m=='ear': shot(clay,'ear',[(1.2,0,70,6.,-1.5,-1),(1.9,.0,70,6,-1.5,-1),(0,.0,70,6,-1.5,-1)],420,540)
    if m=='body': s=11.;c=(0,-9,0);shot(clay,'body',[(0,0,s,*c),(.45,0,s,*c),(1.4,0,s,*c)],560,560,k=1.)
    if m=='count':
        v,t=surf(f_skin,axis(-8.6,8.6,.42,[(-4.9,4.9,.105)]),axis(-19,12,.42,[(-8.6,2.3,.10),(-.9,1.1,.075),(-7.7,-5.9,.075)]),axis(-11,12,.42,[(5.2,11.5,.115),(-3.,1.,.2)]));print('skin',len(v),len(t))
        v,t=surf(f_cloth,axis(-29,29,.42,[]),axis(-37,-5,.42,[]),axis(-20,12,.5,[(-6,12,.42)]));print('cloth',len(v),len(t))
        v,t=surf(f_shell,axis(-8.6,8.6,.36,[]),axis(2,17,.36,[]),axis(-11.5,10,.36,[]));print('shell',len(v),len(t))
    if m=='paint': paint()
    if m=='build': build(float(ARG[1]) if len(ARG)>1 else 1.)
