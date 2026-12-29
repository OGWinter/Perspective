"""Height maps of what pushes at the wall from the other side: two faces and a hand. 224x224 bytes each, nearest = 255."""
import os
from head import *
import json,base64,cv2
from scipy.ndimage import gaussian_filter
N=224
def relief(f,span,zhi,zlo,blur=.8):
    u=np.linspace(-1,1,N,dtype=np.float32)*span[0];w=np.linspace(-1,1,N,dtype=np.float32)*span[1]+span[2];X,Y=np.meshgrid(u,w);z=np.full(X.shape,zhi,np.float32);hit=np.zeros(X.shape,bool)
    for _ in range(140): d=f(np.stack([X,Y,z],-1));hit|=d<.003;z=np.where(hit,z,z-d*.8);z=np.maximum(z,zlo)
    h=np.clip((np.where(hit,z,zlo)-zlo)/(zhi-zlo),0,1);return gaussian_filter(h,blur)
def scream(p):
    q=p.copy();lw=np.clip((-.33-p[...,1])/.25,0,1);q[...,1]=p[...,1]+.20*lw*lw*(3-2*lw);d=soft(q);s=sym(p)
    d=ss(d,ell(p,(0,-.47,.76),(.125,.185,.26)),.05);d=ss(d,ell(s,(.215,.045,.80),(.115,.072,.20)),.06);return su(d,cap(s,(.10,.235,.70),(.33,.165,.60),.030,.020),.07)
def hollow(p): s=sym(p);d=soft(p);return ss(d,ell(s,(.215,.040,.79),(.120,.060,.16)),.05)
def hand(p):
    """Right hand pressed flat against the inside of the wall, fingers spread."""
    d=ell(p,(0,-.10,0),(.27,.30,.10));d=su(d,ell(p,(-.17,-.20,.03),(.13,.18,.10)),.07)
    for a,b,c,r in(((-.20,.10,.0),(-.30,.42,.035),(-.345,.68,.03),.066),((-.065,.16,.0),(-.085,.54,.04),(-.095,.83,.03),.070),((.075,.15,.0),(.11,.50,.035),(.135,.77,.03),.066),((.195,.07,.0),(.28,.34,.025),(.335,.55,.02),.056),((-.20,-.20,.02),(-.43,.0,.05),(-.60,.16,.05),.070)):
        d=su(d,su(cap(p,a,b,r*1.06,r*.94),cap(p,b,c,r*.94,r*.80),.02),.045);d=su(d,ell(p,(c[0],c[1],c[2]+.02),(r*.82,r*.95,r*.8)),.02)
    return su(d,cap(p,(0,-.35,-.02),(.02,-1.1,-.08),.150,.165),.10)
M=[relief(scream,(.80,1.02,0.04),.92,-.10),relief(hollow,(.80,1.02,0.04),.92,-.10),relief(hand,(.92,1.02,-.05),.16,-.10,.9)]
json.dump([base64.b64encode((np.concatenate(M)*255).round().astype(np.uint8).tobytes()).decode()],open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/models/shapes.json'),'w'))
cv2.imwrite('../shots/shapes.png',(np.hstack([m[::-1] for m in M])*255).astype('u1'))
