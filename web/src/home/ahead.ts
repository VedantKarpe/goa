// While you look at the map, the places of Goa are fetched quietly behind it, so that Walk in does not wait for a
// download. They only go into the browser's own cache (nothing is unpacked or kept in memory), one file at a time and
// at low priority. First the game itself, then the place you have picked, then Panjim (or where you left off), then the
// rest, those with the most pins first. All of it is about 35 MB: a phone fetches only the game and the place you pick,
// unless it says it is on wi-fi; with the browser's data saver on, or on a slow line, nothing is fetched.
import type { Grid } from './geo';
import type { Spot } from './spots';
import { base, PHONE } from './ui';

const MODELS = ['pilot.glb', 'bus.glb', 'child.glb', 'coconut_v0_l2.glb', 'coconut_v0_l1.glb', 'coconut_v0_l0.glb', 'coconut_fronds.webp',
  'casuarina_v0_l2.glb', 'casuarina_v0_l1.glb', 'casuarina_v0_l0.glb', 'casuarina_needles.webp'];

export function fetchAhead(o: { grid: Grid; spots: Spot[]; last: string | null; settled: Promise<unknown> }) {
  const line = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }).connection;
  const never = () => !!line?.saveData || /2g|3g/.test(line?.effectiveType ?? ''), all = () => !PHONE || line?.type === 'wifi';
  const done = new Set<string>(), tries = new Map<string, number>();
  const files = (key: string) => [`${base}data/${key === 'r0c0' ? 'panjim' : 'goa/' + key}.json`, `${base}data/sat/${key}.jpg`];
  const game = [...((window as unknown as { VG_CODE?: string[] }).VG_CODE ?? []).map(f => base + f), ...MODELS.map(f => `${base}models/${f}`), `${base}data/horizon.json`, `${base}data/crowd.json`, `${base}data/railways.json`];
  const pins = new Map<string, number>();
  for (const s of o.spots) { const k = o.grid.nearestPiece(s.lat, s.lon)?.p.key; if (k) pins.set(k, (pins.get(k) ?? 0) + 1); }
  const rest = [...new Set([...(o.last ? [o.last] : []), 'r0c0', ...o.grid.idx.map(p => p.key).sort((a, b) => (pins.get(b) ?? 0) - (pins.get(a) ?? 0))])];
  let picked: string | null = null, now: { url: string; stop: AbortController } | null = null, busy = false, open = false;

  const wanted = () => [...(picked ? files(picked) : []), ...(open ? game : []), ...(open && all() ? rest.flatMap(files) : [])].find(u => !done.has(u));
  const run = async () => {
    if (busy) return; busy = true;
    for (let u = wanted(); u && !never(); u = wanted()) {
      const stop = new AbortController(); now = { url: u, stop };
      try {
        const r = await fetch(u, { signal: stop.signal, priority: 'low' } as RequestInit), rd = r.body?.getReader();
        while (rd && !(await rd.read()).done);   // (read to the end, or the browser keeps only a part)
        done.add(u);
      } catch { if (!stop.signal.aborted) { const n = (tries.get(u) ?? 0) + 1; tries.set(u, n); if (n > 1) done.add(u); else await new Promise(r => setTimeout(r, 3000)); } }   // (left for the game to ask for)
      now = null;
    }
    busy = false;
  };
  void o.settled.then(() => { open = true; void run(); });
  return {
    /** A place's card is open: its files next, before everything else. */
    pick(s: Spot) {
      picked = o.grid.nearestPiece(s.lat, s.lon)?.p.key ?? null; if (!picked) return;
      const f = files(picked); if (now && !f.includes(now.url) && f.some(u => !done.has(u))) now.stop.abort();
      void run();
    },
    done,
  };
}
