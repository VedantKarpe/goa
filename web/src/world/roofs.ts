// Real hipped roofs over any house outline (the clear look, December 2026). A big Goan house is a few plain rectangles
// run together (a main block, wings, a porch), each under its own hipped roof, meeting in ridges and valleys. So the
// outline is cut into the fewest big rectangles along its own walls, each gets a hip roof, and where they overlap the
// higher one shows: the valleys come out where a carpenter would put them. Before, an L or a U got a band of tiles round
// the eaves and a flat orange patch inside.
import { inPoly } from './data';

export interface RoofRect { cx: number; cz: number; ux: number; uz: number; vx: number; vz: number; a: number; b: number }

/** The rectangles an outline is made of (metres), long side first, biggest first; null: it is not made of rectangles. */
export function roofRects(p: [number, number][], most = 7): RoofRect[] | null {
  // the walls' own direction: the one most of their length runs along (or square to)
  let sx = 0, sz = 0, per = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), t = Math.atan2(dz, dx) * 4; sx += Math.cos(t) * L; sz += Math.sin(t) * L; per += L; }
  if (Math.hypot(sx, sz) < per * 0.45) return null;   // walls every which way (a round or crooked building)
  const ang = Math.atan2(sz, sx) / 4, ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
  const q = p.map(([x, z]) => [x * ux + z * uz, x * vx + z * vz] as [number, number]);
  const lines = (k: 0 | 1) => { const v = q.map(c => c[k]).sort((a, b) => a - b), o: number[] = []; for (const x of v) if (!o.length || x - o[o.length - 1] > 0.9) o.push(x); else if (x === v[v.length - 1]) o[o.length - 1] = x; return o; };
  const S = lines(0), R = lines(1), n = S.length - 1, m = R.length - 1; if (n < 1 || m < 1 || n * m > 900) return null;
  // which cells of that grid are inside (most of the cell, from nine points)
  const inside = new Uint8Array(n * m), done = new Uint8Array(n * m); let total = 0;
  const area = (i: number, j: number) => (S[i + 1] - S[i]) * (R[j + 1] - R[j]);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    let hit = 0; for (const u of [0.2, 0.5, 0.8]) for (const v of [0.2, 0.5, 0.8]) if (inPoly(q, S[i] + (S[i + 1] - S[i]) * u, R[j] + (R[j + 1] - R[j]) * v)) hit++;
    if (hit >= 6) { inside[j * n + i] = 1; total += area(i, j); }
  }
  let own = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; own += a[0] * b[1] - b[0] * a[1]; } own = Math.abs(own) / 2;
  if (total < own * 0.86 || total > own * 1.16) return null;
  const out: RoofRect[] = []; let left = total;
  while (left > Math.max(6, total * 0.02) && out.length < most) {
    let best = -1, bi = 0, bj = 0, bk = 0, bl = 0;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      if (!inside[j * n + i]) continue;
      let far = n;
      for (let l = j; l < m; l++) {
        let k = i; while (k < far && inside[l * n + k]) k++; far = k; if (far === i) break;
        // what it covers that nothing does yet, and a little for its size (a wing's roof runs on into the main one)
        let fresh = 0; for (let b = j; b <= l; b++) for (let a = i; a < far; a++) if (!done[b * n + a]) fresh += area(a, b);
        const w = S[far] - S[i], h = R[l + 1] - R[j], score = fresh > 1.5 && Math.min(w, h) > 1.2 ? fresh + w * h * 0.25 : -1;
        if (score > best) { best = score; bi = i; bj = j; bk = far; bl = l; }
      }
    }
    if (best <= 0) break;
    for (let b = bj; b <= bl; b++) for (let a = bi; a < bk; a++) if (!done[b * n + a]) { done[b * n + a] = 1; left -= area(a, b); }
    const s0 = S[bi], s1 = S[bk], t0 = R[bj], t1 = R[bl + 1], sm = (s0 + s1) / 2, tm = (t0 + t1) / 2, hs = (s1 - s0) / 2, ht = (t1 - t0) / 2, cx = ux * sm + vx * tm, cz = uz * sm + vz * tm;
    out.push(hs >= ht ? { cx, cz, ux, uz, vx, vz, a: hs, b: ht } : { cx, cz, ux: vx, uz: vz, vx: -ux, vz: -uz, a: ht, b: hs });
  }
  return left > total * 0.12 ? null : out;
}

/** The tiles' colours by age: new terracotta to old, blackened by forty monsoons (from photographs of Panjim's roofs from above). */
export const TILES = [0x9a6650, 0x86594a, 0x7a564a, 0x9c7460, 0x6c5048, 0x8c6454, 0x62504a, 0x806458, 0xa56a4e, 0x746058];
