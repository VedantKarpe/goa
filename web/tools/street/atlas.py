"""Step 1 of the street things: the pictures of ready-made models (Poly Haven, CC0) on one sheet, their soft shadows worked into the
colour.   python -I tools/street/atlas.py <folder of models> <out folder>     Then: node tools/street/pack.mjs <same two> <out .glb>"""
import json, os, site, sys
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image
R, O = sys.argv[1], sys.argv[2]; N = 2048; PAD = 6
# sheet squares of 512 (four to a side), some of them quartered
BIG = [('covered_car', 0), ('painted_wooden_bench', 0), ('metal_trash_can', 0), ('metal_trash_can', 1), ('utility_box_01', 0), ('outdoor_table_chair_set_01', 0), ('outdoor_table_chair_set_01', 1), ('wooden_crate_02', 0), ('concrete_road_barrier_02', 0), ('shrub_03', 0), ('weed_plant_02', 0), ('namaqualand_stones_01', 0), ('plastic_monobloc_chair_01', 0)]
SMALL = [('cardboard_box_01', 0), ('plastic_crate_02', 0), ('trashbag', 0), ('water_manhole_cover', 0), ('planter_pot_clay', 0), ('potted_plant_04', 0), ('shrub_sorrel_01', 0), ('fern_02', 0), ('calathea_orbifolia_01', 0)]
SAME = {'covered_car/1': 'covered_car/0', 'metal_trash_can/2': 'metal_trash_can/1'}
col, nor, where = Image.new('RGBA', (N, N)), Image.new('RGB', (N, N), (128, 128, 255)), {}
def tex(k, m, what):
    g = json.load(open(f'{R}/{k}/{k}.gltf')); q = g['materials'][m]; t = {'c': lambda: q['pbrMetallicRoughness']['baseColorTexture'], 'a': lambda: q['pbrMetallicRoughness']['metallicRoughnessTexture'], 'n': lambda: q['normalTexture']}[what]()
    return Image.open(f'{R}/{k}/' + g['images'][g['textures'][t['index']]['source']]['uri']).convert('RGB')
def put(k, m, x, y, s):
    n = s - 2 * PAD; c, a, b = (tex(k, m, w).resize((n, n), Image.LANCZOS) for w in 'can'); C = np.asarray(c, np.float32); ao = np.asarray(a, np.float32)[..., :1] / 255; al = np.full((n, n, 1), 255, np.float32)
    if k == 'weed_plant_02':   # its leaves lie on black: cut out, and their colour run on past the edge
        L = np.asarray(tex(k, m, 'c').convert('L').resize((n, n), Image.LANCZOS), np.float32); al = np.clip((L[..., None] - 9) * 22, 0, 255); D = C.copy(); M = (al[..., 0] > 200).astype(np.float32)[..., None]; P = D * M; W = M.copy()
        for _ in range(24):
            P2 = sum(np.roll(P, d, (0, 1)) for d in ((0, 1), (1, 0), (0, -1), (-1, 0))); W2 = sum(np.roll(W, d, (0, 1)) for d in ((0, 1), (1, 0), (0, -1), (-1, 0))); new = (W < 0.5) & (W2 > 0); P = np.where(new, P2 / np.maximum(W2, 1), P); W = np.where(new, 1, W)
        C = np.where(M > 0, D, P)
    C = np.concatenate([np.clip(C * (0.45 + 0.55 * ao), 0, 255), al], 2).astype(np.uint8); e = lambda A: np.pad(A, ((PAD, PAD), (PAD, PAD), (0, 0)), 'edge')
    col.paste(Image.fromarray(e(C), 'RGBA'), (x, y)); nor.paste(Image.fromarray(e(np.asarray(b))), (x, y)); where[f'{k}/{m}'] = [(x + PAD) / N, (y + PAD) / N, n / N]
for i, (k, m) in enumerate(BIG): put(k, m, i % 4 * 512, i // 4 * 512, 512)
for i, (k, m) in enumerate(SMALL): j = i // 4 + len(BIG); put(k, m, j % 4 * 512 + i % 2 * 256, j // 4 * 512 + i // 2 % 2 * 256, 256)
for a, b in SAME.items(): where[a] = where[b]
os.makedirs(O, exist_ok=True); col.save(f'{O}/col.webp', quality=82, method=6, exact=True); nor.resize((1024, 1024), Image.LANCZOS).save(f'{O}/nor.webp', quality=84, method=6); json.dump(where, open(f'{O}/where.json', 'w'))
print({f: os.path.getsize(f'{O}/{f}') // 1024 for f in ('col.webp', 'nor.webp')}, 'KB')
