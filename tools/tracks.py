from sf2 import *
import re,os
s=SF2(); rng=np.random.default_rng(7)
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def m(n):
    a=re.match(r'([A-G])(#|b)?(-?\d)',n);return N[a[1]]+{'#':1,'b':-1,None:0}[a[2]]+12*(int(a[3])+1)
class Mix:
    def __init__(z,sec): z.b=np.zeros((int(sec*SR)+SR*4,2),np.float32)
    def add(z,t,x,g=1):
        i=int(max(t,0)*SR);e=min(len(z.b),i+len(x));z.b[i:e]+=x[:e-i]*g
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
OUT=HERE+'../public/audio/'
def moonlight():
    q=60/54; B=4*q
    bars=[]  # bass, triplets, melody
    A=lambda *a:[x.split() for x in a]
    one=lambda x:A(x,x,x,x)
    m1=(['C#2 C#3',0,4],),one('G#3 C#4 E4'),[]
    m2=(['B1 B2',0,4],),one('G#3 C#4 E4'),[]
    m3=(['A1 A2',0,2],['F#1 F#2',2,2]),A('A3 C#4 E4','A3 C#4 E4','A3 D4 F#4','A3 D4 F#4'),[]
    m4=(['G#1 G#2',0,2],['G#1 G#2',2,2]),A('G#3 C4 F#4','G#3 C#4 E4','G#3 C#4 D#4','F#3 C4 D#4'),[]
    pick=[('G#4',3,.75),('G#4',3.75,.25)]
    m5=(['C#2 G#2 C#3',0,4],),A('E3 G#3 C#4','G#3 C#4 E4','G#3 C#4 E4','G#3 C#4 E4'),pick
    m6=(['C2 G#2 C3',0,4],),one('G#3 D#4 F#4'),[('G#4',0,3)]+pick
    m7=(['C#2 C#3',0,2],['F#1 F#2',2,2]),A('G#3 C#4 E4','G#3 C#4 E4','A3 C#4 F#4','A3 C#4 F#4'),[('G#4',0,2),('A4',2,2)]
    m8=(['B1 B2',0,2],['B1 B2',2,2]),A('G#3 B3 E4','G#3 B3 E4','A3 B3 D#4','A3 B3 D#4'),[('G#4',0,2),('F#4',2,1),('B4',3,1)]
    m9=(['E2 E3',0,4],),one('G#3 B3 E4'),[('E4',0,4)]
    end=(['C#2 G#2 C#3',0,4],),A('E3 G#3 C#4','G#3 C#4 E4','G#3 C#4 E4','G#3 C#4 E4'),[]
    seq=[m1,m2,m3,m4,m5,m6,m7,m8,m9,m4,m5,m6,m7,m8,m9,m4,end]
    X=Mix(len(seq)*B+4);S=Mix(len(seq)*B+4);t=.25
    for k,(bs,tr,me) in enumerate(seq):
        slow=1+(.10 if k in(8,15) else 0)+(.18 if k==16 else 0); qq=q*slow
        for ch,o,d in bs:
            for n in ch.split(): X.add(t+o*qq+rng.normal(0,.004),s.note(0,0,m(n),50,d*qq*1.02,1.2),.95)
            if k>=9:
                for n in ch.split()[:1]: S.add(t+o*qq,s.note(0,48,m(n)+12,46,d*qq,1.2),.10)
        for bi,b in enumerate(tr):
            for j,n in enumerate(b):
                X.add(t+(bi+j/3)*qq+rng.normal(0,.007),s.note(0,0,m(n),int(37+3*(j==0)+rng.normal(0,2)),(4-bi-j/3)*qq*.55+.35,.9),.9)
            if k>=9:
                for n in b[:2]: S.add(t+bi*qq,s.note(0,52,m(n),44,qq,1.0),.05)
        for n,o,d in me: X.add(t+o*qq,s.note(0,0,m(n),64,d*qq*1.05,1.4),1.15)
        t+=4*qq
    x=X.b+S.b; x=x[:int((t+2.2)*SR)]
    x=sosfilt(butter(1,3800,fs=SR,output='sos'),x,axis=0);x=reverb(x,3.8,.42,dark=2400)[:int((t+3.2)*SR)]
    f=int(1.6*SR);x[-f:]*=np.linspace(1,0,f)[:,None]**1.5;save(OUT+'moonlight.mp3',x);return t
def drums(X,t,k,v,g=1,kit=16): X.add(t,s.note(128,kit,k,v,.4,.6),g)
def tape(x,a=.0012,r=.7):
    n=len(x);p=np.arange(n)+np.sin(np.arange(n)/SR*2*np.pi*r)*a*SR+a*SR;p=np.clip(p,0,n-2);i=p.astype(int);f=(p-i)[:,None].astype(np.float32);return x[i]*(1-f)+x[i+1]*f
def rap():
    bpm=84;q=60/bpm;bars=22;X=Mix(bars*4*q);D=Mix(bars*4*q);L=Mix(bars*4*q)
    ch=[['F3','Ab3','C4','Eb4'],['Db3','F3','Ab3','C4'],['Bb2','Db3','F3','Ab3'],['C3','E3','Bb3','Db4']]
    ro=['F1','Db1','Bb0','C1']
    hook=[(0,'C5',.5),(.75,'Eb5',.5),(1.5,'F5',.75),(2.5,'Eb5',.4),(3,'C5',.75)],[(0,'Ab4',.5),(.75,'C5',.5),(1.5,'Eb5',1),(3,'C5',.5)],[(0,'Bb4',.5),(.75,'Db5',.5),(1.5,'F5',.75),(2.5,'Db5',.75)],[(0,'C5',.5),(.75,'E5',.5),(1.5,'G5',.5),(2.25,'E5',.5),(3,'Bb4',.75)]
    for b in range(bars):
        T=b*4*q;c=b%4
        for st in(0,1.5,2.75):
            for n in ch[c]: X.add(T+st*q,s.note(0,0,m(n),70 if st==0 else 54,q*.9,.35),.8)
        if b>=2:
            for o,n,d in hook[c]: X.add(T+o*q,s.note(0,52,m(n),72,d*q,.15),.30);X.add(T+o*q,s.note(0,4,m(n),58,d*q,.3),.35)
        if b>=4 and b<bars-1:
            for o in(0,.75,2.5)+((3.5,) if c==3 else ()): drums(D,T+o*q,36,118,1.5)
            for o in(1,3): drums(D,T+o*q,38,112,1.05);drums(D,T+o*q+.012,39,92,.6,25)
            for i in range(8):
                sw=.06*q if i%2 else 0;drums(D,T+i*.5*q+sw,42,int(70+22*(i%2==0)),.42)
            if c in(1,3):
                for i in range(6): drums(D,T+(3+i/6)*q,42,55+i*7,.35)
            for o,d in((0,1.4),(2.5,1.2)):
                n=int((d*q+.25)*SR);tt=np.arange(n)/SR;f=440*2**((m(ro[c])+12-69)/12)
                ph=2*np.pi*np.cumsum(f*(1+1.2*np.exp(-tt*38)))/SR
                w=np.tanh(np.sin(ph)*1.9)*np.exp(-tt*1.3)*np.clip((d*q+.2-tt)/.08,0,1);L.add(T+o*q,np.stack([w,w],1).astype(np.float32),.15)
    x=sosfilt(butter(1,[140,3000],'band',fs=SR,output='sos'),X.b,axis=0);x=tape(x);x=reverb(x,1.2,.18,3)[:len(D.b)]
    hiss=rng.standard_normal(D.b.shape).astype(np.float32)*.0007;y=x*1.5+D.b+L.b+hiss
    y=np.tanh(y/np.abs(y).max()*2.0);n=int((bars*4*q+1.5)*SR);y=y[:n];y[-SR:]*=np.linspace(1,0,SR)[:,None];save(OUT+'brick-phone.mp3',y)
def punk():
    bpm=178;q=60/bpm;P=lambda r:[r,r+7,r+12]
    V=[40,40,43,45];C=[45,43,40,38];secs=[('i',4),('v',8),('c',8),('v',8),('c',8),('b',4),('c',8)];tot=sum(n for _,n in secs);G=Mix(tot*4*q);D=Mix(tot*4*q)
    b=0
    for name,n in secs:
        for k in range(n):
            T=b*4*q;r=(V if name in'iv' else C)[(k//(1 if name=='c' else 2))%4]
            if name=='b': r=[40,41][k//2]
            for i in range(8):
                if name=='b' and i%4: continue
                d=q*(1.9 if name=='b' else .46 if name=='c' else .30);v=int(108+rng.normal(0,5)-(0 if i%2==0 else 12))
                for nn in P(r)[: (2 if name=='v' else 3)]:
                    G.add(T+i*.5*q+rng.normal(0,.003),s.note(0,30,nn,v,d,.06),.5*np.array([1.25,.45],np.float32));G.add(T+i*.5*q+.011+rng.normal(0,.004),s.note(0,29,nn+(12 if name=='c' else 0),v,d,.06),.55*np.array([.45,1.25],np.float32))
                G.add(T+i*.5*q,s.note(0,34,r-12,112,d,.05),.95)
            if name=='c':
                lead=[64,67,69,67,64,62,64,67][k%8];G.add(T,s.note(0,30,lead+12,84,q*2.6,.2),.30);G.add(T+3*q,s.note(0,30,lead+14,80,q*.8,.1),.28)
            for i in range(8):
                drums(D,T+i*.5*q,46 if name=='c' else 42,96 if i%2==0 else 74,.5,0)
            if name=='i' and k<2:pass
            elif name=='b':
                drums(D,T,36,120,1.2);[drums(D,T+(2+j*.25)*q,38 if j%2 else 45,96+3*j,.9) for j in range(8)]
            else:
                for o in(0,1.5,2,2.5) if name!='c' else (0,.5,2,2.5): drums(D,T+o*q,36,118,1.15)
                for o in(1,3): drums(D,T+o*q,38,122,1.2)
            if k==0: drums(D,T,49,112,.8,0)
            if k==n-1 and name!='b': [drums(D,T+(3+j*.25)*q,[38,38,45,41][j],115,1) for j in range(4)]
            b+=1
    T=b*4*q
    for nn in P(40): G.add(T,s.note(0,30,nn,115,2.2,.5),.7)
    drums(D,T,49,120,.9,0);drums(D,T,36,120,1.2)
    g=np.tanh(sosfilt(butter(2,[75,5200],'band',fs=SR,output='sos'),G.b,axis=0)*7)/3.4
    y=reverb(g+D.b*1.15,.7,.12,5,6000)[:int((T+3)*SR)];y=np.tanh(y/np.abs(y).max()*2.4);y[-SR:]*=np.linspace(1,0,SR)[:,None];save(OUT+'riot-grid.mp3',y)
def train():
    bpm=100;q=60/bpm;bars=28;X=Mix(bars*4*q);D=Mix(bars*4*q)
    ch=[['A2','E3','G3','C4','B4'],['F2','C3','E3','A3','G4'],['C3','G3','B3','E4','D5'],['E2','B2','G3','D4','F#4']]
    bass=['A1','F1','C2','E1'];mel=[(0,'E5',1.5),(1.5,'D5',.5),(2,'B4',1.5)],[(0,'C5',1),(1,'A4',.5),(1.5,'G4',2)],[(0,'E5',1.5),(1.5,'G5',.5),(2,'D5',1.5)],[(0,'B4',1),(1,'D5',.5),(1.5,'F#5',2)]
    for b in range(bars):
        T=b*4*q;c=(b//1)%4;C=ch[c]
        for n in C[1:]: X.add(T,s.note(0,89,m(n),66,4*q,1),.30)
        arp=[C[1],C[2],C[3],C[4],C[3],C[2],C[4],C[3]]
        if b>=2:
            for i in range(16): X.add(T+i*.25*q,s.note(0,81,m(arp[i%8])+(12 if i%4==3 else 0),int(44+min(b,16)*1.6),q*.18,.08),.16*np.array([1.2,.5] if i%2 else [.5,1.2],np.float32))
        if 6<=b<bars-2:
            for i in range(8): X.add(T+i*.5*q,s.note(0,38,m(bass[c])+(12 if i%4==3 else 0),100,q*.38,.06),.55)
            for o in range(4): drums(D,T+o*q,36,116,1.3,24)
            for o in(1,3): drums(D,T+o*q,40,104,.9,24)
            for i in range(8): drums(D,T+(i+.5)*.5*q,42,72 if i%2 else 88,.35,25)
        if 10<=b<18 or 20<=b<bars-2:
            for o,n,d in mel[c]: X.add(T+o*q,s.note(0,90,m(n),84,d*q,.35),.42)
    y=reverb(X.b,2.6,.34,9,5200)[:len(D.b)]+D.b*.9
    n=int((bars*4*q+1.8)*SR);y=np.tanh(y/np.abs(y).max()*1.7)[:n];f=int(3*SR);y[-f:]*=np.linspace(1,0,f)[:,None];save(OUT+'last-train.mp3',y)
print(moonlight());rap();punk();train()
