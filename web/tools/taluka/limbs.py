"""Which part of each person's body follows which limb, for their walk (src/taluka/walk.ts). Step 1, for each p*.blend of
tools/people: blender -b p1.blend --python limbs_dump.py -- <dir>. Step 2: python limbs.py <dir> <models> <out.bin> <out.json>"""
import json, struct, sys, os
import numpy as np
from scipy.spatial import cKDTree
src, models, obin, ojs = sys.argv[1:5]; WALK = {0, 1, 2, 3, 8, 9, 10, 11, 12, 14, 16}; STEP = {2: .2, 11: .16, 14: .28, 8: .34, 17: .24, 6: .3, 1: .36, 12: .37, 10: .44}
out, J, at = [], {}, 0
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
g2 = lambda p: np.stack([-p[..., 1], p[..., 2], -p[..., 0]], -1)      # Blender (faces -y, z up) -> the game's (faces +x, y up)
for i in range(18):
    z = np.load(f'{src}/p{i}.npz'); M = {k[2:]: z[k] for k in z.files if k.startswith('m_')}; [v.__setitem__((slice(None), slice(3, None)), np.clip(v[:, 3:] / v[:, 3:].max(), 0, 1)) for k, v in M.items() if 'skin' in k and v[:, 3:].max() > 0];   # (the skin also belongs to groups that are no bones)
    A = np.concatenate([v for k, v in M.items() if not any(q in k for q in ('saree', 'pallu', 'kurti', 'frock'))]); p, W = g2(A[:, :3]), A[:, 3:]; top = p[:, 1].max(); r = {}
    hy, hx = .515 * top, .0145 * top
    for s in (0, 1):
        w = np.minimum(W[:, s], W[:, 2 + s]); sg = -1 if s == 0 else 1; k = (p * w[:, None]).sum(0) / w.sum() if w.sum() > .5 else np.array([hx, .28 * top, .09 * sg])
        lo = (W[:, 2 + s] > .8) & (p[:, 1] < .12 * top) ; f = p[lo]; an = f[f[:, 1] > np.percentile(f[:, 1], 60)].mean(0) if lo.sum() > 20 else np.array([k[0], .05 * top, k[2]])
        a = np.minimum(W[:, 4 + s], np.clip(1 - W[:, 4 + s] - W[:, 6 + s], 0, 1)) * (p[:, 1] > .7 * top); sh = (p * a[:, None]).sum(0) / max(a.sum(), 1e-6) if a.sum() > .2 else np.array([hx, .82 * top, .17 * sg]); fore = p[W[:, 6 + s] > .5]; ha = fore[fore[:, 1] < np.percentile(fore[:, 1], 25)].mean(0) if len(fore) > 20 else sh - [0, .4, 0]
        r[s] = dict(hip=[hx, hy], knee=[k[0], k[1]], th=float(np.arctan2(k[0] - hx, hy - k[1])), sh=float(np.arctan2(an[0] - k[0], k[1] - an[1])), sho=[sh[0], sh[1]], arm=float(np.arctan2(ha[0] - sh[0], sh[1] - ha[1])))
    J[i] = dict(j=[round(float(v), 4) for v in (*r[0]['hip'], *r[0]['knee'], *r[1]['hip'], *r[1]['knee'], r[0]['th'], r[0]['sh'], r[1]['th'], r[1]['sh'], *r[0]['sho'], *r[1]['sho'], r[0]['arm'], r[1]['arm'], STEP.get(i, .42), 1 if i in WALK else 0)], at={})
    f = open(f'{models}/s{i}.glb', 'rb').read(); n = struct.unpack('<I', f[12:16])[0]; g = json.loads(f[20:20 + n]); d = f[28 + n:]
    for m in g['meshes']:
        for pr in m['primitives']:
            a = g['accessors'][pr['attributes']['POSITION']]; v = g['bufferViews'][a['bufferView']]; q = np.frombuffer(d, np.float32, a['count'] * 3, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, 3); q = np.stack([q[:, 2], q[:, 1], -q[:, 0]], -1); name = g['materials'][pr['material']]['name']; key = next((k for k in M if k == name), None) or next((k for k in M if name.startswith(k) or k.startswith(name)), None)
            if key: di, near = cKDTree(g2(M[key][:, :3])).query(q); w = M[key][near, 3:]
            else: near = cKDTree(p).query(q)[1]; w = W[near]; print('no own weights', i, name)
            w = np.stack([w[:, 0], w[:, 1], w[:, 2], w[:, 3], w[:, 4] + w[:, 6], w[:, 5] + w[:, 7]], 1)
            if any(t in name for t in ('saree', 'kurti', 'frock')): t = sm(hy + .02, hy - .5, q[:, 1]) * .85; l = 1 - sm(-.13, .13, q[:, 2]); keep = q[:, 1] > hy + .02; w[:, :4] = 0; w[:, 0] = t * l; w[:, 1] = t * (1 - l); w[~keep & (abs(q[:, 2]) < .2), 4:] *= 0
            J[i]['at'][name] = [at, len(q)]; out.append(np.clip(np.round(w * 255), 0, 255).astype(np.uint8)); at += len(q)
    print(i, round(top, 2), J[i]['j'])
np.concatenate(out).tofile(obin); json.dump(J, open(ojs, 'w'), separators=(',', ':')); print(at, os.path.getsize(obin))
