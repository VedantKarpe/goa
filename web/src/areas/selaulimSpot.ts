// Where Salaulim Dam is on a day-trip map (from the map file's dam outlines).
import { T, type PanjimData } from '../world/data';

/** The dam's outline (world metres), from the map file's `dams`. */
export function damOutline(d: PanjimData): [number, number][] | null {
  const f = (d as { dams?: number[][] }).dams?.[0]; if (!f || f.length < 6) return null;
  const p: [number, number][] = []; for (let i = 0; i + 1 < f.length; i += 2) p.push([f[i] * T, f[i + 1] * T]); return p;
}
export function damAt(d: PanjimData): { x: number; z: number } | null {
  const p = damOutline(d); if (!p) return null;
  return { x: p.reduce((a, q) => a + q[0], 0) / p.length, z: p.reduce((a, q) => a + q[1], 0) / p.length };
}

