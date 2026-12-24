// The outlines you cannot walk through of the sights drawn as models (Old Goa's churches, Fort Aguada's walls), whose
// plain blocks the map's houses leave out.
import type { Building } from '../world/buildings';
import type { Ground, PanjimData } from '../world/data';
import { oldGoaSites } from './oldgoaSites';
import { fortOf } from './aguadaGround';
import { museumsOn } from './museumsSpot';

const solid = (p: [number, number][], base: number, top: number): Building => { const xs = p.map(q => q[0]), zs = p.map(q => q[1]); return { p, bb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], base, top }; };
/** Fort Aguada's walls: thin ones, no bank of earth is built up round them (they stand in the sea). */
export const fortSolids = (d: PanjimData): Building[] => (fortOf(d)?.solids() ?? []).map(s => ({ ...solid(s.p, s.base, s.top), thin: true }));
/** Bom Jesus's three great buttresses, 8 m out from its north wall: not in the map's outline. */
export const buttresses = (d: PanjimData, g: Ground): Building[] => oldGoaSites(d).filter(s => s.id === 'bomjesus').flatMap(s => { const b = g.heightAt(s.front.x, s.front.z); return [6.4, 17.3, 28.4].map(a => { const at = (l: number, o: number): [number, number] => [s.x - 29.9 + 0.961 * l + 0.277 * o, s.z - 15.8 + 0.277 * l - 0.961 * o]; return { ...solid([at(a - 1.1, -1), at(a + 1.1, -1), at(a + 1.1, 8.4), at(a - 1.1, 8.4)], b, b + 12), thin: true }; }); });
/** What the map's outlines leave out: the Sé's north transept, and St Augustine's tower as wide as it is (13.6 m; the map has 10.7). */
export const missing = (d: PanjimData, g: Ground): Building[] => oldGoaSites(d).flatMap(s => {
  const b = g.heightAt(s.front.x, s.front.z), box = (e: number, n: number, ang: number, a0: number, a1: number, b0: number, b1: number) => { const c = Math.cos(ang), q = Math.sin(ang); return { ...solid([[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, k]): [number, number] => [s.x + e + a * c - k * q, s.z - n - a * q - k * c]), b, b + 24), thin: true }; };
  return s.id === 'secathedral' ? [box(0, 0, 17.5 * Math.PI / 180, -46.9, -36, 10, 26)] : s.id === 'staugustine' ? [box(7.7, 0.5, 0.227, -14, 0, -6.8, 6.8)] : [];
});
/** The private museums' buildings (drawn only once you are near: until then you could stand, or arrive, inside one). */
export const museumSolids = (d: PanjimData, g: Ground): Building[] => museumsOn(d).flatMap(m => m.blocks.map(b => { const y = Math.min(...b.p.map(([x, z]) => g.heightAt(x, z))); return solid(b.p, y, y + b.h + 3); }));
/** All of them (a neighbouring piece of Goa, whose left out outlines are not kept). */
export const siteSolids = (d: PanjimData, g: Ground): Building[] => [...fortSolids(d), ...buttresses(d, g), ...missing(d, g), ...museumSolids(d, g), ...oldGoaSites(d).flatMap(s => { const b = g.heightAt(s.front.x, s.front.z); return s.rings.map(r => solid(r, b, b + 30)); })];
