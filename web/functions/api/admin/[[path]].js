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
// Changes need the header `x-admin: 1` (and PUT a JSON body, `content-type: application/json`) (a browser page elsewhere cannot send them).
// Tables: themes, places, events, stories, contacts. Public data only.
import { whoIs } from '../../_lib/auth.js';
import { SPEC, checkRow, rowOut, reads } from '../../_lib/records.js';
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
    if (a === 'export' && m === 'GET') return out({ files: await reads.files(db), changed: (await db.prepare('SELECT COUNT(*) AS n FROM places WHERE changed = 1').first()).n });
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
