// The admin API: add, edit, hide and bring back the public data (places, events, stories, public contacts, themes),
// for the admin page (/admin) and for agents (a GitHub Action, Claude) holding an Access service token. Behind
// Cloudflare Access, and every request's Access signature is checked again here (functions/_lib/auth.js).
// Every write is logged in `changes` (who, what, when, before and after), deletes are soft, and any change can be undone.
//
//   GET    /api/admin/me                          -> { who, tables }
//   GET    /api/admin/<table>[?q=&deleted=1]      -> rows (the JSON columns as JSON); deleted=1 includes hidden ones
//   GET    /api/admin/<table>/<id>                -> one row, with its history
//   PUT    /api/admin/<table>/<id>   {fields}     -> create, or change only the fields given
//   DELETE /api/admin/<table>/<id>                -> hide it (soft delete)
//   POST   /api/admin/<table>/<id>/restore        -> bring it back
//   GET    /api/admin/changes[?tbl=&rid=&limit=]  -> the change log, newest first
//   POST   /api/admin/changes/<n>/undo            -> put that record back as it was before change n
//   GET    /api/admin/talukas                     -> Goa's 12 talukas
//   GET    /api/admin/export                      -> { files: the static files as they should be now, changed: n }
//   POST   /api/admin/baked                       -> the static files are baked and deployed: clear the places' marks
//   GET    /api/admin/reports[?status=open|fixed|dismissed]  -> players' accuracy reports, grouped by place or spot (the Fix list)
//   PUT    /api/admin/reports/<group>  {status}   -> fixing | fixed | dismissed | new (reopen), for the group's 👎 reports
//   GET    /api/admin/taps[?days=7]               -> how often each place was opened and tapped (db/taps.sql): { days: [[day, opens]], rows }
// Changes need the header `x-admin: 1` (and PUT a JSON body, `content-type: application/json`) (a browser page elsewhere cannot send them).
// Tables: themes, places, events, stories, contacts. Public data only.
import { whoIs } from '../../_lib/auth.js';
import { SPEC, checkRow, goaToday, rowOut, reads } from '../../_lib/records.js';
import { cacheKey } from '../_public.js';

const out = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

/** Goa's talukas from the game's own boundaries (public/data/talukas.json), to fill a place's taluka from its point. */
let talukas = null;
async function talukaList(env, url) {
  if (!talukas) {
    const r = await env.ASSETS.fetch(new URL('/data/talukas.json', url));
    talukas = (await r.json()).map(t => ({ name: t.taluka, rings: t.rings.map(r => { const a = []; for (let i = 0; i < r.length; i += 2) a.push([r[i], r[i + 1]]); return a; }) }));
  }
  return talukas;
}
function talukaAt(list, lat, lon) {
  const inside = (ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a1, o1] = ring[i], [a2, o2] = ring[j]; if ((o1 > lon) !== (o2 > lon) && lat < a1 + (a2 - a1) * (lon - o1) / (o2 - o1)) c = !c; } return c; };
  for (const t of list) if (t.rings.filter(inside).length % 2) return t.name;
  let best = null, bd = Infinity;
  for (const t of list) for (const r of t.rings) for (const [a, o] of r) { const d = (a - lat) ** 2 + (o - lon) ** 2; if (d < bd) { bd = d; best = t.name; } }
  return best ?? '';
}

async function log(db, who, action, tbl, rid, before, after, note = '') {
  await db.prepare('INSERT INTO changes (who, action, tbl, rid, before, after, note) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(who, action, tbl, rid, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null, note).run();
}

/** Write `row` (already checked) as the whole record `id` of `table`. */
async function save(db, table, row, deleted) {
  const cols = Object.keys(row), key = SPEC[table].key;
  const sql = `INSERT INTO ${table} (${cols.join(', ')}, updated_at, deleted_at) VALUES (${cols.map(() => '?').join(', ')}, ?, ?)
    ON CONFLICT(${key}) DO UPDATE SET ${cols.filter(c => c !== key).map(c => `${c} = excluded.${c}`).join(', ')}, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`;
  await db.prepare(sql).bind(...cols.map(c => row[c]), now(), deleted).run();
  await changed(db, table, row[key]);
  return db.prepare(`SELECT * FROM ${table} WHERE ${key} = ?`).bind(row[key]).first();
}

/** A place edited here is marked, so the game gets it from the API until the static files are baked again. */
async function changed(db, table, id) { if (table === 'places') await db.prepare('UPDATE places SET changed = 1 WHERE id = ?').bind(id).run(); }

/** The game's cached answers at this edge location, dropped so a change shows here at once (elsewhere within 5 minutes). */
async function freshen(url) {
  const c = caches.default;
  await Promise.all(['/api/bundle', '/api/events', '/api/stories', '/api/businesses', '/api/contacts', '/api/places'].map(p => c.delete(cacheKey(new URL(p, url)))));
}

// ---- players' accuracy reports (db/reports.sql, db/REPORTS.md) ----
const OPEN = ['new', 'fixing'];
const LIST = { open: OPEN, fixed: ['fixed'], dismissed: ['dismissed'] };

/** Places that at least 5 locals say look right and nobody has an open 👎 about: "Checked by locals" in the game. */
async function checkedPlaces(db) {
  try {
    const r = await db.prepare(`SELECT place_id FROM reports WHERE verdict = 'up' AND local = 1 AND place_id IS NOT NULL GROUP BY place_id HAVING COUNT(*) >= 5
      EXCEPT SELECT place_id FROM reports WHERE verdict = 'down' AND status IN ('new', 'fixing') AND place_id IS NOT NULL`).all();
    return new Set(r.results.map(x => x.place_id));
  } catch { return new Set(); }   // no reports table yet
}
function markChecked(files, ids) {
  for (const [name, body] of Object.entries(files)) if (name.startsWith('themes/') && body && Array.isArray(body.places))
    for (const p of body.places) { delete p.checked; if (ids.has(p.id)) p.checked = true; }
  return files;
}

async function reportsApi(db, who, m, grp, url, request) {
  if (m === 'GET' && !grp) {
    const which = LIST[url.searchParams.get('status') || 'open']; if (!which) return out({ error: 'status: open, fixed or dismissed' }, 400);
    const rows = (await db.prepare(`SELECT * FROM reports WHERE verdict = 'down' AND status IN (${which.map(() => '?').join(', ')}) ORDER BY id DESC LIMIT 3000`).bind(...which).all()).results;
    const ups = new Map((await db.prepare(`SELECT grp, COUNT(*) AS n, SUM(local) AS loc FROM reports WHERE verdict = 'up' GROUP BY grp`).all()).results.map(u => [u.grp, u]));
    const groups = new Map();
    for (const r of rows) {
      let g = groups.get(r.grp);
      if (!g) groups.set(r.grp, g = { grp: r.grp, label: r.label, place_id: r.place_id, piece: r.piece, x: r.x, z: r.z, lat: r.lat, lon: r.lon, down: 0, local: 0, reasons: {}, notes: [], status: r.status, first: r.at, last: r.at, up: ups.get(r.grp)?.n ?? 0, upLocal: ups.get(r.grp)?.loc ?? 0 });
      g.down++; g.local += r.local; g.first = r.at;
      for (const x of r.reasons.split(',').filter(Boolean)) g.reasons[x] = (g.reasons[x] || 0) + 1;
      if (r.note && g.notes.length < 12) g.notes.push({ at: r.at, text: r.note, local: !!r.local, look: r.look, view: r.view });
      if (r.status === 'new') g.status = 'new';
    }
    return out([...groups.values()].sort((p, q) => q.local - p.local || q.down - p.down || (q.last > p.last ? 1 : -1)));
  }
  if (m === 'PUT' && grp) {
    let body; try { body = JSON.parse(await request.text()); } catch { return out({ error: 'not JSON' }, 400); }
    const to = body && body.status, from = to === 'new' ? ['fixing', 'fixed', 'dismissed'] : ['fixing', 'fixed', 'dismissed'].includes(to) ? OPEN : null;
    if (!from) return out({ error: 'status: fixing, fixed, dismissed or new' }, 400);
    const r = await db.prepare(`UPDATE reports SET status = ? WHERE grp = ? AND verdict = 'down' AND status IN (${from.map(() => '?').join(', ')})`).bind(to, grp, ...from).run();
    if (!r.meta.changes) return out({ error: 'nothing to change in that group' }, 404);
    await log(db, who, 'update', 'reports', grp, { status: from.join('|') }, { status: to }, `${r.meta.changes} reports marked ${to}`);
    return out({ changed: r.meta.changes, status: to });
  }
  return out({ error: 'not found' }, 404);
}

// ---- which places are opened (db/taps.sql, functions/api/tap.js): totals only, there is nothing else to show ----
async function tapsApi(db, url) {
  const n = Math.min(366, Math.max(1, Number(url.searchParams.get('days')) || 7)), since = new Date(Date.parse(goaToday()) - (n - 1) * 864e5).toISOString().slice(0, 10);
  try {
    const [rows, days] = await db.batch([
      db.prepare(`SELECT t.place, COALESCE(p.name, e.title, s.title) AS name, t.action, SUM(t.n) AS n FROM taps t LEFT JOIN places p ON p.id = t.place LEFT JOIN events e ON e.id = t.place LEFT JOIN stories s ON s.id = t.place
        WHERE t.day >= ? AND t.place <> '*' GROUP BY t.place, t.action`).bind(since),
      db.prepare(`SELECT day, SUM(n) AS n FROM taps WHERE day >= ? AND action = 'open' GROUP BY day ORDER BY day DESC`).bind(since),
    ]);
    const by = new Map();
    for (const r of rows.results) { let g = by.get(r.place); if (!g) by.set(r.place, g = { place: r.place, name: r.name }); g[r.action] = r.n; }
    return out({ since, days: days.results.map(d => [d.day, d.n]), rows: [...by.values()].sort((a, b) => (b.open || 0) - (a.open || 0) || (b.info || 0) - (a.info || 0)) });
  } catch { return out({ error: 'no counts yet: the taps table is not there (db/taps.sql)' }, 503); }
}

export async function onRequest(context) {
  const { request, env } = context, url = new URL(request.url), db = env.DB;
  const who = await whoIs(request, env);
  if (!who) return out({ error: 'not allowed: sign in through Cloudflare Access as the owner, or send an allowed service token' }, 403);
  if (!db) return out({ error: 'no database bound' }, 503);
  const parts = (context.params.path || []).map(decodeURIComponent), m = request.method;
  if (m !== 'GET') {
    if (m === 'PUT' && !(request.headers.get('content-type') || '').includes('application/json')) return out({ error: 'send JSON (content-type: application/json)' }, 415);
    if (request.headers.get('x-admin') !== '1') return out({ error: 'the x-admin: 1 header is needed for changes' }, 400);
  }
  try {
    const [a, b, c] = parts;
    if (a === 'me' && m === 'GET') return out({ who, tables: Object.keys(SPEC) });
    if (a === 'talukas' && m === 'GET') return out((await talukaList(env, url)).map(t => t.name).sort());
    // baking: the static files as they should be now, then (once they are written and deployed) clear the marks
    if (a === 'export' && m === 'GET') return out({ files: markChecked(await reads.files(db), await checkedPlaces(db)), changed: (await db.prepare('SELECT COUNT(*) AS n FROM places WHERE changed = 1').first()).n });
    if (a === 'taps' && m === 'GET') return tapsApi(db, url);
    if (a === 'reports') return reportsApi(db, who, m, b, url, request);
    if (a === 'baked' && m === 'POST') { const r = await db.prepare('UPDATE places SET changed = 0 WHERE changed = 1').run(); await log(db, who, 'bake', 'places', '*', null, null, `${r.meta.changes} places now in the static files`); await freshen(url); return out({ cleared: r.meta.changes }); }

    if (a === 'changes') {
      if (m === 'GET' && !b) {
        const lim = Math.min(500, Number(url.searchParams.get('limit')) || 100), tbl = url.searchParams.get('tbl'), rid = url.searchParams.get('rid');
        const q = tbl && rid ? db.prepare('SELECT * FROM changes WHERE tbl = ? AND rid = ? ORDER BY id DESC LIMIT ?').bind(tbl, rid, lim)
          : tbl ? db.prepare('SELECT * FROM changes WHERE tbl = ? ORDER BY id DESC LIMIT ?').bind(tbl, lim) : db.prepare('SELECT * FROM changes ORDER BY id DESC LIMIT ?').bind(lim);
        return out((await q.all()).results.map(r => ({ ...r, before: r.before && JSON.parse(r.before), after: r.after && JSON.parse(r.after) })));
      }
      if (m === 'POST' && b && c === 'undo') {
        const ch = await db.prepare('SELECT * FROM changes WHERE id = ?').bind(Number(b)).first(); if (!ch) return out({ error: 'no such change' }, 404);
        if (!SPEC[ch.tbl]) return out({ error: 'a Fix list change: set the group back to the status it had instead' }, 400);
        const key = SPEC[ch.tbl].key, cur = await db.prepare(`SELECT * FROM ${ch.tbl} WHERE ${key} = ?`).bind(ch.rid).first();
        let after;
        if (!ch.before) { await db.prepare(`UPDATE ${ch.tbl} SET deleted_at = ?, updated_at = ? WHERE ${key} = ?`).bind(now(), now(), ch.rid).run(); await changed(db, ch.tbl, ch.rid); after = await db.prepare(`SELECT * FROM ${ch.tbl} WHERE ${key} = ?`).bind(ch.rid).first(); }   // it was created: hide it
        else { const prev = JSON.parse(ch.before), row = {}; for (const col of Object.keys(SPEC[ch.tbl].cols)) row[col] = prev[col]; after = await save(db, ch.tbl, row, prev.deleted_at ?? null); }
        await log(db, who, 'undo', ch.tbl, ch.rid, cur, after, `undo of change ${ch.id}`); await freshen(url);
        return out(rowOut(after));
      }
      return out({ error: 'not found' }, 404);
    }

    const spec = SPEC[a]; if (!spec) return out({ error: `no table "${a}"; tables: ${Object.keys(SPEC).join(', ')}` }, 404);
    const key = spec.key;
    if (m === 'GET' && !b) {
      const q = url.searchParams.get('q'), del = url.searchParams.has('deleted'), where = [], args = [];
      if (!del) where.push('deleted_at IS NULL');
      if (q) { where.push(`(${key} LIKE ? OR ${a === 'themes' ? 'title' : a === 'places' ? 'name' : 'title'} LIKE ?)`); args.push(`%${q}%`, `%${q}%`); }
      const order = a === 'themes' ? 'sort' : a === 'places' ? 'theme, sort' : a === 'events' ? 'date_from DESC' : 'sort';
      return out((await db.prepare(`SELECT * FROM ${a} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order} LIMIT 2000`).bind(...args).all()).results.map(rowOut));
    }
    if (!b) return out({ error: 'which record?' }, 400);
    const cur = await db.prepare(`SELECT * FROM ${a} WHERE ${key} = ?`).bind(b).first();
    if (m === 'GET' && !c) {
      if (!cur) return out({ error: 'not found' }, 404);
      const hist = (await db.prepare('SELECT id, at, who, action, note FROM changes WHERE tbl = ? AND rid = ? ORDER BY id DESC LIMIT 50').bind(a, b).all()).results;
      return out({ ...rowOut(cur), history: hist });
    }
    if (m === 'PUT' && !c) {
      const text = await request.text(); if (text.length > 70000) return out({ error: 'too big' }, 413);
      let body; try { body = JSON.parse(text); } catch { return out({ error: 'not JSON' }, 400); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return out({ error: 'send an object of fields' }, 400);
      const merged = { ...(cur ? rowOut(cur) : {}), ...body, [key]: b };
      if (a === 'places' && (!merged.taluka || body.lat !== undefined || body.lon !== undefined) && !('taluka' in body)) merged.taluka = talukaAt(await talukaList(env, url), Number(merged.lat), Number(merged.lon));
      if (a === 'places' && !(await db.prepare('SELECT 1 FROM themes WHERE theme = ?').bind(merged.theme).first())) return out({ error: `theme "${merged.theme}" does not exist` }, 400);
      let row; try { row = checkRow(a, merged); } catch (e) { return out({ error: e.message }, 400); }
      const after = await save(db, a, row, cur ? cur.deleted_at : null);
      await log(db, who, cur ? 'update' : 'create', a, b, cur, after, typeof body._note === 'string' ? body._note.slice(0, 300) : ''); await freshen(url);
      return out(rowOut(after), cur ? 200 : 201);
    }
    if (!cur) return out({ error: 'not found' }, 404);
    if ((m === 'DELETE' && !c) || (m === 'POST' && c === 'restore')) {
      const gone = m === 'DELETE';
      await db.prepare(`UPDATE ${a} SET deleted_at = ?, updated_at = ? WHERE ${key} = ?`).bind(gone ? now() : null, now(), b).run(); await changed(db, a, b);
      const after = await db.prepare(`SELECT * FROM ${a} WHERE ${key} = ?`).bind(b).first();
      await log(db, who, gone ? 'delete' : 'restore', a, b, cur, after); await freshen(url);
      return out(rowOut(after));
    }
    return out({ error: 'not found' }, 404);
  } catch (e) {
    return out({ error: 'failed: ' + (e && e.message ? e.message : 'unknown') }, 500);
  }
}
