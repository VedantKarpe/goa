// The public-data admin page: add and edit places, events, stories, public contacts and themes, hide and bring them
// back, and undo any change, through /api/admin (behind Cloudflare Access). Public data only.
'use strict';
const $ = (id) => document.getElementById(id);
const API = '/api/admin';

// what each table's form shows: [column, label, kind, hint]
const FORMS = {
  places: [['id', 'Id', 'id'], ['theme', 'Theme', 'theme'], ['name', 'Name', 'text', 'The name the game shows (for a museum: a plain "museum of ..." until it agrees)'], ['kind', 'Kind', 'text'],
    ['taluka', 'Taluka', 'taluka', 'Left on "from the map", it is worked out from the point'], ['map', 'Game piece', 'text', 'e.g. r-1c1; empty for the main piece'], ['lat', 'Latitude', 'num'], ['lon', 'Longitude', 'num'],
    ['r', 'Found within (m)', 'num'], ['line', 'Line', 'area', 'What the game says when you find it'], ['facts', 'Facts', 'lines', 'One fact per line'],
    ['partner', 'Partner', 'check', 'The place has agreed: its own name and credit show'], ['partner_name', 'Its own name', 'text'], ['credit', 'Credit', 'text'], ['sort', 'Order', 'num'], ['extra', 'Other fields', 'json', 'JSON, e.g. {"where": "Panjim"}'],
    ['visit', 'Visit info', 'visit', 'What "Visit info" shows on the map: official links and facts. Every one says where it is from and when it was checked. Leave it all empty for none.']],
  events: [['id', 'Id', 'id'], ['type', 'Type', 'select:event,ad'], ['title', 'Title', 'text'], ['date_from', 'From', 'date'], ['date_to', 'To', 'date', 'After this day it drops out of What\'s on'],
    ['lat', 'Latitude', 'num'], ['lon', 'Longitude', 'num'], ['sort', 'Order', 'num'], ['extra', 'Other fields', 'json', 'JSON: where, place, blurb, url, sample ...']],
  stories: [['id', 'Id', 'id'], ['title', 'Title', 'text'], ['place', 'Place', 'text'], ['lat', 'Latitude', 'num'], ['lon', 'Longitude', 'num'], ['sort', 'Order', 'num'], ['extra', 'Other fields', 'json', 'JSON: where, by, blurb, text ...']],
  contacts: [['id', 'Id', 'id'], ['kind', 'Kind', 'select:business,place'], ['place_id', 'Place id', 'text', 'For a place\'s official contact'], ['title', 'Title', 'text'],
    ['phone', 'Phone', 'text'], ['whatsapp', 'WhatsApp', 'text'], ['email', 'Email', 'text'], ['website', 'Website', 'text'], ['instagram', 'Instagram', 'text'], ['hours', 'Opening hours', 'text'],
    ['sort', 'Order', 'num'], ['extra', 'Other fields', 'json', 'Only what the business publishes itself. JSON: where, beach, blurb, speciality, pitch ...']],
  themes: [['theme', 'Id', 'id'], ['title', 'Title', 'text'], ['icon', 'Icon', 'text'], ['credit', 'Credit', 'text'], ['sort', 'Order', 'num']],
};
const KEY = { themes: 'theme' };
const TABS = [['places', 'Places'], ['events', 'Events'], ['stories', 'Stories'], ['contacts', 'Public contacts'], ['themes', 'Themes'], ['reports', 'Fix list'], ['taps', 'Counts'], ['changes', 'Change log']];
const REASON = { shape: 'shape', height: 'height', style: 'colour or style', name: 'name', place: 'not here', missing: 'something missing', details: 'visit details or a link', other: 'other' };

let table = 'places', rows = [], cur = null, isNew = false, themes = [], talukas = [], map = null, pin = null;

async function api(path, opts = {}) {
  const o = { ...opts, headers: { ...(opts.body ? { 'content-type': 'application/json' } : {}), ...(opts.method && opts.method !== 'GET' ? { 'x-admin': '1' } : {}) } };
  const r = await fetch(API + path, o);
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}
function status(msg, ok) { const s = $('status'); s.textContent = msg || ''; s.className = msg ? (ok ? 'ok' : 'err') : ''; }
const label = (r) => r.name || r.title || r[KEY[table] || 'id'];
const sub = (r) => table === 'places' ? `${r.theme} · ${r.taluka}${r.partner ? ' · partner' : ''}${r.changed ? ' · not yet baked' : ''}` : table === 'events' ? `${r.date_from} – ${r.date_to}` : table === 'contacts' ? r.kind : (r[KEY[table] || 'id']);

function tabs() {
  const n = $('tabs'); n.replaceChildren();
  for (const [t, l] of TABS) { const b = document.createElement('button'); b.textContent = l; b.className = t === table ? 'on' : ''; b.onclick = () => open(t); n.append(b); }
}

async function open(t) {
  table = t; tabs(); status('');
  const log = t === 'changes', fix = t === 'reports', tap = t === 'taps', other = log || fix || tap;
  $('logPane').hidden = !log; $('fixPane').hidden = !fix; $('tapPane').hidden = !tap; $('listPane').hidden = other; $('editPane').hidden = other;
  if (log) return showLog();
  if (fix) return showFix();
  if (tap) return showTaps();
  await load(); edit(null);
}

async function load() {
  const q = $('q').value.trim();
  rows = await api(`/${table}?${new URLSearchParams({ ...(q ? { q } : {}), ...($('showHidden').checked ? { deleted: '1' } : {}) })}`);
  const ul = $('list'); ul.replaceChildren();
  for (const r of rows) {
    const li = document.createElement('li'), id = r[KEY[table] || 'id'];
    li.append(label(r)); const s = document.createElement('small'); s.textContent = sub(r); li.append(s);
    if (r.deleted_at) li.classList.add('gone'); if (cur && cur[KEY[table] || 'id'] === id) li.classList.add('on');
    li.onclick = () => pick(id); ul.append(li);
  }
}

async function pick(id) {
  try { edit(await api(`/${table}/${encodeURIComponent(id)}`)); } catch (e) { status(e.message); }
}

function field(col, lab, kind, hint, v) {
  const l = document.createElement('label'); l.textContent = lab; l.htmlFor = 'f_' + col;
  if (kind === 'visit') { $('form').append(l, visitField(v)); const h = document.createElement('div'); h.className = 'hint'; h.textContent = hint; $('form').append(h); return; }
  let el;
  if (kind === 'area' || kind === 'lines' || kind === 'json') { el = document.createElement('textarea'); el.value = kind === 'lines' ? (v || []).join('\n') : kind === 'json' ? JSON.stringify(v || {}, null, 1) : (v ?? ''); if (kind === 'json') el.rows = 4; }
  else if (kind === 'check') { el = document.createElement('input'); el.type = 'checkbox'; el.checked = !!v; }
  else if (kind === 'theme' || kind === 'taluka' || kind.startsWith('select:')) {
    el = document.createElement('select');
    const opts = kind === 'theme' ? themes.map(t => [t.theme, t.title]) : kind === 'taluka' ? [['', 'from the map'], ...talukas.map(t => [t, t])] : kind.slice(7).split(',').map(x => [x, x]);
    for (const [val, txt] of opts) { const o = document.createElement('option'); o.value = val; o.textContent = txt; el.append(o); }
    el.value = v ?? opts[0][0];
  } else { el = document.createElement('input'); el.type = kind === 'date' ? 'date' : kind === 'num' ? 'number' : 'text'; if (kind === 'num') el.step = 'any'; el.value = v ?? ''; }
  el.id = 'f_' + col; el.dataset.col = col; el.dataset.kind = kind;
  if (kind === 'id' && !isNew) el.readOnly = true;
  const f = $('form'); f.append(l, el);
  if (hint) { const h = document.createElement('div'); h.className = 'hint'; h.textContent = hint; f.append(h); }
}

// a place's visit details (src/ui/visit.ts), kept in the place's `extra`: small rows for the links and the facts
const LINK = [['url', 'Web address', 'text'], ['owner', 'Whose page', 'text'], ['purpose', 'What it is for', 'text'], ['type', 'Type', ['Official', "Business's own page", 'Paid partner']], ['checked', 'Date checked', 'date']];
const FACT = [['title', 'Title', 'text'], ['text', 'Text (a new line for each point)', 'area'], ['note', 'What to do about it (optional)', 'text'], ['source', 'From (e.g. "a Goa Forest Department notice")', 'text'], ['date', 'Date, or in words (2015-16 season)', 'text'], ['confirmed', 'Confirmed', 'check']];
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
function part(cols, v) {
  const d = document.createElement('fieldset'); d.className = 'vrow';
  for (const [k, lab, kind] of cols) {
    const l = document.createElement('label'); let el;
    if (Array.isArray(kind)) { el = document.createElement('select'); for (const t of kind) { const o = document.createElement('option'); o.textContent = t; el.append(o); } el.value = v[k] ?? kind[0]; }
    else { el = document.createElement(kind === 'area' ? 'textarea' : 'input'); if (kind === 'check') { el.type = 'checkbox'; el.checked = !!v[k]; } else { if (kind === 'date') el.type = 'date'; el.value = v[k] ?? ''; } }
    el.dataset.k = k; l.append(lab, el); d.append(l);
  }
  return d;
}
function visitField(v) {
  const box = document.createElement('div'); box.className = 'visit'; box.id = 'f_visit';
  const top = part([['checked', 'Links last checked', 'date'], ['number', 'Phone to call (a / between two)', 'text'], ['name', 'Whose phone', 'text'], ['picture', 'Card picture (our own file)', 'text']], { checked: v?.checked, picture: v?.picture, ...(v?.phone ?? {}) }); top.dataset.part = 'top'; box.append(top);
  for (const [name, title, cols, list, fresh] of [['links', 'Links', LINK, v?.links ?? [], () => ({ checked: today() })], ['facts', 'Facts', FACT, v?.facts ?? [], () => ({ date: today() })]]) {
    const h = document.createElement('b'), rows = document.createElement('div'), more = document.createElement('button'); h.textContent = title; rows.dataset.part = name;
    const add = (r) => { const d = part(cols, r), x = document.createElement('button'), up = document.createElement('button'); x.type = up.type = 'button'; x.textContent = 'Remove'; up.textContent = 'Move up'; x.onclick = () => d.remove(); up.onclick = () => d.previousElementSibling?.before(d); const a = document.createElement('div'); a.append(up, x); d.append(a); rows.append(d); };
    list.forEach(add); more.type = 'button'; more.textContent = name === 'links' ? 'Add a link' : 'Add a fact'; more.onclick = () => add(fresh()); box.append(h, rows, more);
  }
  return box;
}
function readVisit() {
  const box = $('f_visit'); if (!box) return undefined;
  const read = (d) => Object.fromEntries([...d.querySelectorAll('[data-k]')].map(e => [e.dataset.k, e.type === 'checkbox' ? e.checked : e.value.trim()]).filter(([, x]) => x !== ''));
  const list = (n) => [...box.querySelectorAll(`[data-part="${n}"] > fieldset`)].map(read), t = read(box.querySelector('[data-part="top"]')), links = list('links'), facts = list('facts');
  for (const l of links) if (!/^https?:\/\/[^\s/]+/i.test(l.url ?? '')) throw new Error(`Visit info: "${l.url ?? ''}" is not a web address (https://...)`);
  if (!links.length && !facts.length && !Object.keys(t).length) return undefined;
  return { ...(t.checked ? { checked: t.checked } : {}), ...(t.picture ? { picture: t.picture } : {}), ...(t.number ? { phone: { number: t.number, name: t.name ?? '' } } : {}), facts, links };
}

function edit(r) {
  cur = r; isNew = !r; $('form').replaceChildren();
  const { visit, ...rest } = (r && r.extra) || {};   // (visit details have their own rows)
  for (const [col, lab, kind, hint] of FORMS[table]) field(col, lab, kind, hint, r ? (table !== 'places' ? r[col] : col === 'visit' ? visit : col === 'extra' ? rest : r[col]) : (col === 'sort' ? 0 : col === 'r' ? 40 : undefined));
  $('hideBtn').disabled = !r || !!r.deleted_at; $('restoreBtn').disabled = !r || !r.deleted_at;
  $('saveBtn').textContent = r ? 'Save' : 'Add';
  history(r);
  const geo = FORMS[table].some(([c]) => c === 'lat');
  $('map').style.display = geo ? 'block' : 'none';
  if (geo) {
    if (!map) {
      map = L.map('map').setView([15.45, 73.95], 9);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
      map.on('click', e => setPoint(e.latlng.lat, e.latlng.lng));
    }
    setTimeout(() => map.invalidateSize(), 0);
    const lat = r && r.lat, lon = r && r.lon;
    if (pin) { pin.remove(); pin = null; }
    if (lat && lon) { setPoint(lat, lon, true); map.setView([lat, lon], 15); }
  }
  for (const li of $('list').children) li.classList.remove('on');
  if (r) { const i = rows.findIndex(x => x[KEY[table] || 'id'] === r[KEY[table] || 'id']); if (i >= 0) $('list').children[i]?.classList.add('on'); }
}

function setPoint(lat, lon, quiet) {
  lat = +(+lat).toFixed(6); lon = +(+lon).toFixed(6);
  if (!pin) { pin = L.marker([lat, lon], { draggable: true }).addTo(map); pin.on('dragend', () => { const p = pin.getLatLng(); setPoint(p.lat, p.lng); }); }
  pin.setLatLng([lat, lon]);
  if (!quiet) { $('f_lat').value = lat; $('f_lon').value = lon; if ($('f_taluka')) $('f_taluka').value = ''; }
}

function history(r) {
  const ul = $('history'); ul.replaceChildren();
  for (const h of (r && r.history) || []) {
    const li = document.createElement('li'); const s = document.createElement('span'); s.textContent = `#${h.id} ${h.at} · ${h.who}`;
    li.append(s, ` ${h.action}${h.note ? ': ' + h.note : ''} `);
    const b = document.createElement('button'); b.textContent = 'Undo'; b.title = 'Put it back as it was before this change'; b.onclick = () => undo(h.id); li.append(b);
    ul.append(li);
  }
}

function collect() {
  const o = {};
  for (const el of $('form').querySelectorAll('[data-col]')) {
    const c = el.dataset.col, k = el.dataset.kind;
    if (k === 'check') o[c] = el.checked;
    else if (k === 'lines') o[c] = el.value.split('\n').map(x => x.trim()).filter(Boolean);
    else if (k === 'json') { try { o[c] = el.value.trim() ? JSON.parse(el.value) : {}; } catch { throw new Error(`${c}: not valid JSON`); } }
    else if (k === 'num') o[c] = el.value === '' ? null : Number(el.value);
    else if (k === 'taluka' && el.value === '') continue;   // worked out from the point
    else o[c] = el.value;
  }
  if (table === 'places') { const v = readVisit(); if (v) o.extra = { ...o.extra, visit: v }; }
  return o;
}

async function save() {
  try {
    const o = collect(), id = o[KEY[table] || 'id'];
    if (!id) throw new Error('give it an id (letters, digits and - only)');
    if (isNew && rows.some(r => r[KEY[table] || 'id'] === id)) throw new Error(`"${id}" is taken`);
    const r = await api(`/${table}/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(o) });
    status(isNew ? 'Added. The game shows it within 5 minutes.' : 'Saved. The game shows it within 5 minutes.', true);
    await load(); await pick(r[KEY[table] || 'id']);
  } catch (e) { status(e.message); }
}

async function hide(back) {
  if (!cur) return; const id = cur[KEY[table] || 'id'];
  if (!back && !confirm(`Hide "${label(cur)}" from the game? It can be brought back.`)) return;
  try { await api(`/${table}/${encodeURIComponent(id)}${back ? '/restore' : ''}`, { method: back ? 'POST' : 'DELETE' }); status(back ? 'Brought back.' : 'Hidden. Undo or "Bring back" puts it back.', true); await load(); await pick(id); }
  catch (e) { status(e.message); }
}

async function undo(n) {
  if (!confirm(`Put the record back as it was before change #${n}?`)) return;
  try { await api(`/changes/${n}/undo`, { method: 'POST' }); status(`Change #${n} undone.`, true); if (table === 'changes') showLog(); else { await load(); if (cur) await pick(cur[KEY[table] || 'id']); } }
  catch (e) { status(e.message); }
}

async function showLog() {
  const ul = $('log'); ul.replaceChildren();
  try {
    for (const c of await api('/changes?limit=200')) {
      const li = document.createElement('li'); const s = document.createElement('span'); s.textContent = `#${c.id} ${c.at} · ${c.who}`;
      li.append(s, ` ${c.action} ${c.tbl}/${c.rid}${c.note ? ': ' + c.note : ''} `);
      if (c.action !== 'bake') { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => undo(c.id); li.append(b); }
      ul.append(li);
    }
  } catch (e) { const li = document.createElement('li'); li.textContent = e.message; ul.append(li); }
}

// The Fix list: players' "Does this look right?" 👎 reports (db/REPORTS.md), one row per place or ~25 m spot
function gameLink(g) {
  const u = new URL('/', location.origin), p = g.piece || '';
  if (/^r-?\d+c-?\d+$/.test(p)) u.searchParams.set('piece', p); else if (p) u.searchParams.set('map', p);
  if (g.x != null && g.z != null) u.searchParams.set('at', `${Math.round(g.x)},${Math.round(g.z)}`);
  return u.toString();
}
async function showFix() {
  const ul = $('fix'), which = $('fixWhich').value; ul.replaceChildren(); $('fixStatus').textContent = '';
  let groups; try { groups = await api(`/reports?status=${which}`); } catch (e) { $('fixStatus').textContent = e.message; return; }
  if (!groups.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = which === 'open' ? 'Nothing to check. Players haven\'t flagged anything.' : 'None.'; ul.append(li); return; }
  for (const g of groups) {
    const li = document.createElement('li'), top = document.createElement('div'); top.className = 'ft';
    const name = document.createElement('b'); name.textContent = g.label || g.grp;
    const n = document.createElement('span'); n.className = 'fn'; n.textContent = `👎 ${g.down}${g.local ? ` (${g.local} local${g.local > 1 ? 's' : ''})` : ''} · 👍 ${g.up}${g.upLocal ? ` (${g.upLocal} local)` : ''}`;
    top.append(name, n);
    const why = document.createElement('div'); why.className = 'fw';
    why.textContent = Object.entries(g.reasons).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${REASON[k] || k} ×${c}`).join(', ') + ` · ${g.last === g.first ? g.last.slice(0, 10) : `${g.first.slice(0, 10)} to ${g.last.slice(0, 10)}`}${g.status === 'fixing' ? ' · fixing' : ''}`;
    li.append(top, why);
    for (const nt of g.notes) { const q = document.createElement('q'); q.textContent = nt.text; q.title = `${nt.at}${nt.local ? ' · local' : ''} · ${nt.look} look, ${nt.view || '?'} view`; li.append(q); }
    const acts = document.createElement('div'); acts.className = 'fa';
    const link = (txt, href) => { const a = document.createElement('a'); a.textContent = txt; a.href = href; a.target = '_blank'; a.rel = 'noopener'; acts.append(a); };
    link('Fly there', gameLink(g)); link('Map', `https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lon}#map=19/${g.lat}/${g.lon}`); link('Fix on OSM', `https://www.openstreetmap.org/edit#map=19/${g.lat}/${g.lon}`);
    const set = (to, txt) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = async () => {
      try { const r = await api(`/reports/${encodeURIComponent(g.grp)}`, { method: 'PUT', body: JSON.stringify({ status: to }) }); $('fixStatus').textContent = `${r.changed} reports marked ${to === 'new' ? 'to check again' : to === 'dismissed' ? 'not a problem' : to}.`; showFix(); }
      catch (e) { $('fixStatus').textContent = e.message; } }; acts.append(b); };
    if (which === 'open') { if (g.status !== 'fixing') set('fixing', 'Fixing'); set('fixed', 'Fixed'); set('dismissed', 'Not a problem'); } else set('new', 'Check again');
    li.append(acts); ul.append(li);
  }
}

// Counts: how often each place was opened on the map and its buttons tapped (db/taps.sql): totals, nothing about who
const TAPS = [['open', 'Opened'], ['info', 'Details'], ['link', 'Links'], ['call', 'Calls'], ['walk', 'Walk in'], ['fly', 'Fly there'], ['share', 'Shared']];
let listed = null;
async function showTaps() {
  const tb = $('taps'); tb.replaceChildren(); $('tapStatus').textContent = '';
  let d; try { d = await api(`/taps?days=${$('tapDays').value}`); } catch (e) { $('tapStatus').textContent = e.message; return; }
  if (!listed) { try { listed = Object.fromEntries((await (await fetch('/data/listed.json')).json()).places.map(p => [p.id, p.name])); } catch { listed = {}; } }
  const total = d.days.reduce((a, [, n]) => a + n, 0);
  $('tapStatus').textContent = d.rows.length ? `${total} opened since ${d.since}${d.days.length > 1 ? ` · by day: ${d.days.slice(0, 7).map(([day, n]) => `${day.slice(5)}: ${n}`).join(', ')}` : ''}` : 'Nothing counted in these days yet.';
  if (!d.rows.length) return;
  const row = (tag, cells) => { const tr = document.createElement('tr'); for (const c of cells) { const el = document.createElement(tag); el.textContent = c; tr.append(el); } tb.append(tr); };
  row('th', ['Place', ...TAPS.map(t => t[1])]);
  for (const r of d.rows) row('td', [r.name || listed[r.place] || r.place.replace(/^example-/, 'Example pin: '), ...TAPS.map(([k]) => r[k] || '')]);
}

async function start() {
  try {
    const me = await api('/me'); $('who').textContent = `Signed in: ${me.who}`;
    [themes, talukas] = await Promise.all([api('/themes'), api('/talukas')]);
  } catch (e) { status(e.message); return; }
  $('saveBtn').onclick = save; $('hideBtn').onclick = () => hide(false); $('restoreBtn').onclick = () => hide(true);
  $('newBtn').onclick = () => edit(null); $('fixWhich').onchange = showFix; $('tapDays').onchange = showTaps;
  let t; $('q').oninput = () => { clearTimeout(t); t = setTimeout(load, 250); }; $('showHidden').onchange = load;
  open('places');
}
start();
