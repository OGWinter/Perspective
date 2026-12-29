import numpy as np,json,struct,cv2,numba as nb
@nb.njit(fastmath=True)
def ras(P,N,C,T,zb,im,L):
    H,W=zb.shape
    for k in range(len(T)):
        a,b,c=P[T[k,0]],P[T[k,1]],P[T[k,2]];ar=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(ar)<1e-9:continue
        for y in range(max(0,int(min(a[1],b[1],c[1]))),min(H-1,int(max(a[1],b[1],c[1]))+1)+1):
            for x in range(max(0,int(min(a[0],b[0],c[0]))),min(W-1,int(max(a[0],b[0],c[0]))+1)+1):
                w0=((b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x))/ar;w1=((c[0]-x)*(a[1]-y)-(c[1]-y)*(a[0]-x))/ar;w2=1-w0-w1
                if w0<0 or w1<0 or w2<0:continue
                z=w0*a[2]+w1*b[2]+w2*c[2]
                if z<=zb[y,x]:continue
                zb[y,x]=z;q=w0*N[T[k,0]]+w1*N[T[k,1]]+w2*N[T[k,2]];l=max(0.,q[0]*L[0]+q[1]*L[1]+q[2]*L[2])
                for i in range(3): im[y,x,i]=(.22+.85*l)*(w0*C[T[k,0],i]+w1*C[T[k,1],i]+w2*C[T[k,2],i])

def load(f):
    d=open(f,'rb').read();n=struct.unpack('<I',d[12:16])[0];return json.loads(d[20:20+n]),d[28+n:]
def view(f,out,cams,W=640,H=760,skip=(),L=(-.45,.55,.70),hide=()):
    """cams: (yaw,pitch,scale,cx,cy,cz)"""
    J,B=load(f);ims=[]
    for yaw,pit,sc,cx,cy,cz in cams:
        zb=np.full((H,W),-1e9);im=np.full((H,W,3),.25);c,s=np.cos(yaw),np.sin(yaw);R=np.array([[c,0,-s],[0,1,0],[s,0,c]]);c,s=np.cos(pit),np.sin(pit);R=np.array([[1,0,0],[0,c,-s],[0,s,c]])@R
        for nd in J['nodes']:
            if any(nd['name'].startswith(h) for h in hide): continue
            M=np.array(nd.get('matrix',np.eye(4).ravel())).reshape(4,4).T
            for p in J['meshes'][nd['mesh']]['primitives']:
                def A(i,t,w):
                    a=J['accessors'][i];o=J['bufferViews'][a['bufferView']]['byteOffset'];return np.frombuffer(B,t,a['count']*w,o).reshape(-1,w)
                m=J['materials'][p['material']]
                if m['name'] in skip: continue
                at=p['attributes'];v=A(at['POSITION'],'<f4',3)@M[:3,:3].T+M[:3,3];v=(v-np.array([cx,cy,cz]))@R.T;nn=A(at['NORMAL'],'i1',4)[:,:3]/127.@M[:3,:3].T;nn=nn/np.maximum(np.linalg.norm(nn,axis=1),1e-9)[:,None]@R.T;ao=A(at['COLOR_0'],'u1',4)[:,:1]/255.;t=A(p['indices'],'<u2' if J['accessors'][p['indices']]['componentType']==5123 else '<u4',1).reshape(-1,3).astype(np.int64)
                P=np.stack([v[:,0]*sc+W/2,-v[:,1]*sc+H/2,v[:,2]*sc],-1);ras(P,nn,ao*np.array(m['pbrMetallicRoughness']['baseColorFactor'][:3])[None,::-1],t,zb,im,np.array(L))
        ims.append(im)
    cv2.imwrite(out,(np.clip(np.hstack(ims),0,1)**(1/2.2)*255).astype('u1'))
