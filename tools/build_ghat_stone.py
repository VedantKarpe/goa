"""The broken stone of the Ghats as one picture that repeats (2.4 m across), for the loose rocks at the Tambdi Surla falls.
Made here from nothing but numbers. Red: how light the stone is; green and blue: which way its small breaks lean.
  python tools/build_ghat_stone.py  ->  web/public/data/goa/ghat-stone.webp"""
import numpy as np
from PIL import Image
N = 1024; rng = np.random.default_rng(7)
yy, xx = np.mgrid[0:N, 0:N] / N
fx = np.fft.fftfreq(N) * N; F = np.hypot(*np.meshgrid(fx, fx))

def noise(lo, hi, p, sx=1., sy=1.):
    """Noise that repeats: waves from `lo` to `hi` per picture, falling off as f^-p; sx, sy stretch it."""
    f = np.hypot(*np.meshgrid(fx * sx, fx * sy)); a = np.where((f >= lo) & (f <= hi), np.maximum(f, 1e-6) ** -p, 0)
    n = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * a).real; return (n - n.mean()) / n.std()

def breaks(n, tilt, drop, wob):
    """Flakes knocked off: every flake a flat of its own, leaning its own way; the highest one is what is left."""
    r = 1 / np.sqrt(n); W = min(N // 2, int(N * r * 2.4)); X = xx + wob * noise(4, 60, 1.4); Y = yy + wob * noise(4, 60, 1.4); best = np.full((N, N), -9.); A = rng.random(n) * 6.283
    for q in range(n):
        a = (q % int(n ** .5) + rng.random()) * r; b = (q // int(n ** .5) + rng.random()) * r; ix = np.arange(int(a * N) - W, int(a * N) + W) % N; iy = np.arange(int(b * N) - W, int(b * N) + W) % N; I = np.ix_(iy, ix)
        dx = (X[I] - a + .5) % 1 - .5; dy = (Y[I] - b + .5) % 1 - .5; u = dx * np.cos(A[q]) + dy * np.sin(A[q]); v = dy * np.cos(A[q]) - dx * np.sin(A[q]); g = rng.normal(size=2) * tilt
        h = rng.normal() * drop * r + g[0] * u + g[1] * v - 1.5 * np.maximum(0, np.maximum(np.abs(u) * .75, np.abs(v) * 1.2) - r * .36); best[I] = np.maximum(best[I], h)
    return best

def blur(a, s): return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * F * s / N) ** 2)).real
h = breaks(25, .26, .30, .010) + .50 * breaks(121, .30, .32, .007) + .22 * breaks(625, .34, .30, .004)
h += .0045 * noise(4, 90, 1.7) + .00045 * noise(60, 420, .8)
pits = np.clip(noise(40, 160, .6) - 1.7, 0, 1); h -= .0022 * pits
hollow = h - blur(h, 9); wide = h - blur(h, 42)
sh = lambda a, k: np.tanh(a / a.std() * k)
tone = .50 + .13 * sh(hollow, .9) + .10 * sh(wide, .8) + .055 * noise(2, 14, 1.1) + .035 * noise(20, 120, .7) + .018 * noise(120, 400, .3) - .10 * pits
crack = np.clip(-hollow / hollow.std() - 1.3, 0, 1.6) / 1.6; tone *= 1 - .62 * crack
lich = np.clip((noise(5, 60, 1.1) - 1.15) * 1.6, 0, 1); tone += .10 * lich
sl = 1.5 * N / 2; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * sl; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * sl
out = np.stack([np.clip(tone, .03, 1), .5 - .5 * np.tanh(dx * .8), .5 - .5 * np.tanh(dy * .8)], 2)
Image.fromarray((out * 255 + .5).astype('uint8')).save('web/public/data/goa/ghat-stone.webp', quality=82, method=6)
print('tone', out[..., 0].mean().round(3), 'lean', np.abs(dx).mean().round(3))
