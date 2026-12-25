// The first 260 m of 18th June Road, dressed for the scooter ride (?ride=1 only). Every house front that faces the street gets a
// new skin a hand's breadth proud of its real wall, so windows and shops are truly set back in it: plaster, ledges,
// oyster-shell and louvred windows, iron balconies, a tiled eave or a parapet, and shops with awnings, boards and goods.
// The houses are the map's own (outline, height, storeys) and none is added; which shop is where follows the map where it
// says, and is made up where it does not. One picture sheet (areas/rideAtlas.ts) and two materials for all of it.
import * as THREE from 'three';
import type { Ground, PanjimData } from '../world/data';
import { T } from '../world/data';
import type { Building } from '../world/buildings';
import { LINE, HALF, fronts, onLine, WASH, rideColour, rideHouse, type Front } from '../entities/rideFlag';
import { blobs, parkedScooters } from '../entities/scooter';
import { SIGNS, drawAtlas, uvOf, type FrontKind } from './rideAtlas';

const OUT = 0.25, STREET = 0.2, KERB = 0.15;   // how proud the skin stands; the road's lift and the kerb's height (as the street detail draws them)
type V3 = [number, number, number];
const WHITE = new THREE.Color(1, 1, 1);

/** A bag of four-cornered faces, each with its place on the sheet. */
class Bag {
  P: number[] = []; N: number[] = []; C: number[] = []; U: number[] = []; I: number[] = [];
  /** A face by its corners as seen from outside: left foot, right foot, right head, left head. `lo`: how bright its foot is. */
  face(a: V3, b: V3, c: V3, d: V3, uv: [number, number, number, number], col: THREE.Color = WHITE, k = 1, lo = k) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    // (a big face in pieces of under a metre, so the soft light stored at the corners can fall across it)
    const n = Math.min(8, Math.ceil(Math.hypot(ux, uy, uz) / 0.95) || 1), m = Math.min(8, Math.ceil(Math.hypot(vx, vy, vz) / 0.95) || 1), i = this.P.length / 3;
    for (let r = 0; r <= m; r++) for (let q = 0; q <= n; q++) { const s = q / n, t = r / m, e = lo + (k - lo) * t, w = [(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t];
      for (let x = 0; x < 3; x++) this.P.push(a[x] * w[0] + b[x] * w[1] + c[x] * w[2] + d[x] * w[3]); this.N.push(nx, ny, nz); this.C.push(col.r * e, col.g * e, col.b * e); this.U.push(uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * t); }
    for (let r = 0; r < m; r++) for (let q = 0; q < n; q++) { const o = i + r * (n + 1) + q; this.I.push(o, o + 1, o + n + 2, o, o + n + 2, o + n + 1); }
  }
  mesh(mat: THREE.Material, shadow: boolean, sky: Uint8Array): THREE.Mesh | null {
    if (!this.I.length) return null; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('sky', new THREE.BufferAttribute(sky, 1, true)); g.setIndex(this.I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; m.userData.hasInk = true; m.matrixAutoUpdate = false; return m;
  }
}
/** A wall's own directions: along it (as seen from the road, left to right), up, and out over the pavement. */
class Wall {
  constructor(private f: Front, readonly solid: Bag, readonly cut: Bag) {}
  at(u: number, y: number, o: number): V3 { const f = this.f; return [f.ax + f.rx * u + f.nx * o, y, f.az + f.rz * u + f.nz * o]; }
  /** Flat on the wall, `o` out from it. */
  flat(u0: number, y0: number, u1: number, y1: number, o: number, tex: string | [number, number, number, number], col?: THREE.Color, k = 1, lo = k, cut = false) {
    (cut ? this.cut : this.solid).face(this.at(u0, y0, o), this.at(u1, y0, o), this.at(u1, y1, o), this.at(u0, y1, o), typeof tex === 'string' ? uvOf(tex) : tex, col, k, lo);
  }
  /** A block standing out from o0 to o1; its front pictured with `tex`, the rest plain. */
  block(u0: number, y0: number, u1: number, y1: number, o0: number, o1: number, tex = 'white', col: THREE.Color = WHITE, under = true) {
    const s = this.solid, a = this.at.bind(this), w = uvOf('white'); this.flat(u0, y0, u1, y1, o1, tex, col);
    s.face(a(u0, y1, o1), a(u1, y1, o1), a(u1, y1, o0), a(u0, y1, o0), w, col, 1.04); if (under) s.face(a(u0, y0, o0), a(u1, y0, o0), a(u1, y0, o1), a(u0, y0, o1), w, col, 0.55);
    s.face(a(u0, y0, o0), a(u0, y0, o1), a(u0, y1, o1), a(u0, y1, o0), w, col, 0.86); s.face(a(u1, y0, o1), a(u1, y0, o0), a(u1, y1, o0), a(u1, y1, o1), w, col, 0.86);
  }
  /** A hole in the skin from (u0, y0) to (u1, y1) within the bay (b0..b1, f0..f1): the plaster round it, its sides, and the picture at its back. */
  hole(b0: number, f0: number, b1: number, f1: number, u0: number, y0: number, u1: number, y1: number, tex: string, wall: string, col: THREE.Color, foot: number, back = 0.05, glow = 1) {
    const [U0, V0, U1, V1] = uvOf(wall, 1), X = (u: number) => U0 + (U1 - U0) * (u - b0) / (b1 - b0), Y = (y: number) => V0 + (V1 - V0) * (y - f0) / (f1 - f0), K = (y: number) => foot + (1 - foot) * Math.min(1, (y - f0) / 1.1);
    const p = (a: number, c: number, b: number, d: number) => { if (b - a > 0.01 && d - c > 0.01) this.flat(a, c, b, d, OUT, [X(a), Y(c), X(b), Y(d)], col, K(d), K(c)); };
    p(b0, f0, u0, f1); p(u1, f0, b1, f1); p(u0, f0, u1, y0); p(u0, y1, u1, f1);
    const s = this.solid, a = this.at.bind(this), w = uvOf('white'), O = OUT;
    s.face(a(u0, y0, O), a(u0, y0, back), a(u0, y1, back), a(u0, y1, O), w, col, 0.72); s.face(a(u1, y0, back), a(u1, y0, O), a(u1, y1, O), a(u1, y1, back), w, col, 0.72);
    s.face(a(u0, y1, back), a(u1, y1, back), a(u1, y1, O), a(u0, y1, O), w, col, 0.5); s.face(a(u0, y0, O), a(u1, y0, O), a(u1, y0, back), a(u0, y0, back), w, WHITE, 0.8);
    this.flat(u0, y0, u1, y1, back, tex, WHITE, glow);
  }
}

/** What each kind of shop has over it and out in front of it. */
const TRADE: Record<string, { front: FrontKind; sign: number; goods?: string; hang?: string }> = {
  nuts: { front: 'caju', sign: 0, goods: 'sacks' }, sari: { front: 'cloth', sign: 1, hang: 'cloths' }, jewelry: { front: 'gold', sign: 2 }, general: { front: 'general', sign: 3, goods: 'buckets' }, department_store: { front: 'general', sign: 3, goods: 'crates' },
  bakery: { front: 'bakery', sign: 4 }, medical: { front: 'medical', sign: 5 }, hairdresser: { front: 'salon', sign: 6 }, beauty: { front: 'salon', sign: 14 }, books: { front: 'books', sign: 7, goods: 'baskets' }, hardware: { front: 'hardware', sign: 8, goods: 'buckets' },
  tea: { front: 'tea', sign: 9, goods: 'crates' }, copyshop: { front: 'books', sign: 10 }, craft: { front: 'cloth', sign: 11, goods: 'baskets', hang: 'cloths' }, shoes: { front: 'cloth', sign: 12, goods: 'sandals' }, travel: { front: 'office', sign: 13 }, tailor: { front: 'cloth', sign: 15 }, fruit: { front: 'general', sign: 3, goods: 'fruit', hang: 'garland' },
};
const FILL = ['general', 'sari', 'tea', 'medical', 'fruit', 'hardware', 'shoes', 'bakery', 'travel', 'books', 'tailor'];

/** Soft light: how much of the sky each corner sees, and what light the walls and the road throw back to it, worked out
 *  beforehand (tools/bake_ride_light.mjs) and only looked up here. It dims the sky's light, not the sun's. */
export function softLight(m: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float sky; varying float vSky;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSky = sky;');
    sh.fragmentShader = 'varying float vSky;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float s = smoothstep(0.0, 0.95, vSky); vec3 k = mix(vec3(0.34, 0.285, 0.255), vec3(1.7, 1.72, 1.77), s); if (vColor.r > 1.2) k = max(k, vec3(1.25, 1.12, 0.95)); reflectedLight.indirectDiffuse *= k; reflectedLight.directDiffuse *= 0.85 + 0.15 * s; }   // (a shop is lit from inside)');
  };
  m.customProgramCacheKey = () => 'soft-light'; return m;
}

export interface RideStreet { group: THREE.Group; /** the parked scooters, to steer round */ parked: { x: number; z: number }[]; stats: { houses: number; bays: number; tris: number; calls: number; ms: number } }

/** Builds it, a little at a time (a phone's sheet is half the size each way). */
export function* buildRideStreet(d: PanjimData, g: Ground, houses: Building[], phone: boolean, light: Uint8Array | null = null): Generator<void, RideStreet> {
  const t0 = performance.now(), group = new THREE.Group(); group.name = 'ride street';
  const map = yield* drawAtlas(phone ? 0.5 : 1);
  const solidMat = softLight(new THREE.MeshLambertMaterial({ map, vertexColors: true })), cutMat = softLight(new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  const bags = new Map<number, [Bag, Bag]>(), bag = (s: number) => { const k = Math.floor(s / 65); let b = bags.get(k); if (!b) bags.set(k, b = [new Bag(), new Bag()]); return b; };
  const shops = (d as unknown as { shops: [string, string, number, number][] }).shops.map(s => ({ kind: s[1], x: s[2] * T, z: s[3] * T, used: false })).filter(s => TRADE[s.kind] && onLine(s.x, s.z).d < 24);
  const C = (h: number) => new THREE.Color(h), TRIM = C(0xfbf6ea), STONE = C(0xcfc6b6), GREY = C(0xaaa79f), TILE = C(0xffffff);
  let nh = 0, nb = 0, fill = 0;
  for (const h of houses) {
    if (!rideHouse(h.p)) continue; nh++;
    const own = C(rideColour(h.p)), old = h.top - h.base < 9.5, seed = Math.round(h.p[0][0] * 7 + h.p[0][1] * 13);
    for (const f of fronts(h.p)) {
      if (f.L < 5) continue; const [solid, cut] = bag(f.s), w = new Wall(f, solid, cut), mid = w.at(f.L / 2, 0, 0);
      const road = g.groundAt(mid[0], mid[2]) + STREET + KERB, y0 = Math.max(road + 0.02, Math.min(h.base, road + 0.5)), H = h.top - y0, n = Math.max(1, Math.round(H / 3.4)), sh = H / n, bays = Math.max(1, Math.round(f.L / 3.7)), bw = f.L / bays, wall = old || seed % 3 === 0 ? 'worn' : 'plaster';
      const room = Math.max(0.3, Math.min(1.35, f.gap - 0.35));   // how far things may hang out before they are over the road
      // the ends of the skin, the foot of it, and the ground from its foot to the pavement
      const parts = bays > 6 ? Math.round(bays / 4.5) : 1, washOf = (i: number) => { const k = Math.min(parts - 1, Math.floor(i / bays * parts)); return k ? C(WASH[(seed + k * 3) % WASH.length]) : own; };   // (a long block is several owners', each with its own lime-wash)
      for (const [u, a, b, e] of [[0, 0, OUT, 0], [f.L, OUT, 0, bays - 1]] as const) solid.face(w.at(u, y0 - 1, a), w.at(u, y0 - 1, b), w.at(u, h.top, b), w.at(u, h.top, a), uvOf('white'), washOf(e), 0.8);
      w.flat(0, y0 - 1, f.L, y0, OUT, 'white', STONE, 0.8);
      { const m = Math.max(1, Math.round(f.L / 2)); for (let i = 0; i < m; i++) { const u0 = f.L * i / m, u1 = f.L * (i + 1) / m, yy = (u: number, o: number) => { const q = w.at(u, 0, o); return g.groundAt(q[0], q[2]) + STREET + KERB + 0.012; }, P = (u: number, o: number): V3 => { const q = w.at(u, 0, o); return [q[0], yy(u, o), q[2]]; };
        const far = (u: number) => { const q = w.at(u, 0, 0); return Math.max(OUT + 0.02, onLine(q[0], q[2]).d - HALF - 0.2); }; solid.face(P(u0, far(u0)), P(u1, far(u1)), P(u1, OUT), P(u0, OUT), uvOf('paver'), WHITE, 0.72, 1); } }
      const door = bays > 3 ? (seed % bays) : -1;
      for (let i = 0; i < bays; i++) {
        nb++; const wash = washOf(i), b0 = i * bw, b1 = b0 + bw, m = (b0 + b1) / 2, r = (seed * 31 + i * 17) % 100 / 100, p = w.at(m, 0, 0);
        // ---- the ground floor: a shop, a shutter down, or the stair door to the floors above
        const y1 = y0 + sh;
        if (i === door) { w.hole(b0, y0, b1, y1, m - 0.62, y0 + 0.02, m + 0.62, y0 + 2.48, 'door', wall, wash, 0.7); w.flat(m + 0.75, y0 + 1, Math.min(b1 - 0.05, m + 1.5), y0 + 1.75, OUT + 0.015, 'meters'); w.flat(b0 + 0.08, y0 + 0.9, m - 0.72, y0 + 1.9, OUT + 0.012, 'posters'); }
        else {
          let best: typeof shops[number] | null = null, bd = 11; for (const s of shops) { const D = Math.hypot(s.x - p[0], s.z - p[2]); if (!s.used && D < bd) { bd = D; best = s; } }
          if (best) best.used = true; const shut = !best && r < 0.12, trade = TRADE[best ? best.kind : FILL[fill++ % FILL.length]], hw = bw / 2 - 0.28, top = Math.min(y0 + 2.62, y1 - 0.72);
          w.hole(b0, y0, b1, y1, m - hw, y0 + 0.02, m + hw, top, shut ? 'shutter' : trade.front, wall, wash, 0.66, 0.05, shut ? 1 : 1.35);
          w.block(m - hw, y0 - 0.16, m + hw, y0 + 0.02, OUT, OUT + 0.32, 'white', STONE, false);   // a step
          const sg = 'sign' + trade.sign, sh2 = Math.min(0.62, y1 - top - 0.1), dark = C(0x2a2622);
          w.block(m - hw - 0.06, top + 0.06, m + hw + 0.06, top + 0.06 + sh2, OUT, OUT + 0.13, 'white', dark); w.flat(m - hw, top + 0.1, m + hw, top + 0.02 + sh2, OUT + 0.14, sg, WHITE, 1.12);
          if (!shut && r > 0.3 && room > 0.55) {   // an awning, propped out over the pavement, its valance hanging
            const aw = ['awnRed', 'awnGreen', 'awnBlue', 'awnTarp'][(seed + i) % 4], [U0, V0, U1, V1] = uvOf(aw), vm = V0 + (V1 - V0) * 0.25, yt = top + 0.04, yb = top - 0.36, oe = OUT + room;
            cut.face(w.at(m - hw, yb, oe), w.at(m + hw, yb, oe), w.at(m + hw, yt, OUT), w.at(m - hw, yt, OUT), [U0, vm, U1, V1], WHITE, 1.05); cut.face(w.at(m - hw, yb - 0.24, oe), w.at(m + hw, yb - 0.24, oe), w.at(m + hw, yb, oe), w.at(m - hw, yb, oe), [U0, V0, U1, vm], WHITE, 1, 0.92);
            for (const s of [-1, 1]) { const e = m + s * hw; cut.face(w.at(e, yb, OUT), w.at(e, yb, oe), w.at(e, yb, oe), w.at(e, yt, OUT), [U0, vm, U0 + 0.02, V1], WHITE, 0.8); }
          }
          if (!shut && trade.hang) w.flat(m - hw + 0.08, top - 1.12, m - hw + 1.05, top - 0.04, OUT + 0.1, trade.hang, WHITE, 1, 1, true);
          if (!shut && trade.goods && f.gap > 1.1) {   // the goods, on boxes out in front
            const gw = 0.95, o1 = OUT + 0.62; for (const s of hw > 1.35 ? [-1, 1] : [1]) { const a = m + s * (hw - gw / 2) - gw / 2; if (s < 0 && r < 0.5) continue; w.flat(a, y0 - 0.14, a + gw, y0 + 0.78, o1, trade.goods, WHITE, 1.05, 0.9, true); w.flat(a + 0.06, y0 + 0.02, a + gw - 0.06, y0 + 0.98, o1 - 0.26, trade.goods, WHITE, 0.85, 0.8, true); w.block(a + 0.05, y0 - 0.16, a + gw - 0.05, y0 + 0.32, OUT + 0.05, o1 - 0.03, 'white', C(0x7d5f3c), false); }
          }
        }
        // a pier between the bays, washed white on the old houses
        if (i > 0) w.block(b0 - 0.13, y0, b0 + 0.13, old ? h.top - 0.1 : y1 - 0.02, OUT, OUT + 0.06, 'white', old ? TRIM : wash.clone().multiplyScalar(0.93), false);
        // ---- the floors above
        for (let k = 1; k < n; k++) {
          const f0 = y0 + k * sh, f1 = f0 + sh, tall = old || (i + k) % 3 === 0, wy0 = f0 + (tall ? 0.12 : 0.85), wy1 = f1 - 0.45, q = (seed + i * 3 + k * 5) % 7;
          const pic = old ? ['oyster', 'louvre', 'oysterOpen', 'oyster', 'blue', 'louvreOpen', 'oyster'][q] : ['curtain', 'grille', 'curtain', 'louvre', 'grille', 'curtain', 'grille'][q];
          const ww = Math.min(bw / 2 - 0.4, tall ? 0.62 : 0.8);
          w.hole(b0, f0, b1, f1, m - ww, wy0, m + ww, wy1, pic, wall, wash, 0.94);
          if (!old) w.block(m - ww - 0.2, wy1 + 0.06, m + ww + 0.2, wy1 + 0.14, OUT, OUT + Math.min(0.5, room), 'white', GREY);   // the concrete shade over a window
          if (tall && room > 0.45) {   // a balcony: a slab on brackets and a railing round it
            const o1 = OUT + Math.min(0.95, room), a = m - ww - 0.42, b = m + ww + 0.42, rail = old ? (seed % 2 ? 'iron' : 'baluster') : 'iron2', bot = wy0 - 0.12;
            w.block(a, bot, b, bot + 0.12, OUT, o1, 'white', old ? TRIM : GREY); for (const u of [a + 0.15, b - 0.27]) w.block(u, bot - 0.26, u + 0.12, bot, OUT, OUT + (o1 - OUT) * 0.6, 'white', old ? TRIM : GREY);
            const [U0, V0, U1, V1] = uvOf(rail, 1), sc = (U1 - U0) / 3.4; w.flat(a, bot + 0.1, b, bot + 0.98, o1 - 0.03, [U0, V0, U0 + sc * (b - a), V1], WHITE, 1, 1, true);
            for (const u of [a + 0.02, b - 0.02]) cut.face(w.at(u, bot + 0.1, OUT), w.at(u, bot + 0.1, o1 - 0.03), w.at(u, bot + 0.98, o1 - 0.03), w.at(u, bot + 0.98, OUT), [U0, V0, U0 + sc * (o1 - OUT), V1], WHITE, 0.9);
            if (q % 3 === 0) { for (let z = 0; z < 3; z++) { const u = a + 0.2 + z * 0.42; w.block(u, bot + 0.12, u + 0.2, bot + 0.32, o1 - 0.3, o1 - 0.1, 'white', C(0xa8552f), false); w.flat(u - 0.12, bot + 0.3, u + 0.32, bot + 0.78, o1 - 0.2, 'garland', C(z % 2 ? 0x5f9a48 : 0x7fb050), 1, 0.6, true); } }   // pots
          } else if (!old && q % 3 === 1) w.block(m + ww + 0.12, wy0 - 0.1, Math.min(b1 - 0.08, m + ww + 0.82), wy0 + 0.42, OUT, OUT + 0.34, 'ac', WHITE);
          if (old && k === n - 1 && i % 2 === 0) w.flat(b1 - 0.44, f1 - 0.42, b1 - 0.18, f1 - 0.16, OUT + 0.012, 'vent');
        }
      }
      // ---- the ledge at each floor, and what the wall ends in
      for (let k = 1; k < n; k++) w.block(0, y0 + k * sh - 0.12, f.L, y0 + k * sh + 0.03, OUT, OUT + (old ? 0.16 : 0.1), 'white', old ? TRIM : own.clone().lerp(WHITE, 0.45));
      if (old) {   // tiles hanging out over the wall on their rafters' ends
        w.block(0, h.top - 0.26, f.L, h.top - 0.08, OUT, OUT + 0.14, 'white', TRIM); const oe = OUT + Math.min(0.75, room), m = Math.max(1, Math.round(f.L / 3)), uv = uvOf('tiles', 1);
        for (let i = 0; i < m; i++) { const a = f.L * i / m - (i ? 0 : 0.15), b = f.L * (i + 1) / m + (i < m - 1 ? 0 : 0.15), v = uv[1] + (uv[3] - uv[1]) * 0.5; solid.face(w.at(a, h.top - 0.12, oe), w.at(b, h.top - 0.12, oe), w.at(b, h.top + 0.5, -0.6), w.at(a, h.top + 0.5, -0.6), [uv[0], uv[1], uv[2], v], TILE, 1.05); solid.face(w.at(a, h.top - 0.2, OUT), w.at(b, h.top - 0.2, OUT), w.at(b, h.top - 0.14, oe), w.at(a, h.top - 0.14, oe), uvOf('white'), C(0x4a3020), 0.8); w.flat(a, h.top - 0.19, b, h.top - 0.1, oe, 'white', C(0x7a3a26)); }
      } else { w.block(0, h.top - 0.1, f.L, h.top + 0.62, -0.05, OUT + 0.02, 'white', own.clone().lerp(WHITE, 0.25)); w.block(-0.04, h.top + 0.62, f.L + 0.04, h.top + 0.72, -0.12, OUT + 0.12, 'white', TRIM); }
    }
    yield;
  }
  // ---- the road itself: patches from years of digging, a manhole or two, and bunting strung across it
  const P = (s: number, off: number, up: number): V3 => { let run = 0; for (let i = 1; i < LINE.length; i++) { const [ax, az] = LINE[i - 1], [bx, bz] = LINE[i], L = Math.hypot(bx - ax, bz - az); if (s <= run + L || i === LINE.length - 1) { const t = (s - run) / L, dx = (bx - ax) / L, dz = (bz - az) / L, x = ax + (bx - ax) * t - dz * off, z = az + (bz - az) * t + dx * off; return [x, g.groundAt(ax + (bx - ax) * t, az + (bz - az) * t) + STREET + up, z]; } run += L; } return [0, 0, 0]; };
  for (let i = 0; i < 15; i++) { const s = 16 + i * 16 + (i * 37) % 9, o = ((i * 53) % 60) / 10 - 3, a = 0.7 + (i % 4) * 0.5, b = 0.5 + (i % 3) * 0.35, c = C(i % 3 ? 0x3a3a3c : 0x5b5a58); bag(s)[0].face(P(s, o - b, 0.02), P(s + a * 2, o - b * 1.1, 0.02), P(s + a * 2.1, o + b, 0.02), P(s - 0.1, o + b * 0.9, 0.02), uvOf('white'), c); }
  for (const s of [58, 74, 121, 168, 214]) for (let i = 0; i < 8; i++) { const [U0, V0, U1, V1] = uvOf('bunting', 1), y = (t: number) => 5.7 - 1.05 * (1 - (2 * t - 1) ** 2), a = i / 8, b = (i + 1) / 8, A = P(s, -6.2 + a * 12.4, y(a)), B = P(s + 1, -6.2 + b * 12.4, y(b)); bag(s)[1].face([A[0], A[1] - 0.42, A[2]], [B[0], B[1] - 0.42, B[2]], B, A, [U0 + (U1 - U0) * (i % 2) / 2, V0, U0 + (U1 - U0) * (i % 2 + 1) / 2, V1]); }
  // ---- scooters left along the kerbs, nose to the pavement, each its own colour
  const parked: { x: number; z: number }[] = [], poses: THREE.Matrix4[] = [], PAINT = [0xc8322c, 0x2f5f9e, 0xe9e6dc, 0x26282c, 0xd8a02a, 0x7a8a92, 0x5b2a4a];
  for (const s0 of [52, 66, 97, 109, 142, 158, 196, 211, 226]) for (let i = 0; i < 2 + (s0 % 3); i++) { const side = s0 % 2 ? 1 : -1, s = s0 + i * 0.95, p = P(s, side * (HALF - 0.75), 0), q = onLine(p[0], p[2]); if (d.r.some(r => { const f = r[0]; if (d.names[r[4]] === '18th June Road') return false; for (let k = 2; k < f.length; k += 2) { const ax = f[k - 2] * T, az = f[k - 1] * T, vx = f[k] * T - ax, vz = f[k + 1] * T - az, t = Math.max(0, Math.min(1, ((p[0] - ax) * vx + (p[2] - az) * vz) / (vx * vx + vz * vz || 1))); if (Math.hypot(ax + vx * t - p[0], az + vz * t - p[2]) < r[1] / 2 + 2) return true; } return false; })) continue; parked.push({ x: p[0], z: p[2] }); poses.push(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, -Math.atan2(q.dx * side, -q.dz * side) + 0.35 + (i % 2) * 0.12, 0, 'YXZ')), new THREE.Vector3(1.1, 1.1, 1.1))); }
  const pm = parkedScooters(poses, PAINT); group.add(...pm); for (const m of pm) m.castShadow = !phone;
  group.add(blobs(parked.map((p, i) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, new THREE.Euler().setFromRotationMatrix(poses[i], 'YXZ').y, 0)).setPosition(p.x, new THREE.Vector3().setFromMatrixPosition(poses[i]).y + 0.03, p.z))));
  let tris = 0, calls = 0; for (const m of pm) { tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * m.count; calls++; } const all = [...bags.values()].flat(), corners = all.reduce((q, b) => q + b.P.length / 3, 0), lit = !!light && light.length === corners; if (!lit) console.warn('ride street: the stored light does not fit', light?.length, corners); let at = 0;
  for (const b of all) { const nv = b.P.length / 3, m = b.mesh(all.indexOf(b) % 2 ? cutMat : solidMat, !(phone && all.indexOf(b) % 2), lit ? light!.slice(at, at + nv) : new Uint8Array(nv).fill(255)); at += nv; if (m) m.name = all.indexOf(b) % 2 ? 'ride cut' : 'ride solid';
   if (m) { group.add(m); tris += m.geometry.index!.count / 3; calls++; } } yield;
  return { group, parked, stats: { houses: nh, bays: nb, tris, calls, ms: Math.round(performance.now() - t0) } };
}
export { SIGNS };
