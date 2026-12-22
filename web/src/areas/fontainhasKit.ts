// The Fontainhas house kit: the parts of an old Latin-quarter house front as real shapes, not a picture on the wall.
// From photographs of the quarter: deep lime-washed colours, every opening in a raised white surround (square or
// arched, with a fanlight), wooden louvred shutters, white string courses between the floors and a cornice under deep
// tiled eaves with the rafter ends showing; some houses with white quoins at the corners, balconies with white
// balusters or iron railings on corbels, little tiled hoods on scroll brackets over the windows, a pillared verandah
// where the house stands back from the lane, and the odd air conditioner and potted plant.
//
// Each house is dressed on its real outline and height (the walls and roof are the town's own); the kit goes on the
// walls that face a street. It is built by the Fontainhas area, so it exists only while you are near the quarter.
import * as THREE from 'three';
import type { Building } from '../world/buildings';
import type { Seg } from '../world/roads';
import { STREET_DETAIL } from './streetDetail';
import { CLEAR } from '../world/look';

type V3 = [number, number, number];
const WHITE = 0xf6f2e8, DARK = 0x2a2522, IRON = 0x24221f, TILE = 0xa8432a, RAFTER = 0x5a3a22;
const SHUTTERS = [0x5a3a22, 0x2f6a4a, 0x2a4f8a, 0xece6d6, 0x7a2a2a, 0x3a5a6a];

/** A box without its back and bottom faces (against the wall, and under: never seen): 24 corners instead of 36. */
function slab(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d), idx = g.index!, keep: number[] = [];
  for (const gr of g.groups) if (gr.materialIndex !== 5 && gr.materialIndex !== 3) for (let i = gr.start; i < gr.start + gr.count; i++) keep.push(idx.getX(i));
  g.setIndex(keep); g.clearGroups(); return g;
}

/** Painted (vertex colour) copy of a geometry, no texture coordinates. */
/** (the clear look) A pane with a lamp on behind it: glass by day, glowing once it is dark (litPanes reads the mark: a colour no paint can be). */
const LIT = -7;
export function litPanes(m: THREE.MeshLambertMaterial, night: { value: number }): THREE.MeshLambertMaterial {
  if (!CLEAR) return m;
  m.onBeforeCompile = sh => { sh.uniforms.uNight = night; sh.fragmentShader = 'uniform float uNight;\n' + sh.fragmentShader
    .replace('#include <color_fragment>', '#include <color_fragment>\n float pane = step(2.0, vColor.r); float tone = clamp(vColor.g, 0.0, 1.0); if (pane > 0.5) diffuseColor.rgb = vec3(0.10, 0.085, 0.06);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += pane * uNight * mix(vec3(0.95, 0.46, 0.15), vec3(0.95, 0.72, 0.42), tone) * 0.85;'); };
  m.customProgramCacheKey = () => 'lit-panes'; return m;
}
function paint(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = hex === LIT ? new THREE.Color().setRGB(4, Math.random(), 0) : new THREE.Color(hex), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}

// shapes made once and copied
const BALUSTER = (() => {
  const prof = [[0.075, 0], [0.045, 0.1], [0.09, 0.32], [0.045, 0.56], [0.075, 0.66]].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(prof, 3, Math.PI / 6);   // (three sides, one facing out: at a few metres it reads as turned stone)
})();
function arch(r0: number, r1: number, depth: number): THREE.BufferGeometry {   // a half-ring, standing up, facing +z
  const N = 6, P: number[] = [];
  for (let i = 0; i < N; i++) {
    const a0 = Math.PI * i / N, a1 = Math.PI * (i + 1) / N, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    P.push(r0 * c0, r0 * s0, depth, r1 * c0, r1 * s0, depth, r1 * c1, r1 * s1, depth, r0 * c0, r0 * s0, depth, r1 * c1, r1 * s1, depth, r0 * c1, r0 * s1, depth);   // the face
    P.push(r1 * c0, r1 * s0, depth, r1 * c0, r1 * s0, 0, r1 * c1, r1 * s1, 0, r1 * c0, r1 * s0, depth, r1 * c1, r1 * s1, 0, r1 * c1, r1 * s1, depth);              // the outer curve
    P.push(r0 * c0, r0 * s0, depth, r0 * c1, r0 * s1, 0, r0 * c0, r0 * s0, 0, r0 * c0, r0 * s0, depth, r0 * c1, r0 * s1, depth, r0 * c1, r0 * s1, 0);              // the inner curve
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
function halfDisc(r: number, depth: number): THREE.BufferGeometry {   // the fanlight's face
  const N = 6, P: number[] = [];
  for (let i = 0; i < N; i++) { const a0 = Math.PI * i / N, a1 = Math.PI * (i + 1) / N; P.push(0, 0, depth, r * Math.cos(a0), r * Math.sin(a0), depth, r * Math.cos(a1), r * Math.sin(a1), depth); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}

/** The louvred shutter: slats and a frame, pale grey so each shutter's own colour shows through. */
export function louvreTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const c = cv.getContext('2d')!;
  c.fillStyle = '#e8e8e8'; c.fillRect(0, 0, 64, 128);
  for (let y = 10; y < 118; y += 7) { c.fillStyle = '#9a9a9a'; c.fillRect(8, y, 48, 2); c.fillStyle = '#ffffff'; c.fillRect(8, y + 2, 48, 1); }
  c.fillStyle = '#b8b8b8'; c.fillRect(0, 0, 64, 6); c.fillRect(0, 122, 64, 6); c.fillRect(0, 0, 6, 128); c.fillRect(58, 0, 6, 128); c.fillRect(0, 61, 64, 5);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export interface KitOut { solid: THREE.BufferGeometry[]; shutters: THREE.BufferGeometry[]; doors: { x: number; z: number; nx: number; nz: number; y: number }[] }

type P2 = [number, number];
const byStreet = (a: { back: number; a: P2; b: P2 }, b: { back: number; a: P2; b: P2 }) => a.back - b.back || Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) - Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]);
/** The walls that get the full front (as chosen below). */
const front2 = <F extends { back: number; a: P2; b: P2 }>(f: F[], most: number) => [...f].sort(byStreet).slice(0, most);
/** Every wall long enough for a window, its outward side to the right. */
const sideWalls = (p: P2[], area2: number) => p.map((a, i): [P2, P2] => area2 < 0 ? [p[(i + 1) % p.length], a] : [a, p[(i + 1) % p.length]]).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) >= 2.6);
function plainWindows(walls: [P2, P2][], h: Building, shutter: number, out: KitOut, dark: number) {
  const H = h.top - h.base, n = Math.max(1, Math.min(4, Math.round(H / 3.3))), sh = H / n, q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (const [a, b] of walls) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = uz, nz = -ux; q.setFromAxisAngle(U, Math.atan2(nx, nz));
    const box = (w: number, hh: number, d: number, t: number, up: number, hex: number) => { const g = slab(w, hh, d); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2 + ux * t + nx * d / 2, h.base + up + hh / 2, (a[1] + b[1]) / 2 + uz * t + nz * d / 2), q, one)); out.solid.push(paint(g, hex)); };
    box(L, 0.55, 0.06, 0, 0, dark); box(L, 0.22, 0.14, 0, H - 0.3, WHITE);
    const nb = Math.max(1, Math.round((L - 0.8) / 3.4)), bw = (L - 0.8) / nb, w = Math.min(1.05, bw * 0.55), hh = Math.min(1.5, sh * 0.48);
    for (let k = 0; k < n; k++) for (let i = 0; i < nb; i++) { const t = -L / 2 + 0.4 + bw * (i + 0.5), y = k * sh + (sh - hh) * 0.55; box(w + 0.3, hh + 0.3, 0.05, t, y - 0.15, WHITE); const on = Math.random() < 0.4; box(w, hh, 0.08, t, y, on ? LIT : shutter); if (on) box(w, 0.06, 0.1, t, y + hh * 0.5, WHITE); box(0.05, hh, 0.09, t, y, on ? WHITE : DARK); }
  }
}

/** Dress one house: every wall of it that faces a street within `reach` metres. A few milliseconds at a time: it yields between window bays once `due()` says so (a tall house with
 *  many bays is a thousand small parts: 10-25 ms in one go). */
export function* dressSteps(h: Building, segs: Seg[], seed: number, out: KitOut, ground: (x: number, z: number) => number, open?: (x: number, z: number) => boolean, reach = 9, maxFronts = 2, due: () => boolean = () => false): Generator<void, void> {
  const p = h.p;
  if (h.top - h.base < 2.4 || p.length < 3) return;
  let r = seed * 9301 + 49297; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 3; i++) rnd();
  const wall = new THREE.Color(h.wall ?? 0xe8b028), wallHex = wall.getHex(), wallDark = wall.clone().multiplyScalar(0.62).getHex();
  // this house's style
  const shutter = SHUTTERS[Math.floor(rnd() * SHUTTERS.length)], arched = rnd() < 0.4, quoins = rnd() < 0.35;
  const upper = rnd(), extra: 'balusters' | 'iron' | 'hoods' | 'plain' = upper < 0.3 ? 'balusters' : upper < 0.55 ? 'iron' : upper < 0.8 ? 'hoods' : 'plain';
  // the walls that face a street, and how far each stands back from it
  let area2 = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; area2 += a[0] * b[1] - b[0] * a[1]; }
  const fronts: { a: [number, number]; b: [number, number]; back: number; street: boolean }[] = [];
  for (let i = 0; i < p.length; i++) {
    let a = p[i], b = p[(i + 1) % p.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2.6) continue;
    if (area2 < 0) [a, b] = [b, a];   // so that the outward side is always to the right of a -> b
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    let back = 1e9;
    for (const s of segs) {
      if (s.half < 1.2 || s.deck !== null) continue;
      if (Math.abs(s.ax - mx) > 60 && Math.abs(s.bx - mx) > 60) continue;
      const vx = s.bx - s.ax, vz = s.bz - s.az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((mx - s.ax) * vx + (mz - s.az) * vz) / L2));
      const qx = s.ax + vx * t, qz = s.az + vz * t, d = Math.hypot(qx - mx, qz - mz) - s.half;
      // only a road in front of this wall (not one behind the house)
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = uz, nz = -ux;   // the right of a -> b: outward for this winding
      if ((qx - mx) * nx + (qz - mz) * nz <= 0) continue;
      back = Math.min(back, d);
    }
    if (back < reach) fronts.push({ a, b, back: Math.max(0, back), street: true });
    // no lane, but open ground or water in front (nothing built within 4 m): seen from across it, so dressed too
    else if (open && open(mx + (b[1] - a[1]) / L * 4, mz - (b[0] - a[0]) / L * 4) && open(mx + (b[1] - a[1]) / L * 1.5, mz - (b[0] - a[0]) / L * 1.5)) fronts.push({ a, b, back: 0.5, street: false });
  }
  if (CLEAR) {   // seen from above, the walls away from the street too: plain shuttered windows (blank walls gave the houses away as boxes)
    const others = sideWalls(p, area2); plainWindows(others.filter(w => !front2(fronts, maxFronts).some(f => f.a === w[0] && f.b === w[1])), h, shutter, out, wallDark); if (due()) yield;
  }
  if (!fronts.length) return;
  fronts.sort((a, b) => a.back - b.back || Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) - Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]));
  fronts.length = Math.min(fronts.length, maxFronts);   // (the two walls nearest a street; by the close-up pilot's street, the sides seen from above too)

  for (const f of fronts) {
    const [ax, az] = f.a, [bx, bz] = f.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = uz, nz = -ux;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    // on a slope the house stands halfway up its plot and its wall runs on down to the lane: the front starts at the lane
    // (the extra height is a taller ground floor, or one more storey, as on the downhill side of the real houses)
    const y0 = Math.max(h.base - 6, Math.min(h.base, ground(ax, az), ground(mx, mz), ground(bx, bz))), H = h.top - y0;
    const n = Math.max(1, Math.min(4, Math.round(H / 3.3))), sh = H / n;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(nx, nz)), one = new THREE.Vector3(1, 1, 1);
    const at = (along: number, outw: number, up: number): V3 => [mx + ux * along + nx * outw, y0 + up, mz + uz * along + nz * outw];
    const put = (geo: THREE.BufferGeometry, hex: number, along: number, outw: number, up: number, into = out.solid) => {
      const [x, y, z] = at(along, outw, up); geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, one));
      into.push(hex < 0 && hex !== LIT ? geo : paint(geo, hex));
    };
    const box = (w: number, hh: number, d: number, along: number, outw: number, up: number, hex: number) => put(slab(w, hh, d), hex, along, outw + d / 2, up + hh / 2);

    // plinth, string courses between the floors, the cornice, and the deep eaves with their rafter ends and fascia
    box(L, 0.55, 0.07, 0, 0, 0, wallDark);
    for (let k = 1; k < n; k++) box(L, 0.2, 0.09, 0, 0, k * sh - 0.1, WHITE);
    box(L + 0.1, 0.3, 0.2, 0, 0, H - 0.42, WHITE);
    box(L + 0.2, 0.12, 0.32, 0, 0, H - 0.14, WHITE);
    for (let t = -L / 2 + 0.5; t < L / 2 - 0.3; t += 1.1) box(0.12, 0.13, 0.62, t, 0, H - 0.06, RAFTER);
    box(L + 1.0, 0.2, 0.05, 0, 0.66, H - 0.04, WHITE);   // the white fascia board along the eaves' edge
    // the corners: white quoins, or a plain white pilaster
    for (const s of [-1, 1]) {
      const t = s * (L / 2 - 0.22);
      if (quoins) for (let k = 0, yy = 0.6; yy < H - 0.5; k++, yy += 0.62) box(k % 2 ? 0.36 : 0.6, 0.52, 0.07, t - s * (k % 2 ? 0.06 : 0.17), 0, yy, WHITE);
      else box(0.42, H - 0.6, 0.06, t, 0, 0.55, WHITE);
    }
    // the bays: windows (and a door in the middle of the ground floor), evenly along the wall
    const nb = Math.max(1, Math.round((L - 0.8) / 3.1)), bw = (L - 0.8) / nb, door = f.street ? Math.floor((nb - 1) / 2) : -99;   // (no front door onto water or open ground: windows only)
    const verandah = f.back > 2.4 && n >= 1;   // set back from the lane: a pillared verandah along the front
    for (let k = 0; k < n; k++) for (let i = 0; i < nb; i++) {
      if (due()) yield;
      const t = -L / 2 + 0.4 + bw * (i + 0.5), fl = k * sh + (k === 0 ? 0.55 : 0.1), isDoor = k === 0 && i === door;
      const french = k > 0 && (extra === 'balusters' || extra === 'iron') && (i - door) % 2 === 0;   // balconies on the middle bay and every other one
      const w = Math.min(isDoor ? 1.3 : 1.1, bw * 0.55);
      const hh = isDoor ? Math.min(2.6, sh - 0.6) : french ? Math.min(2.4, sh - 0.6) : Math.min(1.7, sh * 0.5);
      const sill = isDoor || french ? fl : fl + Math.max(0.6, (sh - 0.55 - hh) * 0.55);
      const top = sill + hh, archR = w / 2;
      const body = arched && !isDoor ? hh - archR : hh;   // an arched opening: the square part, then the half-round fanlight
      // the opening: dark behind, then the shutters (two leaves), a few left open
      box(w, hh, 0.03, t, 0, sill, DARK);
      // (the close-up pilot: some upstairs windows glazed with oyster shell, small pale panes in a wooden lattice, the
      // shutters folded back from them; picked without the house's own dice so every other part stays the same)
      const oyster = STREET_DETAIL && !isDoor && !french && k > 0 && (seed * 7 + k * 5 + i * 3) % 5 < 2;
      const open = !isDoor && rnd() < 0.22 || oyster;
      if (oyster) {
        box(w - 0.02, body - 0.02, 0.04, t, 0, sill + 0.01, CLEAR && (seed + i + k) % 3 ? LIT : 0xe8e0c6);
        for (let x = -w / 2 + 0.27; x < w / 2 - 0.1; x += 0.27) box(0.035, body - 0.02, 0.06, t + x, 0, sill + 0.01, shutter);
        for (let y = 0.25; y < body - 0.1; y += 0.25) box(w - 0.02, 0.035, 0.06, t, 0, sill + y, shutter);
      }
      if (CLEAR && open && !oyster) box(w - 0.04, body - 0.04, 0.035, t, 0, sill + 0.02, LIT);   // the shutters folded back: the room's lamp behind
      for (const s of [-1, 1]) {
        const lw = w / 2 - 0.02, g = new THREE.PlaneGeometry(lw, body - 0.04);
        // open: folded back flat against the wall beside the surround; shut: across the opening
        if (open) put(g, -1, t + s * (w / 2 + 0.19 + lw / 2), 0.05, sill + body / 2, out.shutters);
        else put(g, -1, t + s * (lw / 2 + 0.01), 0.045, sill + body / 2, out.shutters);
        tint(out.shutters[out.shutters.length - 1], isDoor ? RAFTER : shutter);
      }
      if (arched && !isDoor) {
        put(halfDisc(archR - 0.02, 0.04), 0xe6e0c8, t, 0.02, sill + body);   // the fanlight: oyster-shell panes, pale
        put(arch(archR, archR + 0.17, 0.09), WHITE, t, 0, sill + body);
      } else box(w + 0.36, 0.2, 0.09, t, 0, top, WHITE);                      // the lintel
      for (const s of [-1, 1]) box(0.17, body + 0.02, 0.09, t + s * (w / 2 + 0.085), 0, sill, WHITE);   // the jambs
      if (!isDoor && !french) box(w + 0.5, 0.11, 0.17, t, 0, sill - 0.11, WHITE);   // the sill
      if (isDoor && f.back < 1.6) box(1.8, 0.28, 0.6, t, 0, 0, 0xc8bfb0);          // a step up from the lane
      if (isDoor) out.doors.push({ ...xyz(at(t, 0, 0)), nx, nz, y: y0 });
      // upstairs: the balcony with white balusters or an iron rail, on corbels; or a little tiled hood on brackets
      if (french) {
        const bwid = w + 0.9, d = 0.75;
        box(bwid, 0.18, d, t, 0, fl - 0.18, wallHex);
        box(bwid + 0.06, 0.06, d + 0.03, t, 0, fl - 0.02, WHITE);
        for (const s of [-1, 1]) box(0.2, 0.42, 0.5, t + s * (bwid / 2 - 0.2), 0, fl - 0.6, WHITE);   // the corbels
        if (extra === 'balusters') {
          const cnt = Math.max(3, Math.floor(bwid / 0.27));
          for (let b = 0; b < cnt; b++) { const bt = -bwid / 2 + 0.11 + b * (bwid - 0.22) / (cnt - 1); put(BALUSTER.clone(), WHITE, t + bt, d - 0.12, fl + 0.04); }
          for (const s of [-1, 1]) put(BALUSTER.clone(), WHITE, t + s * (bwid / 2 - 0.11), 0.3, fl + 0.04);
          box(bwid, 0.1, 0.18, t, d - 0.2, fl + 0.7, WHITE);
        } else {
          for (let b = -bwid / 2 + 0.06; b <= bwid / 2; b += 0.22) box(0.025, 0.85, 0.025, t + b, d - 0.06, fl + 0.04, IRON);
          box(bwid, 0.05, 0.06, t, d - 0.08, fl + 0.88, IRON); box(bwid, 0.04, 0.04, t, d - 0.07, fl + 0.12, IRON);
        }
      } else if ((extra === 'hoods' && (k > 0 || n === 1)) && !isDoor) {
        const hw = w + 0.7, hd = 0.75, g = new THREE.BoxGeometry(hw, 0.07, hd); g.translate(0, 0, hd / 2).rotateX(0.32);
        put(g, TILE, t, 0.02, top + 0.38);
        put(new THREE.BoxGeometry(hw + 0.02, 0.05, 0.04).translate(0, -0.06, hd).rotateX(0.32), WHITE, t, 0.02, top + 0.38);   // its scalloped edge
        for (const s of [-1, 1]) { const g2 = new THREE.BoxGeometry(0.035, 0.75, 0.035).rotateX(-0.85); put(g2, IRON, t + s * (hw / 2 - 0.12), 0.24, top + 0.1); }
      }
      // the odd air conditioner, upstairs beside a window
      if (k > 0 && rnd() < 0.12) { box(0.78, 0.52, 0.26, t + (w / 2 + 0.75) * (rnd() < 0.5 ? -1 : 1), 0, sill + 0.2, 0xe4e2dc); }
    }
    // a pillared verandah where the house stands back from the lane: a red-oxide floor, round pillars, a tiled lean-to
    if (verandah) {
      const d = Math.min(2.8, f.back - 0.4), ph = Math.min(sh, 3.4) - 0.2;
      box(L - 0.2, 0.5, d, 0, 0, 0, 0xa4573c);
      const cols = Math.max(2, Math.round(L / 3.2) + 1), pillar = rnd() < 0.5 ? WHITE : wallHex;
      for (let c = 0; c < cols; c++) {
        const t = -L / 2 + 0.4 + c * (L - 0.8) / (cols - 1);
        put(new THREE.CylinderGeometry(0.17, 0.2, ph - 0.5, 8), pillar, t, d - 0.3, 0.5 + (ph - 0.5) / 2);
        box(0.48, 0.18, 0.48, t, d - 0.54, ph - 0.05, WHITE);
      }
      const g = new THREE.BoxGeometry(L + 0.4, 0.09, d + 0.5); g.translate(0, 0, (d + 0.5) / 2).rotateX(0.2);
      put(g, TILE, 0, 0, ph + 0.42);
      box(L + 0.4, 0.2, 0.05, 0, d + 0.42, ph + 0.18, WHITE);
    } else if (rnd() < 0.4) {
      // potted plants by the wall
      for (const s of [-1, 1]) { const t = -L / 2 + 0.4 + bw * (door + 0.5) + s * 1.3; if (Math.abs(t) > L / 2 - 0.3) continue;
        put(new THREE.CylinderGeometry(0.22, 0.16, 0.38, 8), 0xa4573c, t, 0.35, 0.19); put(new THREE.IcosahedronGeometry(0.38, 0), 0x3f7a2e, t, 0.35, 0.68); }
    }
  }
}

const xyz = (v: V3) => ({ x: v[0], z: v[2] });

/** Give the last shutter its colour (a vertex colour, multiplied with the louvre texture). */
function tint(g: THREE.BufferGeometry, hex: number) {
  const n = g.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}
