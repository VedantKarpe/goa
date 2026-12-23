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

ROCK = [(4243,1677),(4254,1633),(4255,1583),(4217,1584),(4219,1621),(4209,1661),(4197,1672),(4177,1670),(4158,1680),(4149,1716),(4137,1759),(4137,1787),(4125,1793),(4090,1782),(4060,1782),(4070,1822),(4083,1835),(4144,1831),(4159,1847),(4171,1893),(4163,1929),(4166,1952),(4173,1976),(4170,1994),(4168,2039),(4173,2079),(4175,2088),(4184,2099),(4193,2106),(4201,2104),(4211,2106),(4217,2082),(4224,2060),(4215,2031),(4210,1999),(4222,1975),(4232,1964),(4244,1953),(4262,1942),(4274,1928),(4282,1900),(4284,1872),(4282,1816),(4268,1772),(4258,1735),(4250,1697)]
# (its north shore moved 12 m in: the photographs, from the front and from above, both put the foot of the fall at z 2091)
POOL = [(4193,2093),(4184,2091),(4175,2086),(4169,2088),(4164,2094),(4164,2108),(4167,2116),(4171,2119),(4177,2125),(4192,2133),(4201,2142),(4212,2137),(4216,2116),(4212,2096),(4201,2092)]
MID = [(4219,1990),(4212,2000),(4207,2010),(4201,2018),(4196,2016),(4195,1998),(4192,1988),(4187,1983),(4180,1977),(4186,1970),(4195,1973),(4203,1979),(4212,1984)]
LOOKOUT = [(4230,2024),(4229,2031),(4237,2040),(4245,2044),(4258,2050),(4272,2054),(4266,2042),(4250,2032)]
RAIL = [(4013,2040),(4041,2029),(4070,2021),(4096,2016),(4121,2011),(4144,2010),(4162,2011),(4187,2012),(4208,2016),(4229,2023),(4253,2033),(4263,2038),(4278,2047),(4292,2058),(4309,2073)]
POOL_Y, MID_Y, RAIL_Y = 187.0, 236.5, 248.0
# the water: name, where it is seen first; each point x, z, half-width; `thick` how white (1 = a solid sheet)
WATER = [
 ('river', .8, [(4254,1600,4),(4250,1625,4),(4245,1645,5),(4238,1664,7)]),
 ('fan', .66, [(4240,1655,7),(4234,1663,15),(4226,1673,24),(4217,1686,33),(4210,1702,39),(4207,1722,43),(4206,1742,46),(4208,1765,49),(4210,1788,47),(4212,1806,42),(4213,1818,36)]),
 ('far left', .75, [(4165,1748,3.5),(4158,1771,3.5),(4149,1783,3.5),(4150,1808,3.5),(4160,1830,4),(4173,1853,4),(4188,1870,4.5),(4195,1889,6)]),
 ('left', .85, [(4180,1796,9),(4186,1824,7),(4190,1844,7),(4192,1867,8),(4195,1889,11),(4199,1908,13),(4204,1925,12),(4208,1945,10),(4211,1965,9),(4211,1984,9)]),
 ('left middle', .5, [(4200,1800,9),(4199,1822,5),(4196,1846,4),(4194,1868,5)]),
 ('middle', .85, [(4229,1804,9),(4229,1835,8),(4225,1848,7),(4220,1862,8),(4216,1875,9),(4213,1895,8),(4212,1920,8),(4212,1945,8),(4212,1975,7)]),
 ('right middle', .7, [(4235,1812,6),(4236,1845,5),(4235,1868,4.5),(4227,1874,5),(4227,1900,5.5),(4228,1920,5),(4223,1939,5),(4217,1957,5),(4214,1974,5)]),
 ('thread', .45, [(4241,1870,2),(4246,1884,2),(4249,1896,2.5),(4246,1915,2.5),(4240,1935,2.5),(4232,1955,3)]),
 ('right', .9, [(4256,1845,2.5),(4267,1870,4),(4274,1890,6),(4276,1910,7),(4270,1928,7),(4261,1942,7),(4250,1950,7),(4240,1959,7),(4232,1965,7),(4222,1973,7),(4213,1984,8)]),
 ('to the middle pool', .95, [(4211,1974,10),(4207,1983,9),(4205,1991,8)]),
 ('under the bridge', .9, [(4199,2010,5),(4199,2019,6.5),(4201,2027,6.5),(4203,2036,5),(4207,2046,3.6),(4211,2055,3.4),(4214,2064,4.5),(4214,2070,6)]),
 ('lower fall', .5, [(4214,2061,4),(4211,2067,7),(4207,2072,10),(4201,2079,14),(4196,2086,17),(4193,2094,20)]),
 ('lower fall', .95, [(4214,2062,4),(4210,2069,5),(4203,2076,5.5),(4197,2084,6),(4192,2094,7)]),
 ('lower fall', .85, [(4215,2063,3),(4213,2070,4),(4209,2078,4.5),(4207,2086,5),(4206,2094,6)]),
 ('lower fall', .6, [(4211,2067,2.5),(4202,2072,3),(4191,2080,3.5),(4184,2088,3.5),(4181,2093,4)]),
 ('lower thread', .5, [(4194,2068,1.5),(4183,2078,2),(4175,2088,2.5)]),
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
rib = ss(1, 13, near)
relief = 5.0 * rib * (0.75 + 0.5 * noise(16, 30)) - 1.6 * (near < 0)
crack = np.abs(noise(7, 22)); fine = noise(4, 6)
h += up * relief + rock * ((0.5 + 0.5 * rib) * (2.4 * (0.5 - crack) + 0.7 * fine) + 1.3 * noise(26, 12))
# steps across the face: basalt breaks in ledges a few metres high
for (z1, x1, a) in ((1744, 4185, 2.2), (1768, 4225, 2.6), (1838, 4245, 3.5), (1866, 4205, 2.5), (1900, 4235, 3.0), (1928, 4205, 2.2)):
    w = np.exp(-((X - x1) / 26) ** 2) * up; zz = Z - z1 - 6 * noise(18, 40); h += w * a * (np.exp(-np.clip(zz, -40, 0) ** 2 / 90) * (zz < 0) - 0.4 * np.exp(-np.clip(zz, 0, 40) ** 2 / 60) * (zz >= 0))
# below the bridge: the slab, its stream, the small pool on the ledge and the last fall (heights from photographs 4 and 6)
low = ss(2000, 2016, Z) * (1 - ss(2095, 2103, Z)); sx = np.interp(Z, [2010, 2027, 2046, 2064, 2079, 2092], [4199, 4201, 4207, 4214, 4201, 4193])
prof = np.interp(Z - 0.10 * (X - sx), [2008, 2018, 2040, 2058, 2066, 2070, 2077, 2084, 2090, 2095], [235.5, 235.2, 226, 216.5, 214, 211.5, 204, 195, 187.5, 185.5])
off = X - sx; slab = prof + np.where(off < 0, 0.10 * -off, 0.55 * np.maximum(0, off - 5)) + 1.6 * ss(3, 9, np.abs(off)) * (Z < 2070)
dome = np.where(Z > 2066, -0.012 * np.minimum(np.abs(off), 26) ** 2 * ss(2066, 2080, Z) * 0.35, 0); slab = slab + dome
ks = low * (1 - ss(-4, 14, sd([(4170, 2006), (4166, 2040), (4166, 2078), (4168, 2094), (4214, 2098), (4222, 2080), (4226, 2060), (4216, 2030), (4212, 2004)])))
h = h * (1 - ks) + (slab + rock * (0.9 * (0.5 - crack) + 0.35 * fine)) * ks
# the two pools: a level bed under the water, the banks up to at least a little over it
for poly, y, bank, reach in ((MID, MID_Y, 2.2, 5), (POOL, POOL_Y, 1.2, 12)):
    s = sd(poly); bankh = y - 1.4 + (bank + 1.4) * ss(-2, 3, s) + 0.25 * np.maximum(0, s - 3)
    keep = (Z > 2006) & (np.abs(X - 4199) < 9) if poly is MID else ((Z > 2128) & (np.abs(X - 4201) < 9)) | (Z < 2096) & (np.abs(X - 4193) < 24)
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
out = np.clip((h - 150) * 100, 0, 65535).astype('<u2')
P = ROOT / 'web/public/data/goa'; (P / 'dudhsagar.bin').write_bytes(out.tobytes() + (np.clip(rock, 0, 1) * 255).astype('u1').tobytes() + (np.clip(wet, 0, 1) * 255).astype('u1').tobytes() + (np.clip(moss, 0, 1) * 255).astype('u1').tobytes())
rl = [[x, z, round(RAIL_Y + (4199 - x) * .025, 2)] for x, z in RAIL]
(P / 'dudhsagar.json').write_text(json.dumps(dict(credit='Shaped from Copernicus GLO-30 heights and OpenStreetMap (ODbL)', x0=X0, z0=Z0, step=ST, nx=NX, nz=NZ, h0=150, water=[dict(n=n, k=t, p=p) for n, t, p in WATER] + [dict(n='out', k=.3, p=[(x, z, w - 1.5) for x, z, w in OUT])], pool=POOL, poolY=POOL_Y, mid=MID, midY=MID_Y, rail=rl, lookout=LOOKOUT), separators=(',', ':')))
print('lip', h[(1664 - Z0) // 2, (4238 - X0) // 2].round(1), 'bridge pool', MID_Y, 'swim pool', POOL_Y, 'drop', (h[(1664 - Z0) // 2, (4238 - X0) // 2] - POOL_Y).round(1), 'size', (P / 'dudhsagar.bin').stat().st_size)
np.save(ROOT / 'data/dudhsagar/h.npy', h); np.save(ROOT / 'data/dudhsagar/rock.npy', rock); np.save(ROOT / 'data/dudhsagar/wet.npy', wet)
