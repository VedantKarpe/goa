// Where a 3D model is fetched from. Cloudflare sends .glb files as they are, so the build puts a gzipped copy beside each
// (vite.config.ts: a quarter of the size, the very same model once unpacked), and the browser unpacks it here. The plain
// file is for browsers that cannot, and while developing. The game and the map's fetching ahead (home/ahead.ts) must both
// ask modelFile() for the address, or a model would be downloaded twice.
const PACKED = !import.meta.env.DEV && typeof DecompressionStream !== 'undefined';
export const modelFile = (name: string) => `models/${name}.${PACKED ? 'glbz' : 'glb'}`;

const starts = (b: ArrayBuffer, ...m: number[]) => { const a = new Uint8Array(b, 0, Math.min(4, b.byteLength)); return m.every((v, i) => a[i] === v); };
const get = async (url: string) => { let r = await fetch(url); if (/text\/html/.test(r.headers.get('content-type') ?? '')) r = await fetch(url, { cache: 'reload' }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer(); };
/** A model's bytes, unpacked. If the packed copy is missing or damaged (a missing file can come back as the start page), the plain one. */
export async function modelBytes(name: string): Promise<ArrayBuffer> {
  const base = import.meta.env.BASE_URL;
  if (PACKED) try {
    const b = await get(base + modelFile(name)), raw = starts(b, 0x1f, 0x8b) ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b;   // (a server may have unpacked it on the way)
    if (starts(raw, 0x67, 0x6c, 0x54, 0x46)) return raw;   // glTF
  } catch { /* the plain file */ }
  return get(`${base}models/${name}.glb`);
}
