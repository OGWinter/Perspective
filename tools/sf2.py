"""Plays notes from a General MIDI SoundFont. Set SOUNDFONT=/path/to/file.sf2 if yours is somewhere else."""
import os, struct, numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
SR=44100
class SF2:
    def __init__(s,p=os.environ.get('SOUNDFONT','/usr/share/sounds/sf2/TimGM6mb.sf2')):
        d=open(p,'rb').read(); s.c={}
        def walk(a,b):
            while a<b-8:
                i=d[a:a+4]; n=struct.unpack('<I',d[a+4:a+8])[0]
                if i in(b'LIST',b'RIFF'): walk(a+12,a+8+n)
                else: s.c[i]=d[a+8:a+8+n]
                a+=8+n+(n&1)
        walk(0,len(d))
        s.smp=np.frombuffer(s.c[b'smpl'],'<i2').astype(np.float32)/32768
        T=lambda k,f:[struct.unpack(f,s.c[k][i:i+struct.calcsize(f)]) for i in range(0,len(s.c[k])//struct.calcsize(f)*struct.calcsize(f),struct.calcsize(f))]
        s.phdr=T(b'phdr','<20sHHHIII');s.pbag=T(b'pbag','<HH');s.pgen=T(b'pgen','<HH')
        s.inst=T(b'inst','<20sH');s.ibag=T(b'ibag','<HH');s.igen=T(b'igen','<HH');s.shdr=T(b'shdr','<20sIIIIIBbHH');s.cache={}
    def gens(s,bag,gen,a,b):
        out=[];g0={}
        for i in range(a,b):
            g=dict(gen[bag[i][0]:bag[i+1][0]]) if bag[i+1][0]>bag[i][0] else {}
            term=41 if gen is s.pgen else 53
            if term not in g:
                if i==a: g0=g
                continue
            out.append({**g0,**g})
        return out
    def zones(s,bank,prog):
        k=(bank,prog)
        if k in s.cache: return s.cache[k]
        r=[]
        for i,p in enumerate(s.phdr[:-1]):
            if p[1]==prog and p[2]==bank:
                for pg in s.gens(s.pbag,s.pgen,p[3],s.phdr[i+1][3]):
                    ii=pg[41]
                    for ig in s.gens(s.ibag,s.igen,s.inst[ii][1],s.inst[ii+1][1]): r.append((pg,ig))
        s.cache[k]=r;return r
    def note(s,bank,prog,key,vel,dur,rel=None):
        sg=lambda v:v-65536 if v>32767 else v
        L=int((dur+(rel or 1.5)+.05)*SR);out=np.zeros((L,2),np.float32);hit=False
        for pg,ig in s.zones(bank,prog):
            ok=True
            for g in(pg,ig):
                for q,v in((43,key),(44,vel)):
                    if q in g and not (g[q]&255)<=v<=(g[q]>>8): ok=False
            if not ok: continue
            h=s.shdr[ig[53]];st,en,l0,l1,sr,rk,cor=h[1:8]
            st+=sg(ig.get(0,0));l0+=sg(ig.get(2,0));l1+=sg(ig.get(3,0))
            rk=ig.get(58,rk); rk=h[6] if rk>127 else rk
            cents=(key-rk)*ig.get(56,100)+cor+sg(ig.get(52,0))+100*sg(ig.get(51,0))+sg(pg.get(52,0))+100*sg(pg.get(51,0))
            step=2**(cents/1200)*sr/SR
            pos=st+np.arange(L)*step
            if ig.get(54,0)&1 and l1>l0+4: pos=np.where(pos>=l1,l0+np.mod(pos-l0,l1-l0),pos)
            alive=pos<en-2; pos=np.minimum(pos,en-2);i=pos.astype(np.int64);f=(pos-i).astype(np.float32)
            x=(s.smp[i]*(1-f)+s.smp[i+1]*f)*alive
            t=np.arange(L)/SR;tc=lambda g,d:2**(sg(ig.get(g,d))/1200)
            at=max(tc(34,-12000),.001);ho=tc(35,-12000);de=max(tc(36,-12000),.001);su=ig.get(37,0)/10
            db=np.clip((t-at-ho)/de,0,1)*min(su,100);env=np.minimum(t/at,1)*10**(-db/20)
            r=rel or max(tc(38,-12000),.05);env*=np.where(t>dur,np.exp(-(t-dur)/r*5),1)
            x=x*env*10**(-(sg(ig.get(48,0))+sg(pg.get(48,0)))*.4/200)*(vel/127)**1.7
            pan=(sg(ig.get(17,0))+sg(pg.get(17,0)))/1000
            out[:,0]+=x*np.sqrt(max(0,.5-pan));out[:,1]+=x*np.sqrt(max(0,.5+pan));hit=True
        return out
def reverb(x,t=2.5,wet=.25,seed=1,dark=3000):
    r=np.random.default_rng(seed);n=int(t*SR);ir=r.standard_normal((n,2))*np.exp(-np.arange(n)/SR*6.9/t)[:,None]
    ir=sosfilt(butter(1,dark,fs=SR,output='sos'),ir,axis=0);ir[:int(.012*SR)]=0;ir/=np.sqrt((ir**2).sum(0))
    y=np.stack([fftconvolve(x[:,c],ir[:,c]) for c in(0,1)],1)
    o=np.zeros_like(y);o[:len(x)]=x*(1-wet*.4);return o+y*wet
def save(name,x,peak=.86,kb=112):
    import subprocess
    x=x/np.abs(x).max()*peak
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-codec:a','libmp3lame','-b:a',f'{kb}k','-map_metadata','-1',name],input=x.astype('<f4').tobytes(),check=True)
