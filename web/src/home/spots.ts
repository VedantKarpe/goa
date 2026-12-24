// What the map home shows: every place of the Goa trail (the theme files), What's on (events.json, by date) and the
// shared stories, as one list with lat/lon. The same public data the game reads (systems/publicData.ts: the static files,
// with the admin's edits laid over them when the API answers). Nothing here loads the game.
import { publicData } from '../systems/publicData';
import type { Visit } from '../ui/visit';
import { PARTNERS, PARTNER_COL } from './partners';
import { GREY, type Listed } from './listed';

export interface Spot {
  id: string; layer: string; name: string; icon: string; colour: string;
  kind: string; where: string; line: string; facts: string[]; lat: number; lon: number;
  /** Events: dates, and on today (else coming up). */
  from?: string; to?: string; on?: boolean; url?: string;
  /** How much it stands out when the map is crowded (bigger first). */
  rank: number;
  /** An example of a partner's pin (partners.ts): its own picture, and what a real one would do. */
  pin?: string; gives?: string[];
  /** Official links and facts for a visit (ui/visit.ts). */
  visit?: Visit;
  /** Only listed so far: a grey pin (listed.ts). */
  listed?: Listed;
  /** The dev view: how far it is built (dev.ts). */
  status?: string[];
}

/** The filter chips, in order: id, label, icon, colour. */
export const LAYERS: [string, string, string, string][] = [
  ['now', "What's on", '🎉', '#ff5d8f'],
  ['partners', 'Your place here', '📌', PARTNER_COL],
  ['all', 'Everything', '🗺️', '#ece4cf'],
  ['beaches', 'Beaches', '🏖️', '#f2c230'],
  ['water', 'Waterfalls & lakes', '💧', '#4fc3f7'],
  ['temples', 'Temples', '🛕', '#ff9933'],
  ['faith', 'Churches', '⛪', '#fff0c8'],
  ['forts', 'Forts', '🏰', '#e0805a'],
  ['museums', 'Museums', '🏛️', '#c08cff'],
  ['markets', 'Markets', '🧺', '#ff8a3d'],
  ['stories', 'Stories', '📖', '#9fe8d6'],
  ['hotels', 'Hotels', '🏨', GREY],
  ['schools', 'Schools & colleges', '🎓', GREY],
  ['bus', 'Bus stands', '🚌', GREY],
  ['fire', 'Fire stations', '🚒', GREY],
];
const COL = Object.fromEntries(LAYERS.map(l => [l[0], l[3]]));
const KIND: Record<string, [string, string]> = { fall: ['Waterfall', '🌊'], spring: ['Spring', '⛲'], lake: ['Lake', '💧'], beaches: ['Beach', '🏖️'], forts: ['Fort', '🏰'], faith: ['Church or mosque', '⛪'], temples: ['Temple', '🛕'], markets: ['Market', '🧺'], museums: ['Museum', '🏛️'] };
const THEMES = ['water', 'beaches', 'forts', 'faith', 'temples', 'markets', 'museums'];
const DAY = 864e5, AHEAD = 35;

type ThemeFile = { theme: string; places: { id: string; name: string; kind: string; where: string; at: [number, number]; r: number; line: string; facts: string[]; visit?: Visit }[] };
type Ev = { id: string; type?: string; title: string; where: string; blurb: string; url?: string; place?: string; lat?: number; lon?: number; from: string; to: string };

export async function loadSpots(now = new Date()): Promise<Spot[]> {
  const base = import.meta.env.BASE_URL;
  const names = fetch(`${base}data/placenames.json`).then(r => r.json() as Promise<[string, number, number, number][]>).catch(() => []);
  const byName = async (n?: string) => { if (!n) return null; const l = n.toLowerCase(), p = (await names).find(q => q[0].toLowerCase() === l); return p ? [p[2], p[3]] as [number, number] : null; };
  const out: Spot[] = [];
  const themes = await Promise.all(THEMES.map(t => publicData<ThemeFile>(`theme:${t}`, `data/themes/${t}.json`).catch(() => null)));
  for (const th of themes) if (th) for (const p of th.places) {
    const k = KIND[p.kind] ?? [th.theme, '📍'];
    out.push({ id: p.id, layer: th.theme, name: p.name, icon: k[1], colour: COL[th.theme] ?? '#fff', kind: k[0], where: p.where, line: p.line, facts: p.facts ?? [], visit: p.visit, lat: p.at[0], lon: p.at[1], rank: Math.min(3, (p.r ?? 50) / 120) + (p.facts?.length > 1 ? 1 : 0) });
  }
  // What's on: today's, and what comes in the next few weeks (as the game's What's on does)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const evs = await publicData<Ev[]>('events', 'data/events.json') ?? [];
  for (const e of evs) {
    if (e.type === 'ad') continue;   // (adverts stay in the game's own What's on)
    const from = Date.parse(e.from + 'T00:00:00'), to = Date.parse(e.to + 'T00:00:00');
    if (!(to >= today && from <= today + AHEAD * DAY)) continue;
    const at = e.lat !== undefined && e.lon !== undefined ? [e.lat, e.lon] : await byName(e.place); if (!at) continue;
    out.push({ id: e.id, layer: 'now', name: e.title, icon: '🎉', colour: COL.now, kind: from <= today ? 'On today' : `From ${new Date(from).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`, where: e.where, line: e.blurb, facts: [], lat: at[0], lon: at[1], from: e.from, to: e.to, on: from <= today, url: e.url, rank: from <= today ? 10 : 5 });
  }
  // an event at a place with visit details shows those too
  for (const s of out) if (s.layer === 'now' && !s.visit) s.visit = out.find(p => p.visit && p !== s && Math.hypot(p.lat - s.lat, p.lon - s.lon) < 0.0015)?.visit;
  const sts = await publicData<Ev[]>('stories', 'data/stories.json') ?? [];
  for (const e of sts) {
    const at = e.lat !== undefined && e.lon !== undefined ? [e.lat, e.lon] : await byName(e.place); if (!at) continue;
    out.push({ id: e.id, layer: 'stories', name: e.title, icon: '📖', colour: COL.stories, kind: 'Story', where: e.where, line: e.blurb, facts: [], lat: at[0], lon: at[1], rank: 4 });
  }
  return [...out, ...PARTNERS];
}

/** The towns and villages of Goa (OpenStreetMap place points): [name, rank 0 city .. 4 hamlet, lat, lon]. */
export async function loadTowns(): Promise<[string, number, number, number][]> {
  try { return await (await fetch(`${import.meta.env.BASE_URL}data/placenames.json`)).json(); } catch { return []; }
}
