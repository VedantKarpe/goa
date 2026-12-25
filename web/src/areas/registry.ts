// The list of areas: where each one is, and its code (loaded on demand). To add an area of Goa, write its module in this
// folder (a `build(ctx)` that returns its scenery and hooks) and add a line here.
import { T, type PanjimData } from '../world/data';
import type { AreaEntry } from './types';
import { DP } from './donapaulaLand';
import { miramarBox } from './miramarBox';
import { kingfisherAt } from './kingfisherSpot';
import { iffiAt } from './iffi';
import { oldGoaAt } from './oldgoaSpot';
import { oldGoaSites } from './oldgoaSites';
import { fortOf } from './aguadaGround';
import { beachesOn } from './beachSpot';
import { titosAt } from './titosSpot';
import { damAt } from './selaulimSpot';
import { stationsOn } from './stations';
import { dudhsagarAt } from './dudhsagar';
import { tambdiSurlaAt } from './tambdiSurlaSpot';
import { museumsOn } from './museumsSpot';
import { STREET_DETAIL } from '../world/look';
import { fetchKerb } from './streetDetail';
import { townCentres, CENTRE_R } from './townCentres';

/** Miramar's sand (world tile centres): the base game uses it for the place pin and the beach cows. */
/** Fort Aguada: the fort on the hill, and the lower one at Sinquerim's beach. */
function forts(d: PanjimData): AreaEntry[] {
  const f = fortOf(d); if (!f) return [];
  return (['upper', 'lower'] as const).map(w => ({ name: w === 'upper' ? 'Fort Aguada' : 'Sinquerim fort', x: w === 'upper' ? f.ux : f.lx, z: w === 'upper' ? f.uz : f.lz + 50, r: 450, load: () => import('./aguada').then(m => ({ build: (ctx: Parameters<typeof m.build>[0]) => m.build(ctx, w) })) }));
}
/** St Cajetan and the ruins of St Augustine, a little way from the big churches. */
function hillSights(d: PanjimData): AreaEntry[] {
  return oldGoaSites(d).flatMap(s => s.id === 'stcajetan' || s.id === 'staugustine' ? [{ name: s.id === 'stcajetan' ? 'St Cajetan' : 'St Augustine Tower', x: s.x, z: s.z, r: 260, load: () => import('./oldgoaModel').then(m => ({ build: (ctx: Parameters<typeof m.build>[0]) => m.build(ctx, s.id as 'stcajetan' | 'staugustine') })) }] : []);
}
export function beachSand(d: PanjimData): [number, number][] {
  const out: [number, number][] = [];
  if (d.piece) return out;   // Miramar is on the home map
  const m = miramarBox(d);   // Miramar's beach
  for (let y = m.y0; y < m.y1; y++) for (let x = m.x0; x < m.x1; x++) { const c = d.rows[y][x]; if (c === 'S' || c === 'B') out.push([(x + 0.5) * T, (y + 0.5) * T]); }
  return out;
}

export function areas(d: PanjimData): AreaEntry[] {
  const place = (n: string) => { const p = d.places.find(q => q[0] === n); return p ? { x: p[1] * T, z: p[2] * T } : null; };
  const out: AreaEntry[] = [];
  // a day-trip map has only its own areas (the Panjim ones would land in the wrong place)
  const away = (d as { away?: string }).away;
  if (away) {
    if (away === 'selaulim') { const c = damAt(d); if (c) out.push({ name: 'Salaulim Dam', ...c, r: 1500, load: () => import('./selaulim') }); }
    return out;
  }
  // another piece of Goa: only the areas found from its own map (beaches, Tito's Lane, Old Goa by their real places);
  // the ones placed on Panjim's own map (Miramar, Dona Paula, IFFI) stay at home
  if (d.piece) {
    if (STREET_DETAIL) for (const c of townCentres(d)) out.push({ name: `${c.name} centre ${c.x},${c.z}`, x: c.x, z: c.z, r: CENTRE_R, load: () => Promise.all([import('./townCentre'), fetchKerb()]).then(([m]) => ({ build: (ctx: Parameters<typeof m.build>[0]) => m.build(ctx, c) })) });   // the town centres, from the map
    const og2 = oldGoaAt(d); if (og2) out.push({ name: 'Old Goa', ...og2.centre, r: 450, load: () => import('./oldgoa') }); out.push(...hillSights(d), ...forts(d));
    for (const b of beachesOn(d)) out.push({ name: b.name + ' beach', x: b.x, z: b.z, r: 1500, load: () => import('./beach').then(m => ({ build: (ctx: Parameters<typeof m.build>[0]) => m.build(ctx, b.name) })) });
    const tl2 = titosAt(d); if (tl2) out.push({ name: "Tito's Lane", ...tl2, r: 450, load: () => import('./titos') });
    for (const st of stationsOn(d)) out.push({ name: st.name + ' station', x: st.x, z: st.z, r: 600, load: () => import('./stations').then(m => ({ build: (ctx: Parameters<typeof m.build>[0]) => m.build(ctx, st.name) })) });
    const ds = dudhsagarAt(d); if (ds) out.push({ name: 'Dudhsagar Falls', ...ds, r: 900, load: () => import('./dudhsagar') });
    const ts = tambdiSurlaAt(d); if (ts) out.push({ name: 'Tambdi Surla', x: ts.x, z: ts.z, r: 700, load: () => import('./tambdisurla') });
    for (const m of museumsOn(d)) out.push({ name: 'museum ' + m.id, x: m.x, z: m.z, r: 260, load: () => import('./museums').then(q => ({ build: (ctx: Parameters<typeof q.build>[0]) => q.build(ctx, m.id) })) });   // the private museums
    return out;
  }
  const fq = place('Fontainhas');
  if (fq) out.push({ name: 'Fontainhas', ...fq, r: 200, load: () => Promise.all([import('./fontainhas'), fetchKerb()]).then(([m]) => m) });
  // Panjim's centre: the street detail round Church Square and the market (only with ?detail=street, until approved)
  if (STREET_DETAIL && place('Church Square')) out.push({ name: 'Panjim centre', x: 8880, z: 7060, r: 320, load: () => Promise.all([import('./panjimCentre'), fetchKerb()]).then(([m]) => m) });
  const sand = beachSand(d);
  if (sand.length) out.push({ name: 'Miramar', x: sand.reduce((a, q) => a + q[0], 0) / sand.length, z: sand.reduce((a, q) => a + q[1], 0) / sand.length, r: 220, load: () => import('./miramar') });
  const kf = kingfisherAt(d);
  if (kf) out.push({ name: 'Kingfisher Villa', ...kf, r: 90, load: () => import('./kingfisher') });
  const ff = iffiAt(d);   // IFFI: the film festival's decorations round INOX (Panjim, every November)
  if (ff) out.push({ name: 'IFFI', ...ff, r: 340, load: () => import('./iffi') });
  const og = oldGoaAt(d);   // Old Goa: only on a map that reaches it
  if (og) out.push({ name: 'Old Goa', ...og.centre, r: 450, load: () => import('./oldgoa') });
  out.push(...hillSights(d), ...forts(d));
  // the North Goa beaches and their shacks (only on a map that reaches them)
  for (const b of beachesOn(d)) out.push({ name: b.name + ' beach', x: b.x, z: b.z, r: 1500, load: () => import('./beach').then(m => ({ build: (ctx: Parameters<typeof m.build>[0]) => m.build(ctx, b.name) })) });
  const tl = titosAt(d);   // Tito's Lane, Baga: the party lane
  if (tl) out.push({ name: "Tito's Lane", ...tl, r: 450, load: () => import('./titos') });
  for (const st of stationsOn(d)) out.push({ name: st.name + ' station', x: st.x, z: st.z, r: 600, load: () => import('./stations').then(m => ({ build: (ctx: Parameters<typeof m.build>[0]) => m.build(ctx, st.name) })) });
  const ds = dudhsagarAt(d); if (ds) out.push({ name: 'Dudhsagar Falls', ...ds, r: 900, load: () => import('./dudhsagar') });
  for (const m of museumsOn(d)) out.push({ name: 'museum ' + m.id, x: m.x, z: m.z, r: 260, load: () => import('./museums').then(q => ({ build: (ctx: Parameters<typeof q.build>[0]) => q.build(ctx, m.id) })) });   // the private museums
  out.push({ name: 'Dona Paula', x: (DP.circle.x + DP.beach.x) / 2, z: (DP.circle.z + DP.view.z) / 2, r: 550, load: () => import('./donapaula') });
  return out;
}
