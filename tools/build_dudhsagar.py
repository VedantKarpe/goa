"""Dudhsagar Falls, shaped from measurements: the rock face, its ledges and channels, the pool behind the railway bridge,
the lower slab and the swimming pool, as a 2 m height grid laid over the game's 20 m ground (web/src/world/patch.ts).

    python tools/build_dudhsagar.py            writes web/public/data/goa/dudhsagar.bin and dudhsagar.json

Where things come from (all in metres of piece r-2c3, x east, z south):
- the hill: the game's own ground (Copernicus GLO-30), data/dudhsagar/ground20.json
- the bare rock, the swimming pool, the river, the railway: OpenStreetMap (ways 1453360899, 176947943, 1446965330, and the
  bridge way in railways.json)
- the strands of water: traced in the user's photograph 4 (a drone picture from the front) and laid on the hill through the
  camera worked out from the bridge, the lip and the pool (the hill's skyline then falls on the photograph's); the middle
  pool, the slab below the bridge and its stream: from photograph 9 (straight down; its scale from the rails, 1.676 m).
  Two ways of measuring, within about 8 m of each other.
- estimates: the relief of the rock between the strands, the height of the ledge at the foot of the big fan, water depths.
"""
import json, pathlib
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
ROOT = pathlib.Path(__file__).resolve().parent.parent
X0, Z0, ST, NX, NZ = 4040, 1600, 2, 181, 311
X, Z = np.meshgrid(X0 + ST * np.arange(NX), Z0 + ST * np.arange(NZ))
g = json.loads((ROOT / 'data/dudhsagar/ground20.json').read_text()); G = np.array(g['rows'])
base = map_coordinates(G, [(Z - g['z0']) / g['step'], (X - g['x0']) / g['step']], order=3)
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

ROCK = [(4243,1677),(4254,1633),(4255,1583),(4217,1584),(4219,1621),(4209,1661),(4197,1672),(4177,1670),(4158,1680),(4149,1716),(4137,1759),(4137,1787),(4138,1808),(4147,1831),(4159,1847),(4171,1893),(4163,1929),(4166,1952),(4159,1972),(4157,1996),(4168,2039),(4173,2079),(4175,2088),(4184,2099),(4193,2106),(4201,2104),(4224,2104),(4228,2082),(4226,2060),(4215,2031),(4210,1999),(4222,1975),(4236,1974),(4252,1965),(4270,1954),(4283,1926),(4292,1900),(4291,1870),(4282,1816),(4268,1772),(4258,1735),(4250,1697)]
# (OpenStreetMap's rock has a tongue 75 m out to the west at z 1782-1835: forest in every photograph, left out)
# (the pool's north shore moved 12 m in: the photographs, from the front and from above, both put the foot of the fall at z 2091)
POOL = [(4193,2093),(4184,2091),(4175,2086),(4169,2088),(4164,2094),(4164,2108),(4167,2116),(4171,2119),(4177,2125),(4192,2133),(4201,2142),(4212,2137),(4218,2116),(4221,2099),(4212,2095),(4201,2093)]
MID = [(4219,1990),(4212,2000),(4207,2010),(4201,2018),(4196,2016),(4195,1998),(4192,1988),(4187,1983),(4180,1977),(4186,1970),(4195,1973),(4203,1979),(4212,1984)]
LOOKOUT = [(4230,2024),(4229,2031),(4237,2040),(4245,2044),(4258,2050),(4272,2054),(4266,2042),(4250,2032)]
RAIL = [(4013,2040),(4041,2029),(4070,2021),(4096,2016),(4121,2011),(4144,2010),(4162,2011),(4187,2012),(4208,2016),(4229,2023),(4253,2033),(4263,2038),(4278,2047),(4292,2058),(4309,2073)]
POOL_Y, MID_Y, RAIL_Y = 187.0, 236.5, 248.0
# the water: name, where it is seen first; each point x, z, half-width; `thick` how white (1 = a solid sheet)
WATER = [
 ('river', .8, [(4254,1600,4),(4250,1625,4),(4245,1645,5),(4238,1664,7)]),
 ('fan', .8, [(4226,1669,9),(4219.5,1695,22),(4215.5,1726,34),(4213,1751,38),(4211,1776,38),(4209,1788,37)]),
 ('bell left', .7, [(4207,1668,4),(4189.5,1674,4),(4174,1701,6),(4164.5,1732,7),(4161.5,1751,5),(4162.5,1770,4.5),(4172,1779,4),(4182,1788,5)]),
 ('far left', .55, [(4148,1778,2),(4148,1797,2.2),(4156.5,1824,2),(4170,1844,2),(4186.5,1863,2.6),(4193,1874,3)]),
 ('left', .95, [(4186,1778,9),(4187.5,1805,7),(4188.5,1830,4.5),(4190.5,1851,5),(4192.5,1871,5.5),(4194.5,1884,8.5),(4198,1902,10),(4203,1925,9.5),(4209,1946,7),(4214,1962,6),(4213,1975,6.5),(4208,1989,7)]),
 ('middle', .8, [(4217.5,1790,4),(4226,1821,4),(4226,1840,6.5),(4219.5,1859,7.5),(4213.5,1877,6.5),(4210,1896,4),(4210,1919,3),(4212,1944,3),(4214.5,1962,3)]),
 ('right middle', .55, [(4230,1834,3),(4231,1859,3.2),(4222,1877,3),(4226,1898,3.8),(4224,1921,3.2),(4221.5,1942,2.8),(4217.5,1962,3)]),
 ('thread', .4, [(4233,1862,1),(4237,1888,1.1),(4241,1907,1.1)]),
 ('right', .9, [(4261,1850,2),(4270,1869,3.2),(4280,1892,5),(4276.5,1911,6),(4265,1927,6),(4246.5,1942,5.2),(4230,1954,4.8),(4219.5,1967,5),(4214,1978,5.5)]),
 ('to the middle pool', .95, [(4211,1974,8),(4207,1983,8),(4205,1991,8)]),
 ('under the bridge', .9, [(4199,2010,5),(4199,2019,6.5),(4201,2027,6.5),(4203,2036,5),(4207,2046,3.6),(4211,2055,3.4),(4214,2064,4.5),(4214,2070,6)]),
 ('lower fall', .9, [(4211,2061,4.5),(4210,2066,8),(4207,2071,11),(4204,2077,14),(4202,2084,16.5),(4201,2093,19)]),
 ('lower fall', .95, [(4211,2062,4),(4208,2069,5),(4204,2077,5.5),(4201,2085,6),(4199,2094,7)]),
 ('lower fall', .9, [(4212,2063,3),(4212,2070,4),(4212,2078,4.5),(4213,2086,4.5),(4216,2096,5)]),
 ('lower fall', .7, [(4209,2066,2.5),(4203,2072,3),(4198,2079,3.2),(4195,2086,3.2),(4193,2093,3.5)]),
 ('lower thread', .6, [(4206,2065,1.6),(4197,2068.5,1.7),(4189,2074,1.8),(4183,2082,2),(4179,2091,2.3)]),
]
def inside(poly):
    m = np.zeros(X.shape, bool); n = len(poly)
    for i in range(n):
        (ax, az), (bx, bz) = poly[i], poly[(i + 1) % n]; c = (az > Z) != (bz > Z)
        with np.errstate(divide='ignore', invalid='ignore'): m ^= c & (X < (bx - ax) * (Z - az) / (bz - az if bz != az else 1e-9) + ax)
    return m
def sd(poly): m = inside(poly); return np.where(m, -distance_transform_edt(m), distance_transform_edt(~m)) * ST   # metres, below 0 inside
def line(p):   # distance to a line, where along it (index + part), signed side (+ = north of an eastward line)
    best = np.full(X.shape, 1e9); at = np.zeros(X.shape); side = np.zeros(X.shape)
    for i in range(len(p) - 1):
        ax, az = p[i][:2]; bx, bz = p[i + 1][:2]; vx, vz = bx - ax, bz - az; L2 = vx * vx + vz * vz
        t = np.clip(((X - ax) * vx + (Z - az) * vz) / L2, 0, 1); dd = np.hypot(X - ax - vx * t, Z - az - vz * t); k = dd < best
        best = np.where(k, dd, best); at = np.where(k, i + t, at); side = np.where(k, np.sign(vz * (X - ax) - vx * (Z - az)), side)
    return best, at, side
rng = np.random.default_rng(7)
def noise(sx, sz):   # smooth noise, about -1..1, features sx by sz metres
    n = gaussian_filter(rng.standard_normal((NZ + 80, NX + 80)), (sz / ST / 2, sx / ST / 2))[40:-40, 40:-40]; return np.clip(n / n.std() / 2, -1.3, 1.3)

rock = 1 - ss(-3, 7, sd(ROCK) + noise(14, 20) * 6)
h = base.copy()
# the upper face: rounder at the top than the 30 m heights show, a ledge where the big fan lands (photograph 3, half way down)
up = rock * ss(1660, 1690, Z) * (1 - ss(1960, 1990, Z))
h += up * (11 * np.exp(-((Z - 1722) / 30) ** 2) - 7 * np.exp(-((Z - 1800) / 14) ** 2) + 3 * np.exp(-((Z - 1822) / 12) ** 2))
# the strands run in channels, the rock between them stands up in ribs and shoulders
near = np.full(X.shape, 1e9); wet = np.zeros(X.shape)
for n, thick, p in WATER:
    dd, at, _ = line(p); hw = np.interp(at, range(len(p)), [q[2] for q in p]); near = np.minimum(near, dd - hw); wet = np.maximum(wet, 1 - ss(0, 9, dd - hw))
# where the photograph shows the water's edges (tools/trace_dudhsagar.py), they count, not the plain strands
from PIL import Image, ImageDraw
_o = json.loads((ROOT / 'data/dudhsagar/outlines.json').read_text())['any']; _m = np.zeros((NZ * 4, NX * 4), bool)
for q in _o: t = Image.new('1', (NX * 4, NZ * 4)); ImageDraw.Draw(t).polygon([((x - X0) * 2, (z - Z0) * 2) for x, z in q], fill=1); _m ^= np.asarray(t)
_d = (distance_transform_edt(~_m) - distance_transform_edt(_m))[::4, ::4] * .5; _k = ss(1666, 1676, Z) * (1 - ss(1968, 1984, Z)); near = near * (1 - _k) + np.minimum(_d, near + 6) * _k; wet = wet * (1 - _k) + (1 - ss(0, 8, _d)) * _k
rib = ss(1, 13, near)
relief = (5.0 * rib * (0.75 + 0.5 * noise(16, 30)) + 5.0 * ss(1, 24, near) * ss(1770, 1800, Z)) - 1.6 * (near < 0)   # (the two great rounded rocks in the middle stand proud)
crack = np.abs(noise(7, 22)); fine = noise(4, 6)
h += up * relief + rock * ((0.5 + 0.5 * rib) * (2.4 * (0.5 - crack) + 0.7 * fine) + 1.3 * noise(26, 12))
# steps across the face: basalt breaks in ledges a few metres high
for (z1, x1, a) in ((1744, 4185, 2.2), (1768, 4225, 2.6), (1838, 4245, 3.5), (1866, 4205, 2.5), (1900, 4235, 3.0), (1928, 4205, 2.2)):
    w = np.exp(-((X - x1) / 26) ** 2) * up; zz = Z - z1 - 6 * noise(18, 40); h += w * a * (np.exp(-np.clip(zz, -40, 0) ** 2 / 90) * (zz < 0) - 0.4 * np.exp(-np.clip(zz, 0, 40) ** 2 / 60) * (zz >= 0))
# below the bridge: the slab, its stream, the small pool on the ledge and the last fall (heights from photographs 4 and 6)
low = ss(2000, 2016, Z) * (1 - ss(2095, 2103, Z)); sx = np.interp(Z, [2010, 2027, 2046, 2064, 2079, 2092], [4199, 4201, 4207, 4211, 4205, 4201])
prof = np.interp(Z - 0.10 * (X - sx), [2008, 2018, 2040, 2058, 2066, 2070, 2077, 2084, 2090, 2095], [235.5, 235.2, 226, 216.5, 214, 211.5, 204, 195, 187.5, 185.5])
off = X - sx; slab = prof + np.where(off < 0, 0.10 * -off, 0.55 * np.maximum(0, off - np.interp(Z, [2060, 2075, 2092], [5, 12, 21]))) + 1.6 * ss(3, 9, np.abs(off)) * (1 - ss(2050, 2060, Z)) + 1.3 * np.exp(-((off + 1) / 4.5) ** 2) * ss(2055, 2063, Z) * (1 - ss(2068, 2078, Z))
dome = np.where(Z > 2066, -0.012 * np.minimum(np.abs(off), 26) ** 2 * ss(2066, 2080, Z) * 0.35, 0); slab = slab + dome
ks = low * (1 - ss(-4, 14, sd([(4170, 2006), (4166, 2040), (4166, 2078), (4168, 2094), (4224, 2100), (4228, 2080), (4226, 2060), (4216, 2030), (4212, 2004)])))
h = h * (1 - ks) + (slab + rock * (0.9 * (0.5 - crack) + 0.35 * fine)) * ks
# the two pools: a level bed under the water, the banks up to at least a little over it
for poly, y, bank, reach in ((MID, MID_Y, 2.2, 5), (POOL, POOL_Y, 1.2, 12)):
    s = sd(poly); bankh = y - 1.4 + (bank + 1.4) * ss(-2, 3, s) + 0.25 * np.maximum(0, s - 3)
    keep = (Z > 2006) & (np.abs(X - 4199) < 9) if poly is MID else ((Z > 2128) & (np.abs(X - 4201) < 9)) | (Z < 2098) & (np.abs(X - 4198) < 27)
    h = np.where(s < 0, np.minimum(h, y - 1.4), h); h = np.where((s >= 0) & (s < reach) & ~keep, np.maximum(h, np.minimum(bankh, h + 8)), h)
    if poly is POOL: k = 1 - ss(0, 16, s); h = np.where((s >= 0) & (Z > 2095), h * (1 - k) + np.minimum(h, y + 1.2 + 0.18 * s) * k, h)
# the stream out of the swimming pool, among the boulders
OUT = [(4201, 2138, 5), (4198, 2165, 5), (4194, 2190, 5), (4190, 2219, 5)]; dd, at, _ = line(OUT); bed = np.interp(Z, [2138, 2219], [POOL_Y - 1.0, 179.5])
k = 1 - ss(4, 16, dd); h = np.where(Z > 2130, h * (1 - k) + np.minimum(h, bed + 0.16 * dd) * k, h)
# the railway: a level shelf in the hillside (rails 1 in 40, up to the west), 3 m to the river side of the rails, 9 m to the hill side
dd, at, side = line(RAIL); rx = np.interp(at, range(len(RAIL)), [q[0] for q in RAIL]); ry = RAIL_Y + (4199 - rx) * 0.025 - 1.1
wall = ss(4130, 4138, X) * (1 - ss(4224, 4230, X))   # where the viaduct's own wall holds the line up, the ground drops away right behind it
o = dd * side; shelf = (ss(-13, -4, o) * (1 - wall) + ss(-3.2, -1.6, o) * wall) * (1 - ss(9.5, 19, o)) * (1 - ((X > 4167) & (X < 4210)) * 1.0)
h = np.where((wall > .5) & (o < -2.4) & (o > -14), np.minimum(h, ry - 8.5 * (1 - ss(-6, -2.4, o)) - 1), h); h = h * (1 - shelf) + ry * shelf
s = sd(LOOKOUT); k = 1 - ss(0, 9, s); h = h * (1 - k) + (RAIL_Y - 1.9) * k
rock = np.maximum(rock * (1 - ss(.2, .7, shelf)), 0) * (1 - k)
rock = np.maximum(rock, (1 - ss(0, 14, sd(POOL))) * 0.9 * (Z > 2082)); rock = np.maximum(rock, (1 - ss(16, 27, line(OUT)[0] + noise(16, 16) * 4)) * (Z > 2126)); rock = np.maximum(rock, 1 - ss(0, 7, sd(MID)))
wet = np.maximum(wet, 1 - ss(0, 5, np.minimum(sd(POOL), sd(MID)))) * rock
rng = np.random.default_rng(21); edge = ss(0, 1, 1 - np.abs(rock - .45) / .45)   # moss: a band along the forest's edge, in the crannies, not over the open slabs
moss = np.clip(rock * (ss(.25, .8, edge * .75 + noise(16, 12) * .35) * .85 + ss(.75, 1.1, noise(9, 7)) * .5) * (1 - .8 * ss(.3, .8, wet)), 0, 1)
s = sd([(4243,1838),(4258,1858),(4264,1890),(4264,1916),(4252,1934),(4241,1926),(4239,1890),(4244,1862)]); moss = np.maximum(moss, (1 - ss(-5, 3, s + noise(10, 10) * 4)) * (1 - ss(.35, .8, wet)))
out = np.clip((h - 150) * 100, 0, 65535).astype('<u2')
P = ROOT / 'web/public/data/goa'; (P / 'dudhsagar.bin').write_bytes(out.tobytes() + (np.clip(rock, 0, 1) * 255).astype('u1').tobytes() + (np.clip(wet, 0, 1) * 255).astype('u1').tobytes() + (np.clip(moss, 0, 1) * 255).astype('u1').tobytes())
rl = [[x, z, round(RAIL_Y + (4199 - x) * .025, 2)] for x, z in RAIL]
(P / 'dudhsagar.json').write_text(json.dumps(dict(credit='Shaped from Copernicus GLO-30 heights and OpenStreetMap (ODbL)', x0=X0, z0=Z0, step=ST, nx=NX, nz=NZ, h0=150, water=[dict(n=n, k=t, p=p) for n, t, p in WATER] + [dict(n='out', k=.3, p=[(x, z, w - 1.5) for x, z, w in OUT])], pool=POOL, poolY=POOL_Y, mid=MID, midY=MID_Y, rail=rl, lookout=LOOKOUT), separators=(',', ':')))
print('lip', h[(1664 - Z0) // 2, (4238 - X0) // 2].round(1), 'bridge pool', MID_Y, 'swim pool', POOL_Y, 'drop', (h[(1664 - Z0) // 2, (4238 - X0) // 2] - POOL_Y).round(1), 'size', (P / 'dudhsagar.bin').stat().st_size)
np.save(ROOT / 'data/dudhsagar/h.npy', h); np.save(ROOT / 'data/dudhsagar/rock.npy', rock); np.save(ROOT / 'data/dudhsagar/wet.npy', wet)
