"""The outlines of Dudhsagar's water, measured in the user's drone photograph 4 (not in the repository, and nothing of the
picture itself is kept): each spot of the hill is looked up in the photograph through the camera worked out from the bridge,
the lip and the pool, and the edges of the white are written down as lines in metres.

    python tools/trace_dudhsagar.py <photograph 4>        writes data/dudhsagar/outlines.json (read by the other two builders)
"""
import json, pathlib, sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, label
from contourpy import contour_generator
ROOT = pathlib.Path(__file__).resolve().parent.parent; im = np.asarray(Image.open(sys.argv[1]).convert('RGB'), float).min(-1); IH, IW = im.shape
H = np.load(ROOT / 'data/dudhsagar/h.npy'); st = .8; xs, zs = np.arange(4120 + st / 2, 4300, st), np.arange(1600 + st / 2, 2004, st); X, Z = np.meshgrid(xs, zs); h = map_coordinates(H, [(Z - 1600) / 2, (X - 4040) / 2], order=1)
E = np.array([4201.8, 336.6, 2159.5]); f = np.array([np.sin(.067), -np.tan(.375), -np.cos(.067)]); f /= np.linalg.norm(f); r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
P = np.stack([X, h, Z], -1) - E; d = P @ f; k = IH / 2 / np.tan(np.radians(93.9) / 2); a = map_coordinates(im, [IH / 2 - P @ u / d * k, IW / 2 + P @ r / d * k], order=1, mode='nearest')
a = np.where(Z < 1666, 0, a)   # (the sky behind the lip)
a = np.where((Z > 1762) & (Z < 1848) & (X > 4257 - (Z - 1762) * .5) & (X > 4234), 0, a); a = np.where((Z > 1968) & (X < 4202), 0, a)   # (mist beside the foot of the bell and over the middle pool)
back = gaussian_filter(a, 9 / st); lace = gaussian_filter(np.maximum(a - 172, (a - back) * 1.5 - 30 + (a - 150) * .3), .7 / st); core = gaussian_filter(a - 196, .9 / st)
def lines(F, small):
    lab, n = label(F > 0); size = np.bincount(lab.ravel()); F = np.where((lab > 0) & (size[lab] * st * st < small), -5, F); out = []
    for q in contour_generator(xs, zs, F).lines(0):
        if len(q) < 8: continue
        keep = [0]   # drop points nearer than 1 m to the last one kept
        for i in range(1, len(q)):
            if np.hypot(*(q[i] - q[keep[-1]])) > 1.0: keep.append(i)
        if len(keep) > 5: out.append([[round(float(v), 1) for v in q[i]] for i in keep])
    return out
o = dict(credit='Measured by eye and camera from the user\'s own photograph', any=lines(lace, 25), white=lines(core, 12)); p = ROOT / 'data/dudhsagar/outlines.json'; p.write_text(json.dumps(o, separators=(',', ':')))
print({k: (len(v), sum(map(len, v))) for k, v in o.items() if k != 'credit'}, p.stat().st_size)
