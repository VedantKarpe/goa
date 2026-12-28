"""White water as one picture that repeats, for the Tambdi Surla falls. Made here from nothing but numbers.
Red: boiling foam, rounded lumps on lumps (how far each stands out). Green: lace, thin runs of water that part and join again
over rock. Blue: flying drops and beads.   python tools/build_fall_foam.py  ->  web/public/data/goa/fall-foam.webp"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
N = 1024; rng = np.random.default_rng(11); yy, xx = np.mgrid[0:N, 0:N] / N; fx = np.fft.fftfreq(N) * N
G = lambda a, s: gaussian_filter(a, s, mode='wrap'); ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def noise(lo, hi, p, sx=1., sy=1.):
    f = np.hypot(*np.meshgrid(fx * sx, fx * sy)); a = np.where((f >= lo) & (f <= hi), np.maximum(f, 1e-6) ** -p, 0); n = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * a).real; return (n - n.mean()) / n.std()
def lumps(n, wob, sy):
    """Round heads crowded together, `n` of them across: 1 on a head, 0 in the creases between."""
    X = (xx + wob * noise(2, 40, 1.5)) * n; Y = (yy + wob * noise(2, 40, 1.5)) * n * sy; m = int(round(n * sy)); P = rng.random((m, n, 3)); d = np.full((N, N), 9.); i0, j0 = np.floor(X).astype(int), np.floor(Y).astype(int)
    for b in (-1, 0, 1):
        for a in (-1, 0, 1): i, j = i0 + a, j0 + b; c = P[j % m, i % n]; d = np.minimum(d, np.hypot(X - i - c[..., 0], Y - j - c[..., 1]) / (.75 + .5 * c[..., 2]))
    return np.sqrt(np.clip(1 - (d / 1.05) ** 2, 0, 1))
big = lumps(5, .035, .8); mid = lumps(12, .022, .8); sml = lumps(30, .012, .8); tiny = lumps(74, .006, .9)
boil = .34 * big + .30 * mid * (.5 + .5 * big) + .15 * sml * (.3 + .7 * mid) + .06 * noise(2, 9, 1.) + .075 * noise(8, 260, 1.05)
# threads: drops run down over a rough face, drawn to the ways others have worn, so that they part and join; run twice as long as the picture and laid over itself
M = 2 * N; rough = G(rng.normal(size=(N, N)), (5, 3)); rough /= rough.std(); rough += .8 * noise(4, 40, 1.); push = -(np.roll(rough, -1, 1) - np.roll(rough, 1, 1)); acc = np.zeros((M, N))
def run(n, w, pull, sway):
    x = rng.random(n) * N; v = np.zeros(n); wg = rng.uniform(.3, 1.7, n); trail = np.zeros(N)
    for r in range(M):
        if r % 6 == 0: tr = G(trail, 5); gr = (np.roll(tr, -2) - np.roll(tr, 2)) / (tr.mean() + 1e-6)
        i = x.astype(int) % N; v = v * .86 + push[r % N, i] * sway + np.clip(gr[i], -1, 1) * pull + rng.normal(0, .035, n); x = (x + np.clip(v, -1.5, 1.5)) % N
        lost = rng.random(n) < .0012; x[lost] = rng.random(lost.sum()) * N; i = x.astype(int) % N; np.add.at(acc[r], i, wg * w); trail *= .97; np.add.at(trail, i, wg)
run(420, 1., .05, .55); run(900, .35, .02, .8)
k = ss(0, 1, np.linspace(0, 1, N))[:, None]; lace = acc[N:] * (1 - k) + acc[:N] * k; lace = G(lace, (2.2, .9)) + .55 * G(lace, (5, 3.2))
lace = 1 - np.exp(-lace / np.percentile(lace, 86) * 1.25); lace *= .62 + .38 * ss(-.9, .9, noise(14, 120, .6, 1., .55))          # (each run comes in beads)
drops = np.zeros((N, N))
for n, r in ((2600, 1.1), (900, 1.8), (260, 3.0)):
    a = np.zeros((N, N)); a[rng.integers(0, N, n), rng.integers(0, N, n)] = rng.uniform(.5, 1, n); a *= ss(-.6, 1., noise(3, 24, .8)); a = G(a, (r * 1.8, r)); drops = np.maximum(drops, a / a.max() * 1.5)
q = lambda a, lo, hi: np.clip((a - np.percentile(a, lo)) / (np.percentile(a, hi) - np.percentile(a, lo)), 0, 1)
out = np.stack([q(boil, 1, 99.5), np.clip(lace, 0, 1), np.clip(drops, 0, 1)], 2)
Image.fromarray((out * 255 + .5).astype('uint8')).save('web/public/data/goa/fall-foam.webp', quality=80, method=6)
