// The stairway of Our Lady of the Immaculate Conception, Panjim, to walk on: the heights of its terraces and its four
// pairs of zig-zag flights, and the white walls between them. The model is tools/blender_church3d.py; the numbers here
// are the same ones (change both together). u: along the church's front (+ south), v: out from it toward the square.
import { T, type PanjimData, type Ground } from './data';
import type { Seg } from './roads';

const FRONT = 19.2, AXIS = 2, L = [0, -3.0, -5.7, -8.1, -10.1], V = [9.25, 15, 20.5, 27.4, 35.7], IN = 3.8, OUT = 9.4, EDGE = 15.5, FOOT = -11.3, VF = 54, STEPS = 8, GATE = 11.6;
const END = VF + STEPS * 0.34;

function height(u: number, v: number): number {
  const a = Math.abs(u);
  if (v < V[0]) return v > 0 && a < 4.7 && v < 2.5 ? 0.14 * Math.min(3, 1 + Math.floor((2.5 - v) / 0.36)) : 0;   // (the three broad steps at the doors)
  for (let k = 0; k < 4; k++) if (v < V[k + 1]) { const t = Math.min(1, Math.max(0, (a - IN) / (OUT - IN))); return k % 2 ? L[k] + (L[k + 1] - L[k]) * t : L[k + 1] + (L[k] - L[k + 1]) * t; }
  return v < VF ? L[4] : L[4] + (FOOT - L[4]) * Math.min(1, (v - VF) / (END - VF));
}
/** A wall, a railing or the statue's planter within a body's width? */
function wall(u: number, v: number): boolean {
  const a = Math.abs(u);
  if (a > EDGE - 0.9 || v < -11.4) return true;
  for (const w of V) if (Math.abs(v - w) < 0.6 && Math.abs(height(u, w - 0.01) - height(u, w + 0.01)) > 0.02) return true;
  if (Math.abs(v - VF + 0.72) < 0.5 && a < GATE + 0.3) return true;
  return Math.hypot(u, v - V[2] - 1.45) < 2.6;
}

export interface ChurchSteps { base: number; /** Its middle, and the foot of the stairs, out in the square. */ mid: [number, number]; foot: [number, number]; at(X: number, Z: number): Seg | null }
/** The church's terrace and stairway on this map, if the church is on it; `base` is the terrace's height. The steps the
 *  map draws there as footpaths are taken off it: the model has the real ones. */
export function churchSteps(d: PanjimData, g: Ground): ChurchSteps | null {
  const l = d.lm.find(q => q.name === 'church'); if (!l) return null;
  const x0 = l.at[0][0] * T, z0 = l.at[0][1] * T, U = (Z: number) => Z - z0 - AXIS, W = (X: number) => x0 - FRONT - X;
  d.p = d.p.filter(([f, flags]) => { if (!(flags & 1)) return true; for (let i = 0; i < f.length; i += 2) { const u = U(f[i + 1] * T), v = W(f[i] * T); if (Math.abs(u) > EDGE + 6 || v < 0 || v > END + 12) return true; } return false; });
  const base = g.heightAt(x0 - FRONT - END, z0 + AXIS) - FOOT;
  const seg: Seg = { ax: x0 - FRONT, az: z0 + AXIS, bx: x0 - FRONT - END, bz: z0 + AXIS, half: EDGE, deck: base, deckAt: (X, Z) => base + height(U(Z), W(X)), wallAt: (X, Z) => wall(U(Z), W(X)) };
  return { base, mid: [x0, z0], foot: [x0 - FRONT - END - 7, z0 + AXIS], at: (X, Z) => { const u = U(Z), v = W(X), a = Math.abs(u); return a < EDGE && v < END && (v > 0.35 || (v > -12 && a > (v < -3 ? 9.2 : 7.4))) ? seg : null; } };
}
