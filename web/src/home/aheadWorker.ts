// Fetches what ahead.ts asks for into the browser's cache, one file at a time, off the page's own thread.
/** `first`: the picked place's files, now, before all else; `then`: the rest in order, after `wait` ms. */
export interface AheadAsk { first: string[]; then: string[]; wait: number }

const done = new Set<string>(), tries = new Map<string, number>(), nap = (ms: number) => new Promise(r => setTimeout(r, ms));
let first: string[] = [], then: string[] = [], from = 0, now: { url: string; stop: AbortController } | null = null, busy = false;
const next = () => first.find(u => !done.has(u)) ?? (performance.now() >= from ? then.find(u => !done.has(u)) : undefined);

async function run() {
  if (busy) return; busy = true;
  for (let u = next(); u; u = next()) {
    const stop = new AbortController(); now = { url: u, stop };
    try {
      const r = await fetch(u, { signal: stop.signal, priority: 'low' } as RequestInit), rd = r.body?.getReader();
      while (rd && !(await rd.read()).done);   // (read to the end, or the browser keeps only a part)
      done.add(u); postMessage(u);
    } catch { if (!stop.signal.aborted) { const n = (tries.get(u) ?? 0) + 1; tries.set(u, n); if (n > 1) done.add(u); else await nap(3000); } }   // (left for the game to ask for)
    now = null;
  }
  busy = false;
}
onmessage = (e: MessageEvent<AheadAsk>) => {
  first = e.data.first; then = e.data.then; if (e.data.wait) from = performance.now() + e.data.wait;
  if (now && !first.includes(now.url) && first.some(u => !done.has(u))) now.stop.abort();
  void run(); if (e.data.wait) setTimeout(() => void run(), e.data.wait + 20);
};
