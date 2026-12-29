"""Sculpting kit: signed-distance shapes, meshing, sweeps, ambient occlusion and a small glTF writer."""
import numpy as np, json, struct
from skimage.measure import marching_cubes
V=lambda *a:np.array(a,np.float32)
ln=lambda p:np.sqrt((p*p).sum(-1))
def ell(p,c,r):
    q=p-V(*c);r=V(*r);k0=ln(q/r);k1=ln(q/(r*r));return k0*(k0-1)/np.maximum(k1,1e-6)
sph=lambda p,c,r:ln(p-V(*c))-r
def cap(p,a,b,r0,r1=None):
    a,b=V(*a),V(*b);ab=b-a;t=np.clip(((p-a)@ab)/(ab@ab),0,1);r1=r0 if r1 is None else r1
    return ln(p-a-t[...,None]*ab)-(r0+(r1-r0)*t)
def box(p,c,h,r=0):
    q=np.abs(p-V(*c))-V(*h)+r;return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def cyl(p,c,r,h,ax=1,e=.01):
    q=p-V(*c);o=[i for i in range(3) if i!=ax];d=np.stack([np.sqrt(q[...,o[0]]**2+q[...,o[1]]**2)-r,np.abs(q[...,ax])-h],-1)+e
    return np.minimum(d.max(-1),0)+ln(np.maximum(d,0))-e
def su(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def ss(a,b,k): return -su(-a,b,k)
def si(a,b,k): return -su(-a,-b,k)
def sym(p): q=p.copy();q[...,0]=np.abs(q[...,0]);return q
def rot(ax,a):
    c,s=np.cos(a),np.sin(a);i,j=[(1,2),(2,0),(0,1)][ax];M=np.eye(3);M[i,i]=M[j,j]=c;M[i,j]=-s;M[j,i]=s;return M
def mesh(f,lo,hi,h):
    ax=[np.arange(l,u+h,h,dtype=np.float32) for l,u in zip(lo,hi)];P=np.stack(np.meshgrid(*ax,indexing='ij'),-1)
    d=np.concatenate([f(P[i:i+12]) for i in range(0,len(P),12)]);v,t,_,_=marching_cubes(d,0,spacing=(h,h,h));v=(v+V(*lo)).astype(np.float32)
    # one pull onto the true surface removes the grid's stair-steps
    n=grad(f,v,h*.35);v=v-n*np.clip(f(v),-h*.5,h*.5)[:,None];return v.astype(np.float32),t[:,::-1].copy()
def grad(f,v,e=.004):
    n=np.stack([f(v+V(*(e*(np.arange(3)==i))))-f(v-V(*(e*(np.arange(3)==i)))) for i in range(3)],-1);return (n/np.maximum(ln(n),1e-9)[:,None]).astype(np.float32)
def ao(v,n,scene,steps=((.03,1.),(.08,.8),(.17,.6),(.32,.45)),k=.42):
    o=np.zeros(len(v))
    for i,w in steps: o+=w*np.clip((i-scene(v+n*i))/i,0,1)
    return np.clip(1-o*k,.08,1)
def catmull(P,m):
    P=np.array(P,float);P=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]);o=[]
    for x in np.linspace(0,len(P)-3,m):
        i=min(int(x),len(P)-4);f=x-i;a,b,c,d=P[i:i+4];o.append(.5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f**3))
    return np.array(o)
def tube(pts,r,ns=8,seg=60,cuff=0,raw=False):
    Q=np.array(pts,float) if raw else catmull(pts,seg);seg=len(Q);T=np.gradient(Q,axis=0);T/=ln(T)[:,None];u=np.cross(T[0],[.3,.2,1.]);u/=np.linalg.norm(u);vs=[];nn=[];us=[]
    R=np.broadcast_to(r,(seg,)) if np.ndim(r) else np.full(seg,r);R=R.copy()
    if cuff: R[np.arange(seg)%cuff<2]*=1.35
    for i in range(seg):
        u=u-T[i]*(u@T[i]);u/=np.linalg.norm(u);w=np.cross(T[i],u)
        for j in range(ns): a=j/ns*2*np.pi;n=u*np.cos(a)+w*np.sin(a);vs.append(Q[i]+n*R[i]);nn.append(n);us.append(i/(seg-1))
    I=[]
    for i in range(seg-1):
        for j in range(ns): a=i*ns+j;b=i*ns+(j+1)%ns;I+=[[a,b,a+ns],[b,b+ns,a+ns]]
    return np.array(vs,np.float32),np.array(nn,np.float32),np.array(I),np.array(us)
def merge(L):
    v=[];n=[];t=[];u=[];o=0
    for a,b,c,d in L: v.append(a);n.append(b);t.append(c+o);u.append(d);o+=len(a)
    return np.concatenate(v),np.concatenate(n),np.concatenate(t),np.concatenate(u)
GRID=2048.   # power of two: short mantissas, so the file zips well
class Glb:
    def __init__(s,mats,gen): s.J=dict(asset=dict(version='2.0',generator=gen),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[dict(name=k,pbrMetallicRoughness=dict(baseColorFactor=[*c,1],metallicFactor=m,roughnessFactor=r)) for k,(c,m,r) in mats.items()],accessors=[],bufferViews=[],buffers=[]);s.B=bytearray();s.m=list(mats);s.idx={};s.tri=0
    def acc(s,a,ct,ty,tgt,norm=False,mm=False):
        while len(s.B)%4:s.B.append(0)
        s.J['bufferViews'].append(dict(buffer=0,byteOffset=len(s.B),byteLength=a.nbytes,target=tgt,**({'byteStride':a.shape[1]*a.itemsize} if a.ndim>1 else {})));s.B.extend(a.tobytes());d=dict(bufferView=len(s.J['bufferViews'])-1,componentType=ct,count=len(a),type=ty)
        if norm:d['normalized']=True
        if mm:d['min']=a.min(0).tolist();d['max']=a.max(0).tolist()
        s.J['accessors'].append(d);return len(s.J['accessors'])-1
    def put(s,node,mat,v,n,t,a=None,u=None,M=None):
        used=np.unique(t);mp=np.zeros(len(v),np.int64);mp[used]=np.arange(len(used));t=mp[t];v=(np.round(v[used]*GRID)/GRID).astype('<f4');n=n[used];a=np.ones(len(v)) if a is None else np.asarray(a)[used];s.tri+=len(t)
        n8=np.zeros((len(v),4),np.int8);n8[:,:3]=np.round(n*127);c8=np.full((len(v),4),255,np.uint8);c8[:,:3]=np.round(a*255)[:,None]
        at=dict(POSITION=s.acc(v,5126,'VEC3',34962,mm=True),NORMAL=s.acc(n8,5120,'VEC3',34962,True),COLOR_0=s.acc(c8,5121,'VEC4',34962,True))
        if u is not None:
            u=np.asarray(u)[used];at['TEXCOORD_0']=s.acc((u if u.ndim>1 else np.stack([u,0*u],-1)).astype('<f4'),5126,'VEC2',34962)
        ix=t.astype('<u2' if len(v)<65536 else '<u4').ravel();pr=dict(attributes=at,indices=s.acc(ix,5123 if len(v)<65536 else 5125,'SCALAR',34963),material=s.m.index(mat))
        if node not in s.idx:
            s.J['meshes'].append(dict(name=node,primitives=[]));nd=dict(name=node,mesh=len(s.J['meshes'])-1)
            if M is not None: nd['matrix']=np.asarray(M,float).T.ravel().round(6).tolist()
            s.J['nodes'].append(nd);s.J['scenes'][0]['nodes'].append(len(s.J['nodes'])-1);s.idx[node]=len(s.J['meshes'])-1
        s.J['meshes'][s.idx[node]]['primitives'].append(pr)
    def save(s,path,extras=None):
        if extras: s.J['extras']=extras
        while len(s.B)%4:s.B.append(0)
        s.J['buffers']=[dict(byteLength=len(s.B))];j=json.dumps(s.J,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
        open(path,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(s.B))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(s.B),b'BIN\0')+s.B);print(path,'tris',s.tri,'MB',round(len(s.B)/1e6,2))
def M4(R=None,t=(0,0,0),s=1): M=np.eye(4);M[:3,:3]=(np.eye(3) if R is None else R)*s;M[:3,3]=t;return M
