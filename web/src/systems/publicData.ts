// Goa's public data (places, events, stories, business listings) from the site's read-only API (functions/api/*,
// a Cloudflare D1 database of public data only), falling back to the game's own copy of the same file when the API is
// missing, slow or down. The API never sees or stores anything about the player: these are plain GETs with no player
// data in them, and the player's progress stays saved in this browser only. ?api=off uses the files alone.

const API = typeof location === 'undefined' || !location.search.includes('api=off');
const WAIT = 4000;   // ms: past this the game's own file is used

/** The answer of `api` (e.g. '/api/events'), else the game's file `file` (e.g. 'data/events.json'), else null. */
export async function publicData<T>(api: string, file: string): Promise<T | null> {
  if (API) {
    try {
      const r = await fetch(api, { signal: AbortSignal.timeout(WAIT) });
      // (a dev server without the functions answers with the page itself: only JSON counts)
      if (r.ok && (r.headers.get('content-type') ?? '').includes('application/json')) return await r.json() as T;
    } catch { /* the API is down or slow: the game's own file */ }
  }
  try { const r = await fetch(`${import.meta.env.BASE_URL}${file}`, { cache: 'no-cache' }); if (r.ok) return await r.json() as T; } catch { /* none */ }
  return null;
}
