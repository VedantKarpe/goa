// A town's centre anywhere in Goa, dressed as Panjim's is (areas/panjimCentre.ts): kerbs, paving, poles and wires, shop
// fronts on the ground floors with generic signboards, autos at the kerbs, and roofs, ledges and yards for the high view.
// Where the centres are comes from the map (areas/townCentres.ts); the streets and houses are the map's own.
import * as THREE from 'three';
import type { AreaContext, AreaInstance } from './types';
import { buildStreetDetail, centreWays } from './streetDetail';
import { buildHighDetail } from './highDetail';
import { CENTRE_R, type Centre } from './townCentres';

export function build(ctx: AreaContext, c: Centre): AreaInstance {
  const group = new THREE.Group(), seed = 47 + Math.abs(Math.round(c.x * 7 + c.z * 13)) % 9000;   // (every town its own mix, the same each visit)
  const street = buildStreetDetail(ctx.d, ctx.g, ctx.houses, ctx.free, due => centreWays(ctx.d, ctx.houses, c.x, c.z, CENTRE_R, due), seed, { shops: true });
  const high = buildHighDetail(ctx.d, ctx.g, ctx.houses, ctx.free, h => !h.quarter && Math.hypot((h.bb[0] + h.bb[2]) / 2 - c.x, (h.bb[1] + h.bb[3]) / 2 - c.z) < CENTRE_R, seed + 36, { x: c.x, z: c.z, R: CENTRE_R });
  group.add(street.group, high.group);
  return { group, update: (_dt, _t, px, pz) => { street.near(px, pz); high.near(px, pz, street.done); } };
}
