"""The map home's clouds (web/src/home/skies.ts): soft white cumulus, drawn here once so the browser has nothing to work out.
Heaps of round puffs, lit from above left, roughened with noise. Four pictures: web/public/data/goa/clouds/c0-c3.webp.
    python tools/build_clouds.py"""
import os
import numpy as np
from PIL import Image, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', 'web', 'public', 'data', 'goa', 'clouds')
W, H, S = 640, 400, 2


def noise(rng, w, h, cells):
    g = Image.fromarray((rng.random((max(2, cells * h // w), cells)) * 255).astype('uint8'))
    return np.asarray(g.resize((w, h), Image.BICUBIC), float) / 255


def fbm(rng, w, h, first=5, octaves=5):
    return sum(noise(rng, w, h, first * 2 ** k) * 0.5 ** (k + 1) for k in range(octaves)) - 0.48


def blur(a, r):
    f = ImageFilter.GaussianBlur(r)   # (8 bits is enough for the soft edges; the relief is blurred scaled to fit)
    m = max(1e-6, float(a.max())); return np.asarray(Image.fromarray((a / m * 65535 / 257).astype('uint8')).filter(f), float) / 255 * m


def cloud(seed):
    rng = np.random.default_rng(seed); w, h = W * S, H * S
    y0, x0 = np.mgrid[0:h, 0:w].astype(float)
    xx = x0 + fbm(rng, w, h, 7) * 74 * S; yy = y0 + fbm(rng, w, h, 7) * 62 * S
    top = np.zeros((h, w)); light = np.zeros((h, w))
    for k in range(58):                       # puffs: big ones low in the middle, small ones along the top and the ends
        t = rng.uniform(-1, 1); big = 1 - abs(t) ** 1.6
        r = (24 + 62 * big * rng.uniform(0.45, 1)) * S
        cx = w / 2 + t * 205 * S; cy = (238 - big * rng.uniform(0, 92)) * S
        dx = (xx - cx) / r; dy = (yy - cy) * 1.12 / r; z = np.sqrt(np.maximum(1 - dx * dx - dy * dy, 0))
        nearer = z * r > top                  # each puff lit as a ball, from above left
        light = np.where(nearer, np.clip(-dx * 0.38 - dy * 0.62 + z * 0.62, 0, 1), light); top = np.where(nearer, z * r, top)
    mask = (top > 0).astype(float)
    lit = blur(light, 5 * S) / np.maximum(blur(mask, 5 * S), 0.05)
    low = np.clip((y0 / S - 170) / 150, 0, 1)  # the underside, in shade
    k = np.clip(0.42 + 0.72 * lit - 0.26 * low, 0, 1)[..., None]
    rgb = np.array([186, 205, 224.]) * (1 - k) + np.array([255, 255, 255.]) * k
    a = np.clip(blur(mask, 9 * S) * 1.8 - 0.62 + fbm(rng, w, h, 12) * 0.3, 0, 1); a = a * a * (3 - 2 * a)
    return Image.fromarray(np.dstack([rgb, a * 255]).clip(0, 255).astype('uint8'), 'RGBA').resize((W, H), Image.LANCZOS)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for i, seed in enumerate((3, 11, 24, 37)):
        p = os.path.join(OUT, f'c{i}.webp'); cloud(seed).save(p, quality=82, method=6); print(i, os.path.getsize(p))
