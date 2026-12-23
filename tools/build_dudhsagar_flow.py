"""How Dudhsagar's water travels: for every 2 m of the rock, the seconds a drop needs to get there and which thread it is in.

    python tools/build_dudhsagar.py && python tools/build_dudhsagar_flow.py      (a few seconds)
    writes web/public/data/goa/dudhsagar-flow.bin (read by dudhsagarFalls.ts)

A pattern that depends only on (thread, now - seconds) moves exactly as the water does: along the strands, stretching out
where it runs fast and bunching up on the ledges. The speeds are an estimate from the steepness (up to about 19 m/s on the
steep rock, 5 on the flat), checked by eye against films of falls of this kind, not measured at Dudhsagar.
"""
import json, pathlib
import numpy as np, scipy.sparse as sp
from scipy.ndimage import gaussian_filter
from scipy.sparse.linalg import spsolve
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'web/public/data/goa'
M = json.loads((OUT / 'dudhsagar.json').read_text()); H = np.load(ROOT / 'data/dudhsagar/h.npy').astype(float); ST = M['step']
X0, X1, Z0, Z1 = 4120, 4300, 1600, 2144   # the corners of FACE.face
i0, i1, j0, j1 = (X0 - M['x0']) // ST, (X1 - M['x0']) // ST + 1, (Z0 - M['z0']) // ST, (Z1 - M['z0']) // ST + 1
h = gaussian_filter(H[j0:j1, i0:i1], 1.0); nz, nx = h.shape
cell = lambda a: (a[:-1, :-1] + a[1:, :-1] + a[:-1, 1:] + a[1:, 1:]) / 4
X, Z = np.meshgrid(X0 + ST * (np.arange(nx - 1) + .5), Z0 + ST * (np.arange(nz - 1) + .5)); gz, gx = np.gradient(gaussian_filter(h, 1.5), ST); gx, gz = cell(gx), cell(gz)
q = np.hypot(gx, gz) + 1e-3; ux, uz = -gx / q * .01, -gz / q * .01; wet = np.zeros(X.shape)
for w in M['water']:
    if w['n'] == 'out': continue
    p = np.array(w['p'], float); best = np.full(X.shape, 1e9); a = [np.zeros(X.shape) for _ in range(3)]
    for (ax, az, aw), (bx, bz, bw) in zip(p[:-1], p[1:]):
        vx, vz = bx - ax, bz - az; L = np.hypot(vx, vz); t = np.clip(((X - ax) * vx + (Z - az) * vz) / L ** 2, 0, 1); d = np.hypot(X - ax - vx * t, Z - az - vz * t); k = d < best; W = aw + (bw - aw) * t
        s = np.clip(((X - ax) * -vz + (Z - az) * vx) / L / np.maximum(1, W), -1.2, 1.2) * (bw - aw) / L; best = np.where(k, d, best)
        for n, v in enumerate((W, vx / L - vz / L * s, vz / L + vx / L * s)): a[n] = np.where(k, v, a[n])
    g = w['k'] * np.exp(-(best / (a[0] + 1.5)) ** 2 * 1.2); ux += g * a[1]; uz += g * a[2]; wet = np.maximum(wet, g)
q = np.hypot(ux, uz); ux, uz = ux / q, uz / q
s = np.maximum(.03, -(gx * ux + gz * uz)); sin, cos = s / np.hypot(1, s), 1 / np.hypot(1, s); v = gaussian_filter(3.5 + 17 * np.sqrt(sin), 1.2); rate = 1 / (v * cos)
# least squares: along the flow the time grows by 1 / speed and the thread stays the same; across it the thread counts metres
N = nx * nz; m = (nx - 1) * (nz - 1); r = np.arange(m); c = (np.arange(nz - 1)[:, None] * nx + np.arange(nx - 1)).ravel()
D = lambda a, b, cc, d: sp.csr_matrix((np.repeat([a, b, cc, d], m) / 2 / ST, (np.tile(r, 4), np.concatenate([c, c + 1, c + nx, c + nx + 1]))), (m, N))
Dx, Dz = D(-1, 1, -1, 1), D(-1, -1, 1, 1); dg = lambda a: sp.diags(a.ravel()); W = .06 + wet
Al = dg(W) @ (dg(ux) @ Dx + dg(uz) @ Dz); Ac = dg(W) @ (dg(-uz) @ Dx + dg(ux) @ Dz)
e = np.ones(N); L1 = sp.diags([e[:-1], -2 * e, e[:-1]], [-1, 0, 1]) + sp.diags([e[nx:], -2 * e, e[nx:]], [-nx, 0, nx]); L1 = L1.tocsr()[np.ravel_multi_index(np.meshgrid(np.arange(1, nz - 1), np.arange(1, nx - 1), indexing='ij'), (nz, nx)).ravel()] * .01
def solve(along, across, kc):
    A = sp.vstack([Al, Ac * kc, L1, sp.csr_matrix(([1e-3], ([0], [0])), (1, N))]).tocsr(); b = np.concatenate([(W * along).ravel(), (W * across * kc).ravel(), np.zeros(L1.shape[0] + 1)]); return spsolve((A.T @ A).tocsc(), A.T @ b).reshape(nz, nx)
T = solve(rate, 0 * rate, .12); C = solve(0 * rate, 1 + 0 * rate, .3); T -= T.min(); C -= C.min()
ok = wet > .4; err = lambda F, t: (np.abs((ux * (Dx @ F.ravel()).reshape(X.shape) + uz * (Dz @ F.ravel()).reshape(X.shape)) - t)[ok] / rate[ok])
out = np.stack([np.round(C * 100), np.round(T * 500)], -1); assert out.max() < 65536, out.max(); (OUT / 'dudhsagar-flow.bin').write_bytes(out.astype('<u2').tobytes())
print('grid', nx, nz, 'seconds', T.max().round(1), 'threads', C.max().round(1), 'speed on the water', np.percentile(v[ok], [5, 50, 95]).round(1), 'time off by', np.median(err(T, rate)).round(3), 'from the lip to the pool', (T[(2093 - Z0) // ST, (4203 - X0) // ST] - T[(1664 - Z0) // ST, (4238 - X0) // ST]).round(1), 's; size', (OUT / 'dudhsagar-flow.bin').stat().st_size)
