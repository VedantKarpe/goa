// While you look at the map, the places of Goa are fetched quietly behind it, so that Walk in does not wait for a
// download. They only go into the browser's own cache (nothing is unpacked or kept in memory), one file at a time and
// at low priority. First the game itself, then the place you have picked, then Panjim (or where you left off), then the
// rest, those with the most pins first. All of it is about 35 MB: a phone fetches only the game and the place you pick,
// unless it says it is on wi-fi; with the browser's data saver on, or on a slow line, nothing is fetched.
import type { Grid } from './geo';
import type { Spot } from './spots';
import { base, PHONE } from './ui';
import type { AheadAsk } from './aheadWorker';
import { modelFile } from '../world/modelFile';

const MODELS = [...['pilot', 'bus', 'coconut_v0_l2', 'coconut_v0_l1', 'coconut_v0_l0', 'casuarina_v0_l2', 'casuarina_v0_l1', 'casuarina_v0_l0'].map(modelFile),
  'models/coconut_fronds.webp', 'models/casuarina_needles.webp'];

export function fetchAhead(o: { grid: Grid; spots: Spot[]; last: string | null; settled: Promise<unknown> }) {
  const line = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }).connection;
  const never = () => !!line?.saveData || /2g|3g/.test(line?.effectiveType ?? ''), all = () => !PHONE || line?.type === 'wifi';
  const done = new Set<string>();
  const files = (key: string) => [`${base}data/${key === 'r0c0' ? 'panjim' : 'goa/' + key}.json`, `${base}data/sat/${key}.jpg`];
  const game = [...((window as unknown as { VG_CODE?: string[] }).VG_CODE ?? []).map(f => base + f), ...MODELS.map(f => base + f), `${base}data/horizon.json`, `${base}data/crowd.json`, `${base}data/railways.json`];
  const pins = new Map<string, number>();
  for (const s of o.spots) { const k = o.grid.nearestPiece(s.lat, s.lon)?.p.key; if (k) pins.set(k, (pins.get(k) ?? 0) + 1); }
  const rest = [...new Set([...(o.last ? [o.last] : []), 'r0c0', ...o.grid.idx.map(p => p.key).sort((a, b) => (pins.get(b) ?? 0) - (pins.get(a) ?? 0))])];
  let picked: string | null = null, open = false, worker: Worker | null = null;
  // (in a thread of its own: while the town behind the map is being built, the page can be too busy to fetch anything)
  const ask = (wait = 0) => {
    if (never()) return;
    if (!worker) { worker = new Worker(new URL('./aheadWorker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => done.add(e.data as string); }
    const full = (u: string) => new URL(u, location.href).href, first = picked ? files(picked) : [];
    worker.postMessage({ first: first.map(full), then: [...(open ? game : []), ...(open && all() ? rest.flatMap(files) : [])].map(full), wait } satisfies AheadAsk);
  };
  void o.settled.then(() => { open = true; ask(PHONE ? 0 : 6000); });   // (a computer: the town's own files first)
  return {
    /** A place's card is open: its files next, before everything else. */
    pick(s: Spot) { const k = o.grid.nearestPiece(s.lat, s.lon)?.p.key; if (k && k !== picked) { picked = k; ask(); } },
    done,
  };
}
