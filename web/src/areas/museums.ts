// Goa's private museums, one area each (loaded when you come near): the building in the form its photographs show, on
// its real outline (areas/museumsSpot.ts), a plain "MUSEUM" board over the door, and the people who work there. Each
// one's own name goes on once that museum has agreed; their trail cards are data/themes/museums.json.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AreaContext, AreaInstance } from './types';
import type { Cast } from '../entities/cast';
import { museumsOn } from './museumsSpot';
import { solid, hipRoof, rectOf, rectRoof, skirtRoof, convex, wallUV, goanDetails, windowsLit } from '../world/buildings';
import { facadeMaterial, facadeTexture } from '../world/facade';

type P = [number, number];
const WHITE = 0xf6f2e8;

let facade: THREE.MeshLambertMaterial | null = null;   // (one for every museum: the town's own house fronts)

/** Walls up an outline from y0 to y1, painted `wall` on the sides and `top` on the roof face. */
function walls(p: P[], y0: number, y1: number, wall: number, top: number, house: boolean, base: number): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); geo.translate(0, y0, 0);
  const g = geo.toNonIndexed(); g.computeVertexNormals();
  if (house) wallUV(g, base);
  else { const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01, 0.6); }
  const n = g.attributes.normal, c = new Float32Array(n.count * 3), w = new THREE.Color(wall), side = w.clone().multiplyScalar(0.86), t = new THREE.Color(top);
  for (let i = 0; i < n.count; i++) { const k = n.getY(i) > 0.5 ? t : Math.abs(n.getX(i)) > Math.abs(n.getZ(i)) ? side : w; c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** Blank texture spots on a geometry that has none (so it merges with the rest and shows no house front). */
function blank(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.attributes.position.count; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? 0.6 : 0.01)), 2));
  if (!g.attributes.normal) g.computeVertexNormals(); return g;
}

/** An outline's edges, each with its outward normal (whichever way round the outline was drawn). */
function edges(p: P[]) {
  let a2 = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; a2 += a[0] * b[1] - b[0] * a[1]; }
  const out = a2 > 0 ? -1 : 1;
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    return { i, ax: a[0], az: a[1], L, dx, dz, nx: -dz * out, nz: dx * out, mx: (a[0] + b[0]) / 2, mz: (a[1] + b[1]) / 2, ang: -Math.atan2(dz, dx) };
  });
}
type Edge = ReturnType<typeof edges>[number];

const scaled = (p: P[], s: number): P[] => { const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cz = p.reduce((a, q) => a + q[1], 0) / p.length; return p.map(([x, z]) => [cx + (x - cx) * s, cz + (z - cz) * s]); };

/** A painted board saying MUSEUM (the museum's own name goes here once it has agreed). */
function board(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#f4ecd6'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#7a3a1e'; c.lineWidth = 10; c.strokeRect(8, 8, 496, 112);
  c.fillStyle = '#5a2a14'; c.font = 'bold 74px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MUSEUM', 256, 68);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function build(ctx: AreaContext, id: string): AreaInstance {
  const group = new THREE.Group(); group.name = 'museum ' + id;
  const m = museumsOn(ctx.d).find(q => q.id === id); if (!m) return { group };
  const g = ctx.g, parts: THREE.BufferGeometry[] = [];
  const put = (geo: THREE.BufferGeometry, hex: number, x: number, y: number, z: number, ang = 0) => parts.push(solid(geo.rotateY(ang).translate(x, y, z), hex));
  // how far a point is from the nearest road's edge
  const road = (x: number, z: number) => {
    let best = 1e9;
    for (const s of ctx.segs) {
      if (Math.abs(s.ax - x) > 200 && Math.abs(s.bx - x) > 200) continue;
      const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L));
      best = Math.min(best, Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) - s.half);
    }
    return best;
  };
  const sign = board(), signMat = new THREE.MeshLambertMaterial({ map: sign });
  let door: { x: number; z: number } = { x: m.x, z: m.z };   // where the people stand: by the front door

  for (const b of m.blocks) {
    const p = b.p, gs = p.map(([x, z]) => g.heightAt(x, z)), lo = Math.min(...gs), hi = Math.max(...gs);
    const base = hi - lo <= 8 ? lo + (hi - lo) * 0.5 : hi - 4, top = base + b.h, es = edges(p);
    // the front: the longest side among those nearest a road
    const scored = es.map(e => ({ e, d: road(e.mx, e.mz) })), dmin = Math.min(...scored.map(s => s.d));
    const front: Edge = scored.filter(s => s.d < dmin + 6).sort((a, c) => c.e.L - a.e.L)[0].e;
    door = { x: front.mx + front.nx * 4, z: front.mz + front.nz * 4 };
    const roofCol = new THREE.Color(b.roof ?? 0xb0503a);
    const signAt = (y: number, w: number, out = 0.25) => {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), signMat);
      s.position.set(front.mx + front.nx * out, y, front.mz + front.nz * out); s.rotation.y = Math.atan2(front.nx, front.nz); group.add(s);
    };

    if (b.form === 'house') {
      parts.push(walls(p, lo - 1.5, top, b.wall, b.roof ?? 0xb0503a, true, base));
      // the roof: a real hip roof on a near-rectangle, a hip over other simple shapes, a band of tiles round the rest
      const rc = rectOf(p);
      if (rc) parts.push(rectRoof(rc, top, 'hip', roofCol, new THREE.Color(b.wall), 0));
      else if (convex(p) && p.length <= 8) parts.push(blank(hipRoof(p, top, Math.min(3.2, Math.sqrt(p.length) * 1.2), roofCol)));
      else parts.push(skirtRoof(p, top, 7, 3, roofCol));
      if (convex(p) && p.length <= 8) goanDetails(parts, p, base, b.h, b.storeys, false, front.i, roofCol, 7, 99);   // pilasters, cornice, the balcão
      else {
        for (const [x, z] of p) put(new THREE.BoxGeometry(0.6, b.h, 0.6), b.trim ?? WHITE, x, base + b.h / 2, z);   // pilasters at every corner
        for (const e of es) {
          put(new THREE.BoxGeometry(e.L + 0.5, 0.4, 0.45), b.trim ?? WHITE, e.mx + e.nx * 0.18, top - 0.22, e.mz + e.nz * 0.18, e.ang);   // cornice
          put(new THREE.BoxGeometry(e.L + 0.2, 0.7, 0.3), 0x8c7a68, e.mx + e.nx * 0.1, base + 0.35, e.mz + e.nz * 0.1, e.ang);            // plinth
          if (b.storeys >= 2) put(new THREE.BoxGeometry(e.L + 0.2, 0.25, 0.3), b.trim ?? WHITE, e.mx + e.nx * 0.12, base + b.h / 2, e.mz + e.nz * 0.12, e.ang);   // the band between the floors
        }
      }
      // the frontão over the middle of the front: a gable rising above the cornice, edged in white, a round vent
      {
        const W = Math.min(9, front.L * 0.32), H = Math.min(3, W * 0.36), x = front.mx + front.nx * 0.3, z = front.mz + front.nz * 0.3;
        const tri = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, H)]);
        const gable = new THREE.ExtrudeGeometry(tri, { depth: 0.5, bevelEnabled: false }).translate(0, 0, -0.25);
        put(gable, b.wall, x, top - 0.1, z, front.ang);
        const L = Math.hypot(W / 2, H), a = Math.atan2(H, W / 2);
        for (const sd of [-1, 1]) {
          const bar = new THREE.BoxGeometry(L + 0.3, 0.3, 0.6).rotateZ(-sd * a).translate(sd * W / 4, H / 2, 0);
          put(bar, b.trim ?? WHITE, x, top - 0.1, z, front.ang);
        }
        put(new THREE.CylinderGeometry(0.45, 0.45, 0.62, 16).rotateX(Math.PI / 2), 0x2a2220, x, top + H * 0.38, z, front.ang);
        put(new THREE.BoxGeometry(0.35, 0.9, 0.35), b.trim ?? WHITE, x, top + H + 0.3, z);
      }
      signAt(base + Math.min(b.h - 1, b.storeys >= 2 ? b.h / 2 + 0.9 : 3.0), Math.min(4.5, front.L * 0.4), 0.3);
    } else if (b.form === 'brickship') {
      // narrow at the foot, a white band, then the brick hull leaning out to the full outline at the top
      const lower = scaled(p, 0.8);
      parts.push(walls(lower, lo - 1.5, base + 3.2, b.wall, b.wall, false, base));
      parts.push(walls(scaled(p, 0.96), base + 3.2, base + 3.65, b.trim ?? WHITE, b.trim ?? WHITE, false, base));
      {
        const A = scaled(p, 0.88), B = p, y0 = base + 3.65, y1 = top, pos: number[] = [];
        for (let i = 0; i < p.length; i++) {
          const j = (i + 1) % p.length;
          pos.push(A[i][0], y0, A[i][1], A[j][0], y0, A[j][1], B[j][0], y1, B[j][1], A[i][0], y0, A[i][1], B[j][0], y1, B[j][1], B[i][0], y1, B[i][1]);
        }
        for (const [a, c, d] of THREE.ShapeUtils.triangulateShape(B.map(([x, z]) => new THREE.Vector2(x, z)), [])) pos.push(B[a][0], y1, B[a][1], B[c][0], y1, B[c][1], B[d][0], y1, B[d][1]);
        const hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        // faces outward / up whichever way round the outline goes
        const ps = hull.attributes.position, cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length;
        for (let i = 0; i < ps.count; i += 3) {
          const v = [0, 1, 2].map(k => new THREE.Vector3(ps.getX(i + k), ps.getY(i + k), ps.getZ(i + k)));
          const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])), mid = v[0].clone().add(v[1]).add(v[2]).divideScalar(3);
          const flat = Math.abs(v[0].y - v[1].y) < 1e-3 && Math.abs(v[1].y - v[2].y) < 1e-3;
          if (flat ? n.y < 0 : n.x * (mid.x - cx) + n.z * (mid.z - cz) < 0) { ps.setXYZ(i + 1, v[2].x, v[2].y, v[2].z); ps.setXYZ(i + 2, v[1].x, v[1].y, v[1].z); }
        }
        hull.computeVertexNormals();
        const hg = solid(hull, b.wall), nn = hg.attributes.normal, cc = hg.attributes.color as THREE.BufferAttribute, rc = new THREE.Color(0x5c6a60);   // (its roof: grey-green sheets)
        for (let i = 0; i < nn.count; i++) if (nn.getY(i) > 0.9) cc.setXYZ(i, rc.r, rc.g, rc.b);
        parts.push(hg);
      }
      // the dark green rail round the top, and round porthole windows along the hull
      for (const e of es) {
        put(new THREE.BoxGeometry(e.L, 0.9, 0.25), 0x2e5a4c, e.mx - e.nx * 0.1, top + 0.45, e.mz - e.nz * 0.1, e.ang);
        if (e.L < 8) continue;
        const n = Math.floor((e.L - 4) / 6) + 1;
        for (let k = 0; k < n; k++) {
          const t = (k - (n - 1) / 2) * 6, x = e.mx + e.dx * t - e.nx * 0.45, z = e.mz + e.dz * t - e.nz * 0.45, y = base + 6.9;
          const face = Math.atan2(e.nx, e.nz);
          put(new THREE.CylinderGeometry(1.0, 1.0, 0.3, 18).rotateX(Math.PI / 2), b.trim ?? WHITE, x + e.nx * 0.2, y, z + e.nz * 0.2, face);
          put(new THREE.CylinderGeometry(0.78, 0.78, 0.32, 18).rotateX(Math.PI / 2), 0x23303a, x + e.nx * 0.28, y, z + e.nz * 0.28, face);
        }
      }
      // the entrance under the white band, with its board above
      { const lf = edges(lower).sort((a, c) => Math.hypot(a.mx - front.mx, a.mz - front.mz) - Math.hypot(c.mx - front.mx, c.mz - front.mz))[0];
        put(new THREE.BoxGeometry(2.4, 2.6, 0.3), 0x3a2618, lf.mx + lf.nx * 0.12, base + 1.3, lf.mz + lf.nz * 0.12, lf.ang);
        const s = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), signMat); s.position.set(front.mx + front.nx * 0.35, base + 3.42, front.mz + front.nz * 0.35); s.rotation.y = Math.atan2(front.nx, front.nz); group.add(s); }
    } else if (b.form === 'whitecube') {
      // sharp white walls, a parapet, tall pointed openings along the ground floor, narrow slit windows above
      parts.push(walls(p, lo - 1.5, top, b.wall, 0xd8d6d0, false, base));
      for (const e of es) {
        put(new THREE.BoxGeometry(e.L + 0.3, 0.9, 0.3), b.wall, e.mx - e.nx * 0.05, top + 0.45, e.mz - e.nz * 0.05, e.ang);
        if (e.L < 6) continue;
        const n = Math.floor((e.L - 3) / 5.5) + 1;
        for (let k = 0; k < n; k++) {
          const t = (k - (n - 1) / 2) * 5.5, x = e.mx + e.dx * t + e.nx * 0.06, z = e.mz + e.dz * t + e.nz * 0.06;
          if (e === front || k % 2 === 0) {   // a pointed opening: a dark slot and its pointed head
            put(new THREE.BoxGeometry(1.9, 3.0, 0.2), 0x283038, x, base + 1.5, z, e.ang);
            put(new THREE.BoxGeometry(1.34, 1.34, 0.2).rotateZ(Math.PI / 4), 0x283038, x, base + 3.0, z, e.ang);
          }
          put(new THREE.BoxGeometry(0.5, 4.2, 0.2), 0x2c343c, x + e.dx * 1.4, base + 7.0, z + e.dz * 1.4, e.ang);   // a slit window above
        }
      }
      signAt(base + 5.0, Math.min(5, front.L * 0.5), 0.12);
      // the sculpture garden in front: a rusted ring on its edge, a stack of clay pots, a tall blue wave
      const sx = front.mx + front.nx * 7, sz = front.mz + front.nz * 7;
      const spot = (t: number) => ({ x: sx + front.dx * t, z: sz + front.dz * t });
      for (const [t, kind] of [[-6, 0], [0, 1], [6, 2]] as [number, number][]) {
        const q = spot(t); if (road(q.x, q.z) < 1.5) continue;
        const y = g.heightAt(q.x, q.z);
        if (kind === 0) put(new THREE.TorusGeometry(1.6, 0.28, 10, 28), 0x9a4a24, q.x, y + 1.9, q.z, front.ang);
        else if (kind === 1) for (let k = 0; k < 5; k++) put(new THREE.CylinderGeometry(0.5 - k * 0.04, 0.38, 0.7, 12), 0xb8643a, q.x, y + 0.35 + k * 0.68, q.z);
        else put(new THREE.BoxGeometry(0.4, 3.8, 1.6).rotateZ(0.35), 0x2f78b8, q.x, y + 1.8, q.z, front.ang);
        put(new THREE.BoxGeometry(2.2, 0.3, 2.2), 0xd8d2c4, q.x, y + 0.1, q.z, front.ang);
      }
    } else {   // pavilion: a big red hall, a low roof, a canopy and a lit board over the front
      parts.push(walls(p, lo - 1.5, top, b.wall, b.roof ?? b.wall, false, base));
      parts.push(blank(hipRoof(p, top, 1.6, roofCol)));
      for (const e of es) put(new THREE.BoxGeometry(e.L + 0.2, 0.5, 0.3), 0xf2d24a, e.mx + e.nx * 0.12, top - 0.3, e.mz + e.nz * 0.12, e.ang);   // a yellow trim under the eaves
      const W = Math.min(12, front.L * 0.6);
      put(new THREE.BoxGeometry(W, 0.25, 3.2).rotateX(-0.12), b.roof ?? 0x8a1c20, front.mx + front.nx * 1.6, base + 3.4, front.mz + front.nz * 1.6, front.ang);   // the canopy
      for (const sd of [-1, 1]) put(new THREE.BoxGeometry(0.25, 3.3, 0.25), 0xe8e4dc, front.mx + front.nx * 3 + front.dx * sd * (W / 2 - 0.3), base + 1.65, front.mz + front.nz * 3 + front.dz * sd * (W / 2 - 0.3));
      put(new THREE.BoxGeometry(W * 0.6, 2.6, 0.2), 0x30383e, front.mx + front.nx * 0.1, base + 1.3, front.mz + front.nz * 0.1, front.ang);   // the glass doors
      signAt(base + 4.9, Math.min(8, front.L * 0.5), 0.4);
      // bulbs round the board (lit at night by the bloom, bright by day)
      const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffe08a }), 40);
      const bw = Math.min(8, front.L * 0.5) + 0.4, bh = bw / 4 + 0.4, mtx = new THREE.Matrix4(); let k = 0;
      for (let i = 0; i < 40; i++) {
        const f = i / 40 * 2 * (bw + bh); let u: number, v: number;
        if (f < bw) { u = f - bw / 2; v = bh / 2; } else if (f < bw + bh) { u = bw / 2; v = bh / 2 - (f - bw); } else if (f < 2 * bw + bh) { u = bw / 2 - (f - bw - bh); v = -bh / 2; } else { u = -bw / 2; v = -bh / 2 + (f - 2 * bw - bh); }
        mtx.makeTranslation(front.mx + front.nx * 0.5 + front.dx * u, base + 4.9 + v, front.mz + front.nz * 0.5 + front.dz * u); bulbs.setMatrixAt(k++, mtx);
      }
      group.add(bulbs);
    }
  }
  const merged = parts.length ? mergeGeometries(parts.map(q => q.index ? q.toNonIndexed() : q)) : null;   // (none where the map has no building)
  if (merged) {
    facade ??= facadeMaterial(facadeTexture(), windowsLit);
    const mesh = new THREE.Mesh(merged, facade); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  }
  const cast = PEOPLE[id]?.map((c, i) => ({ ...c, workAt: { x: door.x + (i ? 3 : -3), z: door.z + (i ? 2 : -1) } }));
  return { group, cast };
}

/** The people of each museum: two each, their own. */
const PEOPLE: Record<string, Cast[]> = {
  torda: [
    { name: 'Mr. Sebastian Pereira', job: 'guide, museum of Goan houses', outfit: 'shirt', top: 0xe8dcc0, bottom: 0x4a4038, hair: 'grey', skin: 1, prop: 'none', old: true, hint: 'precise',
      lines: ['This building is shaped like a ship, patrao. Goan houses also sailed in: ideas from Portugal, from the Deccan, from the Gulf.', 'See the balcão models inside? Every Goan house had one, to sit and watch the whole village go by.', 'Oyster-shell windows, men! Before glass, we used shells, thin like paper. The light comes in soft soft.'] },
    { name: 'Clara Noronha', job: 'art student, sketching house fronts', outfit: 'kurta', top: 0x3a8a9a, bottom: 0xf0e8d8, hair: 'long', skin: 1, prop: 'bag', hint: 'chatty',
      lines: ['Every Sunday I come to draw the old house fronts. No two are the same colour, men.', 'Those round windows up there are like a ship\'s portholes. Inside it is cool like anything.', 'The road goes round both sides of this building, patrao. It stands on its own little island!'] },
  ],
  pilerne: [
    { name: 'Ms. Tanya Sequeira', job: 'curator, contemporary art museum', outfit: 'kurta', top: 0x1e1e22, bottom: 0x1e1e22, hair: 'bun', skin: 1, prop: 'phone', hint: 'precise',
      lines: ['No permanent collection here, patrao. Every few months the whole museum changes: new artists, new ideas.', 'Art is not only for city people, men. Fishermen\'s children come here for workshops on Saturdays.', 'Walk through the sculpture garden. Some you can touch. Not all! Ask me first.'] },
    { name: 'Rohan Kamat', job: 'artist in residence', outfit: 'tee', top: 0xd8d0c0, bottom: 0x3a4a6a, hair: 'black', skin: 2, prop: 'none', hint: 'chatty',
      lines: ['I am making boats out of old coir rope. Goa\'s whole story is boats, no?', 'Paint on my hands since morning. My mother will shout when I reach home.', 'The building is so white, the sun bounces off it. Bring dark glasses, patrao.'] },
  ],
  saopedro: [
    { name: 'Dona Filomena', job: 'of the family that keeps the manor house', outfit: 'frock', top: 0x2a4a7a, bottom: 0x2a4a7a, hair: 'grey', skin: 0, prop: 'cane', old: true, hint: 'kind',
      lines: ['This house has stood since the fifteen hundreds, patrao. The same family, all along.', 'There is a chapel inside. Houses like this had their own: mass at home, imagine!', 'Careful on the stairs, child. The wood is older than your great-great-grandfather.'] },
    { name: 'Agnelo', job: 'caretaker and gardener', outfit: 'shirt', top: 0x6a8a4a, bottom: 0x4a4038, hair: 'cap', skin: 2, prop: 'none', hint: 'grumpy',
      lines: ['Every monsoon I check every tile on this roof. One crack, and the rain comes in.', 'The mango tree in the garden is older than me. Come in May, sweet sweet mangoes.', 'From upstairs you can see the river and Divar across. Best view, men. Don\'t touch the plants.'] },
  ],
  'oldgoa-art': [
    { name: 'Sister Margarida', job: 'guide, museum of Christian art', outfit: 'cassock', top: 0xf6f4ee, bottom: 0xf6f4ee, hair: 'cap', skin: 1, prop: 'none', old: true, hint: 'kind',
      lines: ['Silver, ivory, carved wood: all made by Goan hands, patrao, for the churches of Old Goa.', 'This convent was once among the biggest in Asia. The nuns lived behind these high walls.', 'Speak softly inside, no? The old things like quiet.'] },
    { name: 'Vasco Mascarenhas', job: 'restorer of old statues', outfit: 'shirt', top: 0xf0ece0, bottom: 0x5a5040, hair: 'black', skin: 1, prop: 'bag', hint: 'precise',
      lines: ['One statue I clean for months. One small brush, very slowly. Patience, men!', 'Termites are my enemy. They eat old wood like cake.', 'The gold on these altars is real, patrao. Thin like a leaf, but real.'] },
  ],
  'oldgoa-wax': [
    { name: 'Kunal Naik', job: 'guide, wax museum', outfit: 'tee', top: 0xc8302a, bottom: 0x2b2b33, hair: 'black', skin: 2, prop: 'none', hint: 'chatty',
      lines: ['Come, patrao, meet the famous people! All wax, but don\'t tell them.', 'In the hot months we keep it cool inside, otherwise all the noses start dripping. Wax noses!', 'The Last Supper is inside, all in wax. Takes your breath away, men.'] },
    { name: 'Mrs. Shirodkar', job: 'at the ticket counter', outfit: 'sari', top: 0x7a2a6a, bottom: 0x7a2a6a, hair: 'bun', skin: 1, prop: 'none', hint: 'precise',
      lines: ['Ticket here, patrao. Children half price.', 'Selfie with the cricketers, that is what everybody wants.', 'Churches in the morning, this in the afternoon. Full day plan, no?'] },
  ],
  'candolim-wax': [
    { name: 'Ajay Gawas', job: 'sculptor\'s helper, wax museum', outfit: 'tee', top: 0x2b2b33, bottom: 0x3a4a6a, hair: 'black', skin: 2, prop: 'none', hint: 'chatty',
      lines: ['One face takes three months to make, patrao. Every hair put in one by one!', 'At night the lights come on outside. Looks like a carnival, men.', 'Shake hands with the wax people, but gently. Their fingers are not so strong.'] },
    { name: 'Leena', job: 'usher, wax museum', outfit: 'uniform', top: 0xc0262c, bottom: 0x2b2b33, hair: 'long', skin: 1, prop: 'phone', hint: 'kind', shift: 'evening',
      lines: ['Smile for the photo, patrao! Stand next to the film star, nobody will know.', 'Tourists from Delhi, Bombay, Russia, all come here after the beach.', 'It is cool inside. Better than standing in the Calangute sun, no?'] },
  ],
  loutolim: [
    { name: 'Bab Xavier', job: 'village guide, open-air museum', outfit: 'shirt', top: 0xf0e8d0, bottom: 0x6a5a3a, hair: 'straw', skin: 2, prop: 'cane', old: true, hint: 'chatty',
      lines: ['This whole hillside is an old Goan village, patrao: the fisherman, the potter, the toddy tapper, all of them.', 'See the big foot cut in the rock? Stand on it with a good heart, they say, and your wish comes true.', 'In the old days no fridge, no gas. Everything by hand. Come, I\'ll show you.'] },
    { name: 'Rita Gaonkar', job: 'potter', outfit: 'sari', top: 0xb8643a, bottom: 0xb8643a, hair: 'bun', skin: 2, prop: 'none', hint: 'kind',
      lines: ['Clay from the paddy fields, patrao. My grandmother taught me this wheel.', 'Want to try? Your hands will get dirty, but the pot will be yours.', 'A clay kolso for water: it keeps it cool, better than any fridge.'] },
  ],
  'chandor-mansion': [
    { name: 'Mr. Menino Colaço', job: 'guide, the mansion at Chandor', outfit: 'shirt', top: 0xf6f2e8, bottom: 0x3a3a44, hair: 'bald', skin: 1, prop: 'none', old: true, hint: 'precise',
      lines: ['Two families, two wings, one house, patrao. Each wing shows itself on its own.', 'The ballroom inside has marble floors and glass chandeliers from Europe. Big dances happened here, men.', 'Count the windows along the front. Go on, I will wait.'] },
    { name: 'Aunty Amelia', job: 'of the family, keeps the west wing', outfit: 'frock', top: 0x8a4a6a, bottom: 0x8a4a6a, hair: 'grey', skin: 0, prop: 'none', old: true, hint: 'grumpy',
      lines: ['No photos in this wing, patrao. Please. The family is very particular.', 'Every year I polish the china, piece by piece. It takes me the whole of Lent.', 'Chandor was a capital once, you know. A kingdom\'s, long before the Portuguese came.'] },
  ],
  'chandor-house': [
    { name: 'Mr. Aleixo', job: 'of the family, shows the old house', outfit: 'shirt', top: 0xc8b88a, bottom: 0x4a4038, hair: 'grey', skin: 1, prop: 'none', old: true, hint: 'chatty',
      lines: ['Our house has a secret, patrao: a hiding place, and holes in the wall for guns, from the days of raids.', 'The back of the house is hundreds of years older than the front.', 'Come in, come in. Mind the step, the old floors are of lime.'] },
    { name: 'Ana', job: 'helps in the house', outfit: 'frock', top: 0xe8a0a8, bottom: 0xe8a0a8, hair: 'long', skin: 2, prop: 'basket', hint: 'kind',
      lines: ['At the end I give the visitors a cold kokum. Sweet sweet.', 'Dusting the furniture takes two days. All rosewood, all carved.', 'In the evening the whole village sits out on the balcões and talks, patrao.'] },
  ],
  benaulim: [
    { name: 'Mr. Dias', job: 'guide, museum of the old ways', outfit: 'shirt', top: 0xd8c89a, bottom: 0x5a5040, hair: 'grey', skin: 2, prop: 'none', old: true, hint: 'precise',
      lines: ['Thousands of old things here, patrao: the tools Goans used before the machines came.', 'This is a coconut scraper, this for pounding rice, this the toddy tapper\'s knife. Every house had them.', 'Behind there is a farm. Come, see how the paddy grows.'] },
    { name: 'Savio', job: 'volunteer', outfit: 'tee', top: 0x48b878, bottom: 0x2b2b33, hair: 'black', skin: 2, prop: 'phone', hint: 'chatty',
      lines: ['My grandfather had this same plough! Now it is in a museum, imagine.', 'Old carriages and palanquins are also inside. Rich people were carried, not driven!', 'The beach is just there, patrao. Museum first, swim after.'] },
  ],
  nuvem: [
    { name: 'Mr. Rodrigues', job: 'mechanic, car museum', outfit: 'shirt', top: 0x3a5a8a, bottom: 0x2b2b33, hair: 'black', skin: 2, prop: 'none', old: true, hint: 'grumpy',
      lines: ['Every car here runs, patrao. I start each one once a week so the engine stays happy.', 'That one is older than Goa\'s liberation. Still the first paint.', 'Don\'t touch the chrome, men! Fingerprints I have to polish one by one.'] },
    { name: 'Sunil', job: 'polishes the old cars', outfit: 'tee', top: 0xf2c230, bottom: 0x3a4a6a, hair: 'cap', skin: 2, prop: 'none', hint: 'kind',
      lines: ['There is a vintage car rally in Goa every year. Our cars always go.', 'Beetle, Fiat, Morris... my favourite is the little red one.', 'One day I will own a car like this, patrao. One day!'] },
  ],
  colvale: [
    { name: 'Ms. Pinto', job: 'guide, museum of Goan dress', outfit: 'kurta', top: 0xc8302a, bottom: 0xf6f2e8, hair: 'bun', skin: 1, prop: 'none', hint: 'precise',
      lines: ['Here is the story of Goan dress, patrao: the kunbi sari, the pano bhaju, the ballgowns.', 'This house is hundreds of years old. Every beam was put right again, one by one.', 'The kunbi sari, red and white checks: the Kunbi women of Goa wore it first.'] },
    { name: 'Joel', job: 'tailor', outfit: 'shirt', top: 0xf6f2e8, bottom: 0x3a3a44, hair: 'black', skin: 1, prop: 'none', hint: 'chatty',
      lines: ['Every stitch on these old dresses was by hand. No machine!', 'Colvale is quiet, patrao, but people come from all over the world for this.', 'Our grandmothers wore the pano bhaju for weddings. Now only here, and at Carnival.'] },
  ],
};
