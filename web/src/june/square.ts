// Church Square's end of the road: two one-way roads either side of a paved promenade with shrub beds behind low railings.
import { Kit, hex, mul, type C3, type V3 } from './kit';
import { rng } from './tex';

/** Metres east along the promenade's middle, and to its south. */
export const SQ = (t: number, q: number): [number, number] => [t * 0.9948 - q * 0.1021, 6 + t * 0.1021 + q * 0.9948];
export const HALF = 2.65, END = 112, H = 0.18, beds: { t: number; q: number; L: number; W: number }[] = [];
export function buildSquare(k: Kit) {
  const r = rng(17), v = (t: number, y: number, q: number): V3 => { const [x, z] = SQ(t, q); return [x, y, z]; };
  const flat = (m: 'slab' | 'paver' | 'paint' | 'soil', t0: number, t1: number, q0: number, q1: number, y: number, c: C3) => k.b(m).quad(v(t0, y, q1), v(t1, y, q1), v(t1, y, q0), v(t0, y, q0), c, [t0, q1, t1, q1, t1, q0, t0, q0]);
  const block = (m: 'trim' | 'metal' | 'conc' | 'wood', t0: number, y0: number, q0: number, t1: number, y1: number, q1: number, c: C3) => { const b = k.b(m); b.quad(v(t0, y0, q1), v(t1, y0, q1), v(t1, y1, q1), v(t0, y1, q1), c); b.quad(v(t1, y0, q0), v(t0, y0, q0), v(t0, y1, q0), v(t1, y1, q0), c); b.quad(v(t0, y0, q0), v(t0, y0, q1), v(t0, y1, q1), v(t0, y1, q0), c); b.quad(v(t1, y0, q1), v(t1, y0, q0), v(t1, y1, q0), v(t1, y1, q1), c); b.quad(v(t0, y1, q1), v(t1, y1, q1), v(t1, y1, q0), v(t0, y1, q0), c); };
  const Y = hex(0xd9a018), K: C3 = [0.03, 0.03, 0.03], run = (q: number, side: number, t0 = 3, t1 = END) => { let i = 0; for (let t = t0; t < t1; t += 0.92, i++) { const c = mul(i % 2 ? Y : K, 0.78 + r() * 0.34), h = H + (r() - 0.5) * 0.012, a = side > 0 ? q - 0.16 : q, b = side > 0 ? q : q + 0.16; block('trim', t + 0.01, 0, a, t + 0.91, h, b, c); } };
  // the promenade: big worn pavers in buff with two darker bands, kerbed both sides
  run(-HALF, -1); run(HALF, 1); flat('slab', 3, END, -HALF + 0.14, HALF - 0.14, H - 0.004, [1, 1, 1]);
  for (let t = 7; t < END - 8; t += 13) { const L = 9, W = 1.35, q = 0.75; beds.push({ t: t + L / 2, q, L, W }); block('conc', t, H, q - W / 2, t + L, H + 0.3, q - W / 2 + 0.12, [0.78, 0.73, 0.66]); block('conc', t, H, q + W / 2 - 0.12, t + L, H + 0.3, q + W / 2, [0.78, 0.73, 0.66]); for (const e of [t, t + L - 0.12]) block('conc', e, H, q - W / 2, e + 0.12, H + 0.3, q + W / 2, [0.78, 0.73, 0.66]); flat('soil', t + 0.1, t + L - 0.1, q - W / 2 + 0.1, q + W / 2 - 0.1, H + 0.24, [1, 1, 1]);
    const I: C3 = [0.035, 0.045, 0.085]; for (const s of [-1, 1]) { const Q = q + s * (W / 2 - 0.06); for (const y of [0.5, 0.92]) block('metal', t, H + y, Q - 0.018, t + L, H + y + 0.035, Q + 0.018, I); for (let u = t; u <= t + L + 0.01; u += 1.5) block('metal', u - 0.025, H + 0.3, Q - 0.025, u + 0.025, H + 1.0, Q + 0.025, I); for (let u = t + 0.13; u < t + L; u += 0.13) block('metal', u - 0.006, H + 0.5, Q - 0.006, u + 0.006, H + 0.93, Q + 0.006, I); } }
  // edge lines, and the pavements across the roads
  for (const s of [-1, 1]) { for (let t = 3; t < END; t += 3) { flat('paint', t, t + 3, s * (HALF + 0.42), s * (HALF + 0.42) + s * 0.13 * s, 0.03, [0.72, 0.62, 0.42]); if (Math.round(t / 3) % 3 === 0) flat('paint', t, t + 3, s * (HALF + 3.6), s * (HALF + 3.6) + 0.11, 0.03, [0.68, 0.64, 0.56]); } run(s * (HALF + 7.2), -s, 6); const a = s * (HALF + 7.34), b = s * (HALF + 10); flat('paver', 6, END, Math.min(a, b), Math.max(a, b), H - 0.004, [1.05, 0.98, 0.9]);
    const W = s * (HALF + 10); if (s < 0) { block('conc', 6, 0, W, END, 0.75, W + 0.2, [0.85, 0.8, 0.7]); block('trim', 5.95, 0.75, W - 0.03, END, 0.83, W + 0.23, [0.72, 0.7, 0.66]); for (let u = 6.1; u < END; u += 0.14) block('metal', u, 0.83, W + 0.09, u + 0.014, 1.5, W + 0.104, [0.03, 0.06, 0.04]); block('metal', 6, 1.42, W + 0.08, END, 1.455, W + 0.115, [0.03, 0.06, 0.04]); } }
}
