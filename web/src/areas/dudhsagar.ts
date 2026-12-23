// Dudhsagar Falls (the water, rock, boulders and mist are world/terrain.ts and world/falls.ts; the bridge and trains
// world/railways.ts): the people at the foot of the falls: the jeep driver up from Collem, the forest guard, the woman
// with the chai and bhaji stall, and a trek guide.
import * as THREE from 'three';
import { T, type PanjimData } from '../world/data';
import { patchOf } from '../world/patch';
import type { AreaContext, AreaInstance } from './types';
import type { Cast } from '../entities/cast';

const FALLS: [number, number] = [15.315618, 74.314249];   // OpenStreetMap's point for the falls

/** Where the falls' pool is on this map (the lowest river tile near the falls' point), or null if not on it. */
export function dudhsagarAt(d: PanjimData): { x: number; z: number } | null {
  const [lat, lon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? lat) * Math.PI / 180), ky = 110540;
  const x = (FALLS[1] - lon) * kx + d.W * T / 2, z = (lat - FALLS[0]) * ky + d.H * T / 2;
  if (x < 0 || z < 0 || x > d.W * T || z > d.H * T) return null;
  return { x, z };
}

export function build(ctx: AreaContext): AreaInstance {
  const group = new THREE.Group(); group.name = 'dudhsagar';
  const at = dudhsagarAt(ctx.d); if (!at) return { group };
  // the pool at the foot: the lowest river tile within 260 m of the falls' point
  const g = ctx.g, R = 13, tx = Math.floor(at.x / T), tz = Math.floor(at.z / T);
  let foot = { x: at.x, z: at.z }, lo = Infinity;
  for (let j = tz - R; j <= tz + R; j++) for (let i = tx - R; i <= tx + R; i++) {
    if (i < 0 || j < 0 || i >= g.W || j >= g.H || g.wet[j * g.W + i] !== 2) continue;
    const X = (i + 0.5) * T, Z = (j + 0.5) * T, h = g.heightAt(X, Z); if (h < lo) { lo = h; foot = { x: X, z: Z }; }
  }
  const pt = patchOf(ctx.d), on = (x: number, z: number, dx: number, dz: number) => pt ? { x: pt.ox + x, z: pt.oz + z } : near(dx, dz);   // on the real path from the jeep stand to the pool (OpenStreetMap)
  const near = (dx: number, dz: number) => {   // a dry spot this far from the pool
    for (let k = 1; k <= 6; k++) { const x = foot.x + dx * k / 2, z = foot.z + dz * k / 2; if (g.landAt(x, z) > 0.7 && !g.isWet(x, z)) return { x, z }; }
    return { x: foot.x + dx * 3, z: foot.z + dz * 3 };
  };
  const cast: Cast[] = [
    { name: 'Dattaram', job: 'jeep driver from Collem', outfit: 'tee', top: 0x5a7a3a, bottom: 0x3a3a3a, hair: 'cap', skin: 2, prop: 'phone', hint: 'chatty', workAt: on(4134, 2437, 40, 50),
      lines: ['Forty-five minutes from Collem, patrao, four times through water. My jeep has done it ten thousand times.', 'One hour here only, then back. The forest department counts every jeep.', 'In the monsoon the river is too high. Then even my jeep says no.'] },
    { name: 'Mr. Gaude', job: 'forest guard, Bhagwan Mahavir Sanctuary', outfit: 'uniform', top: 0x4a5a3a, bottom: 0x4a5a3a, hair: 'cap', skin: 2, prop: 'cane', hint: 'precise', workAt: on(4166, 2130, -30, 40),
      lines: ['Swim only in the pool here, patrao, never near the fall. The water pulls you under.', 'Do not feed the monkeys. They will follow you to your jeep and take everything.', 'Three hundred and ten metres it falls. On a full monsoon day you cannot see the top, only the mist.'] },
    { name: 'Kusum', job: 'chai and bhaji stall at the falls', outfit: 'sari', top: 0xc2267a, bottom: 0xc2267a, hair: 'bun', skin: 2, prop: 'basket', hint: 'kind', workAt: on(4171, 2160, 55, 20),
      lines: ['Hot chai after the cold water, patrao! And bhaji, fresh fried.', 'Every day I come in the first jeep and go in the last.', 'See the train on the bridge? When it crosses, everybody waves. You also wave!'] },
    { name: 'Rohit', job: 'trek guide, Dudhsagar', outfit: 'tee', top: 0xe07a30, bottom: 0x2b2b33, hair: 'black', skin: 1, prop: 'bag', hint: 'chatty', workAt: on(4180, 2212, -50, 10),
      lines: ['The trek from Kulem is eleven kilometres, patrao, through the forest, not on the railway line.', 'Best time is just after the monsoon, October. Full water, and the jeeps are running.', 'Up there are four steps of the fall. From here you see only the big one.'] },
  ];
  return { group, cast };
}
