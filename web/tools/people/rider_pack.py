# python rider_pack.py <folder with rider.npz, rider.json> <MakeHuman data folder> <models folder>: one mesh, one picture, one picture of its folds.
import sys, json, gzip, struct, numpy as np
from PIL import Image, ImageFilter, ImageDraw
src, U, dst = sys.argv[1:4]; Z = np.load(src + '/rider.npz'); J = json.load(open(src + '/rider.json')); S = 2048; rnd = np.random.default_rng(4)
SLOT = {'skin': (0, 0, 1024, 1024), 'shirt': (1024, 0, 1024, 768), 'shorts': (1024, 768, 1024, 768), 'shoes': (0, 1024, 768, 768), 'eyes': (0, 1792, 256, 256), 'eyebrows': (256, 1792, 256, 256)}
PIC = {'skin': 'skins/young_caucasian_male/young_lightskinned_male_diffuse.png', 'shorts': 'clothes/male_casualsuit01/male_casualsuit01_diffuse.png', 'shoes': 'clothes/shoes05/shoes05_diffuse.png', 'eyebrows': 'eyebrows/eyebrow001/eyebrow001.png', 'eyes': 'eyes/materials/brown_eye.png'}
FOLD = {'shirt': 'clothes/male_casualsuit06/male_casualsuit06_normal.png', 'shorts': 'clothes/male_casualsuit01/male_casualsuit01_normal.png'}
pic, fold = Image.new('RGBA', (S, S), (90, 60, 40, 255)), Image.new('RGB', (S, S), (128, 128, 255)); P, N, T, JI, W, I = [], [], [], [], [], []; base = 0
def cloth(n):   # a mustard T-shirt, washed often: the knit, a little unevenness
    a = rnd.normal(0, 1, (n, n)); soft = np.asarray(Image.fromarray((rnd.random((40, 40)) * 255).astype('u1')).resize((n, n), Image.BICUBIC)) / 255 - .5; k = 1 + .035 * a + .1 * soft + .03 * np.sin(np.arange(n) * 1.9)[None, :]
    return Image.fromarray(np.clip(np.array([172, 118, 40])[None, None] * k[..., None], 0, 255).astype('u1'))
for n, (x, y, w, h) in SLOT.items():
    uv = Z[n + '_uv'].reshape(-1, 2).copy(); uv[:, 1] = 1 - uv[:, 1]
    if n in ('eyes', 'skin'): uv %= 1.000001
    lo, hi = np.maximum(uv.min(0) - .004, 0), np.minimum(uv.max(0) + .004, 1); im = cloth(2048) if n == 'shirt' else Image.open(f'{U}/{PIC[n]}').convert('RGBA'); A, B = im.size
    if n == 'shirt':   # its two stripes across the chest and the back
        d = ImageDraw.Draw(im); q = 2048 / 600; [d.rectangle((0, a * q, 2048, b * q), fill=c) for a, b, c in ((118, 124, (46, 62, 92)), (127, 133, (214, 206, 190)))]; [d.rectangle((410 * q, 60 * q, 2048, 250 * q), fill=(172, 118, 40))]; im.paste(cloth(2048).crop((int(410 * q), 0, 2048, 2048)), (int(410 * q), 0))
    if n == 'shoes': a = np.array(im); a[int(.09 * B):int(.24 * B), int(.24 * A):int(.38 * A), :3] = (28, 30, 30); im = Image.fromarray(a)   # no maker's mark under the sole
    c = im.convert('RGBA').crop((int(lo[0] * A), int(lo[1] * B), int(np.ceil(hi[0] * A)), int(np.ceil(hi[1] * B)))).resize((w, h), Image.LANCZOS); a = np.array(c).astype('f4')
    if n == 'skin':   # and his hair, cropped short, where the helmet leaves it to be seen
        a[..., :3] *= (.648, .557, .483); k = Image.new('L', (w, h)); d = ImageDraw.Draw(k); H = Z['skin_s']; q = (uv - lo) / (hi - lo) * (w, h)
        for f in Z['skin_i'].reshape(-1, 3):
            if H[f].min() > .5: d.polygon([tuple(q[i]) for i in f], fill=255)
        k = np.asarray(k.filter(ImageFilter.GaussianBlur(5))) / 255.; k = np.clip(k * 1.1 - .05 + rnd.normal(0, .16, k.shape) * (k > .03) * (k < .97), 0, 1)[..., None] * .93; a[..., :3] = a[..., :3] * (1 - k) + np.array([22, 17, 15]) * (.8 + .4 * rnd.random((h, w, 1))) * k
    if n == 'shorts': a[..., :3] = np.clip(a[..., :3] * (.86, .94, 1.1), 0, 255)
    if n == 'shoes': g = a[..., :3].mean(-1, keepdims=True); gr = (a[..., 1] - np.maximum(a[..., 0], a[..., 2]) > 14)[..., None]; a[..., :3] = np.where(gr, g * (.5, .75, 1.0), a[..., :3])
    if n != 'eyebrows': a[..., 3] = 255
    else: a[..., :3] = (24, 17, 13)
    pic.paste(Image.fromarray(np.clip(a, 0, 255).astype('u1')), (x, y))
    if n in FOLD: f = Image.open(f'{U}/{FOLD[n]}').convert('RGB'); A, B = f.size; fold.paste(f.crop((int(lo[0] * A), int(lo[1] * B), int(np.ceil(hi[0] * A)), int(np.ceil(hi[1] * B)))).resize((w, h), Image.LANCZOS), (x, y))
    t = (uv - lo) / (hi - lo); T.append((np.array([x, y]) + np.clip(t, .002, .998) * (w, h)) / S); P.append(Z[n + '_p'].reshape(-1, 3)); N.append(Z[n + '_n'].reshape(-1, 3)); JI.append(Z[n + '_j'].reshape(-1, 4)); W.append(Z[n + '_w'].reshape(-1, 4)); I.append(Z[n + '_i'] + base); base += len(P[-1]); print(n, len(P[-1]), 'corners', len(I[-1]) // 3, 'faces, uv', lo.round(2), hi.round(2))
P, N, T, JI, W, I = (np.concatenate(q) for q in (P, N, T, JI, W, I)); dom = JI[:, 0]; legs = dom[I.reshape(-1, 3)].min(1) >= 9; I = np.concatenate([I.reshape(-1, 3)[legs], I.reshape(-1, 3)[~legs]]).ravel()   # the legs first: all he sees of himself
w8 = np.round(W * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); assert base < 65536; head = np.array([base, len(I), legs.sum() * 3], '<u4')
raw = head.tobytes() + np.array(J['bind'], '<f4').tobytes() + b''.join(q.tobytes() for q in (np.round(P * 15000).astype('<i2'), np.round(N * 32000).astype('<i2'), np.round(T * 65535).astype('<u2'), JI.astype('u1'), w8.astype('u1')))
raw += b'\0' * (-len(raw) % 2) + I.astype('<u2').tobytes(); z = gzip.compress(raw, 9, mtime=0); open(dst + '/rider-body.binz', 'wb').write(z)
pic.save(dst + '/rider-body.webp', quality=88, method=6); fold.resize((1024, 1024), Image.LANCZOS).save(dst + '/rider-folds.webp', quality=88, method=6); print('corners', base, 'faces', len(I) // 3, 'file', len(z)); pic.convert('RGB').resize((1000, 1000)).save(src + '/atlas.jpg')
