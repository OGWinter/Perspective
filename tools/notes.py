"""Replays tracks.py without sound and keeps what a pianist would play: [start, length, midi, hand] in 1/100 s."""
import re,json,os,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
src=open(HERE+'tracks.py').read().replace("print(moonlight());rap();punk();train()","")
exec(src)
class NoteArr(np.ndarray): pass
def note(bank,prog,key,vel,dur,rel=None):
    a=np.zeros((1,2),np.float32).view(NoteArr);a.m=(bank,prog,key,vel,dur);return a
s.note=note;EV=[]
def add(z,t,x,g=1):
    if hasattr(x,'m'): EV.append((max(t,0),)+x.m)
Mix.add=add
def save(*a,**k):pass
def reverb(x,*a,**k): return np.zeros((len(x)+SR*6,2),np.float32)
np.seterr(all='ignore');out={}
def take(name,fn,pick):
    EV.clear();fn();seen={};R=[]
    for t,b,p,k,v,d in sorted(EV,key=lambda e:e[0]):
        q=pick(b,p,k,v)
        if q is None: continue
        k,h=q
        if t-seen.get((k,h),-9)<.045: continue
        seen[(k,h)]=t;R+=[round(t*100),max(6,round(min(d,2.2)*100)),k,h]
    out[name]=R;print(name,len(R)//4)
take('moonlight',moonlight,lambda b,p,k,v:(k,0 if v==50 else 1) if b==0 and p==0 else None)
take('brick-phone',rap,lambda b,p,k,v:None if b else (k,0) if p==0 else (k,1) if p==4 else None)
take('riot-grid',punk,lambda b,p,k,v:None if b else (k+12,0) if p==34 else (k+12,1) if p==30 else None)
take('last-train',train,lambda b,p,k,v:None if b else (k+12,0) if p==38 else (k,1) if p==81 else None)
json.dump(out,open(HERE+'../public/audio/notes.json','w'),separators=(',',':'));print(os.path.getsize(HERE+'../public/audio/notes.json'))
