// The grey pins: places we have only listed so far (data/listed.json, made by tools/build_listed.py). Each has a name
// matched to an official list and a position from OpenStreetMap, and nobody has been to look yet; no page of its own, no
// 3D. So they stay quieter than the full pins, and their card says only what is known, and where it is from.
import type { Spot } from './spots';

export const GREY = '#aab2bb';
export type Kind = 'hotel' | 'school' | 'college' | 'church' | 'bus' | 'fire';
export interface Listed {
  kind: Kind;
  /** The list its name was matched to, and how it stands there if that differs. */
  source: string; as?: string;
  year?: number; phone?: string[]; osm: string;
}
/** What it is called, its picture, the filter chip it is under, its pin's picture on the map. */
const KINDS: Record<Kind, [string, string, string, string]> = {
  hotel: ['Hotel', '🏨', 'hotels', 'g-hotel'], school: ['School', '🎒', 'schools', 'g-school'], college: ['College', '🎓', 'schools', 'g-college'],
  church: ['Church', '⛪', 'faith', 'g-church'], bus: ['Bus stand', '🚌', 'bus', 'g-bus'], fire: ['Fire station', '🚒', 'fire', 'g-fire'],
};
export const GREY_PINS = Object.values(KINDS).map(k => [k[3], k[1]] as const);

type File = { sources: string[]; places: { id: string; kind: Kind; name: string; where: string; at: [number, number]; src: number; as?: string; year?: number; phone?: string[] }[] };

export async function loadListed(): Promise<Spot[]> {
  const r = await fetch(`${import.meta.env.BASE_URL}data/listed.json`); if (!r.ok) throw new Error('listed.json');
  const f = await r.json() as File;
  return f.places.map(p => {
    const k = KINDS[p.kind], way = { n: 'node', w: 'way', r: 'relation' }[p.id[4]]!;
    return { id: p.id, layer: k[2], name: p.name, icon: k[1], colour: GREY, kind: k[0], where: p.where, line: '', facts: [], lat: p.at[0], lon: p.at[1], rank: -1, pin: k[3],
      listed: { kind: p.kind, source: f.sources[p.src], as: p.as, year: p.year, phone: p.phone, osm: `https://www.openstreetmap.org/${way}/${p.id.slice(5)}` } };
  });
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const tel = (n: string) => `<a href="tel:${n.replace(/\D/g, '')}">${esc(n)}</a>`;

/** A fire station's small card: the emergency numbers before anything else. */
export const callNow = (l: Listed) => l.kind === 'fire' ? `<b>Emergency: call ${tel('101')} or ${tel('112')}</b>` : '';

/** What the opened card says: where the name and the position are from. */
export function about(l: Listed) {
  return `${l.phone ? `<section class="v-fact"><h3>Office phone</h3><p>${l.phone.map(tel).join(' or ')}</p><p class="v-src">From ${esc(l.source)}. In an emergency, call 101 or 112.</p></section>` : ''}
    <section class="v-fact"><h3>How we listed it</h3><ul>
      <li>We matched the name to this list: ${esc(l.source)}.${l.as ? ` It is there as “${esc(l.as)}”.` : ''}</li>
      ${l.year ? `<li>That list gives ${l.year} as the year it was founded.</li>` : ''}
      <li>The position is from <a href="${esc(l.osm)}" target="_blank" rel="noopener">OpenStreetMap<span class="v-sr"> (opens in a new window)</span></a>.</li>
      <li>We haven't checked it in person yet.</li></ul></section>`;
}
