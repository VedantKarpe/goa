# Makes the people's files small to download: python pack.py <folder with s*.glb> <folder to write to>
# Same corners in the same order and pictures of the same size: WebP for the pictures (cut-out edges kept exactly), corners as whole
# numbers (places to a thirtieth of a millimetre), and the whole file gzipped (.glbz; src/world/modelFile.ts unpacks it).
import sys, json, struct, io, gzip, os, glob
import numpy as np
from PIL import Image

def pack(src, dst):
    b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
    A, V = j['accessors'], j['bufferViews']; out, views, seen, worst = bytearray(), [], {}, 0
    def view(data, target=None):
        while len(out) % 4: out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}; v.update({'target': target} if target else {}); out.extend(data); views.append(v); return len(views) - 1
    def read(i):
        a = A[i]; v = V[a['bufferView']]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; assert not v.get('byteStride') or v['byteStride'] == k * int(t[2])
        return np.frombuffer(B, t, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    acc = []
    for m in j['meshes']:
        for p in m['primitives']:
            at = p['attributes']; new = {}
            for k, i in at.items():
                if (k, i) in seen: new[k] = seen[k, i]; continue
                d = read(i).astype('f8')
                if k == 'NORMAL': q = np.round(d * 1023) * 32; q = np.clip(q, -32767, 32767).astype('<i2'); e = {'componentType': 5122, 'normalized': True}; pad = 1
                elif k == 'POSITION': lo, hi = d.min(0), d.max(0); q = None; e = {}; s = 3.4e-5; o = np.round((lo + hi) / 2 / s) ; q = np.round(d / s) ; assert np.abs(q - o).max() < 32767; q = (q - o).astype('<i2'); m['extras'] = {**m.get('extras', {}), 'at': [float(x) for x in o * s], 's': s}; e = {'componentType': 5122}; pad = 1; worst = max(worst, np.abs(q * s + o * s - d).max())
                else: assert k == 'TEXCOORD_0', k; q = np.round(d * 8192); assert np.abs(q).max() < 32767, np.abs(d).max(); q = q.astype('<i2'); m['extras'] = {**m.get('extras', {}), 'uv': 1 / 8192}; e = {'componentType': 5122}; pad = 0
                r = np.concatenate([q, np.zeros((len(q), pad), '<i2')], 1) if pad else q
                w = view(r.tobytes(), 34962); views[w]['byteStride'] = r.shape[1] * 2; a = {'bufferView': w, 'count': len(q), 'type': A[i]['type'], **e}
                if k == 'POSITION': a['min'], a['max'] = [int(x) for x in q.min(0)], [int(x) for x in q.max(0)]
                acc.append(a); new[k] = seen[k, i] = len(acc) - 1
            i = p['indices']; d = read(i); d = d.astype('<u2') if d.max() < 65535 else d; acc.append({'bufferView': view(d.tobytes(), 34963), 'componentType': 5123 if d.dtype.itemsize == 2 else 5125, 'count': d.size, 'type': 'SCALAR'}); p['attributes'] = new; p['indices'] = len(acc) - 1
    for im in j['images']:
        v = V[im['bufferView']]; o = v.get('byteOffset', 0); raw = B[o:o + v['byteLength']]; P = Image.open(io.BytesIO(raw)); P = P.convert('RGBA' if 'A' in P.getbands() or 'transparency' in P.info else 'RGB'); s = io.BytesIO(); P.save(s, 'WEBP', quality=90, method=6, alpha_quality=100, exact=True); d = s.getvalue()
        if len(d) < len(raw): im['mimeType'] = 'image/webp'
        else: d = raw
        im['bufferView'] = view(d)
    for t in j['textures']:
        if j['images'][t['source']]['mimeType'] == 'image/webp': t['extensions'] = {'EXT_texture_webp': {'source': t.pop('source')}}
    ex = ['EXT_texture_webp', 'KHR_mesh_quantization']; j['extensionsUsed'] = j['extensionsRequired'] = ex; j['accessors'], j['bufferViews'], j['buffers'] = acc, views, [{'byteLength': len(out)}]
    J = json.dumps(j, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4); out.extend(b'\0' * (-len(out) % 4)); g = struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(out)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out)
    z = gzip.compress(g, 9, mtime=0); open(dst, 'wb').write(z); return len(b), len(z), worst

if __name__ == '__main__':
    t = [0, 0]; os.makedirs(sys.argv[2], exist_ok=True)
    for f in sorted(glob.glob(os.path.join(sys.argv[1], 's*.glb'))):
        a, z, w = pack(f, os.path.join(sys.argv[2], os.path.basename(f) + 'z')); t[0] += a; t[1] += z; print(os.path.basename(f), a, '->', z, 'off by at most', round(w * 1000, 3), 'mm')
    print('all', t)
