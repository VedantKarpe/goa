// The aircraft over Goa right now, for the game's sky: a relay to adsb.lol's open live feed (ODbL;
// https://www.adsb.lol), cached at Cloudflare's edge for 15 seconds so every player shares one request.
const FEED = 'https://api.adsb.lol/v2/lat/15.45/lon/73.95/dist/160';

export async function onRequest(context) {
  const cache = caches.default, key = new Request('https://virtual-goa.cache/planes');
  let res = await cache.match(key);
  if (res) return res;
  let ac = [], now = Date.now();
  try {
    const r = await fetch(FEED, { headers: { 'user-agent': 'virtual-goa-sky/1' }, cf: { cacheTtl: 0 } });
    if (r.ok) {
      const j = await r.json(); now = j.now || now;
      ac = (j.ac || []).filter(a => typeof a.lat === 'number' && typeof a.lon === 'number').map(a => ({
        f: (a.flight || '').trim(), t: a.t || '', lat: a.lat, lon: a.lon,
        alt: a.alt_baro === 'ground' ? 0 : (typeof a.alt_baro === 'number' ? a.alt_baro : a.alt_geom || 0),   // feet
        gs: a.gs || 0, trk: a.track ?? a.true_heading ?? 0, vr: a.baro_rate || 0, seen: a.seen_pos ?? a.seen ?? 0,
      }));
    }
  } catch (e) { /* the feed is down: an empty sky */ }
  res = new Response(JSON.stringify({ now, ac, credit: 'adsb.lol (ODbL)' }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=15', 'access-control-allow-origin': '*' } });
  context.waitUntil(cache.put(key, res.clone()));
  return res;
}
