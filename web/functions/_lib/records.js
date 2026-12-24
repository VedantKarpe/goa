// The public-data tables (db/schema.sql): what each row may hold, how a row is checked before it is written, and how a
// row becomes the record the game reads (the same shape as the game's own files in public/data).
// Public data only: places, events, stories, public contacts. Nothing about players.

/** Field kinds: '!' = required. */
export const SPEC = {
  themes:   { key: 'theme', cols: { theme: 'id!', title: 'text!', icon: 'text', credit: 'text', sort: 'int' } },
  places:   { key: 'id', cols: { id: 'id!', theme: 'text!', name: 'text!', kind: 'text', taluka: 'text', map: 'textnull', lat: 'lat!', lon: 'lon!', r: 'num', line: 'text', facts: 'list',
                                 partner: 'bool', partner_name: 'text', credit: 'text', sort: 'int', extra: 'obj' } },
  events:   { key: 'id', cols: { id: 'id!', type: 'text', title: 'text!', date_from: 'date!', date_to: 'date!', lat: 'latnull', lon: 'lonnull', sort: 'int', extra: 'obj' } },
  stories:  { key: 'id', cols: { id: 'id!', title: 'text!', place: 'text', lat: 'latnull', lon: 'lonnull', sort: 'int', extra: 'obj' } },
  contacts: { key: 'id', cols: { id: 'id!', kind: 'kind!', place_id: 'textnull', title: 'text!', phone: 'textnull', whatsapp: 'textnull', email: 'textnull', website: 'textnull', instagram: 'textnull', hours: 'textnull', sort: 'int', extra: 'obj' } },
};
const DEFAULTS = { text: '', int: 0, num: 40, bool: 0, list: '[]', obj: '{}' };

/** What a place's visit details may hold (src/ui/visit.ts): every link and fact says whose it is and when it was looked at. */
export const LINK_TYPES = ['Official', "Business's own page", 'Paid partner'];
function checkVisit(v) {
  const bad = (why) => { throw new Error(`visit: ${why}`); }, words = (o, ks, what) => { for (const k of ks) if (typeof o?.[k] !== 'string' || !o[k].trim()) bad(`${what} needs ${k}`); };
  if (!v || typeof v !== 'object' || Array.isArray(v)) bad('an object');
  if (!Array.isArray(v.links) || !Array.isArray(v.facts)) bad('links and facts are lists');
  for (const l of v.links) { words(l, ['url', 'owner', 'purpose', 'type', 'checked'], 'a link'); if (!/^https?:\/\/[^\s/]+/i.test(l.url)) bad(`"${l.url}" is not a web address`); if (!LINK_TYPES.includes(l.type)) bad(`a link's type: ${LINK_TYPES.join(', ')}`); }
  for (const f of v.facts) { words(f, ['title', 'text', 'source', 'date'], 'a fact'); if (typeof f.confirmed !== 'boolean') bad('a fact is confirmed or not (true or false)'); }
  if (v.picture !== undefined && !/^data\/[\w./-]+\.(webp|jpg|png)$/.test(v.picture)) bad('picture: one of our own files, like data/places/name.webp');
}

/** A row ready to write, or throws an Error whose message says what is wrong (for a person or an agent to fix). */
export function checkRow(table, row) {
  const spec = SPEC[table]; if (!spec) throw new Error(`no table "${table}"`);
  const out = {};
  for (const [c, kind0] of Object.entries(spec.cols)) {
    const need = kind0.endsWith('!'), kind = kind0.replace('!', ''); let v = row[c];
    if (v === undefined || v === null || v === '') {
      if (need) throw new Error(`${c} is needed`);
      out[c] = kind.endsWith('null') ? null : (c === 'type' ? 'event' : DEFAULTS[kind] ?? null); continue;
    }
    const bad = (why) => { throw new Error(`${c}: ${why}`); };
    switch (kind) {
      case 'id': if (typeof v !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,79}$/i.test(v)) bad('letters, digits and . _ : - only, up to 80'); break;
      case 'text': case 'textnull': if (typeof v !== 'string') v = String(v); if (v.length > 4000) bad('too long (4000 at most)'); break;
      case 'int': v = Number(v); if (!Number.isInteger(v)) bad('a whole number'); break;
      case 'num': v = Number(v); if (!Number.isFinite(v) || v < 0 || v > 5000) bad('a number from 0 to 5000'); break;
      case 'bool': v = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0; break;
      case 'lat': case 'latnull': v = Number(v); if (!(v >= 14.5 && v <= 16.2)) bad('latitude in or near Goa (14.5 to 16.2)'); break;
      case 'lon': case 'lonnull': v = Number(v); if (!(v >= 73.3 && v <= 74.6)) bad('longitude in or near Goa (73.3 to 74.6)'); break;
      case 'date': if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) bad('a date, YYYY-MM-DD'); break;
      case 'kind': if (!['business', 'place'].includes(v)) bad('business or place'); break;
      case 'list': { const a = typeof v === 'string' ? JSON.parse(v) : v; if (!Array.isArray(a) || a.some(x => typeof x !== 'string')) bad('a list of texts'); v = JSON.stringify(a); break; }
      case 'obj': { const o = typeof v === 'string' ? JSON.parse(v) : v; if (!o || typeof o !== 'object' || Array.isArray(o)) bad('an object'); if (table === 'places' && o.visit !== undefined) checkVisit(o.visit); v = JSON.stringify(o); break; }
    }
    out[c] = v;
  }
  if (table === 'events' && out.date_to < out.date_from) throw new Error('date_to is before date_from');
  if (JSON.stringify(out).length > 64000) throw new Error('record too big');
  return out;
}

/** A row for an admin or an agent to read: the JSON columns as JSON. */
export function rowOut(r) {
  const o = { ...r };
  for (const c of ['facts', 'extra']) if (typeof o[c] === 'string') { try { o[c] = JSON.parse(o[c]); } catch { /* left as it is */ } }
  return o;
}

const extra = (row) => { try { return JSON.parse(row.extra || '{}'); } catch { return {}; } };
const drop = (o) => { for (const k of Object.keys(o)) if (o[k] === null || o[k] === undefined) delete o[k]; return o; };
const pick = (o, ks) => Object.fromEntries(ks.filter(k => k in o).map(k => [k, o[k]]));

/** A place as the theme files have it (its own `where` label is in extra); a partner shows its own name and credit. */
export function place(r) {
  const p = { id: r.id, name: r.partner && r.partner_name ? r.partner_name : r.name, kind: r.kind, map: r.map, at: [r.lat, r.lon], r: r.r, line: r.line, facts: JSON.parse(r.facts || '[]'), ...extra(r) };
  if (r.partner) { p.partner = true; if (r.credit) p.credit = r.credit; }
  return p;
}
export const event = (r) => drop({ id: r.id, type: r.type, title: r.title, ...pick(extra(r), ['where', 'place']), from: r.date_from, to: r.date_to, ...extra(r), lat: r.lat, lon: r.lon });
export const story = (r) => drop({ id: r.id, title: r.title, ...pick(extra(r), ['where']), place: r.place || undefined, ...extra(r), lat: r.lat, lon: r.lon });
export const contact = (r) => drop({ id: r.id, title: r.title, ...extra(r), phone: r.phone, whatsapp: r.whatsapp, email: r.email, website: r.website, instagram: r.instagram, hours: r.hours, place_id: r.place_id });

/** Today in Goa (IST), YYYY-MM-DD: an event is on "What's on" up to and including its last day. */
export const goaToday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

const LIVE = 'deleted_at IS NULL';
export const reads = {
  themes: async (db) => (await db.prepare(`SELECT t.theme, t.title, t.icon, t.credit, COUNT(p.id) AS count FROM themes t LEFT JOIN places p ON p.theme = t.theme AND p.${LIVE} WHERE t.${LIVE} GROUP BY t.theme ORDER BY t.sort`).all()).results,
  theme: async (db, theme, taluka) => {
    const t = await db.prepare(`SELECT theme, title, icon, credit FROM themes WHERE theme = ? AND ${LIVE}`).bind(theme).first(); if (!t) return null;
    const q = taluka ? db.prepare(`SELECT * FROM places WHERE theme = ? AND taluka = ? COLLATE NOCASE AND ${LIVE} ORDER BY sort`).bind(theme, taluka) : db.prepare(`SELECT * FROM places WHERE theme = ? AND ${LIVE} ORDER BY sort`).bind(theme);
    return { theme: t.theme, title: t.title, icon: t.icon, credit: t.credit, places: (await q.all()).results.map(place) };
  },
  places: async (db, taluka) => {
    const q = taluka ? db.prepare(`SELECT * FROM places WHERE taluka = ? COLLATE NOCASE AND ${LIVE} ORDER BY theme, sort`).bind(taluka) : db.prepare(`SELECT * FROM places WHERE ${LIVE} ORDER BY theme, sort`);
    return { places: (await q.all()).results.map(r => ({ ...place(r), theme: r.theme, taluka: r.taluka })) };
  },
  events: async (db, all) => (await (all ? db.prepare(`SELECT * FROM events WHERE ${LIVE} ORDER BY sort`) : db.prepare(`SELECT * FROM events WHERE date_to >= ? AND ${LIVE} ORDER BY sort`).bind(goaToday())).all()).results.map(event),
  stories: async (db) => (await db.prepare(`SELECT * FROM stories WHERE ${LIVE} ORDER BY sort`).all()).results.map(story),
  businesses: async (db) => (await db.prepare(`SELECT * FROM contacts WHERE kind = 'business' AND ${LIVE} ORDER BY sort`).all()).results.map(contact),
  contacts: async (db, placeId) => (await (placeId ? db.prepare(`SELECT * FROM contacts WHERE place_id = ? AND ${LIVE} ORDER BY sort`).bind(placeId) : db.prepare(`SELECT * FROM contacts WHERE ${LIVE} ORDER BY kind, sort`)).all()).results.map(contact),
  /** What the game takes from the API, in one small answer (the rest stays in its static files, free and unlimited):
   *  the small lists (events, stories, businesses) whole, the themes' headings, and only the places edited in the admin
   *  since the static files were last baked (tools/bake_public_data.py), each with `theme` and, if hidden, `hidden`. */
  bundle: async (db) => {
    const [events, stories, businesses, changed, ths] = await Promise.all([reads.events(db, false), reads.stories(db), reads.businesses(db),
      db.prepare('SELECT * FROM places WHERE changed = 1 ORDER BY theme, sort').all(), db.prepare(`SELECT theme, title, icon, credit FROM themes WHERE ${LIVE} ORDER BY sort`).all()]);
    const places = changed.results.map(r => ({ ...place(r), theme: r.theme, sort: r.sort, ...(r.deleted_at ? { hidden: true } : {}) }));
    return { v: 2, day: goaToday(), themes: ths.results, places, events, stories, businesses };
  },
  /** The static files as they should be now (for baking): { 'themes/<t>.json': ..., 'events.json': ..., ... }. */
  files: async (db) => {
    const [places, ths, events, stories, businesses] = await Promise.all([db.prepare(`SELECT * FROM places WHERE ${LIVE} ORDER BY sort`).all(),
      db.prepare(`SELECT theme, title, icon, credit FROM themes WHERE ${LIVE} ORDER BY sort`).all(), reads.events(db, true), reads.stories(db), reads.businesses(db)]);
    const out = {};
    for (const t of ths.results) out[`themes/${t.theme}.json`] = { theme: t.theme, title: t.title, icon: t.icon, credit: t.credit, places: [] };
    for (const r of places.results) out[`themes/${r.theme}.json`]?.places.push(place(r));
    return { ...out, 'events.json': events, 'stories.json': stories, 'businesses.json': businesses };
  },
};
