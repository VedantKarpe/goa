// Street corners (the clear look). A street in the map is a line with a width, so where two meet their edges cross at a
// sharp point. Here every corner between two neighbouring arms of a junction is rounded as it is on the ground: the
// carriageway, its kerb and the pavement behind it turn on one curve. Dead ends are rounded off too, and where a street
// goes on at another width it narrows over a few metres. A corner is made tighter, or left alone, if a house stands there.
import { T, pts, type PanjimData } from './data';

type P2 = [number, number];
/** `c` the sharp corner, `arc` the kerb's curve that rounds it, `pc`/`parc` the same for the pavement's outer edge. */
export interface Corner { ri: number; c: P2; arc: P2[]; pc: P2; parc: P2[]; main: boolean }
interface Arm { ri: number; ux: number; uz: number; h: number; len: number; cls: number; side: number; fwd: boolean; flags: number }

export class Corners {
  readonly byRoad = new Map<number, Corner[]>();
  private zones = new Map<number, [P2, P2, P2][]>();

  /** Is this spot on ground a rounded corner has given to the carriageway? (No kerb, wall or raised pavement there.) */
  at(x: number, z: number, pad = 0.05): boolean {
    for (const [a, b, c] of this.zones.get(Math.floor(x / 20) * 65536 + Math.floor(z / 20)) ?? []) {
      const s = Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) || 1, on = (p: P2, q: P2) => s * ((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0])) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1) > -pad;
      if (on(a, b) && on(b, c) && on(c, a)) return true;
    }
    return false;
  }
  private put(k: Corner, zone: boolean) {
    let l = this.byRoad.get(k.ri); if (!l) this.byRoad.set(k.ri, l = []); l.push(k); if (!zone) return;
    const t: [P2, P2, P2] = [k.arc[0], k.c, k.arc[k.arc.length - 1]], xs = t.map(p => p[0]), zs = t.map(p => p[1]);
    for (let x = Math.floor((Math.min(...xs) - 1) / 20); x <= Math.floor((Math.max(...xs) + 1) / 20); x++) for (let z = Math.floor((Math.min(...zs) - 1) / 20); z <= Math.floor((Math.max(...zs) + 1) / 20); z++) { const q = x * 65536 + z; let a = this.zones.get(q); if (!a) this.zones.set(q, a = []); a.push(t); }
  }

  /** Work them out, a little at a time. `wide(ri)`: a street's drawn width, and which side its other half lies on (0: none). */
  *fill(d: PanjimData, wide: (ri: number) => [number, number]): Generator<void, this> {
    // the junctions: every point two streets share, and every street's end
    const key = (x: number, y: number) => Math.round(x * 50) * 1e6 + Math.round(y * 50), uses = new Map<number, number>();
    for (let ri = 0; ri < d.r.length; ri++) { if (ri % 500 === 499) yield; const f = d.r[ri][0]; for (let i = 0; i < f.length; i += 2) { const k = key(f[i], f[i + 1]); uses.set(k, (uses.get(k) ?? 0) + 1); } }
    const nodes = new Map<number, { x: number; z: number; arms: Arm[] }>();
    for (let ri = 0; ri < d.r.length; ri++) {
      if (ri % 200 === 199) yield;
      const [f, , flags, cls] = d.r[ri], q = pts(f).map(([x, y]) => [x * T, y * T] as P2), [w, side] = wide(ri); if (q.length < 2) continue;
      for (let i = 0; i < q.length; i++) {
        const k = key(f[i * 2], f[i * 2 + 1]), end = i === 0 || i === q.length - 1; if (!end && (uses.get(k) ?? 0) < 2) continue;
        let n = nodes.get(k); if (!n) nodes.set(k, n = { x: q[i][0], z: q[i][1], arms: [] });
        for (const way of [1, -1]) {
          let j = i + way; if (j < 0 || j >= q.length) continue;
          // where the street goes from here: its first piece, or some 8 m along if that is only a stub
          let len = Math.hypot(q[j][0] - q[i][0], q[j][1] - q[i][1]); while (len < 5 && j + way >= 0 && j + way < q.length && (uses.get(key(f[j * 2], f[j * 2 + 1])) ?? 0) < 2) { j += way; len = Math.hypot(q[j][0] - q[i][0], q[j][1] - q[i][1]); }
          if (len < 0.5) continue;
          n.arms.push({ ri, ux: (q[j][0] - q[i][0]) / len, uz: (q[j][1] - q[i][1]) / len, h: w / 2, len, cls, side, fwd: way > 0, flags });
        }
      }
    }
    yield;
    // the houses, in 40 m squares
    const HC = 40, homes = new Map<number, number[]>(), polys: P2[][] = [];
    for (let i = 0; i < d.b.length; i++) {
      if (i % 4000 === 3999) yield;
      const p = pts(d.b[i][0]).map(([x, y]) => [x * T, y * T] as P2); polys.push(p); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let x = Math.floor(x0 / HC); x <= Math.floor(x1 / HC); x++) for (let z = Math.floor(z0 / HC); z <= Math.floor(z1 / HC); z++) { const k = x * 65536 + z; let a = homes.get(k); if (!a) homes.set(k, a = []); a.push(i); }
    }
    const house = (x: number, z: number) => (homes.get(Math.floor(x / HC) * 65536 + Math.floor(z / HC)) ?? []).some(i => { const q = polys[i]; let c = false; for (let a = 0, b = q.length - 1; a < q.length; b = a++) if ((q[a][1] > z) !== (q[b][1] > z) && x < (q[b][0] - q[a][0]) * (z - q[a][1]) / (q[b][1] - q[a][1]) + q[a][0]) c = !c; return c; });
    const pave = (h: number) => (h >= 6 ? 2.5 : 1.5);   // (the pavement beside a street of this half width, as roads.ts lays it)

    let n = 0;
    for (const { x, z, arms } of nodes.values()) {
      if (++n % 300 === 0) yield;
      if (arms.some(a => a.flags & 9)) continue;   // (bridges keep their own shape)
      if (arms.length === 1) {   // a dead end, rounded off
        const a = arms[0], r = (R: number): P2[] => Array.from({ length: 9 }, (_, i) => { const t = i / 8 * Math.PI, c = Math.cos(t) * R, s = -Math.sin(t) * R; return [x - a.uz * c + a.ux * s, z + a.ux * c + a.uz * s]; });
        if (a.side === 0 && !house(x - a.ux * (a.h + 0.5), z - a.uz * (a.h + 0.5))) this.put({ ri: a.ri, c: [x, z], arc: r(a.h), pc: [x, z], parc: r(a.h + pave(a.h)), main: a.cls <= 7 && a.h >= 3 }, false);
        continue;
      }
      if (arms.length === 2) {   // the street going on at another width: it narrows over a few metres
        const [A, B] = arms[0].h >= arms[1].h ? arms : [arms[1], arms[0]];
        if (A.h - B.h > 0.2 && A.ux * B.ux + A.uz * B.uz < -0.9 && !A.side && !B.side) { const L = Math.min(9, B.len * 0.6, (A.h - B.h) * 8 + 2);
          for (const s of [-1, 1]) { const nx = -B.uz * s, nz = B.ux * s, p = (u: number, v: number): P2 => [x + B.ux * u + nx * v, z + B.uz * u + nz * v], pb = pave(B.h), pa = pave(A.h); this.put({ ri: B.ri, c: p(0, B.h), arc: [p(0, A.h), p(L, B.h)], pc: p(0, B.h + pb), parc: [p(0, A.h + pa), p(L, B.h + pb)], main: B.cls <= 7 && B.h >= 3 }, true); }
        }
      }
      arms.sort((a, b) => Math.atan2(a.uz, a.ux) - Math.atan2(b.uz, b.ux));
      for (let i = 0; i < arms.length; i++) {
        const A = arms[i], B = arms[(i + 1) % arms.length]; if (A === B) continue;
        let th = Math.atan2(B.uz, B.ux) - Math.atan2(A.uz, A.ux); if (th <= 0) th += Math.PI * 2;
        if (th < 0.45 || th > 2.65) continue;
        // (the side of each arm that faces the other: not where a divided road has its median)
        const faces = (a: Arm, s: number) => a.side && Math.sign(a.side) === s * (a.fwd ? 1 : -1); if (faces(A, 1) || faces(B, -1)) continue;
        const sin = Math.sin(th), cos = Math.cos(th), half = Math.tan(th / 2), mk = (ha: number, hb: number, R: number): { c: P2; arc: P2[]; o: P2; t: number; far: number } => {
          const a = (hb + ha * cos) / sin, b = (ha + hb * cos) / sin, t = R / half, c: P2 = [x + A.ux * a - A.uz * ha, z + A.uz * a + A.ux * ha];
          const p: P2 = [c[0] + A.ux * t, c[1] + A.uz * t], q: P2 = [c[0] + B.ux * t, c[1] + B.uz * t], o: P2 = [p[0] - A.uz * R, p[1] + A.ux * R];
          const a0 = Math.atan2(p[1] - o[1], p[0] - o[0]); let da = Math.atan2(q[1] - o[1], q[0] - o[0]) - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
          const k = Math.max(4, Math.ceil(Math.abs(da) / 0.2)); return { c, arc: Array.from({ length: k + 1 }, (_, m) => [o[0] + Math.cos(a0 + da * m / k) * R, o[1] + Math.sin(a0 + da * m / k) * R] as P2), o, t, far: Math.max(a - A.len, b - B.len) + t };
        };
        const big = Math.max(A.cls, B.cls); let R = big <= 5 ? 7 : big <= 7 ? 5.5 : big <= 10 ? 4 : 2.6, k = mk(A.h, B.h, R), ok = false;
        for (let tries = 0; tries < 5; tries++, R *= 0.65) {
          if (R < 0.8) break; k = mk(A.h, B.h, R); if (k.far > -0.5 || k.t > 12) continue;
          const m = k.arc[k.arc.length >> 1], dx = k.o[0] - m[0], dz = k.o[1] - m[1], L = Math.hypot(dx, dz) || 1; if (house(m[0] + dx / L * 0.8, m[1] + dz / L * 0.8)) continue;
          ok = true; break;
        }
        if (!ok) continue;
        const pa = pave(A.h), pb = pave(B.h), pv = mk(A.h + pa, B.h + pb, Math.max(0.6, R - Math.min(pa, pb)));
        const main = (A.cls <= 7 && A.h >= 3) || (B.cls <= 7 && B.h >= 3);
        this.put({ ri: A.ri, c: k.c, arc: k.arc, pc: pv.c, parc: pv.arc, main }, true);
      }
    }
    return this;
  }
}
