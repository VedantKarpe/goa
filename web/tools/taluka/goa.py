"""All of Goa to ride: the bake run for one piece of the map after another, each into public/data/ride/<piece>. From web/:
node tools/taluka/ground.mjs <folder> goa   then   python tools/taluka/goa.py <folder> [pieces, or nothing for all]
HANDS=3 sets how many programs work at once."""
import glob, json, os, subprocess, sys, time
import numpy as np
def dry_roads(out):
    """A road over a stream or by a lake keeps firm ground: its squares are not counted as water inland (Pond, 9), so they are not dug out."""
    I = json.load(open(f'{out}/index.json', encoding='utf-8')); W, H = I['w'], I['h']; f = f'{out}/ground.bin'; b = np.fromfile(f, np.uint8); K = b[(W + 1) * (H + 1) * 2:][:W * H].reshape(H, W); n = 0
    for g in glob.glob(f'{out}/b*_*.json'):
        bi, bj = map(int, os.path.basename(g)[1:-5].split('_'))
        for ci, sq in enumerate(json.load(open(g, encoding='utf-8'))):
            for l in (sq or {}).get('l', []):
                if l[2] & 16: continue
                p = np.array(l[0], float).reshape(-1, 2) / 50 + [bi * 1280 + ci % 8 * 160, bj * 1280 + ci // 8 * 160]
                for u, v in zip(p, p[1:]):
                    L = np.hypot(*(v - u))
                    if L < 0.1: continue
                    o = np.array([-(v - u)[1], (v - u)[0]]) / L * (l[1] / 2 + 2)
                    for s in np.arange(0, L + 2, 4):
                        for e in (-1, 0, 1):
                            q = u + (v - u) * min(1, s / L) + o * e; i, j = int(q[0] // 20), int(q[1] // 20)
                            if 0 <= i < W and 0 <= j < H and K[j, i] == 9: K[j, i] = 1; n += 1
    b.tofile(f); return n
SRC = sys.argv[1]; keys = sys.argv[2:] or [q['key'] for q in json.load(open('public/data/goa/index.json', encoding='utf-8'))]
for k in keys:
    t = time.time(); out = f'public/data/ride/{k}'; env = dict(os.environ, AREA=k, PYTHONIOENCODING='utf-8'); log = open(f'{SRC}/{k}.log', 'w', encoding='utf-8'); bad = 0
    os.makedirs(out, exist_ok=True)
    for a in (['tools/taluka/bake.py', SRC, out, 'culverts'], ['tools/taluka/bake.py', SRC, out], ['tools/taluka/street.py']):
        bad = subprocess.run([sys.executable, *a], env=env, stdout=log, stderr=subprocess.STDOUT).returncode
        if bad: break
    if not bad: log.write(f'{dry_roads(out)} squares under roads made firm\n')
    n = sum(e.stat().st_size for e in os.scandir(out)); print(k, 'FAILED' if bad else 'ok', len(os.listdir(out)), 'files', round(n / 1e6, 1), 'MB', round(time.time() - t), 's', flush=True)
