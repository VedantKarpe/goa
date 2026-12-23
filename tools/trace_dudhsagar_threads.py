"""The fine threads right of Dudhsagar's middle strand (the web over the round boulder, the thin lines under it), measured
in the user's own film of the falls (not in the repository, and nothing of the picture itself is kept). The film's camera
is not known, so its frame is laid on photograph 4 by points seen in both, and from there onto the hill by the camera of
trace_dudhsagar.py. Only where the threads run are written down, as lines in metres.

    python tools/trace_dudhsagar_threads.py <frame 342 of the film, turned the right way round>
    writes data/dudhsagar/threads.json (read by build_dudhsagar_face.py)
"""
import json, pathlib, sys
import numpy as np
from PIL import Image
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import map_coordinates, gaussian_filter, label
from contourpy import contour_generator
ROOT = pathlib.Path(__file__).resolve().parent.parent; rgb = np.asarray(Image.open(sys.argv[1]).convert('RGB'), float); im = rgb.min(-1)
# seen in both: photograph 4 (x, y), the film's frame (x, y)
SEEN = np.array([(181.5,206,230.5,106.8),(179,224.8,229,153.6),(171,219,199.8,150.6),(169.5,229.5,194,175.5),(177.5,235,229,187),(160.5,240,176.4,203),(174.5,258,226,247),(167,245,201,223.7),(187,211.5,249.5,122),
    (195,224.5,265.6,161),(186,243,255,199),(187,256,262.7,237),(181,261,245,254.4),(177.5,270,233.4,272),(171.5,272,221.7,273.5),(178,279.5,237.8,299.8),(168,288,204,332),(170,305,207,405),(166.5,287,198.3,340.7),(200,269.5,306.5,270.5),(177,305,245,387.5),(163,211,178,133)])
to = RBFInterpolator(SEEN[:, :2], SEEN[:, 2:], kernel='thin_plate_spline', smoothing=1.5); print('left over (frame points):', np.hypot(*(to(SEEN[:, :2]) - SEEN[:, 2:]).T).round(1))
H = np.load(ROOT / 'data/dudhsagar/h.npy'); st = .3; xs, zs = np.arange(4200 + st / 2, 4262, st), np.arange(1780 + st / 2, 1984, st); X, Z = np.meshgrid(xs, zs); h = map_coordinates(H, [(Z - 1600) / 2, (X - 4040) / 2], order=1)
E = np.array([4201.8, 336.6, 2159.5]); f = np.array([np.sin(.067), -np.tan(.375), -np.cos(.067)]); f /= np.linalg.norm(f); r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
P = np.stack([X, h, Z], -1) - E; d = P @ f; k = 597 / 2 / np.tan(np.radians(93.9) / 2); px, py = 335 / 2 + P @ r / d * k, 597 / 2 - P @ u / d * k
F = to(np.stack([px, py], -1).reshape(-1, 2)).reshape(*X.shape, 2); fx, fy = F[..., 0], F[..., 1]
a = map_coordinates(im, [fy, fx], order=1, mode='nearest')
def inside(poly):
    m = np.zeros(X.shape, bool)
    for (ax, ay), (bx, by) in zip(poly, poly[1:] + poly[:1]):
        c = (ay > fy) != (by > fy)
        with np.errstate(divide='ignore', invalid='ignore'): m ^= c & (fx < (bx - ax) * (fy - ay) / (by - ay if by != ay else 1e-9) + ax)
    return m
area = inside([(203,100),(222,100),(236,100),(262,112),(275,150),(275,190),(276,240),(272,280),(262,310),(240,378),(216,392),(204,372),(196,340),(200,300),(186,235),(172,207),(180,186),(194,174),(203,172),(198,140)])   # (in the frame) the rock with only threads on it, not the thick strands beside
back = gaussian_filter(a, 2.6 / st); near = gaussian_filter(a, 1.1 / st); thread = gaussian_filter(np.maximum((a - near) * 2.2 - 7 + np.minimum(0, a - 128) * .5 + np.minimum(12, (a - back) * .35), (a - 236) * .8), .16 / st)   # a thread is whiter than what is a metre from it
def along(G, half):   # each spot takes the mean along the best line through it (within 50 degrees of straight down): a thread stays whole where it is faint, specks fade
    best = np.full(G.shape, -99.); jj, ii = np.mgrid[:G.shape[0], :G.shape[1]]; s = np.arange(-half, half + .01, st)
    for t in np.radians(np.arange(-50, 51, 10)): best = np.maximum(best, np.mean([map_coordinates(G, [jj + q * np.cos(t) / st, ii + q * np.sin(t) / st], order=1, mode='nearest') for q in s], 0))
    return best
sheen = along(np.clip(thread, -14, 16), 2.1) - 1.2   # where a thin film of water lies between them
A = along(a, 1.5); crest = A - gaussian_filter(A, .75 / st); # the threads themselves: the crests of the white
def lines(G, small, gap):
    lab, n = label(G > 0); size = np.bincount(lab.ravel()); G = np.where((lab > 0) & (size[lab] * st * st < small), -5, G); out = []
    for q in contour_generator(xs, zs, G).lines(0):
        keep = [0]
        for i in range(1, len(q)):
            if np.hypot(*(q[i] - q[keep[-1]])) > gap: keep.append(i)
        if len(keep) > 4: out.append([[round(float(v), 2) for v in q[i]] for i in keep])
    return out
# the threads, followed by eye in the frame: half width in metres, then x, y down the frame
LINES = [(.30,228,105,228.5,120,228,135,229,150,226,162,229,172), (.30,250,122,256,130,261,140,265,150,266,161), (.18,254,128,257,138,258,149,263,160), (.30,212,80,220,93,230,105),
    # over the round boulder, fed along its crown
    (.34,190,172,199,173.5,208,175,217,179,226,184,231,189),
    (.22,196,176,187,188,184,200,188,208), (.20,200,176,194,190,191,203,196,213), (.24,204,177,200,192,199,206,204,220), (.18,207,177,203,190,203,207,208,225), (.26,209,178,206,192,206,210,211,228), (.20,214,180,212,195,212,213,217,233), (.26,219,181,218,198,218,216,221,236), (.20,222,182,221,199,220,217,223,238), (.30,225,184,224,200,222,218,224,240), (.30,230,187,229,200,226,215,225,232,227,245),
    (.30,178,203,190,209,203,221,215,233,226,247),
    # gathered, then apart again down to the foot
    (.42,226,247,230,258,232,270,237,285,238,300,237,315,232,335,225,355,217,385), (.30,227,250,225,262,222,273,214,287,208,305,204,325,203,345,207,375), (.28,229,253,235,262,239,275,240,290,238,300), (.24,229,257,229,280,233,292,237,303), (.18,222,273,226,285,232,296,236,308), (.16,214,290,216,310,212,335,211,365), (.30,238,303,243,315,240,335,232,355,224,380),
    # beside the brown rock
    (.20,255,198,258,212,255,224,261,236), (.22,262,200,264,215,262,228,264,238), (.18,259,200,261,218,259,232), (.17,227,245,238,250,248,262), (.17,250,243,245,254,250,262), (.24,260,272,264,285,262,297,255,310,247,325,238,350,228,380),
    (.18,264,290,258,305,250,322,243,345), (.20,268,300,260,318,250,340,240,365), (.16,245,282,249,294,246,308,250,318)]
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
ok = area | (gaussian_filter(area * 1., 2 / st) > .02); C = np.stack([fx[ok], fy[ok]], -1); hx, hz, hd = X[ok], Z[ok], d[ok]; tree = cKDTree(C); threads = []
for hw, *q in LINES:
    q = np.array(q, float).reshape(-1, 2); t = np.linspace(0, 1, int(np.ptp(q[:, 1]) * 2) + 8); u_ = np.linspace(0, 1, len(q)); v = np.stack([PchipInterpolator(u_, q[:, k_])(t) for k_ in (0, 1)], -1)
    g_, n = tree.query(v, k=6); n = n[np.arange(len(v)), np.argmin(np.where(g_ < g_[:, :1] + .6, hd[n], 1e9), 1)]; L = np.stack([gaussian_filter(hx[n], 3, mode='nearest'), gaussian_filter(hz[n], 2, mode='nearest')], -1)
    keep = [0]
    for i in range(1, len(L)):
        if np.hypot(*(L[i] - L[keep[-1]])) > .8: keep.append(i)
    threads.append(dict(w=hw, p=[[round(float(a_), 2) for a_ in L[i]] for i in keep]))
o = dict(credit="Measured from the user's own film", threads=threads, area=lines(gaussian_filter(area * 1., .5 / st) - .5, 20, 1.), sheen=lines(np.where(gaussian_filter(area * 1., 1 / st) > .1, sheen, -5), 4, .6))
p = ROOT / 'data/dudhsagar/threads.json'; p.write_text(json.dumps(o, separators=(',', ':'))); print({k: (len(v), sum(map(len, v))) for k, v in o.items() if k != 'credit'}, p.stat().st_size)
if len(sys.argv) > 2:   # a check picture: the lines over the frame, and over the frame laid on the hill
    from PIL import ImageDraw
    a_ = Image.open(sys.argv[1]).convert('RGB').crop((165, 60, 300, 400)).resize((540, 1360), 3); b_ = a_.copy(); dr = ImageDraw.Draw(b_)
    for hw, *q in LINES: dr.line([((x - 165) * 4, (y - 60) * 4) for x, y in zip(q[::2], q[1::2])], fill=(255, 40, 40), width=2)
    pic = np.dstack([map_coordinates(rgb[..., c], [fy, fx], order=1, mode='nearest') for c in range(3)]); c_ = Image.fromarray(pic.clip(0, 255).astype('u1')).resize((X.shape[1] * 4, X.shape[0] * 2)); dr = ImageDraw.Draw(c_)
    for w in threads: dr.line([((x - 4200) / st * 4, (z - 1780) / st * 2) for x, z in w['p']], fill=(255, 40, 40), width=2)
    o_ = Image.new('RGB', (540 * 2 + c_.width, 1360)); o_.paste(a_, (0, 0)); o_.paste(b_, (540, 0)); o_.paste(c_, (1080, 0)); o_.save(sys.argv[2])
