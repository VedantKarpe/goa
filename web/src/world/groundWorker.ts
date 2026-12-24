// Fetches a piece of Goa, cuts out one block of it (world/crop.ts) and works out that block's ground (which tiles are
// water, the height at every tile corner), all off the main thread, so the game never stands still while the land
// round the child streams in (world/neighbours.ts).
import { Ground, bareEarth, type PanjimData } from './data';
import { crop, owned } from './crop';

interface Job { id: number; url: string; x0: number; y0: number; x1: number; y1: number; whole?: boolean }
const cache = new Map<string, Promise<PanjimData>>();   // the last few pieces, parsed (a piece has many blocks)

/** The answer in parts, the long lists a stretch at a time: a whole piece in one message took the game 57 ms just to read. */
function send(id: number, d: PanjimData, g: Ground) {
  const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t), rest = { ...d } as Record<string, unknown>;
  for (const [k, v] of Object.entries(d)) if (Array.isArray(v) && v.length > 1200) { rest[k] = []; for (let i = 0; i < v.length; i += 1200) post({ id, k, part: v.slice(i, i + 1200) }); }
  post({ id, d: rest, wet: g.wet, corner: g.corner }, [g.wet.buffer as ArrayBuffer, g.corner.buffer as ArrayBuffer]);
}

self.onmessage = async (e: MessageEvent<Job>) => {
  const { id, url, x0, y0, x1, y1, whole } = e.data;
  try {
    let got = cache.get(url);
    if (!got) { got = fetch(url).then(r => r.json()); cache.set(url, got); if (cache.size > 3) cache.delete(cache.keys().next().value!); }
    const full = await got; bareEarth(full);   // (once a piece: the cached piece is marked)
    if (whole) {   // the whole piece, for its townspeople and traffic (main.ts: the next piece of Goa comes alive)
      const g = new Ground(full);
      send(id, full, g); return;
    }
    const d = crop(full, x0, y0, Math.min(x1, full.W), Math.min(y1, full.H)), g = new Ground(d);
    send(id, owned(d, d.W, d.H), g);
  } catch (err) { (self as unknown as Worker).postMessage({ id, error: String(err) }); }
};
