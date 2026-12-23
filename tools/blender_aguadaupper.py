"""Fort Aguada, the upper fort on the hill: the walled court with its bastions, the gate and its bridge, the old lighthouse
of 1864, the cistern, the tiled house and the two walls that run down the hill.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python tools/blender_aguadaupper.py

writes web/public/models/aguadaupper.glb.   Metres: x east, y north, z up. x = y = 0 is 15.4921234, 73.7740001 (the old
lighthouse); z = 0 is SEA LEVEL. The court is level, at COURT below (70 m): just over the highest ground the game has inside
the walls (69.8), so no grass comes through it. In the script heights are counted from the court.

Where the sizes come from
  plan        OpenStreetMap relation 6411420 (outer and inner rings), 6411419 (the site with its moat), way 156468581 (the
              lighthouse, 12.3 m across), ways 156468642 / 156468655 (the path and the steps outside): used as they are.
  heights     cameras fitted to the user's photographs 3, 4 and 8 together, and to 7 for the gate; about 1 m either way.
  lighthouse  1.5 times as high as it is wide in every picture: 18.6 m to the tip of its finial, 16 m to the lantern, 12.9 to
              the gallery's rail. The Directorate of Lighthouses says 16 m, guide books 13 m, the map's tag 7 m is wrong.
              People standing at its foot in photograph 4 give 18.2 m.
  cistern     34 x 35 m, 0.65 m high, 15 vents on a grid 6.3 m apart, all from photographs 4 and 8. It is not on the map.
  the house   on the map's outline (its corner points 13, 14, 15 and the inner ring's first point); eaves and ridge from
              photographs 3, 4 and 5, which differ by a metre and a half: the middle is taken.
  south wall  the wall running down from the southern tip is NOT on the map: its line is traced on photograph 3.
Guessed: the moat's depth under the bridge (6 m; no picture shows floor and rim together), the undersides of everything the
trees hide, the insides of the gate and the doors.
"""
import bpy, math, pathlib, random, json
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = pathlib.Path(__file__).resolve().parent.parent
random.seed(5)
COURT = 70.0
L1, L2, L3, L4 = '#6c3e29', '#643825', '#73442d', '#5b3120'                    # laterite, four close tones
TOP, WALK, EARTH, PAVE, PAVE2, TERC = '#7a4a33', '#a95f33', '#b06c3b', '#9a6039', '#965c37', '#a5917a'   # wall tops, red walks, the court's earth and paving, the terrace's plaster
RED, REDD = '#b2463a', '#8a2f28'                                                # the cistern's red paint, its sides
WHITE, GREY, STREAK, STAIN, TILE, TILED, DARK, GLASS, IRON = '#e2ded3', '#d0cbc0', '#bfbab0', '#aaa59c', '#9c5232', '#a8432f', '#241a15', '#2b2f36', '#3a3a3c'
parts = {}


def add(col, verts, faces, want):
    """Faces turned to look along `want` (one direction, or one a face)."""
    V, F = parts.setdefault(col, ([], [])); q = [Vector(v) for v in verts]
    for k, f in enumerate(faces):
        nrm = Vector((0, 0, 0)); c = sum((q[i] for i in f), Vector((0, 0, 0))) / len(f)
        for i in range(len(f)): nrm += (q[f[i - 1]] - c).cross(q[f[i]] - c)
        way = f if nrm.dot(Vector(want[k] if isinstance(want, list) else want)) >= 0 else f[::-1]
        n = len(V); V.extend(tuple(verts[i]) for i in way); F.append(tuple(range(n, n + len(way))))


def stone(z): return random.choice((L1, L1, L2, L2, L3, L4))
def courses(b0, b1, t0, t1, want, row=1.05, run=(2.8, 6.5), n=None, tone=stone):
    """A wall face from its foot b0-b1 to its top t0-t1, laid in courses of close tones."""
    b0, b1, t0, t1 = map(Vector, (b0, b1, t0, t1)); n = n or max(1, round((t0.z + t1.z - b0.z - b1.z) / 2 / row)); L = (b1 - b0).length
    if L < .02: return
    for j in range(n):
        v0, v1 = j / n, (j + 1) / n; a = 0.
        while a < 1 - 1e-6:
            e = a + random.uniform(*run) / L; e = 1. if e > 1 - 1.4 / L else e
            p = [b0.lerp(b1, u).lerp(t0.lerp(t1, u), v) for u, v in ((a, v0), (e, v0), (e, v1), (a, v1))]
            add(tone(0), p, [(0, 1, 2, 3)], want); a = e


V2 = lambda p: Vector((p[0], p[1]))
def flat(col, loop, z=None, up=1): add(col, [(p[0], p[1], p[2] if z is None else z) for p in loop], tessellate_polygon([[Vector((p[0], p[1], 0)) for p in loop]]), (0, 0, up))
def quad(col, a, b, c, d, want): add(col, [tuple(a), tuple(b), tuple(c), tuple(d)], [(0, 1, 2, 3)], want)
def nout(a, b, c):                                    # the level direction square to a-b, away from the point c
    e = V2(b) - V2(a); n = Vector((e.y, -e.x)).normalized(); return n if n.dot(V2(a) - V2(c)) > 0 else -n
def prism(col, loop, z0, z1, top=None, bottom=False):
    """An upright block on a level outline."""
    n = len(loop); c = sum((V2(p) for p in loop), Vector((0, 0))) / n; vs = [(p[0], p[1], z) for z in (z0, z1) for p in loop]
    for i in range(n): j = (i + 1) % n; add(col, vs, [(i, j, n + j, n + i)], (*nout(loop[i], loop[j], c), 0))
    flat(top or col, loop, z1)
    if bottom: flat(col, loop, z0, -1)
def lathe(col, prof, n=24, a0=0., a1=2 * math.pi, c=(0, 0), cap=False):
    full = a1 - a0 > 6.28; m = n if full else n + 1; ang = [a0 + (a1 - a0) * k / n for k in range(m)]
    vs = [(c[0] + r * math.cos(a), c[1] + r * math.sin(a), z) for r, z in prof for a in ang]
    for j in range(len(prof) - 1):
        (r0, z0), (r1, z1) = prof[j], prof[j + 1]
        for k in range(n): q = (k + 1) % m; a = a0 + (a1 - a0) * (k + .5) / n; s = 1 if z1 >= z0 else -1; add(col, vs, [(j * m + k, j * m + q, (j + 1) * m + q, (j + 1) * m + k)], (math.cos(a) * (z1 - z0) or 0, math.sin(a) * (z1 - z0) or 0, r0 - r1) if abs(z1 - z0) > 1e-6 else (0, 0, 1 if r0 > r1 else -1))
    if cap: add(col, vs[-m:], [tuple(range(m))], (0, 0, 1))


# the game's ground round the fort, to know how deep the walls must go
G = json.loads((ROOT.parent / 'place-book' / 'outlines' / 'aguada-upper.json').read_text())['ground']
def dem(x, y):
    R = G['rows']; i = min(max((x - G['x0']) / G['step'], 0), len(R[0]) - 1.001); j = min(max((G['y0'] - y) / G['step'], 0), len(R) - 1.001); a, b = int(i), int(j); u, v = i - a, j - b
    return R[b][a] * (1 - u) * (1 - v) + R[b][a + 1] * u * (1 - v) + R[b + 1][a] * (1 - u) * v + R[b + 1][a + 1] * u * v - COURT
MOAT, DECK, TERR, RAMP_N, PAR = -8.4, -2.4, 4.6, 4.0, 5.3   # the moat's floor, the bridge, the terrace over the gate, the rampart walk, the gate bastion's parapet

# ============ the map's points (relation 6411420) ============
R_ = [(-93., -21.5), (-76.6, -20.7), (-75.9, -24.4), (-59.2, -25.8), (-37.3, -29.5), (-15.6, -51.), (2.2, -53.5), (2.2, -58.8), (6.7, -59.7), (7., -58.4), (10.4, -58.4), (10.4, -32.1), (13.6, -30.8), (17.3, -39.7), (30.2, -34.6), (23.9, -18.5), (27.4, -17.3)]
B = [(35.9, -14.2), (35.1, -12.5), (34.7, -11.7), (24.9, 6.2), (19., 3.9), (-7.3, 69.9), (.4, 72.7), (-7.5, 101.2), (-32.6, 86.3), (-28.7, 77.6), (-79.2, 60.9), (-89.1, 57.), (-90.8, 61.6), (-82.1, 66.), (-82.2, 70.6), (-115.9, 65.3), (-101.5, 39.2), (-92.7, 41.3), (-84.9, 2.), (-93.3, 2.), (-93., -21.5)]
I = [(10.9, -23.8), (7.3, -13.8), (15.6, -10.1), (14.6, -8.), (17.6, -5.4), (-7.4, 56.5), (-10.6, 55.2), (-18.2, 74.6), (-83.7, 53.2), (-86.2, 42.9), (-72., -20.4), (-56.8, -22.1), (-34.7, -26.7), (-13.6, -48.7), (4.4, -50.7), (4.5, -56.7), (8.6, -57.), (8., -25.2)]

# ============ the court ============
KERB = [(-34.7, -26.7), (7.95, -25.9)]               # photographs 3 and 8: south of this line the court is bare red earth
def lerp2(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
CC, CA = Vector((-28.4, 18.4)), .324                 # the cistern's middle and angle
cu, cv = Vector((math.cos(CA), math.sin(CA))), Vector((-math.sin(CA), math.cos(CA)))
C = lambda u, v: tuple(CC + cu * u + cv * v)
HU, HV = 17., 17.5
court = I[1:13] + [KERB[1], (8., -25.2), I[0]]
def clip(poly, p, n, d):
    """The part of a (possibly bent) outline on the side n of a line: enough for the simple cuts here."""
    out = []; f = lambda q: (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1] - d
    for a, b in zip(poly, poly[1:] + poly[:1]):
        x, y = f(a), f(b)
        if x >= 0: out.append(a)
        if x * y < 0: out.append(lerp2(a, b, x / (x - y)))
    return out
# laterite paving north and east of the cistern, in long courses; earth to the west and south (photographs 3 and 4)
east = clip(court, CC, cu, HU - .02); west = clip(court, CC, -cu, -HU + .02)
north = clip(west, CC, cv, HV - .02); rest = clip(west, CC, -cv, -HV + .02)
def paving(poly, axis, step=3.2):
    lo = min((q[0] - CC.x) * axis.x + (q[1] - CC.y) * axis.y for q in poly); hi = max((q[0] - CC.x) * axis.x + (q[1] - CC.y) * axis.y for q in poly); k = 0
    while lo + k * step < hi:
        s = clip(clip(poly, CC, axis, lo + k * step), CC, -axis, -(lo + (k + 1) * step))
        if len(s) > 2: flat((PAVE, PAVE2)[k % 2], s, 0.)
        k += 1
paving(north, cv); paving(east, cu)
under = clip(clip(rest, CC, -cu, -HU + .02), CC, cu, -HU - .02); wst = clip(rest, CC, -cu, HU - .02)
flat(EARTH, wst, 0.); flat(PAVE, clip(under, CC, -cv, HV - .02), 0.)
flat(EARTH, [KERB[0], I[13], I[14], I[15], I[16], KERB[1]], 0.)
e = nout(*KERB, (0, 0)); prism(TOP, [KERB[0], KERB[1], tuple(V2(KERB[1]) + e * .45), tuple(V2(KERB[0]) + e * .45)], 0, .16)

# ============ the walls and ramparts ============
LEAN = .032                                          # how far the faces lean back, metres a metre
def skin(ps, hs, f, side, cord=None, ext=(0, 0), n=None):
    """The outer face of a run of walls on the map's line ps, its corners joined; hs the top at each point, f the foot (one,
    or one a point), side +1 or -1: which way is out. Ends can run on by ext to bury themselves in the next wall. Returns the top's points."""
    ps = [V2(p) for p in ps]; ps[0] = ps[0] + (ps[0] - ps[1]).normalized() * ext[0]; ps[-1] = ps[-1] + (ps[-1] - ps[-2]).normalized() * ext[1]; N = len(ps); f = f if isinstance(f, list) else [f] * N
    nm = [Vector((q.y - p.y, p.x - q.x)).normalized() * side for p, q in zip(ps, ps[1:])]; ma = [nm[max(0, i - 1)] for i in range(N)]; mb = [nm[min(N - 2, i)] for i in range(N)]
    mit = [(a + b) / max(.5, 1 + a.dot(b)) for a, b in zip(ma, mb)]
    at = lambda i, z, d=0.: (*(ps[i] - mit[i] * (LEAN * (z - f[i]) - d)), z)
    for i in range(N - 1):
        o = (*nm[i], 0); j = i + 1; courses(at(i, f[i]), at(j, f[j]), at(i, hs[i]), at(j, hs[j]), o, n=n or max(4, round((hs[i] + hs[j] - f[i] - f[j]) / 2 / 1.05)))
        if cord:                                      # the string course under the parapet (photographs 5 and 7)
            q = lambda k, dz, d: at(k, hs[k] - cord + dz, d)
            quad(TOP, q(i, -.1, .16), q(j, -.1, .16), q(j, .1, .16), q(i, .1, .16), o); quad(TOP, q(i, .1, .16), q(j, .1, .16), q(j, .1, -.05), q(i, .1, -.05), (0, 0, 1)); quad(L4, q(i, -.1, .16), q(j, -.1, .16), q(j, -.1, -.05), q(i, -.1, -.05), (0, 0, -1))
    return [Vector(at(i, hs[i])[:2]) for i in range(N)]
MID = (-35, 15)
moat_foot = MOAT - 4

# ---- west and north: a broad rampart, its red walk open to the court, bastions at the corners ----
def outward(i, j):                                    # outward on the outer ring (which goes round against the clock from the gate)
    e = (V2(B[j]) - V2(B[i])).normalized(); return Vector((e.y, -e.x))
LOW = .55                                             # a low broken parapet along the outer edge
def ring_in(idx, d):
    """Outer ring points moved in by d, mitred."""
    out = []
    for i in idx:
        a, b = outward(i - 1, i), outward(i, (i + 1) if i + 1 < len(B) else i - 1 + 0) if i + 1 < len(B) else outward(i - 1, i)
        m = a + b; out.append(V2(B[i]) - m * (d / max(.5, 1 + a.dot(b))))
    return out
ax = LEAN * (RAMP_N + LOW - moat_foot)
oi = list(range(5, 21)); lip0, lip1 = ring_in(oi, ax), ring_in(oi, ax + .7); skin(B[5:21], [RAMP_N + LOW] * 16, moat_foot, 1, .35, (1.5, .6))
for k in range(len(oi) - 1):
    o = outward(oi[k], oi[k] + 1); z = RAMP_N + LOW
    quad(TOP, (*lip0[k], z), (*lip0[k + 1], z), (*lip1[k + 1], z), (*lip1[k], z), (0, 0, 1)); quad(L2, (*lip1[k], RAMP_N), (*lip1[k + 1], RAMP_N), (*lip1[k + 1], z), (*lip1[k], z), (*-o, 0))
inner = I[6:11]                                       # (-10.6, 55.2) ... (-72, -20.4)
flat(WALK, [(*q, RAMP_N) for q in lip1] + [(*q, RAMP_N) for q in (R_[1], I[10], I[9], I[8], I[7], I[6], I[5])])
for a, b in zip(I[6:10], I[7:11]):
    courses((*a, 0), (*b, 0), (*a, RAMP_N), (*b, RAMP_N), (*-nout(a, b, MID), 0), n=4)
courses((*I[5], 0), (*I[6], 0), (*I[5], RAMP_N), (*I[6], RAMP_N), (*(V2(I[6]) - V2(I[7])).normalized() * -1, 0), n=4)
# merlons on the three bastions (photographs 3 and 7)
def merlons(pts, z, w=2.1, gap=1.2, h=.85, t=.7):
    for a, b, o in pts:
        a, b = V2(a), V2(b); L = (b - a).length; e = (b - a) / L; m = max(1, int((L + gap) / (w + gap))); s = (L - m * w) / m
        for k in range(m):
            u = s / 2 + k * (w + s); prism(random.choice((L1, L2, L3)), [tuple(a + e * u), tuple(a + e * (u + w)), tuple(a + e * (u + w) - o * t), tuple(a + e * u - o * t)], z, z + h, TOP)
merlons([(lip0[k], lip0[k + 1], outward(oi[k], oi[k] + 1)) for k in (0, 1, 2, 3, 7, 8, 9, 10, 14)], RAMP_N + LOW)
# the arched doors into the west rampart (photographs 3 and 8: they fall on the map's inner wall)
def arch(w, spring, n=8): return [(-w / 2, 0), (w / 2, 0)] + [(w / 2 * math.cos(k / n * math.pi), spring + w / 2 * math.sin(k / n * math.pi)) for k in range(n + 1)]
def opening(col, p, d, shape, z, out=.06): e = Vector((-d.y, d.x)); add(col, [(*(V2(p) + d * out + e * u), z + h) for u, h in shape], [tuple(range(len(shape)))], (*d, 0))
def surround(p, d, w, spring, z, t=.28, out=.12):
    o, i = arch(w + 2 * t, spring), arch(w, spring); e = Vector((-d.y, d.x)); pt = lambda q, k: (*(V2(p) + d * k + e * q[0]), z + q[1]); o, i = o[1:] + o[:1], i[1:] + i[:1]
    for a, b, c, f in zip(o, o[1:], i, i[1:]): quad(L3, pt(a, out), pt(b, out), pt(f, out), pt(c, out), (*d, 0)); quad(L4, pt(a, out), pt(b, out), pt(b, 0), pt(a, 0), (*(e * (a[0] + b[0])), a[1] + b[1]))
for p, a, b in (((-74.45, -9.), I[9], I[10]), ((-84.95, 48.05), I[8], I[9])):
    d = -nout(a, b, MID); opening(DARK, p, d, arch(1.9, 1.7), .02); surround(p, d, 1.9, 1.7, .02)

# ---- the east wall: a walk on the court's side, then the thick parapet with its sloping top (photographs 4 and 5) ----
a, b = V2(B[4]), V2(B[5]); e = (b - a).normalized(); o = outward(4, 5); ia, ib = V2(I[4]), V2(I[5]); T = (a - ia).dot(o)       # 4.7 m thick
WE, CR0, CR1, LO = 3., 4.58, 5.5, 1.2                 # the walk; the parapet's crest at the gate and at the north end; how far its top slopes
foot = moat_foot; k0, k1 = LEAN * (CR0 - LO - foot), LEAN * (CR1 - LO - foot)
skin(B[4:6], [CR0 - LO, CR1 - LO], foot, 1, .3, (1.4, 0))
ca, cb = ia + o * 1.75, ib + o * 1.75
def slope(u): return a.lerp(b, u) - o * (k0 + (k1 - k0) * u), ca.lerp(cb, u), CR0 + (CR1 - CR0) * u
m = 26
for k in range(m):                                    # the sloping top, in broad bands of stone
    (p, q, z), (p2, q2, z2) = slope(k / m), slope((k + 1) / m); mid, mid2 = p.lerp(q, .5), p2.lerp(q2, .5)
    quad(random.choice((TOP, L3, L1)), (*p, z - LO), (*p2, z2 - LO), (*mid2, z2 - LO / 2), (*mid, z - LO / 2), (0, 0, 1)); quad(random.choice((TOP, L3, L1)), (*mid, z - LO / 2), (*mid2, z2 - LO / 2), (*q2, z2), (*q, z), (0, 0, 1))
courses((*ca, WE), (*cb, WE), (*ca, CR0), (*cb, CR1), (*-o, 0), n=2)
quad(WALK, (*ia, WE), (*ib, WE), (*cb, WE), (*ca, WE), (0, 0, 1))
courses((*ia, 0), (*ib, 0), (*ia, WE), (*ib, WE), (*-o, 0), n=3)
quad(L2, (*ib, WE), (*cb, WE), (*cb, RAMP_N), (*ib, RAMP_N), (*-e, 0))        # the step up to the north rampart
flat(WALK, [(*q, RAMP_N) for q in (ib, cb, b - o * k1, lip1[0])])
quad(L1, (*cb, RAMP_N), (*(b - o * k1), RAMP_N), (*(b - o * k1), CR1 - LO), (*cb, CR1), (*e, 0))

# ---- the south walls: thin, rising from the southern tip to the west rampart ----
def thin(ps, qs, hs, side, ext=(0, 0)):
    """ps the outer line, qs the inner, hs the top at each."""
    t = skin(ps, hs, [min(dem(*p), dem(*q), dem(*r)) - 4 for p, q, r in zip(ps, ps[1:] + ps[-1:], ps[:1] + ps)], side, .55, ext)
    for k in range(len(ps) - 1):
        q, q2, h, h2 = qs[k], qs[k + 1], hs[k], hs[k + 1]
        quad(TOP, (*t[k], h), (*t[k + 1], h2), (*q2, h2), (*q, h), (0, 0, 1)); courses((*q, 0), (*q2, 0), (*q, h), (*q2, h2), (*(-nout(q, q2, (-20, -10)) if len(ps) > 2 else (-1, 0)), 0), n=1)
thin(R_[2:7], [I[10], I[11], I[12], I[13], (4.4, -50.7)], [RAMP_N, 2.9, 1.25, 1.1, 1.1], 1 if nout(R_[4], R_[5], (-10, 0)).dot(Vector((R_[5][1] - R_[4][1], R_[4][0] - R_[5][0]))) > 0 else -1, (.4, .8))
f = min(dem(*R_[0]), dem(*R_[2])) - 4; t = skin(R_[0:3], [RAMP_N + LOW] * 3, f, 1, .35, (.8, .8)); w = [t[0] + Vector((0, .7)), t[1] + Vector((-.6, .7)), t[2] + Vector((-.7, .1))]
for k in (0, 1): quad(TOP, (*t[k], RAMP_N + LOW), (*t[k + 1], RAMP_N + LOW), (*w[k + 1], RAMP_N + LOW), (*w[k], RAMP_N + LOW), (0, 0, 1)); quad(L2, (*w[k], RAMP_N), (*w[k + 1], RAMP_N), (*w[k + 1], RAMP_N + LOW), (*w[k], RAMP_N + LOW), (0, 1, 0) if k == 0 else (-1, 0, 0))
flat(WALK, [(*R_[1], RAMP_N), (*R_[2], RAMP_N), (*I[10], RAMP_N)])
# the southern tip: a small turret; then the wall back north to the house
tip = [R_[6], R_[7], R_[8], R_[9], R_[10], (10.4, -53.)]; f = dem(6, -60) - 4
t = skin(tip, [1.9] * 6, f, 1, .55, (1.2, 0)); flat(TOP, [(*q, 1.9) for q in t] ); prism(L1, [(3.4, -57.8), (6.6, -58.4), (6.6, -57.6), (3.4, -57.)], 1.9, 2.7, TOP)
courses((*t[0], 0), (*t[5], 0), (*t[0], 1.9), (*t[5], 1.9), (0, 1, 0), n=2)
thin([(10.4, -53.6), R_[11]], [(8.55, -53.6), (8., -25.2)], [1.15, 1.3], 1)
quad(L2, (*R_[11], dem(*R_[11]) - 4), (*R_[12], dem(*R_[11]) - 4), (*R_[12], 3.), (*R_[11], 3.), (.38, -.92, 0)); flat(TOP, [(*R_[11], 1.3), (8., -25.2, 1.3), (10.9, -23.8, 1.3), (*R_[12], 1.3)])

# ============ the gate: its terrace, the bastion beside it, the arch, the bridge ============
gf = moat_foot; gi = V2(B[0]); o_gate = nout(R_[16], B[0], (20, 5))
o1 = outward(2, 3); cor = V2(B[2]); r = 1.3           # the bastion's outer corner is rounded (photograph 7)
def gbat(z): return LEAN * (z - gf)
P1, P2 = V2(B[1]), V2(B[3]); g_in = -(P1 - P2).normalized()
# rounded corner between the gate's side and the long face
c0 = cor + g_in * 3.6; side_dir = (V2(R_[16]) - gi).normalized(); s0 = V2(B[1]) + side_dir * 2.2; ctr = [s0]
for k in range(1, 7): u = k / 7; ctr.append(s0 * (1 - u) ** 2 + V2(B[1]) * 2 * u * (1 - u) + c0 * u * u)
ctr += [c0, P2]
line = ctr + [V2(B[4])]; gt = skin(line, [PAR] * len(line), gf, 1, .95, (0, 1.2), n=17); nmg = [nout(p, q, (22, -8)) for p, q in zip(line, line[1:])]
gin = [q - (nmg[max(0, i - 1)] + nmg[min(len(nmg) - 1, i)]) * .9 / max(.5, 1 + nmg[max(0, i - 1)].dot(nmg[min(len(nmg) - 1, i)])) for i, q in enumerate(gt)]
for k in range(len(line) - 1): quad(TOP, (*gt[k], PAR), (*gt[k + 1], PAR), (*gin[k + 1], PAR), (*gin[k], PAR), (0, 0, 1)); quad(L2, (*gin[k], TERR), (*gin[k + 1], TERR), (*gin[k + 1], PAR), (*gin[k], PAR), (*-nmg[k], 0))
# the gate stands back behind the bastion's rounded corner (photograph 7)
BACK = 1.5; ga, gb = V2(R_[16]) + Vector((-.6, -.2)), s0; go = nout(ga, gb, (20, 5)); ga, gb = ga - go * BACK, gb - go * BACK
courses((*s0, gf), (*(s0 - go * (BACK + .1)), gf), (*gt[0], PAR), (*(s0 - go * (BACK + .1)), PAR), (*(ga - gb).normalized(), 0), n=17); quad(TOP, (*gt[0], PAR), (*gin[0], PAR), (*(s0 - go * (BACK + .1) - (ga - gb).normalized() * .6), PAR), (*(s0 - go * (BACK + .1)), PAR), (0, 0, 1))
# the terrace, one level from the lighthouse to the bastion, open to the court only by the gap beside the tower
BLD = [(1.5, -8.4), (4.1, -14.1), (8.4, -12.2), (5.8, -6.5)]           # way 1283341745: it is the terrace's western arm, and touches the tower (photograph 8)
TW0, TW1 = (.8, -5.6), (4., -4.)
E4 = gin[-1]
terr = [tuple(E4), I[4], I[3], I[2], I[1], I[0], (11.2, -23.7), R_[15], tuple(ga), tuple(gb)] + [tuple(q) for q in gin[:-1]]
flat(TERC, [(*q, TERR) for q in terr]); flat(TERC, [(*q, TERR) for q in (TW0, BLD[0], BLD[1], I[1], BLD[2], BLD[3], TW1)]); flat(TERC, [(*q, TERR) for q in (I[1], I[2], BLD[2])])
for p, q in ((I[4], I[3]), (I[3], I[2]), (I[2], BLD[2]), (BLD[2], BLD[3])): o = nout(p, q, (20, -15)) if p is not BLD[2] else Vector((.9, .41)); courses((*p, 0), (*q, 0), (*p, TERR), (*q, TERR), (*o, 0), n=4)
for p, q in ((BLD[3], TW1), (TW0, BLD[0]), (BLD[0], BLD[1]), (BLD[1], I[1]), (I[1], I[0]), (I[4], tuple(E4))): o = nout(p, q, (4.5, -10)) if q in BLD or q is I[1] or q is TW1 else Vector((-.94, -.34)) if p is I[1] else nout(p, q, (20, -15)); courses((*p, 0), (*q, 0), (*p, TERR), (*q, TERR), (*o, 0), n=4)
def rail(ps, z, wall=False):
    for p, q in zip(ps, ps[1:]):
        p, q = V2(p), V2(q); L = (q - p).length; e = (q - p) / L; o = Vector((-e.y, e.x))
        if wall: prism(WHITE, [tuple(p), tuple(q), tuple(q + o * .25), tuple(p + o * .25)], z, z + .95); continue
        for h in (.5, 1.): prism(IRON, [tuple(p - o * .025), tuple(q - o * .025), tuple(q + o * .025), tuple(p + o * .025)], z + h - .05, z + h)
        n = max(1, round(L / 1.6))
        for k in range(n + 1): c = p + e * (L * k / n); prism(IRON, [tuple(c + a * .03 + b * .03) for a, b in ((-e - o, 0 * e), (e - o, 0 * e), (e + o, 0 * e), (-e + o, 0 * e))], z, z + 1.)
rail([I[4], I[3], I[2]], TERR); rail([TW0, BLD[0], BLD[1]], TERR, True); rail(gin, PAR - .02)
# the gate's face, with its arch, between the bastion and the long wall
ge = (gb - ga).normalized(); GL = (gb - ga).length; GC = GL * .54
hole = [(GC + u, DECK + h) for u, h in arch(2.7, 3.85, 10)]
def gate_pt(u, z): return (*(ga + ge * u), z)
GT = PAR - .15; gx0, gx1 = GC - 1.7, GC + 1.7       # plain courses either side, one piece cut round the arch
for u0, u1 in ((0, gx0), (gx1, GL)): courses(gate_pt(u0, gf), gate_pt(u1, gf), gate_pt(u0, GT), gate_pt(u1, GT), (*go, 0), n=17)
courses(gate_pt(gx0, gf), gate_pt(gx1, gf), gate_pt(gx0, DECK - .3), gate_pt(gx1, DECK - .3), (*go, 0), n=7); courses(gate_pt(gx0, DECK + 5.4), gate_pt(gx1, DECK + 5.4), gate_pt(gx0, GT), gate_pt(gx1, GT), (*go, 0), n=2)
loops = [[(gx0, DECK - .3), (gx1, DECK - .3), (gx1, DECK + 5.4), (gx0, DECK + 5.4)], hole[::-1]]; fl = [q for l in loops for q in l]
add(L1, [gate_pt(*q) for q in fl], tessellate_polygon([[Vector((u, z, 0)) for u, z in l] for l in loops]), (*go, 0)); print('gate', round(GL, 2), 'arch at', [round(q, 1) for q in ga + ge * GC])
D_ = 3.4
for k in range(len(hole)): p, q = hole[k], hole[(k + 1) % len(hole)]; quad(random.choice((L2, L4)) if k else WALK, gate_pt(*p), gate_pt(*q), (*(ga + ge * q[0] - go * D_), q[1]), (*(ga + ge * p[0] - go * D_), p[1]), (*(ge * (GC - (p[0] + q[0]) / 2)), DECK + 2 - (p[1] + q[1]) / 2))
add(L4, [(*(ga + ge * u - go * D_), z) for u, z in hole], [tuple(range(len(hole)))], (*go, 0))
add(DARK, [(*(ga + ge * (GC + u) - go * (D_ - .08)), DECK + .02 + h) for u, h in ((-.2, 0), (1.15, 0), (1.15, 2.4), (-.2, 2.4))], [(0, 1, 2, 3)], (*go, 0))     # the doorway inside, to one side
prism(TOP, [tuple(ga + go * .15), tuple(gb + go * .15), tuple(gb), tuple(ga)], TERR - .45, TERR - .22, bottom=True); quad(TOP, (*ga, PAR - .15), (*gb, PAR - .15), (*(gb - go * .7), PAR - .15), (*(ga - go * .7), PAR - .15), (0, 0, 1)); quad(L2, (*(ga - go * .7), TERR), (*(gb - go * .7), TERR), (*(gb - go * .7), PAR - .15), (*(ga - go * .7), PAR - .15), (*-go, 0))
rail([tuple(ga - go * .7), tuple(gb - go * .7)], PAR - .15)
# the bridge: along the map's path from the arch to the outer bank, on two arches, a round pier with a pointed cap between
ba = ga + ge * GC; bb = V2((48.3, -9.7)); be = (bb - ba).normalized(); bo = Vector((-be.y, be.x)); BLN = (bb - ba).length; HW = 1.75; TB = DECK - .02
W1, W2 = BLN * .315, BLN * .71; aw = 3.7
prof = [(0, gf), (BLN, gf), (BLN, DECK), (0, DECK)]
def barch(c): return [(c - aw / 2, MOAT - 4.0 + .05)] + [(c + aw / 2 * math.cos(math.pi - k / 10 * math.pi), DECK - 1.15 - aw / 2 + aw / 2 * math.sin(k / 10 * math.pi)) for k in range(11)] + [(c + aw / 2, MOAT - 4.0 + .05)]
H1, H2 = barch(W1), barch(W2); loops = [prof, H1[::-1], H2[::-1]]
prof2 = [(0, gf), *H1, *H2, (BLN, gf), (BLN, DECK), (0, DECK)]
for s in (-1, 1):
    pt = lambda q: (*(ba + be * q[0] + bo * s * HW), q[1]); add(L4 if s > 0 else L2, [pt(q) for q in prof2], tessellate_polygon([[Vector((u, z, 0)) for u, z in prof2]]), (*(bo * s), 0))
    pr = [ba + be * .6 + bo * s * (HW - .02), bb + bo * s * (HW - .02)]; rail([tuple(q) for q in pr], DECK)
    c = ba + be * ((W1 + W2) / 2) + bo * s * HW; lathe(L1, [(1.02, gf), (.98, -5.9)], 12, c=c); lathe(TOP, [(1.12, -5.9), (1.12, -5.65), (.98, -5.65), (.05, -3.3)], 12, c=c)
for h in (H1, H2):
    c = (h[0][0] + h[-1][0]) / 2
    for p, q in zip(h, h[1:]): quad(random.choice((L2, L4)), *[(*(ba + be * u + bo * s * HW), z) for (u, z), s in ((p, -1), (q, -1), (q, 1), (p, 1))], (*(be * (c - (p[0] + q[0]) / 2)), (DECK - 3 - (p[1] + q[1]) / 2) if p[0] != q[0] else 0))
quad(WALK, *[(*(ba + be * u + bo * s * HW), DECK) for u, s in ((0, -1), (BLN, -1), (BLN, 1), (0, 1))], (0, 0, 1))

# ---- the outer bank: the red path along the moat with its low wall, and the steps down (ways 156468642, 156468655) ----
path = [(48.3, -9.7), (46.5, 1.6), (41.5, 10.5), (28.1, 31.7), (20.6, 50.3), (19.5, 72.)]; bank = [(47.5, -10.9), (44.4, -4.7), (38.7, 5.6), (24.2, 31.7), (18., 43.2), (14.8, 72.)]
zs_p = [DECK, DECK, DECK, DECK + .1, DECK + .25, DECK + .45]      # rises a little north, so the ground stays under it
outerl = [(53.2, -8.0), (50.6, 3.2), (45.4, 12.8), (32., 33.8), (24.6, 51.4), (23.4, 72.)]
for k in range(5):
    p, q, p2, q2, z, z2 = bank[k], bank[k + 1], outerl[k], outerl[k + 1], zs_p[k], zs_p[k + 1]; o = nout(p, q, (60, 40)); oo = nout(p2, q2, (0, 0))
    courses((*p, moat_foot), (*q, moat_foot), (*p, z + .3), (*q, z2 + .3), (*o, 0), n=9); pp, qq = V2(p) - o * .5, V2(q) - o * .5
    quad(TOP, (*p, z + .3), (*q, z2 + .3), (*qq, z2 + .3), (*pp, z + .3), (0, 0, 1)); quad(L2, (*pp, z), (*qq, z2), (*qq, z2 + .3), (*pp, z + .3), (*-o, 0))
    ow, ow2 = V2(p2) - oo * .55, V2(q2) - oo * .55; f = min(dem(*p2), dem(*q2)) - 4
    quad(WALK, (*pp, z), (*qq, z2), (*ow2, z2), (*ow, z), (0, 0, 1)); h = 1.05 if k < 4 else .6
    courses((*p2, f), (*q2, f), (*p2, z + h), (*q2, z2 + h), (*oo, 0)); quad(TOP, (*p2, z + h), (*q2, z2 + h), (*ow2, z2 + h), (*ow, z + h), (0, 0, 1)); quad(L1, (*ow, z), (*ow2, z2), (*ow2, z2 + h), (*ow, z + h), (*-oo, 0))
    if k == 4: quad(L2, (*q, moat_foot), (*q2, moat_foot), (*q2, z2 + h), (*q, z2 + .3), (0, 1, 0))
sa, sb = V2((49.7, -8.3)), V2((65.6, -1.9)); se = (sb - sa).normalized(); so = Vector((-se.y, se.x)); zb = dem(*sb) + .05; top0 = sa + se * 1.7; SL = (sb - top0).length; n = round((DECK - zb) / .19); SW = 2.2
low = [bank[0], (47., -12.6), tuple(top0 - so * SW), tuple(top0 + so * SW), outerl[0]]; flat(WALK, [(*q, DECK) for q in low]); flat(WALK, [(*q, DECK) for q in (bank[0], outerl[0], tuple(V2(outerl[0]) * .5 + V2(bank[0]) * .5 + Vector((0, .6))))])
for k in range(n):
    z = DECK - (k + 1) * (DECK - zb) / n; p, q = top0 + se * (SL * k / n), top0 + se * (SL * (k + 1) / n)
    quad(L2, (*(p - so * SW), z), (*(p + so * SW), z), (*(p + so * SW), z + (DECK - zb) / n), (*(p - so * SW), z + (DECK - zb) / n), (*se, 0)); quad(TOP, (*(p - so * SW), z), (*(p + so * SW), z), (*(q + so * SW), z), (*(q - so * SW), z), (0, 0, 1))
for s in (-1, 1):
    p, q = top0 + so * s * SW, sb + so * s * SW; f0, f1 = dem(*sa) - 4, zb - 4; w = so * s * .5
    courses((*(p + w), f0), (*(q + w), f1), (*(p + w), DECK + .5), (*(q + w), zb + .5), (*(so * s), 0), n=5); quad(TOP, (*p, DECK + .5), (*q, zb + .5), (*(q + w), zb + .5), (*(p + w), DECK + .5), (0, 0, 1)); quad(L1, (*p, DECK - .3), (*q, zb - .3), (*q, zb + .5), (*p, DECK + .5), (*(so * -s), 0)); quad(L2, (*q, f1), (*(q + w), f1), (*(q + w), zb + .5), (*q, zb + .5), (*se, 0))
p, q = V2((47., -12.6)), top0 - so * SW; courses((*p, dem(*p) - 4), (*q, dem(*q) - 4), (*p, DECK + .5), (*q, DECK + .5), (*nout(p, q, (47, 5)), 0)); courses((*p, moat_foot), (*bank[0], moat_foot), (*p, DECK + .3), (*bank[0], DECK + .3), (-.93, -.3, 0))

# ============ the two walls that run down the hill ============
def hillwall(line, tops, w, col_out=None):
    """A wall down the slope: its line, the top's height at each point, its width; the top rounded off in three faces."""
    pts, hs = [line[0]], [tops[0]]
    for k in range(len(line) - 1):
        n = max(1, round((V2(line[k + 1]) - V2(line[k])).length / 9)); pts += [lerp2(line[k], line[k + 1], j / n) for j in range(1, n + 1)]; hs += [tops[k] + (tops[k + 1] - tops[k]) * j / n for j in range(1, n + 1)]
    off = []
    for k in range(len(pts)):
        a, b = V2(pts[max(0, k - 1)]), V2(pts[min(len(pts) - 1, k + 1)]); e = (b - a).normalized(); off.append(Vector((-e.y, e.x)))
    for k in range(len(pts) - 1):
        for s in (-1, 1):
            p, q = V2(pts[k]) + off[k] * s * w / 2, V2(pts[k + 1]) + off[k + 1] * s * w / 2; f, f1 = dem(*p) - 4, dem(*q) - 4; o = off[k] * s
            courses((*(p + o * .25), f), (*(q + o * .25), f1), (*p, hs[k] - .45), (*q, hs[k + 1] - .45), (*o, 0), n=max(4, round((hs[k] - f) / 1.2)))
            p2, q2 = V2(pts[k]) + off[k] * s * w * .2, V2(pts[k + 1]) + off[k + 1] * s * w * .2; quad(random.choice((TOP, L3)), (*p, hs[k] - .45), (*q, hs[k + 1] - .45), (*q2, hs[k + 1]), (*p2, hs[k]), (*o, 1))
        quad(random.choice((TOP, L3)), *[(*(V2(pts[j]) + off[j] * s * w * .2), hs[j]) for j, s in ((k, -1), (k + 1, -1), (k + 1, 1), (k, 1))], (0, 0, 1))
    k = len(pts) - 1; o = off[k]; p = V2(pts[k]); e = (V2(pts[k]) - V2(pts[k - 1])).normalized(); f = dem(*p) - 4
    add(L2, [(*(p + o * (w / 2 + .25)), f), (*(p - o * (w / 2 + .25)), f), (*(p - o * w / 2), hs[k] - .45), (*(p - o * w * .2), hs[k]), (*(p + o * w * .2), hs[k]), (*(p + o * w / 2), hs[k] - .45)], [tuple(range(6))], (*e, 0))
ln = [(26.6, -16.2), (45.6, -23.7), (70.8, -33.8), (95., -43.5), (112.8, -50.8)]; N_ = [(p, dem(*p)) for p in ln]
hillwall(ln, [PAR + .1] + [d + h for (p, d), h in zip(N_[1:], (10.6, 7.4, 5.5, 4.6))], 1.9)
end = [(112., -52.7), (119.5, -55.8), (123.2, -54.7), (122.6, -51.9), (114.4, -47.3)]; h = dem(113, -51) + 4.8; f = dem(120, -56) - 4      # the small bastion at its foot
t = skin(end + end[:1], [h] * 6, f, 1, .6); flat(WALK, [(*q, h) for q in t[:5]])
ln = [(8.4, -58.3), (16., -74.), (24.5, -92.), (33., -112.)]; hillwall(ln, [1.2] + [dem(*p) + 3.4 for p in ln[1:]], 1.7)

# ============ the old lighthouse ============
R0, R1, R2, R3 = 6.15, 5.95, 5.62, 5.42; E1, E2, E3 = 3.6, 8.0, 12.1; NT = 48
def band(r0, z0, r1, z1, n=6):                        # whitewash; the rain streaks hang from the ring above, damp rises at the foot
    run = 0; ln = 0; c0 = GREY
    for k in range(NT):
        if run <= 0: run = random.choice((1, 1, 1, 2)); c0 = random.choice((WHITE, WHITE, GREY, GREY, GREY, STREAK, STREAK, STAIN)); ln = random.randint(1, n)
        run -= 1; a, b = 2 * math.pi * k / NT, 2 * math.pi * (k + 1) / NT; low = random.randint(0, 1) if z0 < 1 else 0
        cut = max(low, n - max(1, ln + random.randint(-1, 1))); segs = [(0, low, STREAK), (low, cut, WHITE), (cut, n, c0)]
        for j0, j1, c in segs:
            if j1 <= j0: continue
            ra, rb, za, zb_ = (r0 + (r1 - r0) * j0 / n, r0 + (r1 - r0) * j1 / n, z0 + (z1 - z0) * j0 / n, z0 + (z1 - z0) * j1 / n)
            add(c, [(ra * math.cos(a), ra * math.sin(a), za), (ra * math.cos(b), ra * math.sin(b), za), (rb * math.cos(b), rb * math.sin(b), zb_), (rb * math.cos(a), rb * math.sin(a), zb_)], [(0, 1, 2, 3)], (math.cos((a + b) / 2), math.sin((a + b) / 2), 0))
for z0, z1, r0, r1 in ((-.3, E1 - .12, R0, R1), (E1 + .12, E2 - .12, R1 - .02, R2), (E2 + .12, E3 - .14, R2 - .02, R3)): band(r0, z0, r1, z1)
for z, r in ((E1, R1), (E2, R2), (E3, R3)):           # the three rings
    lathe(STREAK, [(r - .05, z - .16), (r + .17, z - .1), (r + .17, z + .08), (r - .05, z + .16)], NT)
lathe(GREY, [(R3 + .1, E3 + .14), (3.1, E3 + .14)], NT)
az = lambda x, y: math.atan2(y, x)
# photographs 4, 5, 8: the gallery is open to the south and east, with a balustrade; to the north and west it is walled in under a red lean-to roof
OPEN0, OPEN1 = math.radians(-160), math.radians(12)
n = 40
for k in range(n):
    a = OPEN0 + (OPEN1 - OPEN0) * (k + .5) / n; c, s = math.cos(a), math.sin(a); r = R3 - .12
    if k % 8 == 0: prism(WHITE, [(r * c + u * c - v * s, r * s + u * s + v * c) for u, v in ((-.2, -.2), (.2, -.2), (.2, .2), (-.2, .2))], E3 + .14, E3 + 1.35); lathe(GREY, [(.05, E3 + 1.35), (.17, E3 + 1.5), (.02, E3 + 1.75)], 6, c=(r * c, r * s))
    else: prism(WHITE, [(r * c + u * c - v * s, r * s + u * s + v * c) for u, v in ((-.08, -.09), (.08, -.09), (.08, .09), (-.08, .09))], E3 + .14, E3 + .92)
def arcwall(col, r0, r1, z0, z1, a0, a1, n, inside=True):
    lathe(col, [(r1, z0), (r1, z1)], n, a0, a1); lathe(col, [(r1, z1), (r0, z1)], n, a0, a1)
    if inside:
        for k in range(n): a, b = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n; quad(col, (r0 * math.cos(a), r0 * math.sin(a), z0), (r0 * math.cos(b), r0 * math.sin(b), z0), (r0 * math.cos(b), r0 * math.sin(b), z1), (r0 * math.cos(a), r0 * math.sin(a), z1), (-math.cos(a), -math.sin(a), 0))
arcwall(GREY, R3 - .26, R3 + .02, E3 + .9, E3 + 1.05, OPEN0, OPEN1, 24)
a0, a1 = OPEN1, OPEN0 + 2 * math.pi
lathe(WHITE, [(R3 - .02, E3 + .14), (R3 - .06, E3 + 1.75)], 24, a0, a1)        # the walled part, with small square windows
for a in (a0, a1): c, s = math.cos(a), math.sin(a); quad(WHITE, (3.1 * c, 3.1 * s, E3 + .14), (R3 * c, R3 * s, E3 + .14), (R3 * c, R3 * s, E3 + 1.75), (3.1 * c, 3.1 * s, E3 + 2.6), (s, -c, 0) if a == a0 else (-s, c, 0))
def ringplate(col, a, r, w, z0, z1, out=.06): c, s = math.cos(a), math.sin(a); add(col, [((r + out) * c - u * s, (r + out) * s + u * c, z) for u, z in ((-w / 2, z0), (w / 2, z0), (w / 2, z1), (-w / 2, z1))], [(0, 1, 2, 3)], (c, s, 0))
for k in range(7): ringplate(GLASS, a0 + (a1 - a0) * (k + .5) / 7, R3 - .03, .5, E3 + .85, E3 + 1.4)
lathe(TILED, [(R3 + .42, E3 + 1.62), (3.0, E3 + 2.75)], 24, a0, a1); lathe(TILED, [(R3 + .42, E3 + 1.5), (R3 + .42, E3 + 1.62)], 24, a0, a1); lathe(DARK, [(3.0, E3 + 1.5), (R3 + .42, E3 + 1.5)], 24, a0, a1)
# the upper drum: ribs, a row of arched openings, its own parapet
DR, DZ = 3.15, E3 + 3.15
lathe(WHITE, [(DR, E3 + .14), (DR - .08, DZ)], 28); lathe(GREY, [(DR + .1, DZ - .5), (DR + .1, DZ - .36), (DR - .1, DZ - .3)], 28); lathe(GREY, [(DR - .1, DZ - .5), (DR + .1, DZ - .5)], 28)
arcwall(WHITE, DR - .35, DR - .06, DZ, DZ + .55, 0, 2 * math.pi, 28); lathe(GREY, [(DR - .3, DZ + .02), (.3, DZ + .02)], 28)
for k in range(16):
    a = OPEN0 + (OPEN1 - OPEN0) * (k + .5) / 16; c, s = math.cos(a), math.sin(a)
    prism(GREY if k % 3 else WHITE, [(DR * c + u * c - v * s, DR * s + u * s + v * c) for u, v in ((-.15, -.07), (.1, -.07), (.1, .07), (-.15, .07))], E3 + .14, DZ - .5)
for a in (-105, -62, -20): ringplate(GLASS, math.radians(a), DR + .04, .8, E3 + .3, E3 + 2.0)
# the lantern: a square stair head beside it, glass, white dome and finial
LZ = DZ + .57
lathe(WHITE, [(1.35, LZ - .5), (1.35, LZ + .1)], 12); lathe(GREY, [(1.5, LZ + .1), (1.5, LZ + .2), (1.1, LZ + .2)], 12); lathe(GREY, [(1.1, LZ + .1), (1.5, LZ + .1)], 12)
lathe(GLASS, [(1.0, LZ + .2), (1.0, LZ + 1.35)], 10)
for k in range(10): a = 2 * math.pi * k / 10; c, s = math.cos(a), math.sin(a); prism(WHITE, [(1.04 * c + u * c - v * s, 1.04 * s + u * s + v * c) for u, v in ((-.05, -.05), (.05, -.05), (.05, .05), (-.05, .05))], LZ + .2, LZ + 1.35)
lathe(WHITE, [(.95, LZ + 1.35), (1.3, LZ + 1.35), (1.3, LZ + 1.45), (1.05, LZ + 1.75), (.62, LZ + 2.0), (.18, LZ + 2.13), (.12, LZ + 2.2), (.2, LZ + 2.33), (.1, LZ + 2.45), (.03, LZ + 2.8)], 12)
c, s = math.cos(math.radians(-70)), math.sin(math.radians(-70)); sq = [(1.62 * c + u * c - v * s, 1.62 * s + u * s + v * c) for u, v in ((-.6, -.6), (.55, -.6), (.55, .6), (-.6, .6))]; prism(GREY, sq, LZ - .5, LZ + 1.3, WHITE); ringplate(GLASS, math.radians(-70), 2.17, .5, LZ + .1, LZ + .9)
rail([(2.6 * math.cos(2 * math.pi * k / 10), 2.6 * math.sin(2 * math.pi * k / 10)) for k in range(11)], DZ + .02)
# windows and the door
def twin(a, z, w=.75, h=1.05): r = R0 + (R1 - R0) * z / E1 if z < E1 else R1 + (R2 - R1) * (z - E1) / (E2 - E1) if z < E2 else R2 + (R3 - R2) * (z - E2) / (E3 - E2); ringplate(GREY, a, r + .02, w + .3, z - .15, z + h + .15, .05); ringplate(GLASS, a, r + .02, w, z, z + h, .11)
for a, z in ((-14, 5.6), (62, .9), (152, 9.0), (-10, 9.3), (-128, 5.6)): twin(math.radians(a), z, .7 if z > 2 else .45)

# ============ the cistern's roof ============
CH = .65
loop = [C(-HU, -HV), C(HU, -HV), C(HU, HV), C(-HU, HV)]; prism(REDD, loop, -.3, CH, RED)
for s, d, L in ((cv, 'u', HU), (-cv, 'u', HU), (cu, 'v', HV)):                  # dark square air holes along its foot
    for k in range(6):
        t = -L + (k + .5) * 2 * L / 6; p = CC + s * (HV if d == 'u' else HU) + (cu if d == 'u' else cv) * t
        if d == 'v' and abs(t - 2.6) < 3.2: continue
        opening(DARK, p, s, [(-.3, .08), (.3, .08), (.3, .5), (-.3, .5)], 0)
for i in range(3):
    for j in range(5):
        c = CC + Vector((.5, .6)) + cu * (i - 1) * 6.25 + cv * (j - 2) * 6.45
        if i == 1 and j == 2: prism(GREY, [tuple(c + cu * a + cv * b) for a, b in ((-.9, -.9), (.9, -.9), (.9, .9), (-.9, .9))], CH, CH + .16, STREAK); continue
        prism(REDD, [tuple(c + cu * a + cv * b) for a, b in ((-.62, -.5), (.62, -.5), (.62, .5), (-.62, .5))], CH, CH + .78, GREY)
        for s in (-1, 1): opening(GREY, c + cv * s * .5, cv * s, [(-.4, .12), (.4, .12), (.4, .64), (-.4, .64)], CH)
# the head of its stairs: a red wedge on the east side, its door to the east (photographs 4 and 8)
sc = CC + cu * HU - cv * 1.6; e = cu; w = cv
sidev = lambda s: [(*(sc + w * s * 1.5 + e * u), z) for u, z in ((0, -.1), (3.7, -.1), (3.7, 2.5), (3.2, 2.5), (0, .95))]
for s in (-1, 1): add(REDD, sidev(s), [(0, 1, 2, 3, 4)], (*(w * s), 0))
for (u0, z0), (u1, z1), d in (((3.7, -.1), (3.7, 2.5), (*e, 0)), ((3.7, 2.5), (3.2, 2.5), (0, 0, 1)), ((3.2, 2.5), (0, .95), (0, 0, 1))): quad(RED if d[2] else REDD, *[(*(sc + w * s * 1.5 + e * u), z) for u, z, s in ((u0, z0, -1), (u1, z1, -1), (u1, z1, 1), (u0, z0, 1))], d)
opening(DARK, sc + e * 3.7, e, [(-.55, .05), (.55, .05), (.55, 1.95), (-.55, 1.95)], 0)
for k in range(2): p = sc - w * (1.5 + .9); prism(REDD, [tuple(p + e * a + w * b) for a, b in ((0, -.9), (.45 * (2 - k), -.9), (.45 * (2 - k), .9), (0, .9))], 0, .22 * (k + 1), RED)

# ============ the tiled house against the gate ============
ha, hb, hc, hd = map(V2, (R_[13], R_[14], R_[15], I[0]))                       # SW, SE, NE, NW corners, taken as its eaves
hu, hv = (hb - ha).normalized(), (hc - hb).normalized(); HWD, HLN = (hb - ha).length, (hc - hb).length; HP = lambda u, v, z: (*(ha + hu * u + hv * v), z)
FL, EV, RG_ = 1.0, 5.4, 8.3; ov = .55; base = dem(24, -37) - 4
walls = [(ov, ov), (HWD - ov, ov), (HWD - ov, HLN - .1), (ov, HLN - .1)]
for (u0, v0), (u1, v1), d in ((walls[0], walls[1], -hv), (walls[1], walls[2], hu), (walls[3], walls[0], -hu), (walls[2], walls[3], hv)): quad(WHITE, HP(u0, v0, FL), HP(u1, v1, FL), HP(u1, v1, EV), HP(u0, v0, EV), (*d, 0))
m = HWD / 2; gz = lambda u: EV + (RG_ - EV) * (1 - abs(u - m) / m)
add(WHITE, [HP(ov, ov, EV), HP(HWD - ov, ov, EV), HP(m, ov, gz(m) - .1)], [(0, 1, 2)], (*-hv, 0))
cur = [HP(ov + (HWD - 2 * ov) * k / 12, HLN - .1, EV + 3.1 * math.sin(math.pi * k / 12) + .15) for k in range(13)]     # its north gable: a curved white parapet (photograph 5)
add(GREY, [HP(ov, HLN - .1, EV - .2), HP(HWD - ov, HLN - .1, EV - .2)] + cur[::-1], [tuple(range(15))], (*hv, 0)); add(WHITE, [HP(ov, HLN - .45, EV - .2), HP(HWD - ov, HLN - .45, EV - .2)] + [(q[0] - hv.x * .35, q[1] - hv.y * .35, q[2]) for q in cur[::-1]], [tuple(range(15))], (*-hv, 0))
for p, q in zip(cur, cur[1:]): quad(GREY, p, q, (q[0] - hv.x * .35, q[1] - hv.y * .35, q[2]), (p[0] - hv.x * .35, p[1] - hv.y * .35, p[2]), (0, 0, 1))
for s, u in ((-1, 0), (1, HWD)):                      # the roof, its tiles in rows
    nrow = 14
    for k in range(nrow):
        v0, v1 = -.25 + (HLN - .2) * k / nrow, -.25 + (HLN - .2) * (k + 1) / nrow
        quad((TILE, '#8f4a2d', '#a4583a')[(k * 2 + (s > 0)) % 3], HP(u, v0, EV - .12), HP(u, v1, EV - .12), HP(m, v1, RG_), HP(m, v0, RG_), (0, 0, 1))
    quad(WHITE, HP(u, -.25, EV - .3), HP(u, HLN - .45, EV - .3), HP(u, HLN - .45, EV - .12), HP(u, -.25, EV - .12), (*(hu * s), 0)); quad(DARK, HP(u, -.25, EV - .3), HP(u, HLN - .45, EV - .3), HP(u - s * ov, HLN - .45, EV - .3), HP(u - s * ov, -.25, EV - .3), (0, 0, -1))
    quad(TILE, HP(u, -.25, EV - .3), HP(m, -.25, RG_ - .18), HP(m, -.25, RG_), HP(u, -.25, EV - .12), (*-hv, 0)); quad(DARK, HP(u, -.25, EV - .3), HP(m, -.25, RG_ - .18), HP(m, ov, RG_ - .18), HP(u, ov, EV - .3), (0, 0, -1))
add(TILED, [HP(m - .2, -.3, RG_ - .05), HP(m - .2, HLN - .45, RG_ - .05), HP(m, -.3, RG_ + .16), HP(m, HLN - .45, RG_ + .16), HP(m + .2, -.3, RG_ - .05), HP(m + .2, HLN - .45, RG_ - .05)], [(0, 1, 3, 2), (2, 3, 5, 4), (0, 2, 4)], [(*-hu, 1), (*hu, 1), (*-hv, 0)])
opening('#6b645a', HP(m, ov, 0)[:2], -hv, arch(2.3, 2.0), FL + .1); opening(DARK, HP(m, ov, 0)[:2], -hv, arch(1.7, 1.8), FL + .1, .12)
for u in (2.9, HWD - 2.9): opening(GREY, HP(u, ov, 0)[:2], -hv, arch(1.5, 1.5), FL + 1.1); opening(GLASS, HP(u, ov, 0)[:2], -hv, arch(1.0, 1.35), FL + 1.25, .12)
for k in range(5): opening(GREY, HP(HWD - ov, 2.2 + k * 3.2, 0)[:2], hu, [(-.65, 0), (.65, 0), (.65, 1.8), (-.65, 1.8)], FL + 1.1); opening(GLASS, HP(HWD - ov, 2.2 + k * 3.2, 0)[:2], hu, [(-.45, .2), (.45, .2), (.45, 1.65), (-.45, 1.65)], FL + 1.3, .12)
# the stone ledge it stands on, a yard out on the south and east, with a low wall
led = [HP(-.6, -2.4, 0)[:2], HP(HWD + 2., -2.4, 0)[:2], HP(HWD + 2., HLN - 1.5, 0)[:2], HP(-.6, HLN, 0)[:2]]
for p, q in ((led[0], led[1]), (led[1], led[2]), (led[3], led[0])): o = nout(p, q, tuple(ha + hu * m + hv * 8)); courses((*p, base), (*q, base), (*p, FL + .55), (*q, FL + .55), (*o, 0)); i0, i1 = V2(p) - o * .4, V2(q) - o * .4; quad(TOP, (*p, FL + .55), (*q, FL + .55), (*i1, FL + .55), (*i0, FL + .55), (0, 0, 1)); quad(L2, (*i0, FL), (*i1, FL), (*i1, FL + .55), (*i0, FL + .55), (*-o, 0))
flat(PAVE, [(*q, FL) for q in led]); quad(L2, (*led[2], base), (*R_[15], base), (*R_[15], TERR), (*led[2], FL), (*hv, 0))
# the small lean-to of old tiles between the house and the terrace
le = [HP(1.6, HLN, 0)[:2], HP(9.6, HLN, 0)[:2], HP(9.6, HLN + 2.9, 0)[:2], HP(1.6, HLN + 2.9, 0)[:2]]
add(TILE, [(*le[0], TERR + 2.35), (*le[1], TERR + 2.35), (*le[2], TERR + 1.85), (*le[3], TERR + 1.85)], [(0, 1, 2, 3)], (0, 0, 1)); add(DARK, [(*le[0], TERR + 2.6), (*le[1], TERR + 2.6), (*le[2], TERR + 1.7), (*le[3], TERR + 1.7)], [(0, 1, 2, 3)], (0, 0, -1)); quad(TILED, (*le[3], TERR + 1.7), (*le[2], TERR + 1.7), (*le[2], TERR + 1.85), (*le[3], TERR + 1.85), (*hv, 0))
for a, b, d in ((le[0], le[3], -hu), (le[1], le[2], hu)): quad(TILE, (*a, TERR + 2.6), (*b, TERR + 1.7), (*b, TERR + 1.85), (*a, TERR + 2.75), (*d, 0))
for t in (.03, .36, .67, .97): p = V2(le[3]).lerp(V2(le[2]), t) - hv * .35; prism(WHITE, [tuple(p + hu * a + hv * b) for a, b in ((-.2, -.2), (.2, -.2), (.2, .2), (-.2, .2))], TERR, TERR + 1.75)

# ============ one mesh for each colour, out as a .glb ============
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def lin(h): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c], 1)
tris = 0; zs = []
for col, (vs, fs) in parts.items():
    ids = {}; vs2 = []; f2 = []                      # corners shared: a much smaller file
    for f in fs:
        g = []
        for i in f:
            k = (round(vs[i][0], 3), round(vs[i][1], 3), round(vs[i][2] + COURT, 3))
            if k not in ids: ids[k] = len(vs2); vs2.append(k)
            if ids[k] not in g: g.append(ids[k])
        if len(g) > 2: f2.append(g)
    me = bpy.data.meshes.new(col); me.from_pydata(vs2, [], f2); me.update(); tris += sum(len(f) - 2 for f in f2); zs += [v[2] for v in vs2]
    m = bpy.data.materials.new(col); m.use_nodes = True; b = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = .9; m.use_backface_culling = True
    me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new(col, me))
out = ROOT / 'web' / 'public' / 'models' / 'aguadaupper.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_normals=False)
print('AGUADA UPPER', tris, 'triangles', out.stat().st_size // 1024, 'KB, z', min(zs), 'to', max(zs), 'court', COURT)
