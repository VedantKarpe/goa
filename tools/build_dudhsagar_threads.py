"""Dudhsagar's fine white threads right of the middle strand, as one small sharp picture (the big strands are in the face's).

    python tools/build_dudhsagar_threads.py      (a few seconds, after tools/trace_dudhsagar_threads.py)
    writes web/public/data/goa/dudhsagar-threads.webp (read by dudhsagarFalls.ts, which has the same corners in FACE.threads)

The lines are measured in the user's film; their swelling and thinning and the hair-thin side threads beside them are made up.
"""
import json, pathlib
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
ROOT = pathlib.Path(__file__).resolve().parent.parent; T = json.loads((ROOT / 'data/dudhsagar/threads.json').read_text())['threads']
X0, Z0, X1, Z1, ST = 4200, 1840, 4264, 1968, .125; rng = np.random.default_rng(7)
nx, nz = round((X1 - X0) / ST), round((Z1 - Z0) / ST); out = np.zeros((nz, nx), 'f4')
def draw(p, hw, a, soft=.16):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    if s[-1] < 1.5: return
    t = np.arange(0, s[-1], .06); q = np.stack([np.interp(t, s, p[:, k]) for k in (0, 1)], -1); q = gaussian_filter1d(q, 10, axis=0, mode='nearest'); n = len(t)
    wob = lambda m: gaussian_filter1d(rng.standard_normal(n + 400), m / .06)[200:-200] * np.sqrt(2 * np.sqrt(np.pi) * m / .06)
    q[:, 0] += wob(1.6) * .16 * min(1, hw / .15); w = np.clip(hw * (1 + .28 * wob(1.2)), .1, 1); w *= np.clip(.35 + t / 2.5, 0, 1) ** .5 * np.clip(.3 + (s[-1] - t) / 3, 0, 1) ** .5; b = np.clip(a * (.82 + .26 * wob(.8)), 0, 1)
    r = 9; dj, di = np.mgrid[-r:r + 1, -r:r + 1]
    j, i = ((q[:, 1] - Z0) / ST).astype(int), ((q[:, 0] - X0) / ST).astype(int)
    for jj, ii in zip(dj.ravel(), di.ravel()):
        J, I = j + jj, i + ii; k = (J >= 0) & (I >= 0) & (J < nz) & (I < nx); d = np.hypot((I + .5) * ST + X0 - q[:, 0], (J + .5) * ST + Z0 - q[:, 1]); v = b * np.clip((w - d) / soft + .5, 0, 1); np.maximum.at(out, (J[k], I[k]), v[k])
for w in T:
    p = np.array(w['p'], float)
    for end, m in ((0, 1.5), (-1, 6 if p[-1, 1] > 1950 else 1)): v = p[end] - p[3 if end == 0 and len(p) > 3 else (-4 if len(p) > 3 else 0)]; v = v / max(.1, np.hypot(*v)) * m; p = np.vstack([p[0] + v, p]) if end == 0 else np.vstack([p, p[-1] + v])   # they come out of the big strands and run into them
    draw(p, w['w'] * 3, .46, .9); draw(p, w['w'] * 1.25, 1, .35)
    for side in (-1, 1, -.55, .6, -1.7, 1.8):   # hair-thin ones beside it, leaving it and coming back
        if len(p) < 7 or w['w'] == .17: continue   # (not beside the short joining ones: they would curl)
        u = np.linspace(0, 1, len(p)); lo = rng.uniform(0, .35); hi = rng.uniform(.6, 1); k = (u >= lo) & (u <= hi); q = p[k].copy()
        if len(q) > 3: q[:, 0] += side * rng.uniform(.5, 1.15) * np.sin(np.pi * np.linspace(.04, .9, len(q))) ** .6; draw(q, w['w'] * .6, rng.uniform(.5, .95), .25)
f = ROOT / 'web/public/data/goa/dudhsagar-threads.webp'; out = np.clip(out, 0, 1); Image.fromarray((out * 255).astype('u1')).save(f, quality=86, method=6); print(out.shape, 'covered', (out > .5).mean().round(3), f.stat().st_size)
