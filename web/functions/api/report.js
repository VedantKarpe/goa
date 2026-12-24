// POST /api/report — a player says whether a place or a spot in the game looks right ("Does this look right?",
// db/REPORTS.md). The only public write. Nothing about the sender is kept: no IP, no account, no cookie, no device id.
//
//   { verdict: 'up'|'down', reasons: ['shape', ...], note, local, place_id, label, piece, x, z, lat, lon, look, view,
//     dev: <a random number the game keeps on the device>, token: <Cloudflare Turnstile token> }
//
// Spam: every report needs a Turnstile token (free), at most one report per place or spot per device per day, and at
// most 20 a day per device. "Device" is only sha256(dev + today's date): it changes every day and can't follow anyone.
// Settings: TURNSTILE_SECRET (a Cloudflare secret). Without it reports are closed, except on this machine
// (`wrangler pages dev` at 127.0.0.1 or localhost), which uses Turnstile's always-passing test secret.
import { goaToday } from '../_lib/records.js';

const REASONS = ['shape', 'height', 'style', 'name', 'place', 'missing', 'details', 'other'];
const PER_DAY = 20;
const TEST_SECRET = '1x0000000000000000000000000000000AA';

const out = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

/** The player's words without anything personal or spammy: emails, phone numbers and links are taken out. */
export function clean(s) {
  return String(s || '').replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[removed]')
    .replace(/(https?:\/\/|www\.)\S+/gi, '[removed]')
    .replace(/\+?\d[\d\s().-]{6,}\d/g, '[removed]')
    .replace(/\s+/g, ' ').trim().slice(0, 200);
}

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
}

async function human(secret, token) {
  const f = new FormData(); f.append('secret', secret); f.append('response', token);   // no IP sent
  try { const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: f }); return !!(await r.json()).success; }
  catch { return false; }
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return out({ error: 'send a report with POST' }, 405);
  const db = env.DB; if (!db) return out({ error: 'reports are closed right now' }, 503);
  const host = new URL(request.url).hostname;
  const secret = env.TURNSTILE_SECRET || (host === '127.0.0.1' || host === 'localhost' ? TEST_SECRET : '');
  if (!secret) return out({ error: 'reports are not open yet' }, 503);

  const text = await request.text(); if (text.length > 4096) return out({ error: 'too long' }, 413);
  let b; try { b = JSON.parse(text); } catch { return out({ error: 'not JSON' }, 400); }
  if (!b || typeof b !== 'object') return out({ error: 'not a report' }, 400);

  const verdict = b.verdict === 'up' || b.verdict === 'down' ? b.verdict : null;
  const reasons = Array.isArray(b.reasons) ? [...new Set(b.reasons.filter(r => REASONS.includes(r)))] : [];
  const lat = Number(b.lat), lon = Number(b.lon);
  const placeId = typeof b.place_id === 'string' && /^[\w:.-]{1,80}$/.test(b.place_id) ? b.place_id : null;
  const dev = typeof b.dev === 'string' && /^[\w-]{8,64}$/.test(b.dev) ? b.dev : null;
  if (!verdict) return out({ error: 'say 👍 or 👎' }, 400);
  if (verdict === 'down' && !reasons.length) return out({ error: 'pick what looks off' }, 400);
  if (!(lat > 14.7 && lat < 15.9 && lon > 73.5 && lon < 74.5)) return out({ error: 'that spot is not in Goa' }, 400);
  if (!dev || typeof b.token !== 'string' || !b.token) return out({ error: 'missing the spam check' }, 400);

  if (!(await human(secret, b.token))) return out({ error: "the spam check didn't pass; try again" }, 403);

  const day = await sha(dev + '|' + goaToday());
  const grp = placeId ? 'p:' + placeId : `s:${(Math.round(lat * 4000) / 4000).toFixed(4)}:${(Math.round(lon * 3800) / 3800).toFixed(4)}`;   // ~28 m x 28 m
  const seen = await db.prepare('SELECT COUNT(*) AS n, SUM(grp = ?) AS same FROM reports WHERE day_key = ?').bind(grp, day).first();
  if (seen && seen.same) return out({ ok: true, again: true });
  if (seen && seen.n >= PER_DAY) return out({ error: "That's plenty for today, patrao. Thank you! More tomorrow." }, 429);

  const str = (v, n) => typeof v === 'string' ? clean(v).slice(0, n) : '';
  const num = (v) => Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : null;
  await db.prepare(`INSERT INTO reports (grp, place_id, label, piece, x, z, lat, lon, verdict, reasons, note, local, look, view, status, day_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
    grp, placeId, str(b.label, 80), typeof b.piece === 'string' && /^[\w-]{0,24}$/.test(b.piece) ? b.piece : '', num(b.x), num(b.z),
    Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6, verdict, reasons.join(','), verdict === 'down' ? str(b.note, 200) : '',
    b.local ? 1 : 0, b.look === 'real' ? 'real' : 'paint', ['street', 'top', 'fly', 'map'].includes(b.view) ? b.view : '', verdict === 'up' ? 'ok' : 'new', day).run();
  return out({ ok: true }, 201);
}
