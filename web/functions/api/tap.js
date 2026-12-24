// POST /api/tap — which places are opened on the map, as daily totals (db/taps.sql). Nothing about the sender is read,
// kept or logged: no IP, no cookie, no visitor or device id, no time of day.
//
//   [["dudhsagar", "open"], ["dudhsagar", "link"], ...]   -> 204 (each adds one to today's total for that place)
//
// Anyone can post here, so the totals are a rough guide, not a record. What holds it in: only our own page's origin,
// known places and the actions below, 20 a time, a limit on each server and a limit on the day's rows for everyone
// together, well under the free 100,000 (past which the whole database would stop until midnight). Over a limit, with
// no table or with no database the answer is an error, and the page stops sending (src/systems/taps.ts).
import { goaToday } from '../_lib/records.js';

export const ACTIONS = ['open', 'info', 'walk', 'fly', 'share', 'link', 'call'];
const MOST = 20, BYTES = 2048;
export const DAY_ROWS = 20000;      // rows written a day, for everybody together
const MINUTE = 120;                 // batches a minute on one server; no one is told apart, so no address is needed
const PARTNERS = ['hotel', 'party', 'builder', 'story', 'ad', 'shack', 'wedding', 'homestay', 'tour'].map(p => `example-${p}`);   // (src/home/partners.ts)

const out = (status, error) => new Response(error ? JSON.stringify({ error }) : null, { status, headers: { 'cache-control': 'no-store', ...(error ? { 'content-type': 'application/json; charset=utf-8' } : {}) } });

let ids = null, idsAt = 0, from = 0, batches = 0;
/** Every id that can be on the map: the database's places, events and stories, the grey pins' file, the example pins. */
async function known(env, url) {
  if (ids && Date.now() - idsAt < 600e3) return ids;
  const db = await env.DB.prepare('SELECT id FROM places UNION SELECT id FROM events UNION SELECT id FROM stories').all();
  const s = new Set([...db.results.map(r => r.id), ...PARTNERS]);
  try { for (const p of (await (await env.ASSETS.fetch(new URL('/data/listed.json', url))).json()).places) s.add(p.id); } catch { /* the grey pins go uncounted */ }
  ids = s; idsAt = Date.now(); return s;
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return out(405, 'send taps with POST');
  const url = new URL(request.url);
  if (request.headers.get('origin') !== url.origin) return out(403, 'only from the map itself');
  if (Number(request.headers.get('content-length')) > BYTES) return out(413, 'too long');
  const now = Date.now(); if (now - from > 60e3) { from = now; batches = 0; }
  if (++batches > MINUTE) return out(429, 'too many just now');
  if (!env.DB) return out(503, 'not counting right now');

  const text = await request.text(); if (text.length > BYTES) return out(413, 'too long');
  let list; try { list = JSON.parse(text); } catch { return out(400, 'not JSON'); }
  if (!Array.isArray(list) || !list.length) return out(400, 'send a list of [place, action]');
  if (list.length > MOST) return out(413, `at most ${MOST} at a time`);

  try {
    const ok = await known(env, url), rows = new Map();   // (the same tap twice in a batch counts once)
    for (const t of list) if (Array.isArray(t) && typeof t[0] === 'string' && ok.has(t[0]) && ACTIONS.includes(t[1])) rows.set(t[0] + ' ' + t[1], [t[0], t[1]]);
    if (!rows.size) return out(400, 'nothing known in that');
    const day = goaToday(), used = await env.DB.prepare("SELECT n FROM taps WHERE day = ? AND place = '*' AND action = 'rows'").bind(day).first('n');
    if ((used ?? 0) + rows.size + 1 > DAY_ROWS) return out(429, "that's all for today");
    const add = [...rows.values()];
    await env.DB.prepare(`INSERT INTO taps (day, place, action, n) VALUES (?1, '*', 'rows', ?2)${add.map((_, i) => `, (?1, ?${i * 2 + 3}, ?${i * 2 + 4}, 1)`).join('')}
      ON CONFLICT (day, place, action) DO UPDATE SET n = n + excluded.n`).bind(day, add.length + 1, ...add.flat()).run();
    return out(204);
  } catch { return out(503, 'not counting right now'); }   // no table yet, or over the free daily limits
}
