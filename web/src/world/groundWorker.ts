// Fetches a piece of Goa, cuts out one block of it (world/crop.ts) and works out that block's ground (which tiles are
// water, the height at every tile corner), all off the main thread, so the game never stands still while the land
// round the child streams in (world/neighbours.ts).
import { Ground, bareEarth, type PanjimData } from './data';
import { crop, owned } from './crop';

interface Job { id: number; url: string; x0: number; y0: number; x1: number; y1: number; whole?: boolean }
const cache = new Map<string, Promise<PanjimData>>();   // the last few pieces, parsed (a piece has many blocks)

self.onmessage = async (e: MessageEvent<Job>) => {
  const { id, url, x0, y0, x1, y1, whole } = e.data;
  try {
    let got = cache.get(url);
    if (!got) { got = fetch(url).then(r => r.json()); cache.set(url, got); if (cache.size > 3) cache.delete(cache.keys().next().value!); }
    const full = await got; bareEarth(full);   // (once a piece: the cached piece is marked)
    if (whole) {   // the whole piece, for its townspeople and traffic (main.ts: the next piece of Goa comes alive)
      const g = new Ground(full);
      (self as unknown as Worker).postMessage({ id, d: full, wet: g.wet, corner: g.corner }, [g.wet.buffer, g.corner.buffer]); return;
    }
    const d = crop(full, x0, y0, Math.min(x1, full.W), Math.min(y1, full.H)), g = new Ground(d);
    (self as unknown as Worker).postMessage({ id, d: owned(d, d.W, d.H), wet: g.wet, corner: g.corner }, [g.wet.buffer, g.corner.buffer]);
  } catch (err) { (self as unknown as Worker).postMessage({ id, error: String(err) }); }
};
