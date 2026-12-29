"""Mends the packed people (after pack.py): python mend.py <folder of s*.glbz as packed> <limbs.bin, unpacked or gzipped> <limbs.json> <folder to write to>
Skin nobody can see under the clothes is left out, so that it can't come through them; a saree's end lies on the blouse, not in it;
phones are the size of phones. Corners stay in their order (src/taluka/limbs.bin counts on it): only triangles go."""
import sys, json, struct, gzip, glob, os
import numpy as np
from scipy.spatial import cKDTree
src, lb, lj, dst = sys.argv[1:5]; L = open(lb, 'rb').read(); L = gzip.decompress(L) if L[:2] == b'\x1f\x8b' else L; L = np.frombuffer(L, np.uint8).reshape(-1, 6) / 255; LJ = json.load(open(lj)); os.makedirs(dst, exist_ok=True)
CLOTH = ('shirt', 'kurti', 'frock', 'blouse', 'own', 'trousers', 'saree', 'shoes'); SKIRT = ('kurti', 'frock', 'saree')

def hit(o, d, tri, far):
    """How far along each ray the nearest triangle is (inf: none within `far`)."""
    r = np.full(len(o), np.inf); a, e1, e2 = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]; mid = tri.mean(1); T = cKDTree(mid); size = np.linalg.norm(tri - mid[:, None], axis=2).max()
    for i, near in enumerate(T.query_ball_point(o + d * far / 2, far / 2 + min(size, .06))):
        if not near: continue
        A, E, F = a[near], e1[near], e2[near]; p = np.cross(d[i], F); det = (E * p).sum(1); ok = np.abs(det) > 1e-12; k = np.where(ok, 1 / np.where(ok, det, 1), 0); s = o[i] - A; u = (s * p).sum(1) * k; q = np.cross(s, E); v = (q @ d[i]) * k; t = (F * q).sum(1) * k; g = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0) & (t < far)
        if g.any(): r[i] = t[g].min()
    return r

for f in sorted(glob.glob(os.path.join(src, 's*.glbz'))):
    who = os.path.basename(f)[1:-5]; b = gzip.decompress(open(f, 'rb').read()); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); B = bytearray(b[28 + n:]); A, W = g['accessors'], g['bufferViews']; M = {}
    for m in g['meshes']:
        p = m['primitives'][0]; e = m['extras']; name = g['materials'][p['material']]['name'].split('_')[1].split('.')[0]; a = A[p['attributes']['POSITION']]; v = W[a['bufferView']]; o = v.get('byteOffset', 0); raw = np.ndarray((a['count'], 4), '<i2', B, o); nv = W[A[p['attributes']['NORMAL']]['bufferView']]; N = np.ndarray((a['count'], 4), '<i2', B, nv.get('byteOffset', 0))[:, :3] / 32767.
        i = A[p['indices']]; iv = W[i['bufferView']]; I = np.ndarray((i['count'],), {5123: '<u2', 5125: '<u4'}[i['componentType']], B, iv.get('byteOffset', 0)); w = LJ[who]['at'].get(g['materials'][p['material']]['name']); M[name] = dict(raw=raw, at=np.array(e['at']), s=e['s'], N=N, I=I, acc=i, pos=a, limb=L[w[0]:w[0] + w[1]] if w and w[1] == a['count'] else np.zeros((a['count'], 6)))
        M[name]['P'] = raw[:, :3] * e['s'] + e['at']
    def put(k, P):
        m = M[k]; q = np.round((P - m['at']) / m['s']); assert np.abs(q).max() < 32767; m['raw'][:, :3] = q; m['P'] = P; m['pos']['min'], m['pos']['max'] = [int(x) for x in q.min(0)], [int(x) for x in q.max(0)]
    said = []
    if 'pallu' in M:
        # lifted off the blouse as one sheet: how far each corner has to go, outwards from the middle of the chest, then evened out over its neighbours
        P = M['pallu']['P'].copy(); tri = np.concatenate([M[k]['P'][x] for k in ('blouse', 'skin') for x in [M[k]['I'].reshape(-1, 3).astype(int)] for x in [x[(M[k]['limb'][x][:, :, 4:].sum(2) < .75).all(1)]]])
        top = LJ[who]['j'][13]; mid = np.stack([P[:, 0] * .55, np.minimum(P[:, 1], top - .1), np.full(len(P), M['blouse']['P'][:, 2].mean())], 1); d = P - mid; far = np.linalg.norm(d, axis=1); d /= far[:, None]
        need = np.zeros(len(P)); go = np.zeros(len(P)); o = mid.copy()
        for _ in range(12):   # (the last thing met on the way out counts, not the first)
            h = hit(o, d, tri, .3); ok = h < 1; go = np.where(ok, go + h + 1e-4, go); o = mid + d * go[:, None]
            if not ok.any(): break
        need = np.where((go > 0) & (go < far + .06), np.maximum(0, go + .007 - far), 0)
        _, same = np.unique(np.round(P / 1e-4).astype(int), axis=0, return_inverse=True); same = same.ravel(); n1 = np.zeros(same.max() + 1); np.maximum.at(n1, same, need); T = same[M['pallu']['I'].reshape(-1, 3).astype(int)]; E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E = np.concatenate([E, E[:, ::-1]]); deg = np.bincount(E[:, 0], minlength=len(n1)).clip(1); v = n1.copy()
        for _ in range(3): w = v.copy(); np.maximum.at(w, E[:, 0], v[E[:, 1]]); v = w
        for _ in range(10): v = .4 * v + .6 * np.bincount(E[:, 0], v[E[:, 1]], minlength=len(v)) / deg
        P += d * v[same][:, None]
        said.append('saree end moved %.0f mm at most' % (1000 * np.linalg.norm(P - M['pallu']['P'], axis=1).max())); put('pallu', P)
    if 'phone' in M: P = M['phone']['P']; c = P.mean(0); put('phone', c + (P - c) * .84)
    hip = LJ[who]['j'][1]; cl = [k for k in M if k in CLOTH]; sk = [k for k in cl if k in SKIRT]
    for body in ('skin', 'leggings'):
        if body not in M: continue
        m = M[body]; P, N = m['P'], m['N']; tri = np.concatenate([M[k]['P'][M[k]['I'].reshape(-1, 3)] for k in cl]); arm = m['limb'][:, 4] + m['limb'][:, 5]; T = m['I'].reshape(-1, 3).astype(int)
        hid = (hit(P - N * .002, N, tri, .06) < 1) | (hit(P + N * .002, -N, tri, .014) < 1) & (m["limb"][:, 4:].sum(1) > .02)   # (or already through it, by a sleeve)
        # (corners share a place where the picture's seams run: what is said of one is said of all)
        _, same = np.unique(np.round(P / 1e-4).astype(int), axis=0, return_inverse=True); same = same.ravel(); H = np.ones(same.max() + 1, bool); np.logical_and.at(H, same, hid)
        for _ in range(1 if sk else 2): vis = ~H[same[T]]; bare = np.unique(same[T][vis.any(1)]); H2 = H.copy(); H2[bare] = False; H = H2
        gone = H[same]
        for k in sk:
            hem = np.percentile(M[k]['P'][:, 1], 1); gone |= (P[:, 1] < hip + .02) & (P[:, 1] > hem + .05) & (arm < .3)
        keep = ~gone[T].all(1) if not sk else ~gone[T].any(1) | ~(gone[T].all(1)) ; T2 = T[keep]; m['I'][:] = 0; m['I'][:T2.size] = T2.ravel(); m['acc']['count'] = int(T2.size); said.append(f'{body} {len(T)} -> {len(T2)} triangles')
    J = json.dumps(g, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4); o = struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(B)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B); open(os.path.join(dst, os.path.basename(f)), 'wb').write(gzip.compress(o, 9, mtime=0)); print('s' + who, '; '.join(said), flush=True)
