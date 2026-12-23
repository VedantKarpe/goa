"""Dudhsagar's rock and water, close up: the broken basalt finer than the 2 m ground, and where the water runs on it.

    python tools/build_dudhsagar.py && python tools/build_dudhsagar_face.py      (about a minute)
    writes web/public/data/goa/dudhsagar-{face,low}-{rock,water}.webp (read by dudhsagarFalls.ts, which has the same corners in FACE)

The strands follow the user's photographs (WATER in build_dudhsagar.py); how the water splits on the way is worked out:
drops run down the broken rock along those strands, and where many pass it is white. The rock's own small breaks are an
estimate from photographs 2, 6 and 9 (blocks on slanting joints, smooth slabs between them), not a survey.
rock: red, green = slope of the small breaks (east, south), blue = how open to the sky. water: red = water, green = its
sideways lean, blue = the rock's own tint (0 wet black, 0.5 grey, 1 ochre).
"""
import json, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'web/public/data/goa'
M = json.loads((OUT / 'dudhsagar.json').read_text()); H2, R2, W2 = (np.load(ROOT / f'data/dudhsagar/{n}.npy') for n in ('h', 'rock', 'wet'))
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

EDGE = json.loads((ROOT / 'data/dudhsagar/outlines.json').read_text())   # the water's edges, measured in the photograph (tools/trace_dudhsagar.py)
THREADS = json.loads((ROOT / 'data/dudhsagar/threads.json').read_text())   # the fine threads right of the middle strand, from the user's film (tools/trace_dudhsagar_threads.py)
def filled(lines, X, Z, x0, z0, st, nudge):   # inside the outlines (a hole in a hole is water again), their edges roughened a little
    k = 2; m = np.zeros((X.shape[0] * k, X.shape[1] * k), bool)
    for q in lines: t = Image.new('1', m.shape[::-1]); ImageDraw.Draw(t).polygon([((x - x0) / st * k, (z - z0) / st * k) for x, z in q], fill=1); m ^= np.asarray(t)
    a = gaussian_filter(m * 1., .7 * k / st / 2)[k // 2::k, k // 2::k]; return map_coordinates(a, [(Z - z0) / st - .5 + nudge[0], (X - x0) / st - .5 + nudge[1]], order=1, mode='nearest')

def region(name, x0, x1, z0, z1, st, n_drops, sizes, seed):
    rng = np.random.default_rng(seed); nx, nz = round((x1 - x0) / st), round((z1 - z0) / st)
    X, Z = np.meshgrid(x0 + st * (np.arange(nx) + .5), z0 + st * (np.arange(nz) + .5))
    up = lambda a, o=3: map_coordinates(a, [(Z - M['z0']) / 2, (X - M['x0']) / 2], order=o, mode='nearest')
    h, rock, wet = up(H2), up(R2, 1), up(W2, 1)
    def noise(m):
        k = max(2, int(max(X.shape) * st / m) + 6); a = rng.standard_normal((k, k)); q = map_coordinates(a, [(Z - z0) / m + 2, (X - x0) / m + 2], order=3); return q / q.std()
    # the breaks: blocks of several sizes, each its own height and tilt, long down the slanting joints (they run from the upper left to the lower right)
    det = np.zeros(X.shape); tint = np.zeros(X.shape); wx, wz = X + noise(9) * 1.6 + noise(3) * .4, Z + noise(9) * 1.6 + noise(3) * .4
    a = .5; U, V = wx * np.cos(a) - wz * np.sin(a), wx * np.sin(a) + wz * np.cos(a); rough = ss(-1.0, 1.2, noise(22)) * .8 + .3
    for s in sizes:
        P = np.stack([U / s, V / (s * 2.1)], -1).reshape(-1, 2); lo, hi = P.min(0) - 1, P.max(0) + 1; n = int(np.prod(hi - lo)); C = lo + rng.random((n, 2)) * (hi - lo)
        _, i = cKDTree(C).query(P); d = P - C[i]; off = rng.normal(0, .5, n); tu, tv = rng.normal(0, .55, (2, n)); amp = .13 * s ** .92
        det += (off[i] + tu[i] * d[:, 0] + tv[i] * d[:, 1] * 1.6).reshape(X.shape) * amp * (rough if s < 12 else 1); tint += off[i].reshape(X.shape) * (.5 if s < 8 else .3)
    det += noise(1.4) * .05 + (noise(.7) * .025 if st < .2 else 0); det = gaussian_filter(det, .16 / st) * ss(.1, .6, rock)
    # the drops
    water = [w for w in M['water'] if w['n'] not in ('out',)]; best = np.full(X.shape, 1e9); tx, tz = np.zeros(X.shape), np.ones(X.shape); mask = np.zeros(X.shape); starts = []
    for w in water:
        p = np.array(w['p'], float)
        if p[:, 1].max() < z0 - 5 or p[:, 1].min() > z1 + 5: continue
        dd = np.full(X.shape, 1e9); hw = np.zeros(X.shape); ux, uz = np.zeros(X.shape), np.zeros(X.shape)
        for (ax, az, aw), (bx, bz, bw) in zip(p[:-1], p[1:]):
            vx, vz = bx - ax, bz - az; L = np.hypot(vx, vz); t = np.clip(((X - ax) * vx + (Z - az) * vz) / L ** 2, 0, 1); q = np.hypot(X - ax - vx * t, Z - az - vz * t); k = q < dd
            dd = np.where(k, q, dd); hw = np.where(k, aw + (bw - aw) * t, hw); side = np.clip(((X - ax) * -vz + (Z - az) * vx) / L / np.maximum(1, aw + (bw - aw) * t), -1, 1) * (bw - aw) / L; fx, fz = vx / L - vz / L * side, vz / L + vx / L * side; ux = np.where(k, fx, ux); uz = np.where(k, fz, uz)   # it opens out as the strand does
            m = max(2, int(L / 1.5)); starts += [(ax + vx * f, az + vz * f, aw + (bw - aw) * f, w['k'] * (3.2 if w['n'] == 'lower thread' else 1), vx / L, vz / L) for f in np.arange(m) / m]
        rel = (dd - hw) / np.maximum(hw, 2); k = rel < best; best = np.where(k, rel, best); tx = np.where(k, ux, tx); tz = np.where(k, uz, tz); mask = np.maximum(mask, 1 - ss(-.25, .45, rel))
    zone = ss(1667, 1672, Z) * (1 - ss(1972, 1982, Z)); nd = (noise(2.6) * .5 / st, noise(2.6) * .5 / st)   # where the photograph shows it
    EA, EB = (filled(EDGE[n], X, Z, x0, z0, st, nd) for n in ('any', 'white')); EA, EB = (q * ~((Z > 1964) & (X < 4200)) for q in (EA, EB)); thin = 1 - ss(-.6, .1, best) if zone.max() > 0 else 0; mask = mask * (1 - zone) + np.maximum(ss(.25, .6, EA), thin * .7) * zone
    sm = max(1.2, 2.0) / st; pull = gaussian_filter(mask, sm); pz, px = np.gradient(pull, st); f = h * .12 + det; tx, tz = gaussian_filter(tx, 1.5 / st), gaussian_filter(tz, 1.5 / st)
    S = np.array(starts); S = S[(S[:, 1] > z0) & (S[:, 1] < z1)]; prob = S[:, 3] * S[:, 2] ** .8; prob = prob / prob.sum()
    dens = np.zeros(nx * nz); lean = np.zeros(nx * nz)
    step = st * .9; B = 8
    for b in range(B):
        depth = dens.reshape(X.shape) / max(1e-6, np.percentile(dens.reshape(X.shape)[mask > .8], 70)) if b else 0 * X
        gz, gx = np.gradient(gaussian_filter(f, .25 / st) + .4 * gaussian_filter(np.minimum(depth, 5.), .7 / st) * (1 if st < .2 else 1.4), st)   # where it has filled up it spills over
        n = n_drops // B; i = rng.choice(len(S), n, p=prob); o = rng.uniform(-1, 1, n) * S[i, 2]; x, z = S[i, 0] - S[i, 5] * o, S[i, 1] + S[i, 4] * o; vx, vz = S[i, 4].copy(), S[i, 5].copy()
        life = rng.integers(int(25 / step), int(80 / step), n)
        for t in range(int(80 / step)):
            c = ((z - z0) / st).astype(int), ((x - x0) / st).astype(int); ok = (c[0] >= 0) & (c[1] >= 0) & (c[0] < nz) & (c[1] < nx) & (life > t)
            if not ok.all(): x, z, vx, vz, life = (q[ok] for q in (x, z, vx, vz, life)); c = c[0][ok], c[1][ok]
            if not len(x): break
            vx = vx * .86 + (-gx[c] * .085 + px[c] * .3 + tx[c] * .13); vz = vz * .86 + (-gz[c] * .085 + pz[c] * .3 + tz[c] * .13)
            q = np.hypot(vx, vz) + 1e-6; ux, uz = vx / q, vz / q
            k = c[0] * nx + c[1]; dens += np.bincount(k, minlength=nx * nz); lean += np.bincount(k, weights=ux, minlength=nx * nz); x = x + ux * step; z = z + uz * step
    dens, lean = dens.reshape(X.shape), lean.reshape(X.shape) / np.maximum(1, dens.reshape(X.shape)); lean = gaussian_filter(lean * (dens > 0), 1) / np.maximum(.05, gaussian_filter((dens > 0) * 1., 1))
    d = dens / np.percentile(dens[mask > .8], 70); d = gaussian_filter(d, .35) * .75 + gaussian_filter(d, .5 / st) * .25
    w = 1 - np.exp(-1.25 * np.maximum(0, d * (1.5 if st < .2 else 1) - (.24 if st < .2 else .15))); w *= ss(0, .3, rock + mask) * (1 - ss(2094.5, 2097.5, Z - .12 * (X - 4200)))   # (nothing past the pool's edge)
    lace = ss(.30, .62, EA) * (.22 + .55 * w) + (.30 + .35 * w) * thin * (1 - EA); w = w * (1 - zone) + np.clip(np.maximum(lace, ss(.25, .8, EB) * (.62 + .38 * w)), 0, 1) * zone   # thick water is solid white, only the thin is lace
    TA, TS = (filled(THREADS[n], X, Z, x0, z0, st, (0, 0)) for n in ('area', 'sheen')); w = w * (1 - TA) + TA * .30 * ss(.2, .8, TS) * (.45 + .55 * ss(.3, .75, .5 + .25 * noise(.7)))   # there only threads run, dark rock between them (tools/build_dudhsagar_threads.py draws them); here just the wet film
    # open to the sky: hollows dark, edges light
    ao = np.clip(.62 + (det - gaussian_filter(det, 1.2 / st)) * .75 + (det - gaussian_filter(det, 4 / st)) * .22, 0, 1)
    wetness = np.clip(gaussian_filter(np.maximum(w, 0), 1.6 / st) * 1.5 + wet * .25, 0, 1)
    dry = np.clip(.52 + tint * .13 + noise(30) * .13 + noise(8) * .05, .2, 1); tn = dry * (1 - wetness) + .06 * wetness
    dz_, dx_ = np.gradient(det + gaussian_filter(w, .8) * .35, st); e = lambda a: np.clip(127.5 + a * 85, 0, 255)
    Image.fromarray(np.dstack([e(dx_), e(dz_), ao * 255]).astype('u1')).save(OUT / f'dudhsagar-{name}-rock.webp', quality=86, method=6)
    Image.fromarray(np.dstack([w * 255, 127.5 + 127 * np.clip(lean, -1, 1), tn * 255]).astype('u1')).save(OUT / f'dudhsagar-{name}-water.webp', quality=88, method=6)
    print(name, X.shape, 'white share', (w[mask > .8] > .5).mean().round(2)); return [x0, z0, x1, z1]

out = dict(face=region('face', 4120, 4300, 1600, 2144, .3, 240000, (26, 11, 4.6, 1.9), 3), low=region('low', 4162, 4238, 2050, 2110, .125, 60000, (14, 6, 2.6, 1.1, .5), 5))
print(out, {p.name: p.stat().st_size for p in OUT.glob('dudhsagar-*')})
