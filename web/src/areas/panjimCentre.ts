// Panjim's centre: the grid of streets round Church Square and the market, west of Fontainhas. For now it holds only
// the close-up street detail (kerbs, paving, poles and wires, name plates, scooters and cafés; areas/streetDetail.ts)
// and shop fronts on the ground floors (awnings and generic signboards), autos at the kerbs and hand-carts by the market,
// behind the same flag as Fontainhas' (?detail=street).
import * as THREE from 'three';
import { T } from '../world/data';
import type { AreaContext, AreaInstance } from './types';
import { buildStreetDetail, centreWays } from './streetDetail';
import { buildChurchSquare } from './churchSquare';
import { buildHighDetail } from './highDetail';

/** The middle of the grid (between Church Square, the market and Cafe Real) and how far the detail reaches. */
export const CENTRE = { x: 8880, z: 7060, R: 320 };

export function build(ctx: AreaContext): AreaInstance {
  const group = new THREE.Group(); group.name = 'panjim centre';
  const mk = ctx.d.places.find(p => p[0] === 'Panjim Bazaar'), market = mk ? { x: mk[1] * T, z: mk[2] * T } : undefined;   // (the municipal market)
  const street = buildStreetDetail(ctx.d, ctx.g, ctx.houses, ctx.free, due => centreWays(ctx.d, ctx.houses, CENTRE.x, CENTRE.z, CENTRE.R, due), 47, { shops: true, market });
  group.add(street.group, buildChurchSquare(ctx.d, ctx.g));   // (and Church Square's garden: the Ashoka pillar, benches, lamps, the auto stand)
  // what the high view sees of every building within the circle: roofs, ledges, shade, yards (Fontainhas' houses are its own)
  const high = buildHighDetail(ctx.d, ctx.g, ctx.houses, ctx.free, h => !h.quarter && Math.hypot((h.bb[0] + h.bb[2]) / 2 - CENTRE.x, (h.bb[1] + h.bb[3]) / 2 - CENTRE.z) < CENTRE.R, 83, { x: CENTRE.x, z: CENTRE.z, R: CENTRE.R });
  group.add(high.group);
  return { group, update: (_dt, _t, px, pz) => { street.near(px, pz); high.near(px, pz, street.done); } };
}
