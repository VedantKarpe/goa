// Goa's railways, from OpenStreetMap: the Konkan Railway down the coast (Pernem, Thivim, Karmali, Madgaon, Canacona,
// through its tunnels and over the Zuari bridge) and the old line from Vasco through Madgaon and Kulem up the ghats past
// Dudhsagar to Castle Rock. Broad gauge track (rails 1.676 m apart) on a bed of ballast with concrete sleepers, raised on
// embankments, carried on bridges over the rivers and valleys, into the hills through tunnel portals; platforms and the
// station's name board at each station. And trains on them: the Vande Bharat (Mumbai to Madgaon), long-distance expresses
// of red LHB coaches, the Tejas with its glass-roofed last coach, the blue coaches of the old passenger trains, the
// Konkan's roll-on trains of lorries, and iron-ore goods trains grinding up the ghats. No timetable: when you are near a
// line and none is coming, one from out of sight is sent your way, so a train passes every few minutes wherever you wait.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PanjimData, Ground } from './data';
import { T } from './data';

interface RailData { tracks: { p: [number, number][]; b: 0 | 1; t: 0 | 1; m: 0 | 1; n: string | null; k: 0 | 1 }[]; routes: [number, number][][]; stations: { n: string; p: [number, number] }[] }
interface Route { x: Float32Array; z: Float32Array; s: Float32Array; len: number; stops: { s: number; name: string }[] }
interface Car { obj: THREE.Object3D; len: number }
/** `s`: the front, `dir` the way it runs along its route; `runs`: the routes it may take and its speed there; `cap`: held to this speed (a train ahead);
 *  `at`: the stop it has just served; `sent`: on its way past the player; `seen`: some of it is drawn; `last`: when it last came by. */
interface Train { kind: string; route: Route; runs: [number, number][]; s: number; dir: 1 | -1; v: number; vmax: number; cap: number; cars: Car[]; len: number; wait: number; at: number; turn: boolean; major: boolean; sent: boolean; seen: boolean; last: number }

const GAUGE = 1.676, BED = 4.6, STEP = 5;   // metres: rails apart, ballast top width, sample spacing along the line
const SIGHT = 3400;   // the line is built 3.2 km round you: a train further off is not seen

export class Railways {
  readonly group = new THREE.Group();
  private hcell = new Map<number, number>();          // the rail height, by 10 m cell (trains read it)
  private routes: Route[] = [];
  private trains: Train[] = [];
  private toLocal: (lat: number, lon: number) => [number, number];
  private ready = false;
  private trainMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  constructor(private d: PanjimData, private g: Ground) {
    this.group.name = 'railways';
    const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
    this.toLocal = (lat, lon) => [(lon - clon) * kx + d.W * T / 2, (clat - lat) * ky + d.H * T / 2];
  }

  private inside(x: number, z: number, pad = 0) { return x > -pad && z > -pad && x < this.d.W * T + pad && z < this.d.H * T + pad; }
  private key(x: number, z: number) { return Math.floor(x / 10) * 100003 + Math.floor(z / 10); }
  /** The top of the rails at (x, z) where the track there is built, else null. */
  private railMaybe(x: number, z: number): number | null {
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = this.hcell.get(this.key(x + a * 10, z + b * 10)); if (h !== undefined) return h; }
    return null;
  }
  /** The top of the rails at (x, z): from the track built there, else the ground. */
  railAt(x: number, z: number): number {
    return this.railMaybe(x, z) ?? (this.inside(x, z) ? this.g.groundAt(x, z) + 1.1 : -999);
  }

  /** The ground past this piece (the neighbouring blocks, once loaded; null where nothing is there yet). Set by main. */
  outside: ((x: number, z: number) => number | null) | null = null;
  private ground(x: number, z: number): number | null { return this.inside(x, z) ? this.g.groundAt(x, z) : (this.outside?.(x, z) ?? null); }

  // the lines, cut into squares of 800 m built as the ground under them is there (here, and in the neighbouring
  // blocks as they load: the Konkan line runs along the edge between pieces for kilometres)
  private tracks: { q: [number, number][]; b: boolean; t: boolean }[] = [];
  private chunks = new Map<number, { cx: number; cz: number; parts: [number, number, number][] }>();
  private stationsLeft: { n: string; x: number; z: number }[] = [];
  private rd: RailData | null = null;
  private tick = 0;
  private mats: THREE.Material[] = [];

  async load() {
    let rd: RailData;
    try { const r = await fetch(`${import.meta.env.BASE_URL}data/railways.json`); if (!r.ok) return; rd = await r.json(); } catch { return; }
    this.rd = rd;
    const PAD = 6000, C = 800;
    for (const tr of rd.tracks) {
      const pts = tr.p.map(([la, lo]) => this.toLocal(la, lo));
      if (!pts.some(([x, z]) => this.inside(x, z, PAD))) continue;
      // points every STEP metres along it
      const q: [number, number][] = [];
      for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / STEP)); for (let k = 0; k < n; k++) q.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
      q.push(pts[pts.length - 1]);
      const ti = this.tracks.push({ q, b: !!tr.b, t: !!tr.t }) - 1;
      // its runs through each square (overlapping by a point, so the pieces join)
      let start = 0, cell = Math.floor(q[0][0] / C) * 100003 + Math.floor(q[0][1] / C);
      for (let i = 1; i <= q.length; i++) {
        const k = i < q.length ? Math.floor(q[i][0] / C) * 100003 + Math.floor(q[i][1] / C) : NaN;
        if (k !== cell) {
          const end = Math.min(q.length - 1, i);
          if (this.inside(q[start][0], q[start][1], PAD)) { const ch = this.chunks.get(cell) ?? this.chunks.set(cell, { cx: (Math.floor(q[start][0] / C) + 0.5) * C, cz: (Math.floor(q[start][1] / C) + 0.5) * C, parts: [] }).get(cell)!; ch.parts.push([ti, start, end]); }
          start = i; cell = k;
        }
      }
    }
    const bedMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    bedMat.onBeforeCompile = sh => {   // the sleepers across the ballast, every 0.6 m (uv.x runs along the line in metres)
      sh.vertexShader = 'varying vec2 vRu;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vRu = uv;');
      sh.fragmentShader = 'varying vec2 vRu;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (vRu.y > 5.0) { float lat = vRu.y - 10.0, sl = step(0.62, fract(vRu.x / 0.6)) * step(abs(lat), 1.3);
          float grit = fract(sin(dot(floor(vRu * 9.0), vec2(12.9, 78.2))) * 43758.5);
          diffuseColor.rgb *= 0.86 + 0.22 * grit; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.6, 0.56), sl); }`);
    };
    bedMat.customProgramCacheKey = () => 'rail-bed';
    this.mats = [bedMat, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), new THREE.MeshLambertMaterial({ vertexColors: true })]; bedMat.side = THREE.DoubleSide;   // (the bed's top and one of its banks are wound facing down: one-sided, all Goa's ballast was invisible)
    for (const st of rd.stations) { const [x, z] = this.toLocal(st.p[0], st.p[1]); if (this.inside(x, z, PAD)) this.stationsLeft.push({ n: st.n, x, z }); }
    // the routes trains run on (the whole line, also past this map: a train out of sight keeps running)
    for (const r of rd.routes) {
      const n = r.length, x = new Float32Array(n), z = new Float32Array(n), s = new Float32Array(n);
      for (let i = 0; i < n; i++) { [x[i], z[i]] = this.toLocal(r[i][0], r[i][1]); if (i) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); }
      const route: Route = { x, z, s, len: s[n - 1], stops: [] };
      for (const st of rd.stations) { const [sx, sz] = this.toLocal(st.p[0], st.p[1]); let best = 1e9, bs = 0; for (let i = 0; i < n; i += 1) { const dd = Math.hypot(x[i] - sx, z[i] - sz); if (dd < best) { best = dd; bs = s[i]; } } if (best < 250) route.stops.push({ s: bs, name: st.n }); }
      route.stops.sort((a, b) => a.s - b.s);
      this.routes.push(route);
    }
    this.makeTrains();
    this.ready = true;
  }

  /** Build one square of line, if the ground under all of it (and what its heights lean on) is there. */
  private buildChunk(ch: { parts: [number, number, number][] }): boolean {
    const gcache = new Map<number, (number | null)[]>();
    const grOf = (ti: number) => { let a = gcache.get(ti); if (!a) gcache.set(ti, a = new Array(this.tracks[ti].q.length).fill(undefined)); return a; };
    const gAt = (ti: number, i: number): number | null => { const a = grOf(ti); if (a[i] === undefined) { const [x, z] = this.tracks[ti].q[i]; a[i] = this.ground(x, z); } return a[i]; };
    for (const [ti, i0, i1] of ch.parts) {
      const tr = this.tracks[ti], n = tr.q.length;
      if (tr.b || tr.t) { if (gAt(ti, 0) === null || gAt(ti, n - 1) === null) return false; }
      for (let i = Math.max(0, i0 - 6); i <= Math.min(n - 1, i1 + 6); i++) if (!tr.t && gAt(ti, i) === null) return false;
    }
    const bed: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [], conc: THREE.BufferGeometry[] = [];
    for (const [ti, i0, i1] of ch.parts) {
      const tr = this.tracks[ti], n = tr.q.length;
      // the height of the rails: on the ground, eased along the line so it climbs evenly (a train cannot follow every
      // bump), never into it (up on its bank); on a bridge or in a tunnel, a straight run between its two ends
      const h: number[] = [], gr: number[] = [];
      for (let i = i0; i <= i1; i++) {
        const gi = tr.t ? 0 : gAt(ti, i)!;
        if (tr.b || tr.t) { const h0 = gAt(ti, 0)! + 1.1, h1 = gAt(ti, n - 1)! + 1.1; h.push(h0 + (h1 - h0) * i / Math.max(1, n - 1)); }
        else { let s = 0, c = 0; for (let k = -6; k <= 6; k++) { const j = Math.min(n - 1, Math.max(0, i + k)), v = gAt(ti, j); if (v !== null) { s += v; c++; } } h.push(Math.max(s / c, gi) + 1.1); }
        gr.push(tr.b ? gAt(ti, i) ?? h[h.length - 1] - 1.1 : gi);
      }
      const q = tr.q.slice(i0, i1 + 1);
      for (let i = 0; i < q.length; i++) this.hcell.set(this.key(q[i][0], q[i][1]), h[i]);
      if (tr.t) {   // a tunnel: nothing to see but its two portals (the line runs inside the hill)
        if (i0 === 0 && n > 1) this.portal(conc, tr.q[0], tr.q[1], h[0]);
        if (i1 === n - 1 && n > 1) this.portal(conc, tr.q[n - 1], tr.q[n - 2], h[h.length - 1]);
        continue;
      }
      this.ribbon(bed, steel, conc, q, h, gr, tr.b);
    }
    [bed, steel, conc].forEach((list, k) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list)!, this.mats[k]); m.receiveShadow = true; m.castShadow = k > 0; this.group.add(m); });
    return true;
  }

  /** The ballast bed (with its bank down to the ground, or a bridge deck on piers), the two rails. */
  private ribbon(bed: THREE.BufferGeometry[], steel: THREE.BufferGeometry[], conc: THREE.BufferGeometry[], q: [number, number][], h: number[], gr: number[], bridge: boolean) {
    const P: number[] = [], C: number[] = [], U: number[] = [], R: number[] = [], RC: number[] = [];
    let along = 0;
    const ballast = [0.42, 0.39, 0.36], bank = [0.45, 0.33, 0.25], deck = [0.52, 0.49, 0.45];
    for (let i = 1; i < q.length; i++) {
      const [ax, az] = q[i - 1], [bx, bz] = q[i], L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L;
      const ya = h[i - 1] - 0.35, yb = h[i] - 0.35, a0 = along, a1 = along + L; along = a1;
      const quad = (p: number[][], col: number[], uv: number[][]) => { for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...p[k]); C.push(...col); U.push(...uv[k]); } };
      const w = BED / 2;
      // the top of the bed (sleepers drawn on it)
      quad([[ax - nx * w, ya, az - nz * w], [bx - nx * w, yb, bz - nz * w], [bx + nx * w, yb, bz + nz * w], [ax + nx * w, ya, az + nz * w]], bridge && !this.ownBridge(ax, az) ? deck : ballast, [[a0, 10 - w], [a1, 10 - w], [a1, 10 + w], [a0, 10 + w]]);   // (uv.y over 5: the bed's top, sleepers on it)
      if (bridge && this.ownBridge(ax, az)) { /* the viaduct at Dudhsagar has its own model: world/dudhsagarFalls.ts */ }
      else if (bridge) {   // the deck's edges, a parapet each side, a pier every 25 m down to the ground or the river bed
        for (const sd of [-1, 1]) {
          const ex = nx * w * sd, ez = nz * w * sd;
          quad([[ax + ex, ya - 1.6, az + ez], [bx + ex, yb - 1.6, bz + ez], [bx + ex, yb + 0.9, bz + ez], [ax + ex, ya + 0.9, az + ez]], deck, [[0, -100], [0, -100], [0, -100], [0, -100]]);
        }
        // a masonry pier every 20 m down to the ground or the river bed, and between each pair a stone arch under the
        // deck (the old ghat bridges, Dudhsagar's among them, are viaducts of arches)
        if (Math.floor(a1 / 20) !== Math.floor(a0 / 20)) {
          const gb = Math.min(gr[i], this.inside(bx, bz) ? this.g.heightAt(bx, bz) : gr[i]), ht = yb - 1.6 - (gb - 3), ang = -Math.atan2(bz - az, bx - ax);
          if (ht > 1) conc.push(this.col(new THREE.BoxGeometry(3.4, ht, BED + 0.6).rotateY(ang).translate(bx, gb - 3 + ht / 2, bz), 0x857d72));
          if (ht > 6) {   // the arch reaching back to the last pier (its crown just under the deck)
            const ux = (bx - ax) / L, uz = (bz - az) / L, r = 8.3, mx = bx - ux * 10, mz = bz - uz * 10;
            conc.push(this.col(new THREE.TorusGeometry(r, 0.9, 5, 14, Math.PI).scale(1, 0.75, BED / 1.8 / 0.9).rotateY(ang).translate(mx, yb - 1.6 - r * 0.75 + 0.2, mz), 0x7a7268));
          }
        }
      } else {   // the bank, down to the ground each side
        for (const sd of [-1, 1]) {
          const ex = nx * w * sd, ez = nz * w * sd, fx = nx * (w + 2.4) * sd, fz = nz * (w + 2.4) * sd;
          const ga = Math.min(ya - 0.6, gr[i - 1] - 0.3), gb2 = Math.min(yb - 0.6, gr[i] - 0.3);
          quad([[ax + ex, ya, az + ez], [bx + ex, yb, bz + ez], [bx + fx, gb2, bz + fz], [ax + fx, ga, az + fz]], bank, [[0, -100], [0, -100], [0, -100], [0, -100]]);
        }
      }
      // the rails: two steel bars on the sleepers
      for (const sd of [-1, 1]) {
        const o = GAUGE / 2 * sd, ow = 0.05;
        for (const [o1, o2, y1, y2] of [[o - ow, o + ow, 0.5, 0.5], [o - ow, o - ow, 0.36, 0.5], [o + ow, o + ow, 0.5, 0.36]]) {
          for (const k of [0, 1, 2, 0, 2, 3]) {
            const p = [[ax + nx * o1, ya + y1, az + nz * o1], [bx + nx * o1, yb + y1, bz + nz * o1], [bx + nx * o2, yb + y2, bz + nz * o2], [ax + nx * o2, ya + y2, az + nz * o2]][k];
            R.push(...p); RC.push(0.55, 0.55, 0.58);
          }
        }
      }
    }
    if (P.length) { const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gm.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); gm.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); gm.computeVertexNormals(); bed.push(gm); }
    if (R.length) { const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(R, 3)); gm.setAttribute('color', new THREE.Float32BufferAttribute(RC, 3)); gm.computeVertexNormals(); steel.push(gm); }
  }

  private ownBridge(x: number, z: number) { const p = this.g.patch; return !!p && Math.hypot(x - p.ox - 4196, z - p.oz - 2015) < 60; }

  private col(g: THREE.BufferGeometry, hex: number) {
    const gm = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), a = new Float32Array(gm.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    gm.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (gm.attributes.uv) gm.deleteAttribute('uv'); return gm;
  }

  /** A tunnel's mouth: a concrete face with the arched opening dark inside. */
  private portal(conc: THREE.BufferGeometry[], at: [number, number], inward: [number, number], y: number) {
    if (!this.inside(at[0], at[1])) return;
    const ang = Math.atan2(inward[1] - at[1], inward[0] - at[0]), rot = -ang;
    const put = (g: THREE.BufferGeometry, hex: number) => conc.push(this.col(g.rotateY(rot).translate(at[0], y - 0.35, at[1]), hex));
    put(new THREE.BoxGeometry(1.2, 9, 12).translate(0, 4.2, 0), 0x9a968c);                       // the face
    put(new THREE.BoxGeometry(1.3, 6.4, 6).translate(0.1, 3.0, 0), 0x18140f);                     // the opening
    put(new THREE.CylinderGeometry(3, 3, 1.3, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2).translate(0.1, 6.2, 0), 0x18140f);
    put(new THREE.BoxGeometry(1.4, 0.6, 12.4).translate(0, 8.9, 0), 0x7a766c);                   // its coping
  }

  /** Platforms each side of the line and the station's name board (yellow, black letters, as all Indian stations). */
  /** (false: the line there is not built yet, try later) */
  private station(name: string, x: number, z: number, rd: RailData): boolean {
    // the nearest main-line track, and its direction there
    let best = 1e9, ax = 0, az = 0, dx = 1, dz = 0;
    for (const tr of rd.tracks) { if (!tr.m) continue; for (let i = 1; i < tr.p.length; i++) { const [px, pz] = this.toLocal(tr.p[i][0], tr.p[i][1]); const dd = Math.hypot(px - x, pz - z); if (dd < best) { best = dd; const [qx, qz] = this.toLocal(tr.p[i - 1][0], tr.p[i - 1][1]); ax = px; az = pz; const L = Math.hypot(px - qx, pz - qz) || 1; dx = (px - qx) / L; dz = (pz - qz) / L; } } }
    if (best > 300) return true;
    const y0 = this.railMaybe(ax, az); if (y0 === null) return false;
    const y = y0, rot = -Math.atan2(dz, dx), nx = -dz, nz = dx;
    const parts: THREE.BufferGeometry[] = [];
    for (const sd of [-1, 1]) {
      const o = 4.2 * sd;
      parts.push(this.col(new THREE.BoxGeometry(260, 1.0, 5).rotateY(rot).translate(ax + nx * o * 1.6, y - 0.6, az + nz * o * 1.6), 0xb8b0a0));   // the platform
      parts.push(this.col(new THREE.BoxGeometry(260, 0.08, 0.4).rotateY(rot).translate(ax + nx * (o * 1.6 - sd * 2.3), y - 0.06, az + nz * (o * 1.6 - sd * 2.3)), 0xf2c230));   // its yellow edge
      for (let k = -60; k <= 60; k += 15) {   // a shelter's posts and roof down the middle of it
        const cx = ax + dx * k + nx * o * 1.75, cz = az + dz * k + nz * o * 1.75;
        parts.push(this.col(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 6).translate(cx, y + 1.6, cz), 0x5a6a7a));
      }
      parts.push(this.col(new THREE.BoxGeometry(128, 0.2, 4.4).rotateY(rot).translate(ax + nx * o * 1.75, y + 3.35, az + nz * o * 1.75), 0x8a3a2a));
    }
    const m = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true })); m.receiveShadow = m.castShadow = true; this.group.add(m);
    // the name board: yellow, the name in black (in English; the boards carry Konkani, Hindi and English)
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d')!;
    c.fillStyle = '#f5c518'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(3, 3, 506, 122);
    c.fillStyle = '#111'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${name.length > 14 ? 40 : 56}px Arial, sans-serif`; c.fillText(name.toUpperCase(), 256, 66);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    for (const sd of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.75), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      b.position.set(ax + nx * 6.7 * 1.6 * sd + dx * 40, y + 3.4, az + nz * 6.7 * 1.6 * sd + dz * 40); b.rotation.y = rot; this.group.add(b);
      for (const e of [-3, 3]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 5), new THREE.MeshLambertMaterial({ color: 0x222222 })); p.position.set(b.position.x + dx * e, y + 1.6, b.position.z + dz * e); this.group.add(p); }
    }
    return true;
  }

  // ---- trains ----

  private shapes = new Map<string, THREE.BufferGeometry>();
  /** One coach or engine: a box body on bogies, its livery painted on. `nose`: a streamlined front (Vande Bharat). */
  private car(len: number, body: number, band: number, roof: number, opts: { nose?: 0 | 1 | -1; windows?: boolean; open?: boolean; loco?: boolean; stripe?: number; lorry?: number; glass?: boolean } = {}): THREE.Object3D {
    const key = JSON.stringify([len, body, band, roof, opts]), had = this.shapes.get(key);   // (coaches of a kind share one shape)
    if (had) { const m = new THREE.Mesh(had, this.trainMat); m.castShadow = true; return m; }
    const W2 = 3.2, Hb = 3.9, parts: THREE.BufferGeometry[] = [];
    const box = (g: THREE.BufferGeometry, hex: number, x: number, y: number) => parts.push(this.col(g.translate(x, y, 0), hex));
    const bodyLen = len - 0.8;
    if (opts.open) {   // an open wagon heaped with iron ore
      box(new THREE.BoxGeometry(bodyLen, 2.4, W2), body, 0, 1.15 + 1.2);
      box(new THREE.BoxGeometry(bodyLen - 0.6, 0.6, W2 - 0.4), 0x5a2e1e, 0, 3.6);
    } else if (opts.lorry !== undefined) {   // a flat wagon carrying a lorry
      box(new THREE.BoxGeometry(bodyLen, 0.4, W2), body, 0, 1.25);
      box(new THREE.BoxGeometry(bodyLen * 0.62, 2.4, 2.4), opts.lorry, -bodyLen * 0.1, 3.3);
      box(new THREE.BoxGeometry(1.9, 2.1, 2.3), band, bodyLen * 0.3, 2.95); box(new THREE.BoxGeometry(0.5, 0.8, 2.34), 0x141a24, bodyLen * 0.3 + 0.75, 3.4);
      for (const e of [-0.33, -0.2, 0.3]) box(new THREE.BoxGeometry(1, 0.8, 2.3), 0x1c1c1c, bodyLen * e, 1.8);
    } else {
      box(new THREE.BoxGeometry(bodyLen, Hb, W2), body, 0, 1.1 + Hb / 2);
      box(new THREE.BoxGeometry(bodyLen, 0.35, W2 - 0.3), roof, 0, 1.1 + Hb + 0.15);
      box(new THREE.BoxGeometry(bodyLen + 0.02, 0.7, W2 + 0.02), band, 0, 1.1 + (opts.loco ? 1.0 : 0.9));
      if (opts.stripe !== undefined) box(new THREE.BoxGeometry(bodyLen + 0.03, 0.22, W2 + 0.03), opts.stripe, 0, 1.1 + 3.2);
      if (opts.windows !== false) box(new THREE.BoxGeometry(bodyLen - 2, opts.glass ? 1.5 : 0.85, W2 + 0.04), 0x1c2430, 0, 1.1 + (opts.glass ? 2.7 : 2.4));   // a dark band of windows down each side
      if (opts.glass) for (let k = -4; k <= 4; k++) box(new THREE.BoxGeometry(1.8, 0.1, 1.9), 0x3a5a74, k * 2.4, 1.1 + Hb + 0.34);   // glass panes in the roof
      if (opts.nose) {   // the streamlined cab: a long sloping nose, its windscreen dark
        box(new THREE.CylinderGeometry(0.4, W2 / 2, 4.6, 12, 1).rotateZ(-Math.PI / 2 * opts.nose).scale(1, 0.82, 1), body, opts.nose * (bodyLen / 2 + 2.2), 1.1 + 1.6);
        box(new THREE.BoxGeometry(1.6, 1.0, W2 - 0.6).rotateZ(opts.nose * 0.6), 0x141a24, opts.nose * (bodyLen / 2 + 0.6), 1.1 + 3.0);
      }
      if (opts.loco) box(new THREE.BoxGeometry(1.2, 1.0, W2 - 0.6), 0x141a24, bodyLen / 2 - 0.4, 1.1 + 3.0);   // the cab's front windows
    }
    for (const e of [-1, 1]) box(new THREE.BoxGeometry(2.6, 0.9, 2.2), 0x222222, e * (bodyLen / 2 - 3), 0.75);
    const geo = mergeGeometries(parts)!; this.shapes.set(key, geo); const m = new THREE.Mesh(geo, this.trainMat); m.castShadow = true;
    return m;
  }

  private consist(kind: string): Car[] {
    const out: Car[] = [];
    const add = (o: THREE.Object3D, len: number) => { out.push({ obj: o, len }); this.group.add(o); };
    if (kind === 'vande') {   // 8 cars: white with a blue skirt and window band, a streamlined cab at each end
      for (let i = 0; i < 8; i++) add(this.car(23, 0xf4f4f2, 0x2a5aa8, 0xd8dadc, { nose: i === 0 ? 1 : i === 7 ? -1 : 0, stripe: 0x2a5aa8 }), 23);
    } else if (kind === 'lhb') {   // an express: an electric engine and red LHB coaches with a grey band
      add(this.car(20, 0xc8302a, 0xf2f0e8, 0x3a3a3a, { loco: true, windows: false, stripe: 0xf2c230 }), 20);
      for (let i = 0; i < 12; i++) add(this.car(24, 0xb02a2a, 0x8a8a8a, 0x9a9a9a), 24);
    } else if (kind === 'icf') {   // a passenger: a diesel engine and the old blue coaches
      add(this.car(19, 0x2a4a8a, 0xf2c230, 0x2a2a2a, { loco: true, windows: false, stripe: 0xf2f0e8 }), 19);
      for (let i = 0; i < 10; i++) add(this.car(22, 0x23457a, 0xd8d6cc, 0x8a8a8a), 22);
    } else if (kind === 'tejas') {   // the Tejas: orange and grey, the glass-roofed Vistadome at the back
      add(this.car(20, 0xf0ede4, 0xd8582a, 0x3a3a3a, { loco: true, windows: false, stripe: 0xd8582a }), 20);
      for (let i = 0; i < 9; i++) add(this.car(24, 0xe0702a, 0x5a5a5e, 0x9a9a9a, { stripe: 0xf2c230 }), 24);
      add(this.car(24, 0xe0702a, 0x5a5a5e, 0x8a9aa4, { glass: true }), 24);
    } else if (kind === 'roro') {   // the Konkan Railway's roll-on service: loaded lorries riding on flat wagons
      add(this.car(19, 0x2a4a8a, 0xf2c230, 0x2a2a2a, { loco: true, windows: false, stripe: 0xf2f0e8 }), 19);
      const cloth = [0x9a6a3a, 0x3a6a8a, 0x6a7a4a, 0xb0a890, 0x8a3a2a], cab = [0xe07a2a, 0xd8b43a, 0xc83a2a];
      for (let i = 0; i < 16; i++) add(this.car(13.5, 0x4a4038, cab[i % 3], 0, { lorry: cloth[i % 5] }), 13.5);
    } else {   // iron-ore goods: two engines and a long rake of open wagons
      for (let i = 0; i < 2; i++) add(this.car(19, 0x3a4a6a, 0xf2c230, 0x2a2a2a, { loco: true, windows: false }), 19);
      for (let i = 0; i < 24; i++) add(this.car(10.7, 0x6a3a26, 0x6a3a26, 0x6a3a26, { open: true }), 10.7);
    }
    return out;
  }

  private makeTrains() {
    // which runs where: the Konkan line north (route 2) and south to Vasco (route 1); the ghat line past Dudhsagar
    // (route 0), slower; the ore branches (3, 4)
    const konkan = (v: number): [number, number][] => [[2, v], [1, v]], plan: [string, [number, number][], boolean][] = [
      ['vande', konkan(33), true], ['lhb', [...konkan(25), [0, 18]], true], ['icf', [[0, 16], ...konkan(20), [4, 16]], false], ['goods', [[0, 12], [3, 11], [4, 11]], false],
      ['tejas', konkan(30), true], ['roro', konkan(18), true], ['vande', [[1, 33], [2, 33]], true], ['lhb', [[1, 25], [2, 25], [0, 18]], true],
      ['icf', [[4, 16], [0, 16], [1, 20], [2, 20]], false], ['goods', [[3, 11], [0, 12], [4, 11]], false], ['icf', [[1, 20], [2, 20], [0, 16]], false], ['roro', [[1, 18], [2, 18]], true]];
    plan.forEach(([kind, runs, major], n) => {
      runs = runs.filter(([ri]) => this.routes[ri]); if (!runs.length) return;
      const cars = this.consist(kind), len = cars.reduce((a, c) => a + c.len + 0.8, 0), route = this.routes[runs[0][0]];
      this.trains.push({ kind, route, runs, s: len + Math.random() * Math.max(0, route.len - 2 * len), dir: Math.random() < 0.5 ? 1 : -1, v: runs[0][1], vmax: runs[0][1], cap: 1e9, cars, len, wait: 0, at: -1, turn: false, major, sent: false, seen: false, last: -n * Math.random() });
    });
  }

  /** The spot on a route nearest to (x, z): how far along, and how far off. */
  private nearest(r: Route, x: number, z: number): { s: number; d: number } {
    let best = 1e18, s = 0;
    for (let i = 1; i < r.x.length; i++) {
      const ax = r.x[i - 1], az = r.z[i - 1], dx = r.x[i] - ax, dz = r.z[i] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2;
      if (d < best) { best = d; s = r.s[i - 1] + (r.s[i] - r.s[i - 1]) * t; }
    }
    return { s, d: Math.sqrt(best) };
  }

  /** Another train as it stands on route `r` (the lines share their track for long stretches): its front and which way it runs there; null: not on that line. */
  private on(r: Route, u: Train): { s: number; dir: 1 | -1 } | null {
    if (u.route === r) return u;
    const [x, z, h] = this.along(u.route, u.s), q = this.nearest(r, x, z); if (q.d > 60) return null;
    return { s: q.s, dir: Math.cos(this.along(r, q.s)[2] - h) * u.dir > 0 ? 1 : -1 };
  }

  /** Back the other way, the last coach now in front (it stands: the engine has run round). */
  private about(t: Train) { t.s = Math.max(1, Math.min(t.route.len - 1, t.s - t.dir * t.len)); t.dir = (t.dir * -1) as 1 | -1; }

  private clock = 0; private gap = 4;
  /** Once a second: the trains round you keep clear of each other, and if none is coming, one is sent. */
  private signals(px: number, pz: number) {
    const far = (t: Train) => { const [x, z] = this.along(t.route, t.s); return Math.hypot(x - px, z - pz); }, away = new Map(this.trains.map(t => [t, far(t)])), close = this.trains.filter(t => t.seen || t.sent || away.get(t)! < 12000);
    for (const t of this.trains) {
      t.cap = 1e9;
      // only the ones sent come into sight: any other that gets near is moved well away, unseen
      for (let k = 0; k < 8 && !t.seen && !t.sent && away.get(t)! < SIGHT + 1800; k++) {
        const [ri, v] = t.runs[Math.floor(Math.random() * t.runs.length)]; t.route = this.routes[ri]; t.vmax = v; t.s = t.len + Math.random() * Math.max(0, t.route.len - 2 * t.len); t.wait = 0; t.at = -1; t.turn = false; away.set(t, far(t));
      }
    }
    for (const t of close) for (const u of close) {
      if (t === u) continue; const q = this.on(t.route, u); if (!q) continue; const g = (q.s - t.s) * t.dir; if (g <= 0) continue;
      if (q.dir === t.dir) { const room = g - u.len; t.cap = Math.min(t.cap, room < 60 ? 0 : u.v + Math.sqrt(1.2 * (room - 60)) * 0.5); }   // behind another: never into it
    }
    for (const t of close) if (t.sent && !t.seen && away.get(t)! > SIGHT + 600) t.sent = false;
    // the lines by you
    const by = this.routes.map(r => ({ r, ...this.nearest(r, px, pz) })), best = Math.min(...by.map(b => b.d)); if (best > 2500) { this.gap = 4; return; }
    const here = by.filter(b => b.d < best + 80);
    for (const t of close) for (const b of here) { const q = this.on(b.r, t); if (q && Math.abs(b.s - q.s) < 5500 && (t.seen || t.sent) && (b.s - q.s) * q.dir > -t.len) return; }   // one is on its way, or going by
    if ((this.gap -= 1) > 0) return;
    const ways = here.flatMap(b => ([1, -1] as const).map(dir => ({ b, dir }))).sort(() => Math.random() - 0.5);
    for (const { b, dir } of ways) {
      // where it starts: out of sight up the line (or nearer, where the line is not built yet)
      let s = b.s, ok = false;
      for (; s > 1 && s < b.r.len - 1; s -= dir * 50) { const [x, z] = this.along(b.r, s), d = Math.hypot(x - px, z - pz); if (d > SIGHT || (d > 900 && this.clock < 20 && this.railMaybe(x, z) === null)) { ok = true; break; } }
      if (!ok) continue;
      const end = dir > 0 ? b.r.len - b.s : b.s, clash = close.some(u => { if (!u.seen && !u.sent) return false; const q = this.on(b.r, u); if (!q || (q.s - s) * dir < -u.len) return false; return q.dir !== dir || end < 5500 || (q.s - s) * dir < u.len + 500; });
      if (clash) continue;
      const t = this.trains.filter(u => !u.seen && !u.sent && away.get(u)! > SIGHT + 600 && u.runs.some(([ri]) => this.routes[ri] === b.r)).sort((u, v) => u.last - v.last)[0]; if (!t) continue;
      t.route = b.r; t.vmax = t.runs.find(([ri]) => this.routes[ri] === b.r)![1]; t.dir = dir; t.s = s; t.v = t.vmax; t.wait = 0; t.at = -1; t.turn = false; t.cap = 1e9; t.sent = true; t.last = this.clock;
      this.gap = 10 + Math.random() * 40; return;
    }
  }

  /** The point and heading `s` metres along a route. */
  private along(r: Route, s: number): [number, number, number] {
    s = Math.max(0, Math.min(r.len, s));
    let lo = 0, hi = r.s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.s[m] <= s) lo = m; else hi = m; }
    const t = (s - r.s[lo]) / Math.max(1e-3, r.s[hi] - r.s[lo]);
    return [r.x[lo] + (r.x[hi] - r.x[lo]) * t, r.z[lo] + (r.z[hi] - r.z[lo]) * t, Math.atan2(r.z[hi] - r.z[lo], r.x[hi] - r.x[lo])];
  }

  /** Each frame: the trains run on, slowing into stations and standing a while (the Vande Bharat only at the big ones). */
  update(dt: number, px: number, pz: number) {
    if (!this.ready) return;
    // a few times a second: the squares of line near you whose ground has come, and their stations
    if ((this.tick -= dt) <= 0) {
      this.tick = 0.3;
      let built = 0;
      for (const [k, ch] of this.chunks) {
        if (Math.hypot(ch.cx - px, ch.cz - pz) > 3200) continue;
        if (this.buildChunk(ch)) { this.chunks.delete(k); if (++built >= 4) break; }
      }
      this.stationsLeft = this.stationsLeft.filter(st => Math.hypot(st.x - px, st.z - pz) > 3200 || !this.station(st.n, st.x, st.z, this.rd!));
    }
    const sec = Math.floor(this.clock); this.clock += dt; if (Math.floor(this.clock) !== sec) this.signals(px, pz);
    for (const t of this.trains) {
      const r = t.route;
      if (t.wait > 0) { t.wait -= dt; if (t.wait <= 0) { t.v = 0.5; if (t.turn) { t.turn = false; t.at = -1; this.about(t); } } }
      else {
        // the next stop ahead
        const big = (n: string) => /Madgaon|Thivim|Karmali|Canacona|Vasco|Kulem/.test(n);
        const ahead = r.stops.filter(q => (q.s - t.s) * t.dir > 1 && q.s !== t.at && (!t.major || big(q.name)) && t.kind !== 'goods').sort((a, b) => (a.s - b.s) * t.dir)[0];
        const dist = ahead ? Math.abs(ahead.s - t.s) : 1e9;
        const want = Math.min(t.vmax, t.cap, Math.sqrt(2 * 0.6 * Math.max(0, dist - 2)) + 0.5);
        t.v = Math.max(0, t.v + Math.max(-1.2 * dt, Math.min(0.5 * dt, want - t.v)));
        t.s += t.v * t.dir * dt;
        if (ahead && dist < 3 && t.v < 1.5) { t.wait = t.major ? 25 : 40; t.v = 0; t.at = ahead.s; }   // (served: on to the next one after the wait)
        if (t.dir > 0 ? t.s > r.len - 1 : t.s < 1) { t.s = Math.max(1, Math.min(r.len - 1, t.s)); t.wait = 30; t.v = 0; t.turn = true; }   // the end of the line: back the other way after a wait
      }
      t.seen = false; { const [x, z] = this.along(r, t.s); if (Math.hypot(x - px, z - pz) > 7000) { for (const c of t.cars) c.obj.visible = false; continue; } }
      // the cars, one behind another along the line (each sits on the line at its two bogies)
      let s = t.s;
      for (const c of t.cars) {
        const sa = s - t.dir * 3, sb = s - t.dir * (c.len - 3), [ax, az] = this.along(r, sa), [bx, bz] = this.along(r, sb);
        const cx = (ax + bx) / 2, cz = (az + bz) / 2, near = Math.hypot(cx - px, cz - pz) < 6000 && this.railMaybe(ax, az) !== null && this.railMaybe(bx, bz) !== null;
        c.obj.visible = near;
        if (near) {
          t.seen = true;
          const ya = this.railAt(ax, az), yb = this.railAt(bx, bz);
          c.obj.position.set(cx, (ya + yb) / 2 - 0.35 + 0.15, cz);
          c.obj.rotation.set(0, -Math.atan2(az - bz, ax - bx), Math.atan2(ya - yb, Math.hypot(ax - bx, az - bz)));
        }
        s -= t.dir * (c.len + 0.8);
      }
    }
  }
}
