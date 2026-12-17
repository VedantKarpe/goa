// The public-data API's shared parts (db/schema.sql): read-only, public data only, cached at Cloudflare's edge.
// Every answer has the same shape as the game's own file for it (public/data/...), so the game can fall back to the
// file whenever the API is missing or down. No player data is read or written here, and nothing is logged.

const MAX_AGE = 300;   // seconds: edits show within five minutes

/** Today in Goa (IST), YYYY-MM-DD: an event is on "What's on" up to and including its last day. */
export const goaToday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

const json = (body, status = 200, age = MAX_AGE) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': status === 200 ? `public, max-age=${age}` : 'no-store', 'access-control-allow-origin': '*' },
});

/** A GET handler: answers from the edge cache, else from `make(db, url)`; 503 when the database is not there. */
export function serve(make) {
  return async (context) => {
    const { request, env } = context;
    if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'read only' }, 405);
    if (!env.DB) return json({ error: 'no database bound' }, 503);
    const url = new URL(request.url), cache = caches.default;
    const key = new Request(`https://virtual-goa.cache${url.pathname}?${[...url.searchParams].sort().map(([k, v]) => `${k}=${v}`).join('&')}&d=${goaToday()}`);
    const hit = await cache.match(key); if (hit) return hit;
    let res;
    try { res = json(await make(env.DB, url)); } catch (e) { return json({ error: 'unavailable' }, 503); }
    context.waitUntil(cache.put(key, res.clone()));
    return res;
  };
}

const extra = (row) => { try { return JSON.parse(row.extra || '{}'); } catch { return {}; } };
const drop = (o) => { for (const k of Object.keys(o)) if (o[k] === null || o[k] === undefined) delete o[k]; return o; };

/** A place as the theme files have it (its own `where` label is in extra); a partner shows its own name and credit. */
export function place(r) {
  const p = { id: r.id, name: r.partner && r.partner_name ? r.partner_name : r.name, kind: r.kind, map: r.map, at: [r.lat, r.lon], r: r.r, line: r.line, facts: JSON.parse(r.facts || '[]'), ...extra(r) };
  if (r.partner) { p.partner = true; if (r.credit) p.credit = r.credit; }
  return p;
}

export const event = (r) => drop({ id: r.id, type: r.type, title: r.title, ...pick(extra(r), ['where', 'place']), from: r.date_from, to: r.date_to, ...extra(r), lat: r.lat, lon: r.lon });
export const story = (r) => drop({ id: r.id, title: r.title, ...pick(extra(r), ['where']), place: r.place || undefined, ...extra(r), lat: r.lat, lon: r.lon });
export const contact = (r) => drop({ id: r.id, title: r.title, ...extra(r), phone: r.phone, whatsapp: r.whatsapp, email: r.email, website: r.website, instagram: r.instagram, hours: r.hours, place_id: r.place_id });
const pick = (o, ks) => Object.fromEntries(ks.filter(k => k in o).map(k => [k, o[k]]));
