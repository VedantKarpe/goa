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
    ['partner', 'Partner', 'check', 'The place has agreed: its own name and credit show'], ['partner_name', 'Its own name', 'text'], ['credit', 'Credit', 'text'], ['sort', 'Order', 'num'], ['extra', 'Other fields', 'json', 'JSON, e.g. {"where": "Panjim"}']],
  events: [['id', 'Id', 'id'], ['type', 'Type', 'select:event,ad'], ['title', 'Title', 'text'], ['date_from', 'From', 'date'], ['date_to', 'To', 'date', 'After this day it drops out of What\'s on'],
    ['lat', 'Latitude', 'num'], ['lon', 'Longitude', 'num'], ['sort', 'Order', 'num'], ['extra', 'Other fields', 'json', 'JSON: where, place, blurb, url, sample ...']],
  stories: [['id', 'Id', 'id'], ['title', 'Title', 'text'], ['place', 'Place', 'text'], ['lat', 'Latitude', 'num'], ['lon', 'Longitude', 'num'], ['sort', 'Order', 'num'], ['extra', 'Other fields', 'json', 'JSON: where, by, blurb, text ...']],
  contacts: [['id', 'Id', 'id'], ['kind', 'Kind', 'select:business,place'], ['place_id', 'Place id', 'text', 'For a place\'s official contact'], ['title', 'Title', 'text'],
    ['phone', 'Phone', 'text'], ['whatsapp', 'WhatsApp', 'text'], ['email', 'Email', 'text'], ['website', 'Website', 'text'], ['instagram', 'Instagram', 'text'], ['hours', 'Opening hours', 'text'],
    ['sort', 'Order', 'num'], ['extra', 'Other fields', 'json', 'Only what the business publishes itself. JSON: where, beach, blurb, speciality, pitch ...']],
  themes: [['theme', 'Id', 'id'], ['title', 'Title', 'text'], ['icon', 'Icon', 'text'], ['credit', 'Credit', 'text'], ['sort', 'Order', 'num']],
};
const KEY = { themes: 'theme' };
const TABS = [['places', 'Places'], ['events', 'Events'], ['stories', 'Stories'], ['contacts', 'Public contacts'], ['themes', 'Themes'], ['changes', 'Change log']];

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
  const log = t === 'changes';
  $('logPane').hidden = !log; $('listPane').hidden = log; $('editPane').hidden = log;
  if (log) return showLog();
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

function edit(r) {
  cur = r; isNew = !r; $('form').replaceChildren();
  for (const [col, lab, kind, hint] of FORMS[table]) field(col, lab, kind, hint, r ? r[col] : (col === 'sort' ? 0 : col === 'r' ? 40 : undefined));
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

async function start() {
  try {
    const me = await api('/me'); $('who').textContent = `Signed in: ${me.who}`;
    [themes, talukas] = await Promise.all([api('/themes'), api('/talukas')]);
  } catch (e) { status(e.message); return; }
  $('saveBtn').onclick = save; $('hideBtn').onclick = () => hide(false); $('restoreBtn').onclick = () => hide(true);
  $('newBtn').onclick = () => edit(null);
  let t; $('q').oninput = () => { clearTimeout(t); t = setTimeout(load, 250); }; $('showHidden').onchange = load;
  open('places');
}
start();
