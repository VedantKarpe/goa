// The public-data API's shared part (db/schema.sql, functions/_lib/records.js): read-only, public data only, cached.
// Every answer has the same shape as the game's own file for it (public/data/...), so the game can fall back to the
// file whenever the API is missing, over its free limits or down. No player data is read or written, nothing is logged.
//
// Staying free: each answer is kept at Cloudflare's edge (and in the browser) for 5 minutes, so the database is read
// about once per answer per edge location per 5 minutes, however many people play. When anything fails (no database,
// the free daily limits reached) the answer is a 503 and the game uses its own files: nothing is ever paid for.
import { goaToday } from '../_lib/records.js';

export const MAX_AGE = 300;   // seconds: edits show within five minutes

export const json = (body, status = 200, age = MAX_AGE) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': status === 200 && age ? `public, max-age=${age}` : 'no-store', 'access-control-allow-origin': '*' },
});

/** The edge-cache key of a public answer (it changes each day in Goa, so events that are over drop out). */
export const cacheKey = (url) => new Request(`https://virtual-goa.cache${url.pathname}?${[...url.searchParams].sort().map(([k, v]) => `${k}=${v}`).join('&')}&d=${goaToday()}`);

/** A GET handler: answers from the edge cache, else from `make(db, url)` (null = 404); 503 when the database is not there. */
export function serve(make) {
  return async (context) => {
    const { request, env } = context;
    if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'read only' }, 405);
    if (!env.DB) return json({ error: 'no database bound' }, 503);
    const url = new URL(request.url), cache = caches.default, key = cacheKey(url);
    const hit = await cache.match(key); if (hit) return hit;
    let body;
    try { body = await make(env.DB, url); } catch { return json({ error: 'unavailable' }, 503); }
    if (body === null) return json({ error: 'not found' }, 404);
    const res = json(body);
    context.waitUntil(cache.put(key, res.clone()));
    return res;
  };
}
