// Where Goa's town centres are, found from the map alone: many shops close together, among houses close together.
// (Panjim's own centre was marked by hand first; this rule finds it too, within a street or two.)
import { T, type PanjimData } from '../world/data';

export interface Centre { name: string; x: number; z: number; /** shops within 300 m */ shops: number; /** how much of the ground within 300 m is built on, 0 to 1 */ built: number }

const CELL = 100, NEAR = 300, SHOPS = 12, BUILT = 0.12, APART = 700;   // (metres; at least so many shops, so much of the ground built on, and so far from the next centre)
/** How far a centre's street detail reaches. */
export const CENTRE_R = 320;

/** The town centres of a map, the busiest first. */
export function townCentres(d: PanjimData): Centre[] {
  const key = (x: number, z: number) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL), n = NEAR / CELL;
  const around = (k: number, m: Map<number, number>) => { let s = 0; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= n * n) s += m.get(k + i * 4096 + j) ?? 0; return s; };
  const shops = new Map<number, number>(); for (const s of d.shops ?? []) { const k = key(s[2] * T, s[3] * T); shops.set(k, (shops.get(k) ?? 0) + 1); }
  const busy = [...shops.keys()].map(k => ({ k, shops: around(k, shops) })).filter(c => c.shops >= SHOPS); if (!busy.length) return [];
  const built = new Map<number, number>();
  for (const [f] of d.b) {
    let a = 0, x = 0, z = 0; const m = f.length;
    for (let i = 0; i < m; i += 2) { const j = (i + 2) % m; a += f[i] * f[j + 1] - f[j] * f[i + 1]; x += f[i]; z += f[i + 1]; }
    const k = key(x / (m / 2) * T, z / (m / 2) * T); built.set(k, (built.get(k) ?? 0) + Math.min(1500, Math.abs(a) / 2 * T * T));   // (one great hall is not a town)
  }
  const found = busy.map(c => { const b = around(c.k, built) / (Math.PI * NEAR * NEAR); return { x: (Math.floor(c.k / 4096) + 0.5) * CELL, z: (c.k % 4096 + 0.5) * CELL, shops: c.shops, built: b, rank: c.shops * Math.min(1, b / 0.25) }; }).filter(c => c.built >= BUILT).sort((a, b) => b.rank - a.rank);
  const out: Centre[] = [];
  for (const c of found) {
    if (out.some(o => Math.hypot(o.x - c.x, o.z - c.z) < APART)) continue;
    let name = 'town', best = 1e9; for (const p of d.places) { const q = Math.hypot(p[1] * T - c.x, p[2] * T - c.z); if (q < best) { best = q; name = p[0]; } }
    out.push({ name, x: c.x, z: c.z, shops: c.shops, built: c.built });
  }
  return out;
}
