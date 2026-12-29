"""The watcher: a hooded, half-masked human head whose eyes do the work. Original design, built from formulas.

Everything is a sheet laid over one implicit head. A point on a sheet is q=(a,b), an unrolled direction from the
middle of the skull (millimetres, roughly), plus a height. Skin, hood panels and mask plates share that map, so
their edges line up exactly and can overlap by fractions of a millimetre.
Units: millimetres, eyeball centres at (+-32,0,0), +z towards the viewer, +x the watcher's own left."""
import sys, os, json, struct
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import V, ln, ell, cap, su, ss, sym, Glb
import numpy as np, numba as nb
from scipy.spatial import cKDTree
from scipy.interpolate import PchipInterpolator, CubicSpline

C = np.array([0, 5, -60], float); K = 85.; EX = 32.; R = 12.2; T = 1.45
CORNEA_Z, CORNEA_R, LIMB = 5.61, 7.8, 5.95
smooth = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
smax = lambda a, b, k: -su(-a, -b, k)

def dirs(q):
    l = np.hypot(q[..., 0], q[..., 1]); a = l/K; s = np.where(l < 1e-6, 1/K, np.sin(a)/np.maximum(l, 1e-6))
    return np.stack([q[..., 0]*s, q[..., 1]*s, np.cos(a)], -1)
def uq(p):
    d = np.asarray(p, float)-C; d = d/ln(d)[..., None]; a = np.arccos(np.clip(d[..., 2], -1, 1)); s = np.hypot(d[..., 0], d[..., 1])
    return d[..., :2]*(K*a/np.maximum(s, 1e-9))[..., None]

# ---------------------------------------------------------------- the implicit head
def face(p):
    """Bare head: skull, brow, sockets, bridge, cheekbones. The eyes and lids are added by the skin sheet."""
    s = sym(p); s0 = p.copy(); s0[..., 0] = np.sqrt(p[..., 0]**2+4)
    d = ell(p, (0, 36, -76), (75, 88, 97))
    d = su(d, ell(p, (0, -32, -34), (61, 74, 52)), 22)
    d = su(d, ell(p, (0, -101, -4), (21, 15, 17)), 20)
    d = su(d, cap(s, (55, -50, -50), (13, -103, -2), 11, 10), 18)
    d = su(d, ell(s, (45, -25, -9), (17, 11, 15)), 14)                       # cheekbone
    d = su(d, cap(s, (50, -14, -16), (68, -6, -52), 6, 5), 12)               # arch to the ear
    d = ss(d, ell(s, (29, 2.5, 25), (15.5, 11.5, 16.5)), 11)                   # socket
    d = su(d, ell(s, (28.5, -.8, -.5), (17.0, 9.5, 11.6)), 7)                  # the lids' own fullness, corner to corner
    d = su(d, ell(s, (50, 14, -24), (13, 22, 18)), 14)                         # temple
    d = su(d, cap(s, (13, 16.0, 9.6), (31, 18.8, 9.8), 5, 5), 13)              # brow, inner half
    d = su(d, cap(s, (31, 18.8, 9.8), (52, 10, -9), 5, 5), 13)                 # brow, outer half
    d = su(d, cap(s, (52, 11, -9), (52, -10, -9), 5, 5), 10)                   # outer rim
    d = su(d, ell(s, (46, -11, -9.5), (14, 14, 13)), 12)
    d = su(d, cap(p, (0, 16, 8.5), (0, -10, 14.5), 7.0, 5.2), 8)               # root of the nose
    d = su(d, cap(p, (0, -10, 14.5), (0, -44, 29), 5.2, 8.5), 8)
    d = ss(d, ell(p, (0, 27, 30), (9, 11, 8)), 12)                             # between the brows
    return d
def ray(q, f, lo=20., hi=175., n=26):
    d = dirs(q); a = np.full(q.shape[:-1], lo); b = np.full(q.shape[:-1], hi)
    for _ in range(n):
        m = (a+b)/2; i = f((C+d*m[..., None]).astype(np.float32)) < 0; a = np.where(i, m, a); b = np.where(i, b, m)
    return (a+b)/2
def rball(q, rad, c=(EX, 0, 0)):
    d = dirs(q); w = np.array(c, float)-C; b = d@w; h = rad*rad-(w@w-b*b)
    return np.where(h > 0, b+np.sqrt(np.maximum(h, 0)), b-3*np.sqrt(np.maximum(-h, 0)))
at = lambda q, r: C+dirs(q)*r[..., None]

# ---------------------------------------------------------------- one eye and the skin around it
OPEN = [(-81, -5), (-60, -22), (-40, -27.5), (-15, -26), (0, -20), (17, -25.5), (44, -26.5), (66, -17), (83, -3), (77, 12), (50, 22.5), (17, 26.5), (7, 22.5), (-31, 26.5), (-65, 16), (-82, 7)]      # the slot the eyes look out of
LX = np.array([-15.6, -14.2, -11.6, -8, -4, 0, 4, 8, 11, 13.0])
UP = np.array([-2.2, -1.2, 1.1, 3.6, 5.3, 5.85, 5.45, 4.35, 2.95, 1.5])
LOW = np.array([-2.2, -2.75, -3.35, -4.3, -5.35, -5.85, -5.7, -4.45, -2.0, 1.5])
SHUT = np.array([-2.2, -2.5, -3.0, -3.65, -4.2, -4.3, -3.65, -1.95, -.1, 1.5])
def outside(q, poly):
    """Distance past the edge of a polygon, 0 inside it."""
    P = np.array(poly, float); d = np.full(q.shape[:-1], 1e9); ins = np.zeros(q.shape[:-1], bool); x, y = q[..., 0], q[..., 1]
    for a, b in zip(P, np.roll(P, -1, 0)):
        e = b-a; t = np.clip(((q-a)@e)/(e@e), 0, 1); d = np.minimum(d, ln(q-a-t[..., None]*e)); ins ^= ((a[1] > y) != (b[1] > y)) & (x < a[0]+(y-a[1])*e[0]/(e[1] if e[1] else 1e-9))
    return np.where(ins, 0, d)
def side(par, nu=100, nl=84):
    """Half a face, built for the watcher's left (+x). par nudges it so the two halves are not mirror images."""
    lift, crease, full = par['lift'], par['crease'], par['full']
    fu, fl, fs = CubicSpline(LX, UP+np.array([0, .1, .4, .8, 1, 1, 1, .8, .5, 0])*lift), CubicSpline(LX, LOW), CubicSpline(LX, SHUT)
    e = np.linspace(0, 1, nu); xu = LX[0]+(LX[-1]-LX[0])*(.35*e+.65*(.5-.5*np.cos(np.pi*e)))
    e = np.linspace(1, 0, nl+2)[1:-1]; xl = LX[0]+(LX[-1]-LX[0])*(.35*e+.65*(.5-.5*np.cos(np.pi*e)))
    x = np.concatenate([xu, xl]); up = np.arange(len(x)) < nu; n = len(x); t = (x-LX[0])/(LX[-1]-LX[0])
    yo = np.where(up, fu(x), fl(x)); yc = fs(x)
    zn = lambda y: np.sqrt(30*np.logaddexp(0, ((R+T)**2-x*x-y*y)/30)+20.)                # rough depth, only to find q
    toq = lambda y: uq(np.stack([EX+x, y, zn(y)], -1))
    m0, m1 = toq(yo), toq(yc); ce = uq(np.array([[EX, 0, 12.]]))[0]
    W = np.clip(np.sin(np.pi*np.clip(t, 0, 1)**.92), 0, 1)**.85              # 0 at the corners, 1 mid-lid
    # outer frame: a rectangle whose inner edge is the middle of the face
    ang = np.where(up, np.pi*(1-t), -np.pi*(1-t)); ca, sa = np.cos(ang), np.sin(ang)
    X0, X1, Y0, Y1 = -ce[0], 96-ce[0], -34., 54.
    k = np.minimum(np.where(ca < 0, X0/np.minimum(ca, -1e-6), X1/np.maximum(ca, 1e-6)), np.where(sa < 0, Y0/np.minimum(sa, -1e-6), Y1/np.maximum(sa, 1e-6)))
    B = ce+np.stack([ca, sa], -1)*k[:, None]; mid = np.abs(B[:, 0]) < 1e-3
    # rings: (distance from the lid edge, height) control points, open and shut
    travel = np.where(up, yo-yc, yc-yo)*1.03; L0 = ln(B-m0); L1 = ln(B-m1)
    c0 = np.where(up, .8+crease*W+.9*smooth(.55, .85, t)*smooth(1., .9, t)*(1-W), .8+1.4*W); c1 = np.where(up, c0+travel*.80, c0+travel)
    o0 = np.where(up, 5.5+8.5*W, 5.0+7*W); o1 = np.where(up, o0+travel, o0+travel)
    f = W**1.4*full; z = np.zeros(n); one = np.ones(n)
    U = [(.40, 3.2, -T+.03, 3.2, -T+.03), (.25, 1.2, -T+.02, 1.2, -T+.02), (.1, .35, -T+.03, .35, -T+.03)]
    def curve(tab, rings):
        k = np.array([a[0] for a in tab]); return CubicSpline(k, np.array([np.broadcast_to(a[1], (n,)) for a in tab]), axis=0)(rings) if False else PchipInterpolator(k, np.array([np.broadcast_to(a[1], (n,)) for a in tab]), axis=0)(rings)
    ring = np.concatenate([[0, 1, 2, 2.35, 2.7, 3, 3.25, 3.5, 3.75], np.linspace(4, 6, 11)[:-1], np.linspace(6, 9, 17)[:-1], np.linspace(9, 10, 9)[:-1], np.linspace(10, 11, 17)])
    #            inner wall           back edge          front edge     round         lid skin                 crease
    k = .12+.88*np.minimum(W*1.6, 1); d0 = [(0, 3.4*k), (1, 1.2*k), (2, .10*k), (2.7, 0), (3, .02), (3.4, .16), (4, .55)]
    h0 = [(0, (-T-.1)*k), (1, -T*k), (2, (-T+.04)*k), (2.35, -T*.80*k), (3, -T*.28*k), (3.4, -.08*k), (4, .02)]
    if True:
        u = up.astype(float)
        v = 1-u; lw = v*W                                                       # u: upper lid, v: lower lid
        D0 = d0+[(5, c0*.6), (6, c0), (6.6, c0-.35*f*u+.5*v), (7.2, c0-.75*f*u+1.0*v), (7.8, c0-.55*f*u+1.5*v), (8.4, c0+.5+1.6*v), (9, c0+1.9+.9*v), (9.5, c0+1.9+.9*v+.5*(o0-c0-2.8)), (10, o0)]
        H0 = h0+[(5, .20*u+.27*lw), (6, -.50*u*W+.20*lw), (6.6, .25*u*W+.09*lw), (7.2, 1.25*f*u), (7.8, 1.95*f*u-.05*lw), (8.4, 2.25*f*u-.06*lw), (9, 2.05*f*u-.03*lw), (9.5, .7*f*u), (10, 0)]
        D1 = d0+[(5, c1*.55), (6, c1), (6.6, c1+.35+.15*v), (7.2, c1+.75+.25*v), (7.8, c1+1.25+.25*v), (8.4, c1+1.8+.3*v), (9, c1+2.7), (9.5, c1+2.7+.5*(np.maximum(o1, c1+3.7)-c1-2.7)), (10, np.maximum(o1, c1+3.7))]
        H1 = h0+[(5, .20*u+.25*lw), (6, -.26*u*W+.20*lw), (6.6, -.12*u*W+.10*lw), (7.2, .20*f*u+.02*lw), (7.8, .46*f*u-.05*lw), (8.4, .66*f*u-.06*lw), (9, .75*f*u-.03*lw), (9.5, .3*f*u), (10, 0)]
    out = []
    for m, D, H, L, o in ((m0, D0, H0, L0, D0[-1][1]), (m1, D1, H1, L1, D1[-1][1])):
        dd = curve(D, ring[ring <= 10]); hh = curve(H, ring[ring <= 10]); g = (ring[ring > 10]-10)[:, None]; g = g*(.62+.38*g)
        dd = np.concatenate([dd, o+(L-o)*g]); hh = np.concatenate([hh, 0*g*one])
        # leave the lid at right angles to its edge, fan out at the corners, then bend towards the frame
        sl = np.arctan(np.gradient(m[:, 1])/np.where(np.abs(np.gradient(m[:, 0])) < 1e-9, 1e-9, np.gradient(m[:, 0]))); ng = np.where(up, sl+np.pi/2, sl-np.pi/2); ng = np.where(~up & (t < .5), ng+2*np.pi, ng)
        ng = ng+(np.radians(30)-ng)*np.clip((t-.45)/.55, 0, 1)**2.6; ng = ng+(np.radians(188)-ng)*np.clip((.55-t)/.55, 0, 1)**2.6
        nq = np.stack([np.cos(ng), np.sin(ng)], -1); y_ = (dd/L)[..., None]; q = (1-y_)**2*m+2*y_*(1-y_)*(m+nq*(L/2)[:, None])+y_*y_*B; q[-1, mid, 0] = 0
        r = ray(q, lambda p: su(face(p), ln(p-V(EX, 0, 0))-(R+T), 6.))
        r = r-5*smooth(0, 6, outside(q, OPEN)); p = at(q, r+hh); out.append((p, q))
    (p0, q0), (p1, q1) = out; nr = len(ring)
    def nrm(p):
        a = np.roll(p, -1, 1)-np.roll(p, 1, 1); b = np.gradient(p, axis=0); v = np.cross(b, a); v /= np.maximum(ln(v), 1e-9)[..., None]; v *= np.sign((v[-3]*(p[-3]-C)).sum())
        v[-1, mid, 0] = 0; v /= np.maximum(ln(v), 1e-9)[..., None]; return v
    n0, n1 = nrm(p0), nrm(p1); I = np.arange(nr*n).reshape(nr, n); a, b, c, d = I[:-1], np.roll(I, -1, 1)[:-1], I[1:], np.roll(I, -1, 1)[1:]
    tri = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)])
    fn = np.cross(p0.reshape(-1, 3)[tri[:, 1]]-p0.reshape(-1, 3)[tri[:, 0]], p0.reshape(-1, 3)[tri[:, 2]]-p0.reshape(-1, 3)[tri[:, 0]])
    if (fn*n0.reshape(-1, 3)[tri[:, 0]]).sum() < 0: tri = tri[:, ::-1]
    RR = np.repeat(ring[:, None], n, 1); wet = 1-smooth(2.9, 3.5, RR)                    # lid edge
    prox = 1-smooth(5.5, 10.6, RR)
    return dict(p0=p0, p1=p1, n0=n0, n1=n1, q=q1, tri=tri, wet=wet, prox=prox, up=np.repeat(up[None], nr, 0).astype(float), x=x, nu=nu, ring=ring, fu=fu, fl=fl, fs=fs, t=t, mid=mid, W=W)
def flip(p): p = p.copy(); p[..., 0] *= -1; return p


# ---------------------------------------------------------------- hair: flat ribbons that the shader turns to face the camera
def ribbon(paths, wid, up, prox, eye_x, turn=None):
    """paths (n,k,3). turn = how far each hair swings about the eye's sideways axis when its lid shuts."""
    n, k, _ = paths.shape; T_ = np.gradient(paths, axis=1); T_ /= ln(T_)[..., None]; B = np.cross(T_, [0, 0, 1.]); B /= np.maximum(ln(B), 1e-6)[..., None]
    tt = np.linspace(0, 1, k); w = wid[:, None]*(np.clip(1.15-tt**1.5*1.12, .03, 1))[None]
    p = np.stack([paths-B*w[..., None], paths+B*w[..., None]], 2).reshape(-1, 3); tn = np.repeat(T_, 2, 1).reshape(-1, 3)
    uv = np.stack([np.tile([-1., 1.], n*k), np.repeat(w.ravel(), 2)], -1); I = (np.arange(n)[:, None]*2*k+np.arange(k-1)[None]*2).ravel(); tri = np.concatenate([np.stack([I, I+1, I+2], -1), np.stack([I+1, I+3, I+2], -1)])
    rnd = np.random.default_rng(5).random(n); col = np.stack([np.tile(np.repeat(tt, 2), n), np.repeat(rnd, 2*k), np.full(n*k*2, prox), np.ones(n*k*2)], -1); uv1 = np.stack([np.repeat(up, 2*k), np.full(n*k*2, prox)], -1).astype(float)
    p1 = p
    if turn is not None:
        c = np.array([eye_x, 0, 0]); a = np.repeat(turn, 2*k); u = p-c; r = np.hypot(u[:, 1], u[:, 2]); w_ = np.arctan2(u[:, 1], u[:, 2])+a; p1 = np.stack([u[:, 0], r*np.sin(w_), r*np.cos(w_)], -1)+c
    return dict(p0=p, p1=p1, n0=tn, uv=uv, uv1=uv1, col=col, tri=tri)
def lashes(s, seed):
    r = np.random.default_rng(seed); out = []; k = 8; tt = np.linspace(0, 1, k)[None, :, None]; j = int(np.argmin(abs(s['ring']-3.4)))
    for up, cnt, lo, hi in ((1, 185, .13, .985), (0, 50, .30, .95)):
        i0, i1 = (0, s['nu']) if up else (s['nu'], s['p0'].shape[1]); tc = s['t'][i0:i1]; o = np.argsort(tc); w = np.linspace(0, 1, 400); dn = smooth(.0, .42, w)*.93+.07; cd = np.r_[0, np.cumsum((dn[1:]+dn[:-1])/2)]; cd /= cd[-1]
        u = lo+(hi-lo)*np.interp((np.arange(cnt)+r.uniform(-.45, .45, cnt)+.5)/cnt, cd, w); u = np.sort(np.clip(u, lo, hi)); grp = np.cumsum(r.random(cnt) < .36); tipu = np.array([u[grp == k_].mean() for k_ in grp]); tipl = r.uniform(.62, 1.15, grp.max()+1)[grp]; gb = r.normal(0, .13, grp.max()+1)[grp]
        g = lambda a: np.stack([np.interp(u, tc[o], a[j, i0:i1][o, c]) for c in range(3)], -1)
        P, Pc = g(s['p0']), g(s['p1']); c = np.array([EX, 0, 0]); out_ = P-c; out_ /= ln(out_)[:, None]; tan = np.gradient(s['p0'][j, i0:i1][o], axis=0); tan = np.stack([np.interp(u, tc[o], tan[:, c_]) for c_ in range(3)], -1); tan /= ln(tan)[:, None]
        nrm = np.cross(tan, out_); nrm /= ln(nrm)[:, None]; nrm *= np.sign(nrm[:, 1:2])*(1 if up else -1)           # points away from the opening
        row = r.uniform(0, .7, cnt)[:, None]; P = P+nrm*row*(.9 if up else .5)+out_*.02
        sp = (u-.47); clump = 0*u                                                      # neighbours lean together
        if up: L = (4.6+5.4*np.clip(np.sin(np.pi*u**1.25), 0, 1)**.7)*tipl*r.uniform(.82, 1.05, cnt); a0, a1 = r.normal(-.42, .10, cnt), r.normal(.92, .10, cnt)+gb
        else: L = (1.9+1.7*np.sin(np.pi*u**1.4)**.8)*tipl*r.uniform(.7, 1.1, cnt); a0, a1 = r.normal(.25, .1, cnt), r.normal(1.02, .14, cnt)
        fan = (sp*1.15+gb*.8+r.normal(0, .07, cnt)); side_ = np.stack([np.cos(0*u), 0*u, 0*u], -1)
        ang = a0[:, None, None]+(a1-a0)[:, None, None]*tt**.8; dr = out_[:, None]*np.cos(ang)+nrm[:, None]*np.sin(ang)+side_[:, None]*(fan[:, None, None]*(.55+.6*tt)); dr /= ln(dr)[..., None]
        path = P[:, None]+np.concatenate([np.zeros((cnt, 1, 3)), np.cumsum((dr[:, 1:]+dr[:, :-1])/2, 1)], 1)*(L/(k-1))[:, None, None]; path[..., 0] += ((tipu-u)*27*.85+r.normal(0, .22, cnt))[:, None]*tt[..., 0]**1.3
        el = lambda a: np.arctan2(a[:, 1], a[:, 2]); turn = el(Pc)-el(P); out.append(ribbon(path, r.uniform(.034, .060, cnt)*(1 if up else .7), np.full(cnt, up), 1., EX, turn))
    return out
def brow(s, seed, par):
    r = np.random.default_rng(seed); n = 1150; k = 5; u = np.sort(r.random(n)**.92); v = r.uniform(-1, 1, n); v = np.sign(v)*abs(v)**.8
    cx = np.interp(u, [0, .3, .62, .85, 1], [-19.5, -8, 6, 16, 25]); cy = np.interp(u, [0, .3, .62, .85, 1], [15.0, 17.6, 20.0, 18.6, 14.4])+par['brow']+r.normal(0, .45, n); hw = np.interp(u, [0, .12, .45, .75, 1], [3.0, 4.2, 3.9, 3.0, 1.6]); cy = cy+v*hw
    base = np.interp(u, [0, .1, .3, .6, .85, 1], [1.45, 1.05, .55, .12, -.32, -.5]); ang = base-v*np.interp(u, [0, .2, 1], [.10, .42, .32])+r.normal(0, .13, n); L = np.interp(u, [0, .2, .6, 1], [5., 8., 7.5, 5.])*r.uniform(.5, 1.12, n)
    keep = r.random(n) < np.interp(abs(v), [0, .6, 1], [1, .8, .16])*np.interp(u, [0, .08, .2, .75, 1], [.35, .75, 1, .8, .25]); cx, cy, ang, L, u = cx[keep], cy[keep], ang[keep], L[keep], u[keep]; n = len(cx); t = np.linspace(0, 1, k)[None]
    bend = r.normal(-.25, .15, n)[:, None]; a = ang[:, None]+bend*t; x = cx[:, None]+np.cumsum(np.cos(a), 1)*(L/k)[:, None]; y = cy[:, None]+np.cumsum(np.sin(a), 1)*(L/k)[:, None]
    q = uq(np.stack([EX+x, y, 11-.010*np.clip(x, 0, 99)**2], -1)); hgt = .02+np.sin(np.pi*np.clip(t*.86+.02, 0, 1))*r.uniform(.25, .85, n)[:, None]
    return ribbon(at(q, ray(q, lambda p: su(face(p), ln(p-V(EX, 0, 0))-(R+T), 6.))+hgt), r.uniform(.038, .068, n), np.ones(n), 0., EX)

# ---------------------------------------------------------------- what it wears
def wear(p):
    s = sym(p); d = ell(p, (0, 34, -75), (71.5, 83, 95.5)); d = su(d, ell(p, (0, -32, -34), (62, 75, 53)), 26); d = su(d, ell(p, (0, -100, -4), (22, 16, 18)), 24); d = su(d, cap(s, (56, -50, -50), (14, -102, -3), 12, 11), 20)
    d = su(d, cap(s, (46, -24, -11), (70, -8, -54), 11, 7), 18); d = su(d, cap(p, (0, 6, 7), (0, -45, 26), 8, 11.5), 16); d = su(d, ell(p, (0, -72, 5), (29, 25, 27)), 18)
    d = su(d, cap(s, (10, 19, 8), (44, 19, 1), 6, 6), 16); d = su(d, ell(s, (50, 14, -24), (14, 24, 20)), 16); d = su(d, ell(s, (68, -14, -74), (9, 27, 21)), 20); return su(d, face(p), 3)
PL = None
def hard(p):
    """The mask: a hull of a few broad planes resting on the head, softened where they meet."""
    global PL
    if PL is None:
        g = np.stack(np.meshgrid(np.linspace(0, 104, 60), np.linspace(-118, -34, 50)), -1).reshape(-1, 2); g = g[ln(g) < 124]; S = at(g, ray(g, lambda p: su(wear(p), ell(p, (0, -80, 14), (33, 25, 27)), 12))); PL = []
        for n, c in (((.70, .02, .72), .4), ((.55, -.62, .56), .4), ((.10, -.10, 1.), .2), ((.08, -.62, .78), .6), ((.93, -.33, .12), .2)): n = np.array(n)/np.linalg.norm(n); PL.append((n.astype(np.float32), float((S@n).max()+c), 4.5))
        n = np.array([.34, .56, .76]); n /= np.linalg.norm(n); e = np.array([[34., -31.]]); PL.append((n.astype(np.float32), float((at(e, ray(e, wear))@n)[0]+.6), 7.))
    w = su(wear(p), ell(p, (0, -80, 14), (33, 25, 27)), 12); s = p.copy(); s[..., 0] = np.sqrt(p[..., 0]**2+16); d = w-13
    for n, c, k in PL: d = smax(d, s@n-c, k)
    return su(d, w-.6, 4.)
def outline(pts, rad, step=.9):
    """Closed polygon with rounded corners, evenly resampled."""
    P = np.array(pts, float); n = len(P); rad = np.broadcast_to(rad, (n,)); o = []
    for i in range(n):
        a, b, c = P[i-1], P[i], P[(i+1) % n]; da, dc = a-b, c-b; la, lc = np.linalg.norm(da), np.linalg.norm(dc); k = min(rad[i], la*.48, lc*.48); p, q = b+da/la*k, b+dc/lc*k; t = np.linspace(0, 1, 9)[:, None]; o.append((1-t)**2*p+2*t*(1-t)*b+t*t*q)
    o = np.concatenate(o); o = np.vstack([o, o[:1]]); l = np.r_[0, np.cumsum(ln(np.diff(o, axis=0)))]; m = max(40, int(l[-1]/step)); x = np.linspace(0, l[-1], m, endpoint=False); return np.stack([np.interp(x, l, o[:, j]) for j in range(2)], -1), l[-1]
def inset(P, d):
    t = np.roll(P, -1, 0)-np.roll(P, 1, 0); t /= ln(t)[:, None]; n = np.stack([-t[:, 1], t[:, 0]], -1); A = (P[:, 0]*np.roll(P[:, 1], -1)-np.roll(P[:, 0], -1)*P[:, 1]).sum(); return P+n*d*np.sign(A)
def sheet(pts, rad, centre, off, thick, bev, gap=.6, step=1.4, rows=15, puff=0., f=wear, cloth=None):
    """One panel: a flat top that follows the head, a rounded edge, a side wall and a short return underneath."""
    P, L = outline(pts, rad, step); P = inset(P, gap); n = len(P); cs = np.array(centre, float).reshape(-1, 2); c = np.repeat(cs[:1], n, 0); best = ln(P-c)
    for ca, cb in zip(cs[:-1], cs[1:]): cc = ca+(cb-ca)*np.clip(((P-ca)@(cb-ca))/((cb-ca)@(cb-ca)), 0, 1)[:, None]; dd = ln(P-cc); c = np.where((dd < best)[:, None], cc, c); best = np.minimum(dd, best)
    if len(cs) > 2: cx = np.clip(P[:, 0], cs[0, 0], cs[-1, 0]); c = np.stack([cx, np.interp(cx, cs[:, 0], cs[:, 1])], -1)      # both long sides meet on the same spine
    Q = []; H = []; D = []
    e = np.linspace(0, 1, rows); e = 1-(1-e)**1.35; e[0] = -.02; top = inset(P, bev)
    for a in e: Q.append(c+(top-c)*a); H.append(np.zeros(n)); D.append(bev+ln((top-c)*(1-a)))
    for a in np.linspace(0, np.pi/2, 6)[1:]: Q.append(inset(P, bev*(1-np.sin(a)))); H.append(np.full(n, -bev*(1-np.cos(a)))); D.append(np.full(n, bev*(1-np.sin(a))))
    Q.append(P); H.append(np.full(n, -thick)); D.append(np.zeros(n)); Q.append(inset(P, 1.2)); H.append(np.full(n, -thick)); D.append(np.zeros(n))
    q = np.array(Q); h = np.array(H); D = np.array(D); o = off(q) if callable(off) else off; w = o+h+puff*(1-np.exp(-(D/5)**2)); fold = (lambda x: cloth(x)) if cloth else (lambda x: 0*x[..., 0])
    p = at(q, ray(q, f)+w+fold(q)); m = len(q)
    v = np.cross(np.gradient(p, axis=0), np.roll(p, -1, 1)-np.roll(p, 1, 1)); v /= np.maximum(ln(v), 1e-9)[..., None]; v *= np.sign((v[rows+2]*(p[rows+2]-C)).sum())
    P0 = lambda x: at(x, ray(x, f)+w[:rows]+fold(x)); qt = q[:rows]; E = .35; v[:rows] = np.cross(P0(qt+[E, 0])-P0(qt-[E, 0]), P0(qt+[0, E])-P0(qt-[0, E])); v[:rows] /= ln(v[:rows])[..., None]
    I = np.arange(m*n).reshape(m, n); a, b, c_, d = I[:-1], np.roll(I, -1, 1)[:-1], I[1:], np.roll(I, -1, 1)[1:]; tri = np.concatenate([np.stack([a, c_, b], -1).reshape(-1, 3), np.stack([b, c_, d], -1).reshape(-1, 3)]); arc = np.repeat(np.linspace(0, L, n, endpoint=False)[None], m, 0)
    pp = p.reshape(-1, 3); nn = v.reshape(-1, 3); uv = np.stack([arc, D], -1).reshape(-1, 2)
    ar = ln(np.cross(pp[tri[:, 1]]-pp[tri[:, 0]], pp[tri[:, 2]]-pp[tri[:, 0]])); tri = tri[ar > 1e-6]; fn = np.cross(pp[tri[:, 1]]-pp[tri[:, 0]], pp[tri[:, 2]]-pp[tri[:, 0]]); tri = tri[:, ::-1] if (fn*nn[tri[:, 0]]).sum() < 0 else tri
    return dict(p0=pp, n0=nn, uv=uv, tri=tri, wide=n)
A_, B_, C_, D_, E_, F_, N_ = (-3, -18), (-13, -58), (-17, -83), (34, -29.5), (44, -46), (31, -74), (-5, -40)
G_, H_, I_, J_, K_, M_ = (-9.5, -49), (-36, -50), (-72, -58), (-110, -34), (72, -53), (101, -64); Q_, S_ = (10, -87), (17, -124)
PLATES = {
  'plate_cheek_r': ([A_, (-15, -26), (-32, -31), (-56, -27.5), (-80, -12), (-104, -17), J_, I_, H_, G_, N_], [2, 4, 5, 6, 6, 5, 5, 5, 5, 2, 5], ((-90, -30), (-34, -40), (-16, -36)), 4.4, 'ceramic'),
  'plate_jaw_r': ([G_, H_, I_, J_, (-114, -50), (-86, -82), (-50, -95), C_, B_], [2, 5, 5, 5, 9, 9, 3, 3, 7], ((-96, -56), (-60, -74), (-28, -68)), 3.1, 'ceramic'),
  'plate_bone': ([A_, (13, -24.5), D_, E_, F_, Q_, C_, B_, G_, N_], [2, 5, 3, 4, 3, 5, 3, 7, 5, 5], ((14, -38), (10, -68)), 5.6, 'bone'),
  'plate_cheek_l': ([D_, (56, -28), (80, -9), (104, -12), (114, -42), M_, K_, E_], [3, 6, 6, 5, 9, 4, 5, 3], ((54, -40), (92, -34)), 4.8, 'ceramic'),
  'plate_jaw_l': ([E_, K_, M_, (90, -80), (53, -97), F_], [3, 5, 4, 8, 3, 3], ((50, -70), (80, -70)), 3.2, 'ceramic'),
  'plate_chin_r': ([C_, (-50, -95), (-36, -116), (0, -127), S_, Q_], [3, 3, 9, 10, 3, 3], ((-30, -102), (2, -104)), 3.9, 'ceramic'),
  'plate_chin_l': ([Q_, S_, (40, -119), (53, -97), F_], [3, 3, 9, 3, 3], (30, -99), 2.6, 'ceramic')}
HOOD = [([(-84, 8), (-65.5, 17), (-31, 27.6), (7, 23.6), (17, 27.6), (50.5, 23.7), (78.5, 12.8), (87, 21), (56, 35), (14, 39), (3, 34.5), (-33, 40), (-71, 29), (-91, 18)], 1.6, ((-82, 15), (-68, 23), (-32, 33.5), (5, 29), (15.5, 33), (52, 29.5), (78, 19)), 5.0, 2.6, 1.15),      # the folded brow edge
        ([(-84, 14), (-60, 25), (-32, 30.5), (0, 28.), (34, 29.5), (62, 23), (84, 11), (92, 40), (40, 64), (-16, 70), (-70, 58), (-96, 38)], [5, 14, 14, 14, 14, 14, 5, 9, 14, 14, 14, 9], ((-70, 42), (-30, 51), (62, 44)), 2.4, 1.3, .8),
        ([(-90, 24), (-54, 45), (-6, 56), (9, 58), (15, 100), (6, 176), (-70, 176), (-150, 118), (-134, 30)], [6, 18, 12, 6, 30, 10, 30, 30, 12], (-62, 98), 4.0, 1.5, 1.1),
        ([(1, 52), (42, 46), (88, 27), (130, 34), (152, 112), (72, 176), (10, 176), (14, 100)], [5, 18, 6, 12, 30, 30, 10, 30], (72, 96), 5.4, 1.5, 1.1),
        ([(-84, 24), (-85, 4), (-83, -10), (-104, -15), (-116, -46), (-92, -84), (-66, -120), (-80, -170), (-176, -90), (-178, 30), (-132, 46)], [5, 14, 7, 8, 14, 9, 12, 20, 30, 30, 10], ((-130, 0), (-100, -120)), 4.4, 1.6, 1.),
        ([(86, 20), (87, 2), (84, -7), (104, -10), (117, -42), (94, -82), (68, -120), (82, -170), (176, -90), (178, 26), (130, 40)], [5, 14, 7, 8, 14, 9, 12, 20, 30, 30, 10], ((132, -4), (102, -120)), 3.6, 1.6, 1.)]
def drape(q):
    """Cloth under tension: creases that fan out of both temples and the nape, and slow slack in between."""
    o = 0*q[..., 0]
    for ax, ay, k, ph, am in ((-90, 8, 17, .4, 1.5), (92, 4, 15, 2.1, 1.7), (-60, 170, 21, 1.0, 1.3), (70, 172, 19, .2, 1.2)):
        x, y = q[..., 0]-ax, q[..., 1]-ay; r = np.hypot(x, y)+1e-6; th = np.arctan2(y, x); w = k*th+ph+.9*np.sin(r/19+ph)+.5*np.sin(th*5); o = o+am*(np.abs(np.sin(w*.5))**1.7-.5)*smooth(4, 26, r)*np.exp(-(r/62)**2)
    return o+.8*np.sin(q[..., 0]*.052+1.3*np.sin(q[..., 1]*.041)+.6)*np.sin(q[..., 1]*.061+.9)+.35*np.sin(q[..., 0]*.13+q[..., 1]*.09+np.sin(q[..., 1]*.08)*2)
def liner():
    """The dark layer under everything, with a rolled hem round the eyes."""
    P, L = outline(OPEN, 2.2, 1.6); n = len(P); far = P/ln(P)[:, None]*232; t = [-1.6, -2.2, -1.6, -.6, .3, 1., 1.8, 3, 5, 8, 13, 20, 30, 45, 65, 90, 120, 150, 175]; hh = [-2.6, -1.6, -.3, .35, .6, .7, .7] + [.7]*12; Q = []; dirn = (far-P)/ln(far-P)[:, None]
    for a in t: Q.append(inset(P, -a) if a <= 5 else inset(P, -5)+dirn*(a-5)*np.minimum(1, (ln(far-P)/175))[:, None])
    q = np.array(Q); m = len(q); p = at(q, ray(q, wear)+np.array(hh)[:, None]); v = np.cross(np.gradient(p, axis=0), np.roll(p, -1, 1)-np.roll(p, 1, 1)); v /= np.maximum(ln(v), 1e-9)[..., None]; v *= np.sign((v[9]*(p[9]-C)).sum())
    I = np.arange(m*n).reshape(m, n); a, b, c_, d = I[:-1], np.roll(I, -1, 1)[:-1], I[1:], np.roll(I, -1, 1)[1:]; tri = np.concatenate([np.stack([a, c_, b], -1).reshape(-1, 3), np.stack([b, c_, d], -1).reshape(-1, 3)]); pp, nn = p.reshape(-1, 3), v.reshape(-1, 3); fn = np.cross(pp[tri[:, 1]]-pp[tri[:, 0]], pp[tri[:, 2]]-pp[tri[:, 0]])
    if (fn*nn[tri[:, 0]]).sum() < 0: tri = tri[:, ::-1]
    return dict(p0=pp, n0=nn, uv=np.stack([np.tile(np.linspace(0, L, n, endpoint=False), m), np.repeat(np.array(t), n)], -1), tri=tri)
def cowl():
    """The hood's neck: slack cloth in a few long folds, going down into the dark."""
    n, m = 110, 44; a = np.linspace(-np.pi*.80, np.pi*.80, n)[None]; t = np.linspace(0, 1, m)[:, None]; y = -78-165*t; r = 55+7*np.sin(t*2.2)+34*np.clip(t-.45, 0, 1)**1.6
    f = 0*a*t
    for amp, k, tw, ph in ((3.4, 3, 2.6, .4), (2.3, 5, -3.8, 1.7), (1.3, 9, 5., .2)): f = f+amp*np.sin(k*a+tw*t+ph+.5*np.sin(a*2+t*4))
    f = f+3.2*np.abs(np.sin(6.5*t+.9*np.sin(a*1.4+.6)+.3*a))**2.2*np.clip(t*5, 0, 1); r = r+f*np.clip(t*3+.25, 0, 1); p = np.stack([np.sin(a)*r*1.02, y+0*a+6*np.cos(a)*np.clip(1-t*3, 0, 1), np.cos(a)*r*.98-70-16*t], -1)
    v = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)); v /= ln(v)[..., None]; v *= np.sign((v[30]*(p[30]-[0, -150, -80])).sum()); I = np.arange(m*n).reshape(m, n)[:-1, :-1].ravel(); tri = np.concatenate([np.stack([I, I+n, I+1], -1), np.stack([I+1, I+n, I+n+1], -1)]); pp, nn = p.reshape(-1, 3), v.reshape(-1, 3); fn = np.cross(pp[tri[:, 1]]-pp[tri[:, 0]], pp[tri[:, 2]]-pp[tri[:, 0]])
    if (fn*nn[tri[:, 0]]).sum() < 0: tri = tri[:, ::-1]
    return dict(p0=pp, n0=nn, uv=np.stack(np.broadcast_arrays(a*60, 20+t*150), -1).reshape(-1, 2), tri=tri)
def strip(pts, off, rad):
    """The light line: a fine rod laid along a plate's edge."""
    from kit import tube
    P = np.array(pts, float); l = np.r_[0, np.cumsum(ln(np.diff(P, axis=0)))]; x = np.linspace(0, l[-1], 90); q = np.stack([CubicSpline(l, P[:, i])(x) for i in range(2)], -1); p = at(q, ray(q, hard)+off); v, n, t, u = tube(p, rad*np.clip(np.minimum(x, l[-1]-x)/2, .25, 1), 7, raw=True); return dict(p0=v, n0=n, uv=np.stack([u, 0*u], -1), tri=t), p
def carun():
    """The small wet pink bump and fold in the inner corner."""
    th, ph = np.meshgrid(np.linspace(0, np.pi, 16), np.linspace(0, 2*np.pi, 24, endpoint=False), indexing='ij'); d = np.stack([np.sin(th)*np.cos(ph), np.sin(th)*np.sin(ph), np.cos(th)], -1).reshape(-1, 3); out = []
    q0 = uq(np.array([[EX-13.35, -1.75, 9.]])); c0 = at(q0, ray(q0, lambda p: su(face(p), ln(p-V(EX, 0, 0))-(R+T), 6.))-T-.75)[0]
    for c, r in ((c0, (2.0, 1.3, 1.1)),):
        bump = 1+.05*np.sin(d[:, 0]*9+d[:, 1]*7)*np.sin(d[:, 1]*11); p = d*np.array(r)*bump[:, None]+np.array(c); n = d/np.array(r); n /= ln(n)[:, None]; I = np.arange(16*24).reshape(16, 24); a, b, e, f = I[:-1], np.roll(I, -1, 1)[:-1], I[1:], np.roll(I, -1, 1)[1:]; out.append(dict(p0=p, n0=n, uv=d[:, :2]*0, tri=np.concatenate([np.stack([a, e, b], -1).reshape(-1, 3), np.stack([b, e, f], -1).reshape(-1, 3)])))
    return out
def lining(s, outer=False):
    """Wet membrane behind the lids. It takes over where the ball curves away, so there is never a hole at a corner."""
    x = np.linspace(8.5, LX[-1]+1.1, 22) if outer else np.linspace(LX[0]-.5, -6, 24); xc = np.clip(x, LX[0], LX[-1]); up, lo = s['fu'](xc)+1.2, s['fl'](xc)-1.2; t = np.linspace(0, 1, 14)[:, None]; y = lo+(up-lo)*t; z = np.sqrt(30*np.logaddexp(0, ((R+T)**2-x*x-y*y)/30)+20.); q = uq(np.stack(np.broadcast_arrays(EX+x, y, z), -1))
    p = at(q, ray(q, lambda p: su(face(p), ln(p-V(EX, 0, 0))-(R+T), 6.))-T-.22); dq = dirs(q); wq = V(EX, 0, 0)-C; bq = dq@wq; cap_ = at(q, bq+np.sqrt(np.maximum((R-.35)**2-(wq@wq-bq*bq), 0))+15*np.clip((-10.2-x)/4.6, 0, 1)**1.6+14*np.clip((x-10.9)/2.4, 0, 1)**1.5); p = np.where((ln(p-C) < ln(cap_-C))[..., None], p, cap_); v = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)); v /= ln(v)[..., None]; m, n = p.shape[:2]; I = np.arange(m*n).reshape(m, n)[:-1, :-1].ravel(); w = smooth(-9, -12, x)
    return dict(p0=p.reshape(-1, 3), n0=v.reshape(-1, 3), uv=np.stack(np.broadcast_arrays(1-w, t), -1).reshape(-1, 2), tri=np.concatenate([np.stack([I, I+1, I+n], -1), np.stack([I+1, I+n+1, I+n], -1)]))
def ball():
    """Eyeball with a real corneal bulge; the shader redoes the exact surface per pixel."""
    a = np.concatenate([np.linspace(0, .62, 30), np.linspace(.62, 2.0, 22)[1:]]); m, n = len(a), 72; ph = np.linspace(0, 2*np.pi, n, endpoint=False); r = profile(a)[:, None]
    p = np.stack([r*np.sin(a)[:, None]*np.cos(ph), r*np.sin(a)[:, None]*np.sin(ph), r*np.cos(a)[:, None]*np.ones(n)], -1).reshape(-1, 3); I = np.arange(m*n).reshape(m, n); x, b, c, d = I[:-1], np.roll(I, -1, 1)[:-1], I[1:], np.roll(I, -1, 1)[1:]
    return dict(p0=p, n0=p/ln(p)[:, None], uv=np.stack([np.repeat(a, n), 0*np.repeat(a, n)], -1), tri=np.concatenate([np.stack([x, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)]))
def profile(a):
    b = CORNEA_Z*np.cos(a); c = b+np.sqrt(np.maximum(CORNEA_R**2-CORNEA_Z**2+b*b, 0)); return smax(np.full_like(a, R), c, .35)

# ---------------------------------------------------------------- light that reaches each point (rendered from many directions)
@nb.njit(fastmath=True)
def zbuf(P, T_, W, H):
    z = np.full((H, W), -1e9)
    for k in range(len(T_)):
        a, b, c = P[T_[k, 0]], P[T_[k, 1]], P[T_[k, 2]]; ar = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(ar) < 1e-9: continue
        for y in range(max(0, int(min(a[1], b[1], c[1]))), min(H-1, int(max(a[1], b[1], c[1]))+1)+1):
            for x in range(max(0, int(min(a[0], b[0], c[0]))), min(W-1, int(max(a[0], b[0], c[0]))+1)+1):
                w0 = ((b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x))/ar; w1 = ((c[0]-x)*(a[1]-y)-(c[1]-y)*(a[0]-x))/ar; w2 = 1-w0-w1
                if w0 < 0 or w1 < 0 or w2 < 0: continue
                v = w0*a[2]+w1*b[2]+w2*c[2]
                if v > z[y, x]: z[y, x] = v
    return z
def occlude(parts, key, dirs_n=110, sc=3.2):
    P = np.concatenate([p[key[0]] if key[0] in p else p['p0'] for p in parts]); N = np.concatenate([p[key[1]] if key[1] in p else p['n0'] for p in parts]); o = np.cumsum([0]+[len(p['p0']) for p in parts]); T_ = np.concatenate([p['tri']+o[i] for i, p in enumerate(parts) if not p.get('thin')]).astype(np.int64)
    acc = np.zeros(len(P)); wt = np.full(len(P), 1e-6); g = (1+5**.5)/2; Ctr = np.array([0, -10, -50])
    for i in range(dirs_n):
        z = 1-(i+.5)/dirs_n*1.5; ph = 2*np.pi*i/g; s = np.sqrt(max(0, 1-z*z)); d = np.array([s*np.cos(ph), s*np.sin(ph), z]); u = np.cross([0, 1, .01], d); u /= np.linalg.norm(u); v = np.cross(d, u); W = 1000; Q = P-Ctr; S = np.stack([Q@u*sc+W/2, Q@v*sc+W/2, Q@d], -1); zb = zbuf(S, T_, W, W); nd = N@d; q = P+N*.35-Ctr; x, y = (q@u*sc+W/2), (q@v*sc+W/2); xi, yi = np.clip(np.round(x).astype(int), 0, W-1), np.clip(np.round(y).astype(int), 0, W-1); vis = (q@d+.30 > zb[yi, xi])+0.; w = np.maximum(nd, 0); acc += vis*w; wt += w
    a = np.clip(acc/wt, 0, 1); return [a[o[i]:o[i+1]] for i in range(len(parts))]

# ---------------------------------------------------------------- painted maps (all generated here)
UX, UY, UW, UH = -98., -42., 196., 98.                                          # the part of q-space the skin maps cover
def noise(rng, h, w, s):
    import cv2
    n = cv2.GaussianBlur(rng.standard_normal((h, w)).astype(np.float32), (0, 0), s, borderType=cv2.BORDER_REFLECT); return n/n.std()
srgb = lambda x: np.where(x < .0031308, x*12.92, 1.055*np.maximum(x, 1e-9)**(1/2.4)-.055)
mix = lambda c, t, k: c*(1-k[..., None])+np.array(t)*k[..., None]
def paint_skin(halves, W=2048, H=1024):
    """Albedo and surface detail. Lines are drawn as wandering strokes that thin out at both ends."""
    import cv2
    r = np.random.default_rng(77); s = W/UW; X, Y = np.meshgrid((np.arange(W)+.5)/W*UW+UX, (np.arange(H)+.5)/H*UH+UY); hgt = np.zeros((H, W), np.float32); px = lambda q: ((np.asarray(q)-[UX, UY])*[s, H/UH]*16).astype(np.int32)
    def stroke(img, q, w, amp):
        q = np.asarray(q, float); n = len(q); t = np.linspace(0, 1, n); wob = np.cumsum(r.normal(0, .035, (n, 2)), 0); wob -= wob.mean(0); q = q+wob; layer = np.zeros_like(img); f = np.sin(np.pi*np.clip(t, 0, 1))**.7
        for i in range(n-1): cv2.line(layer, tuple(px(q[i]).tolist()), tuple(px(q[i+1]).tolist()), float(f[i]), max(1, int(round(w*s*(.55+.45*f[i])))), cv2.LINE_AA, 4)
        img += amp*cv2.GaussianBlur(layer, (0, 0), max(.8, w*s*.42))
    zero = lambda: np.zeros((H, W), np.float32)
    nose = np.exp(-(X/13)**2)*smooth(6, -12, Y); lidmask, under, red, browm = zero(), zero(), zero(), zero()
    for sg, hf in halves:
        q = hf['q']*[sg, 1]; nu = hf['nu']; rg = hf['ring']; j = lambda v: int(np.argmin(abs(rg-v)))
        poly = lambda k0, k1, a, b: np.vstack([q[j(k0), a:b], q[j(k1), a:b][::-1]])
        cv2.fillPoly(lidmask, [px(poly(3, 6, 0, nu))], 1., cv2.LINE_AA, 4); cv2.fillPoly(under, [px(poly(3, 9.9, nu, q.shape[1]))], 1., cv2.LINE_AA, 4); edge = zero(); cv2.polylines(edge, [px(np.vstack([q[j(3.4), :nu], q[j(3.4), nu:]]))], True, 1., int(1.5*s), cv2.LINE_AA, 4); red += edge
        for c, a in ((q[j(4), 0], 1.), (q[j(4), nu-1], .55)): red += (a*np.exp(-(((X-c[0])**2+(Y-c[1])**2)/16))).astype(np.float32)
        lat = q[j(4), nu-1]
        for a0, l0, L, w, am in ((-38, 7, 13, .55, .55), (-22, 6, 17, .62, .8), (-6, 5.5, 19, .7, 1.), (9, 6, 18, .62, .9), (24, 7, 15, .55, .7), (2, 13, 12, .4, .5), (-14, 14, 11, .4, .5), (17, 15, 10, .4, .4)):     # crow's feet
            a0 = np.radians(a0+r.normal(0, 3)); t = np.linspace(0, 1, 26); a = a0+.35*t*np.sign(a0+.02); stroke(hgt, lat+np.stack([sg*np.cos(a), np.sin(a)], -1)*(l0+L*t)[:, None], w, -am)
        for k, am in ((6.2, .35), (7.4, .55), (8.6, .7), (9.4, .55)):                               # under the eye
            for _ in range(3): a = r.integers(nu+4, nu+34); b = r.integers(nu+44, q.shape[1]-4); stroke(hgt, q[j(k+r.uniform(-.25, .25)), a:b:2]+r.normal(0, .15, 2), r.uniform(.22, .42), -am*r.uniform(.35, .8))
        for _ in range(26):                                                                         # tiny diagonal lines below the lower lid
            i = r.integers(nu+8, q.shape[1]-10); p = q[j(r.uniform(5, 9.5)), i]; a = r.normal(-2.2 if sg > 0 else -.94, .25); L = r.uniform(1.5, 4.5); t = np.linspace(0, 1, 9)[:, None]; stroke(hgt, p+np.array([np.cos(a), np.sin(a)])*L*t, .2, -r.uniform(.12, .32))
        for k in np.linspace(3.9, 6.4, 13):                                                         # folds on the upper lid
            for _ in range(2): a = r.integers(6, 40); b = r.integers(56, nu-4); stroke(hgt, q[j(k), a:b:2]+r.normal(0, .12, 2), r.uniform(.18, .34), -r.uniform(.15, .42))
        for _ in range(40): i = r.integers(8, nu-8); a = q[j(4.2), i]; b = q[j(6), i]; t = np.linspace(r.uniform(0, .3), r.uniform(.5, 1), 8)[:, None]; stroke(hgt, a+(b-a)*t, .16, -r.uniform(.05, .16))
        cx = np.interp(np.linspace(0, 1, 40), [0, .3, .62, .85, 1], [-19.5, -8, 6, 16, 25]); cy = np.interp(np.linspace(0, 1, 40), [0, .3, .62, .85, 1], [15.0, 17.6, 20.0, 18.6, 14.4]); bq = uq(np.stack([sg*(EX+cx), cy, 11-.01*np.clip(cx, 0, 99)**2], -1)); cv2.polylines(browm, [px(bq)], False, 1., int(5.2*s), cv2.LINE_AA, 4)
    for x0, y0, L, a in ((-3.2, 6, 13, 1.45), (4.1, 7.5, 11, 1.7), (-6.4, 9, 7, 1.35)): t = np.linspace(0, 1, 16)[:, None]; stroke(hgt, np.array([x0, y0])+np.array([np.cos(a), np.sin(a)])*L*t, .8, -.55)       # between the brows
    for y0 in (-6.5, -10.2, -13.5): t = np.linspace(-1, 1, 24); stroke(hgt, np.stack([t*r.uniform(6, 9), y0+1.4*t*t+r.normal(0, .3)], -1), .6, -.38)
    # skin grain: small cells with raised plates, plus pores
    g1 = noise(r, H, W, 1.7)-noise(r, H, W, 3.4)*.6; g2 = noise(r, H, W, 3.1); cell = 1-np.abs(g1)*.9; soft = 1-.55*lidmask; hgt += .11*np.clip(cell, -1, 1)*soft+.10*g2*soft; hgt += .16*noise(r, H, W, 9)+.2*noise(r, H, W, 22)
    pore = zero(); n = 15000; x, y = r.uniform(0, W, n), r.uniform(0, H, n); d = .28+1.3*nose[y.astype(int), x.astype(int)]
    for a, b, k in zip(x, y, d):
        if r.random() < k: cv2.circle(pore, (int(a*16), int(b*16)), int(r.uniform(.8, 1.7)*16), float(r.uniform(.4, 1)), -1, cv2.LINE_AA, 4)
    pore = cv2.GaussianBlur(pore, (0, 0), 1.0)*(1-lidmask); hgt -= pore*.75
    gx, gy = cv2.Sobel(hgt, cv2.CV_32F, 1, 0, ksize=3)/8, cv2.Sobel(hgt, cv2.CV_32F, 0, 1, ksize=3)/8; lo = cv2.GaussianBlur(hgt, (0, 0), 7); cav = np.clip(.5+(hgt-lo)*.55, 0, 1); K_ = 1.45; nm = np.stack([cav, np.clip(.5-gy*K_, 0, 1), np.clip(.5-gx*K_, 0, 1)], -1)   # r=dx g=dy b=cavity
    # colour, linear light
    red = cv2.GaussianBlur(red, (0, 0), 1.1*s); under = cv2.GaussianBlur(under, (0, 0), 1.6*s); lm = cv2.GaussianBlur(lidmask, (0, 0), .8*s); browm = cv2.GaussianBlur(browm, (0, 0), 1.3*s)
    c = np.array([.47, .285, .20])*np.ones((H, W, 1)); m1, m2, m3 = noise(r, H, W, 30), noise(r, H, W, 9), noise(r, H, W, 3.2)
    c = c*(1+.022*m1+.022*m2+.03*m3)[..., None]; c = c*(1+np.stack([.01*m2, -.008*noise(r, H, W, 14), -.008*noise(r, H, W, 14)], -1)); c = mix(c, (.42, .205, .165), np.clip(nose*.35, 0, 1)); c = mix(c, (.33, .165, .135), np.clip(under*.42, 0, 1)); c = mix(c, (.34, .175, .145), np.clip(lm*.45, 0, 1)); c = mix(c, (.40, .135, .115), np.clip(red*.42, 0, .75)); c = mix(c, (.15, .10, .08), np.clip(browm*.34, 0, 1))
    fr = zero()
    for _ in range(520):
        a, b = (r.normal(0, 38), r.normal(-20, 12)) if r.random() < .75 else r.uniform(-30, 30, 2); cv2.circle(fr, tuple(px((a, b)).tolist()), int(r.uniform(.10, .42)*s*16), float(r.uniform(.12, .6)), -1, cv2.LINE_AA, 4)
    fr = cv2.GaussianBlur(fr, (0, 0), 1.5); c = mix(c, (.20, .095, .055), np.clip(fr*.55*(1-lm), 0, .6))
    cap_ = zero()
    for _ in range(90):
        p = np.array([r.normal(0, 9) if r.random() < .5 else r.normal(0, 40), r.uniform(-34, -8)]); a = r.uniform(0, 6.28); pts = [p]
        for _ in range(12): a += r.normal(0, .5); p = p+np.array([np.cos(a), np.sin(a)])*.45; pts.append(p)
        cv2.polylines(cap_, [px(pts)], False, float(r.uniform(.2, .6)), 1, cv2.LINE_AA, 4)
    c = mix(c, (.42, .10, .09), np.clip(cv2.GaussianBlur(cap_, (0, 0), 1.0)*.5, 0, 1)); c = c*(.80+.4*cav)[..., None]*(1-.25*pore)[..., None]
    g_ = c@np.array([.3, .59, .11]); c = (c*.80+g_[..., None]*.20)*np.array([.56, .565, .62])
    return (np.clip(srgb(c), 0, 1)*255).astype('u1')[..., ::-1], (nm*255).round().astype('u1')
def paint_iris(S=768):
    """Fibres in polar space, layer over layer: deep dark stroma, long fibres, bright cords, crypts, furrows."""
    import cv2
    r = np.random.default_rng(2077); A, Rr = 4096, 640; hgt = np.zeros((Rr, A), np.float32); base = np.zeros((Rr, A), np.float32)
    def fibre(img, a, r0, r1, amp, w, wav):
        n = 26; t = np.linspace(0, 1, n); ph, k = r.uniform(0, 6.28), r.uniform(1.2, 3.6); x = a+wav*(np.sin(ph+k*t*3.1)-np.sin(ph))+np.cumsum(r.normal(0, wav*.10, n)); y = (r0+(r1-r0)*t)*Rr; P = np.stack([x, y], -1)
        for o in (-A, 0, A): cv2.polylines(img, [((P+[o, 0])*16).astype(np.int32)], False, float(amp), int(w), cv2.LINE_AA, 4)
    for _ in range(1500): fibre(base, r.uniform(0, A), r.uniform(0, .25), r.uniform(.7, 1.25), r.uniform(.12, .34), r.integers(3, 8), r.uniform(10, 40))
    base = cv2.GaussianBlur(base, (0, 0), 3)
    for _ in range(3400): fibre(hgt, r.uniform(0, A), r.uniform(.22, .6), r.uniform(.8, 1.25), r.uniform(.18, .52), r.integers(1, 5), r.uniform(5, 22))
    for _ in range(1200): fibre(hgt, r.uniform(0, A), r.uniform(-.02, .06), r.uniform(.22, .42), r.uniform(.25, .7), r.integers(1, 5), r.uniform(4, 18))
    for _ in range(420): fibre(hgt, r.uniform(0, A), r.uniform(.16, .36), r.uniform(.6, 1.1), r.uniform(.5, .85), r.integers(2, 6), r.uniform(6, 26))
    y, x = np.mgrid[0:Rr, 0:A].astype(np.float32); y /= Rr; w1 = x/A*2*np.pi; col = .33+.035*np.sin(w1*7+1)+.03*np.sin(w1*13)+.022*np.sin(w1*29+2); hgt = cv2.GaussianBlur(hgt, (0, 0), .9); ridge = np.exp(-((y-col)/.045)**2); hgt = base*.8+hgt*.62+ridge*(.20+.25*hgt)
    crypt = np.zeros_like(hgt)
    for _ in range(74):
        a, b = r.uniform(0, A), r.uniform(.30, .66) if r.random() < .8 else r.uniform(.12, .28); h, w = r.uniform(.03, .11)*Rr, r.uniform(16, 60); cv2.ellipse(crypt, ((float(a), float(b*Rr)), (float(w), float(h*2)), float(r.normal(0, 6))), float(r.uniform(.4, 1)), -1, cv2.LINE_AA)
    crypt = cv2.GaussianBlur(crypt, (0, 0), 3.5); hgt = hgt*(1-.72*np.clip(crypt, 0, 1))
    for b in (.70, .77, .835, .90): hgt *= 1-.16*np.exp(-((y-b-.012*np.sin(w1*int(5+b*9)+b*40))/.012)**2)*(.5+.5*np.sin(w1*3+b*50))
    v = np.clip(hgt/np.percentile(hgt, 98.5), 0, 1.25); inner = 1-smooth(.20, .50, y+.03*np.sin(w1*11+2*np.sin(w1*3))+.03*np.sin(w1*23+1)+.02*np.sin(w1*41)); patch = cv2.GaussianBlur(np.tile(r.standard_normal((Rr, A//2)).astype(np.float32), (1, 2)), (0, 0), 60); patch /= patch.std()
    dark, mid, lite = np.array([.012, .020, .024]), np.array([.110, .138, .125]), np.array([.36, .39, .34]); warm0, warm1 = np.array([.035, .018, .006]), np.array([.40, .235, .085])
    t = v[..., None]; cold = np.where(t < .5, dark+(mid-dark)*(t*2), mid+(lite-mid)*(t*2-1)); warm = warm0+(warm1-warm0)*t**1.15; k = np.clip(inner*.92+.10*patch*(y < .8), 0, 1)[..., None]; c = cold*(1-k)+warm*k; c *= (1-.35*smooth(.10, .0, y))[..., None]
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); u, w = (xx+.5)/S*2-1, (yy+.5)/S*2-1; rr = np.sqrt(u*u+w*w); mp = lambda im: cv2.remap(cv2.GaussianBlur(im.astype(np.float32), (0, 0), 1.7), ((np.arctan2(w, u)/(2*np.pi)) % 1*(A-1)).astype(np.float32), (np.clip(rr, 0, .999)*Rr).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return (np.clip(srgb(mp(c)), 0, 1)*255).astype('u1')[..., ::-1], (np.clip(mp(v)/1.25, 0, 1)*255).astype('u1')
def paint_sclera(S=1024):
    """White of the eye seen along its axis: warm ivory, thin vessels that branch in from the corners and fade before the iris."""
    import cv2
    r = np.random.default_rng(9); fine = np.zeros((S, S), np.float32); deep = np.zeros((S, S), np.float32); q = lambda p: tuple(((np.asarray(p)*.5+.5)*S*16).astype(int).tolist())      # disc radius 1 = 100 degrees off axis
    def vein(img, p, a, L, w, amp, dep):
        n = int(L/.012)
        for i in range(n):
            to = np.arctan2(-p[1]*.55, -p[0]); a += r.normal(0, .30)+.10*np.arctan2(np.sin(to-a), np.cos(to-a)); p2 = p+np.array([np.cos(a), np.sin(a)])*.012; rad = np.linalg.norm(p2)
            if rad < .34: break
            cv2.line(img, q(p), q(p2), float(amp*(1-i/n)**.6*smooth(.33, .52, rad)), max(1, int(round(w*(1-.6*i/n)))), cv2.LINE_AA, 4)
            if dep and r.random() < .13: vein(img, p2, a+r.choice([-1, 1])*r.uniform(.35, .9), L*(1-i/n)*r.uniform(.3, .75), w*.7, amp*.75, dep-1)
            p = p2
    for sd in (-1, 1):
        for _ in range(26): b = r.normal(0, .42); vein(fine, np.array([sd*.98*np.cos(b), .98*np.sin(b)]), np.pi*(sd > 0)+r.normal(0, .3), r.uniform(.35, .75), 2.4, r.uniform(.3, .8), 3)
    for _ in range(26): b = r.uniform(0, 6.28); vein(deep, np.array([np.cos(b), np.sin(b)])*.95, b+np.pi, r.uniform(.3, .6), 5, r.uniform(.2, .5), 1)
    fine = cv2.GaussianBlur(fine, (0, 0), .8); deep = cv2.GaussianBlur(deep, (0, 0), 3); y, x = np.mgrid[0:S, 0:S].astype(np.float32)/S*2-1; c = np.array([.66, .60, .54])*np.ones((S, S, 1))
    c = mix(c, (.62, .40, .33), np.clip(smooth(.40, .88, abs(x))*.62, 0, 1)); c = mix(c, (.55, .50, .40), .25*np.exp(-((abs(x)-.42)/.06)**2-(y/.10)**2)); c = c*(1+.03*noise(r, S, S, 24)+.02*noise(r, S, S, 6))[..., None]; c = mix(c, (.46, .36, .42), np.clip(deep*.35, 0, .5)); c = mix(c, (.48, .10, .085), np.clip(fine*.85, 0, .85))
    return (np.clip(srgb(c), 0, 1)*255).astype('u1')[..., ::-1]

# ---------------------------------------------------------------- file
class Pack(Glb):
    def prim(s, node, mat, d, ao0=None, ao1=None):
        p = np.asarray(d['p0'], float); n = np.asarray(d['n0'], float); tri = np.asarray(d['tri']); m = len(p); s.tri += len(tri); G = 512.; col = d.get('col'); col = np.ones((m, 4)) if col is None else np.array(col, float)
        if ao0 is not None: col[:, 3 if 'thin' in d else 0] = ao0
        if ao1 is not None: col[:, 3] = ao1
        n16 = np.zeros((m, 4), '<i2'); n16[:, :3] = np.round(np.clip(n, -1, 1)*32767); p0 = (np.round(p*G)/G).astype('<f4')
        at = dict(POSITION=s.acc(p0, 5126, 'VEC3', 34962, mm=True), NORMAL=s.acc(n16, 5122, 'VEC3', 34962, True), COLOR_0=s.acc((np.clip(col, 0, 1)*255).round().astype('u1'), 5121, 'VEC4', 34962, True), TEXCOORD_0=s.acc((np.round(np.asarray(d['uv'])*8192)/8192).astype('<f4'), 5126, 'VEC2', 34962))
        if 'uv1' in d: at['TEXCOORD_1'] = s.acc(d['uv1'].astype('<f4'), 5126, 'VEC2', 34962)
        ix = tri.astype('<u2' if m < 65536 else '<u4').ravel(); pr = dict(attributes=at, indices=s.acc(ix, 5123 if m < 65536 else 5125, 'SCALAR', 34963), material=s.m.index(mat))
        if 'p1' in d:
            dn = d['n1']-n if 'n1' in d else None; pr['targets'] = [dict(POSITION=s.acc((np.round((d['p1']-p0)*G)/G).astype('<f4'), 5126, 'VEC3', 34962, mm=True), **({} if dn is None else dict(NORMAL=s.acc((np.round(dn*4096)/4096).astype('<f4'), 5126, 'VEC3', 34962))))]
        if node not in s.idx:
            s.J['meshes'].append(dict(name=node, primitives=[])); s.J['nodes'].append(dict(name=node, mesh=len(s.J['meshes'])-1, scale=[.001]*3)); s.J['scenes'][0]['nodes'].append(len(s.J['nodes'])-1); s.idx[node] = len(s.J['meshes'])-1
        s.J['meshes'][s.idx[node]]['primitives'].append(pr); s.tally[node] = s.tally.get(node, 0)+len(tri)
    tally = {}
    def image(s, name, img, q=88):
        import cv2
        b = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, q])[1].tobytes()
        while len(s.B) % 4: s.B.append(0)
        s.J['bufferViews'].append(dict(buffer=0, byteOffset=len(s.B), byteLength=len(b))); s.B.extend(b); s.J.setdefault('images', []).append(dict(name=name, mimeType='image/jpeg', bufferView=len(s.J['bufferViews'])-1)); print(f'  {name}: {img.shape[1]}x{img.shape[0]} {len(b)//1024} KB')
MATS = dict(skin=((.47, .29, .20), 0, .5), wet=((.5, .2, .17), 0, .25), eye=((.7, .65, .6), 0, .1), lash=((.02, .015, .012), 0, .5), brow=((.05, .034, .024), 0, .5), cloth=((.030, .030, .032), 0, .9), liner=((.018, .018, .020), 0, .85), ceramic=((.040, .042, .046), 0, .34), bone=((.27, .260, .236), 0, .36), metal=((.20, .20, .21), 1, .34), light=((.565, 1., .010), 0, .5))
def build(out):
    par = {1: dict(lift=0., crease=2.9, full=1.0, brow=0.), -1: dict(lift=-.22, crease=2.55, full=1.12, brow=.45)}; L = []; halves = []; mir = lambda d: {k: (flip(v) if k in ('p0', 'p1', 'n0', 'n1') else v[:, ::-1] if k == 'tri' else v) for k, v in d.items()}; extras = {}
    for sg in (1, -1):
        s = side(par[sg]); halves.append((sg, s)); fx = (lambda d: d) if sg > 0 else mir; f = lambda a: a.reshape(-1, a.shape[-1]); nm = 'l' if sg > 0 else 'r'
        uv = (f(s['q'])*[sg, 1]-[UX, UY])/[UW, UH]; col = np.stack([0*s['wet'], s['wet'], s['prox'], 0*s['wet']], -1)
        L.append(('head', 'skin', fx(dict(p0=f(s['p0']), p1=f(s['p1']), n0=f(s['n0']), n1=f(s['n1']), uv=uv, uv1=np.stack([s['up'], s['prox']], -1).reshape(-1, 2), col=f(col), tri=s['tri']))))
        for d in lashes(s, 11+sg): L.append((f'lashes_{nm}', 'lash', fx({**d, 'thin': 1})))
        L.append((f'brow_{nm}', 'brow', fx({**brow(s, 21+sg, par[sg]), 'thin': 1})))
        for d in (*carun(), lining(s)): L.append(('corners', 'wet', fx(d)))
        L.append(('whites', 'eye', fx(lining(s, True))))
        # where the lid edges cross the eyeball, as elevation angles: the eye shader uses it for shade and the tear line
        j = int(np.argmin(abs(s['ring']-2))); X = np.linspace(-15, 13, 24); el = lambda p: np.arctan2(p[:, 1], p[:, 2]); T4 = []
        for a, b in ((0, s['nu']), (s['nu'], s['p0'].shape[1])):
            for k in ('p0', 'p1'): p = s[k][j, a:b]; o = np.argsort(p[:, 0]); T4.append(np.interp(X+EX, p[o, 0], el(p)[o]))
        extras['lid_'+nm] = np.array(T4).T.ravel().round(4).tolist()
    for k, (p, r, c, o, m) in PLATES.items(): L.append((k, m, sheet(p, np.maximum(r, 2.6), c, o, 6.5, .8, gap=1.0, f=hard, step=1.7, rows=11)))
    for i, (p, r, c, o, t, b) in enumerate(HOOD): L.append(('hood', 'cloth', sheet(p, r, c, o, t, b, gap=0, step=2.4 if i == 0 else 3.6, rows=6 if i == 0 else 15, cloth=(lambda q: .4*drape(q)) if i == 0 else (lambda q: 1.7*drape(q)))))
    L += [('hood', 'liner', liner()), ('hood', 'cloth', cowl())]
    # a latch across the gap between the right cheek and jaw plates, and a few fasteners
    L.append(('fittings', 'metal', sheet([(-60.5, -46.5), (-51.5, -44.5), (-48.5, -56), (-50.5, -63), (-57.5, -62)], 1.6, ((-55.5, -50), (-53, -58)), 5.7, 3, .5, gap=0, step=1., rows=5, f=hard)))
    for x, y, o in ((-94, -24, 4.4), (-24, -74, 3.1), (92, -20, 4.8), (-34, -103, 3.9), (42, -106, 2.6)): a = np.linspace(0, 2*np.pi, 9)[:-1]; L.append(('fittings', 'metal', sheet(np.stack([x+1.7*np.cos(a), y+1.7*np.sin(a)], -1), 1, (x, y), o+.35, 1.4, .3, gap=0, step=.9, rows=3, f=hard)))
    lt, path = strip([(57, -26.6), (68, -17.9), (79.6, -8.3), (92, -9.4), (104.3, -10.9), (109.6, -26), (113, -37)], 2.9, .5); L.append(('light', 'light', lt)); extras['lightpath'] = path[::6].round(2).ravel().tolist()
    parts = [d for _, _, d in L]; print('light on every point'); a0 = occlude(parts, ('p0', 'n0')); a1 = occlude(parts, ('p1', 'n1')); g = Pack(MATS, 'perspective2077 watcher'); g.J['extensionsUsed'] = ['KHR_mesh_quantization']; g.J['extensionsRequired'] = ['KHR_mesh_quantization']
    for d, a in zip(parts, a0):
        if 'wide' not in d: continue
        # the two halves of a panel overlap a hair along the spine: give them the same light there
        w, r3 = d['wide'], a[3*d['wide']:4*d['wide']].copy(); near = cKDTree(d['p0'][3*w:4*w]).query(d['p0'][:w], k=min(24, w))[1]; mid = r3[near].mean(1)
        for i in range(3): a[i*w:(i+1)*w] = mid+(r3-mid)*(i/3)
    for (nd, mt, d), x, y in zip(L, a0, a1): g.prim(nd, mt, d, x, y if 'p1' in d and 'thin' not in d else None)
    g.prim('eye', 'eye', ball()); print(g.tally); al, nm = paint_skin(halves); g.image('skin', al, 86); g.image('skin_detail', nm, 82); ic, ih = paint_iris(); g.image('iris', ic, 92); g.image('iris_height', ih, 88); g.image('sclera', paint_sclera(), 88)
    extras.update(eye=dict(x=EX, r=R, corneaZ=CORNEA_Z, corneaR=CORNEA_R, limbus=LIMB), uv=[UX, UY, UW, UH], centre=C.tolist(), k=K); g.save(out, extras)
if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/models/watcher.glb'))
