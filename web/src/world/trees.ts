// Trees where the map has woods, and low dark mangroves on the creek banks: one instanced mesh each (one draw call for
// thousands of trees).
import { jungleOf, roadClear } from './patch'; import { openGround } from '../areas/oldgoaSites'; import { besideBrook, besideWay, inBrook, onWay } from '../areas/tambdiSurlaSpot';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LEAFY as SPRIG, limb } from './aaa';
import { Ground, T, type PanjimData } from './data';
import type { BuildingIndex, Building } from './buildings';
import type { StreetIndex } from './roads';
import { NEW_LOOK, REAL, CLEAR, FAST, LIGHT } from './look';
import { leaves, shrub } from './leaves'; import { slicer } from './slice';
import { modelGeo, modelCards } from './models'; import { forestTree, forestPicture, forestMaterial, shadeFrom, crownOf } from './forestTree';
import { seaDistance, BEACH_WIDTH } from './beachSand';
import { hasCountry, saltAt, farmAt, saltScenery, saltHeapGeo, saltBunds } from './country';
import { kulaAt } from './kula';   // [kula hook]

/** Merged; in the realistic pilot the leaf sprays carry texture coordinates, so everything merged with them gets some too. */
function mg(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  const leafy = SPRIG && parts.some(p => p.userData.leafUv || p.attributes.uv);
  if (leafy) for (const p of parts) if (!p.attributes.uv) p.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.attributes.position.count * 2), 2));
  const g = mergeGeometries(parts); if (g && leafy) g.userData.leafUv = true; return g;
}
/** (the realistic pilot) A trunk with a flared foot, and limbs curving from its fork into each clump of the crown. */
function wood(h: number, r0: number, r1: number, ends: [number, number, number][], hex: number): THREE.BufferGeometry[] {
  const near = DET === 1 && !FAR, t = (g: THREE.BufferGeometry) => tinted(g, hex).toNonIndexed(), out = [t(limb([0, -0.1, 0], [r1 * 0.5, h, r1 * 0.3], r0, r1, 0, near ? 10 : 6, near ? 6 : 3))];
  if (near) for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.3; out.push(t(limb([Math.cos(a) * r0 * 1.7, -0.12, Math.sin(a) * r0 * 1.7], [Math.cos(a) * r0 * 0.45, h * 0.24, Math.sin(a) * r0 * 0.45], r0 * 0.24, r0 * 0.3, -h * 0.05, 5, 3))); }   // the roots' buttresses
  ends.forEach(([x, y, z], k) => { const from = h * (0.78 + 0.05 * (k % 5)); out.push(t(limb([r1 * 0.4, from, r1 * 0.2], [x * 0.92, y, z * 0.92], r1 * (0.62 - 0.05 * (k % 4)), r1 * 0.12, Math.max(0.2, (y - from) * 0.12), near ? 7 : 4, near ? 5 : 2)));
    if (near) for (const s of [-1, 1]) out.push(t(limb([x * 0.55, from + (y - from) * 0.62, z * 0.55], [x * 0.9 - z * 0.3 * s, y + 0.5, z * 0.9 + x * 0.3 * s], r1 * 0.2, r1 * 0.05, 0.2, 5, 2))); });
  return out;
}

function tinted(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); return geo;
}

function treeGeo(trunkH: number, crownR: number, crown: number): THREE.BufferGeometry {
  const trunk = tinted(new THREE.CylinderGeometry(0.35, 0.5, trunkH, 6).translate(0, trunkH / 2, 0), 0x6b4a2e);
  const top = tinted(new THREE.IcosahedronGeometry(crownR, 0).translate(0, trunkH + crownR * 0.6, 0), crown);
  return mg([trunk.toNonIndexed(), top.toNonIndexed()])!;
}

/** A coconut palm: a slender trunk leaning and curving up, a crown of long drooping fronds, a few coconuts. */
function palmGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  let x = 0, y = 0;
  for (let i = 0; i < 6; i++) {          // the trunk in six pieces, each leaning a little more
    const lean = 0.05 + i * 0.045, h = 2.2;
    const seg = new THREE.CylinderGeometry(0.28 - i * 0.02, 0.32 - i * 0.02, h, 6).rotateZ(-lean).translate(x + Math.sin(lean) * h / 2, y + Math.cos(lean) * h / 2, 0);
    parts.push(tinted(seg, i % 2 ? 0x8a7458 : 0x7a6448).toNonIndexed());
    x += Math.sin(lean) * h; y += Math.cos(lean) * h;
  }
  for (let k = 0; k < 9; k++) {           // fronds: long thin leaves arching out and down
    const a = (k / 9) * Math.PI * 2, L = 4.6;
    const fr = new THREE.BoxGeometry(L, 0.06, 0.9).translate(L / 2, 0, 0).rotateZ(-0.35 - (k % 3) * 0.12).rotateY(a).translate(x, y, 0);
    parts.push(tinted(fr, k % 2 ? 0x4f8a3a : 0x3f7a30).toNonIndexed());
  }
  for (let k = 0; k < 3; k++) parts.push(tinted(new THREE.SphereGeometry(0.3, 5, 4).translate(x + Math.cos(k * 2.1) * 0.35, y - 0.4, Math.sin(k * 2.1) * 0.35), 0x6b5a2a).toNonIndexed());
  return mg(parts)!;
}

/** The new look's broadleaf tree (mango, jackfruit, the woods on the Dona Paula hill): a forked trunk under a full,
 *  rounded crown of several soft clumps. */
/** (the attributes a clump has, for an empty stand-in) */
let _c0: THREE.BufferGeometry | null = null;
function clump0() { if (!_c0) { const f = FAR, m = MID; FAR = MID = false; _c0 = clump(1, 0, 0, 0, 0x336633); FAR = f; MID = m; } return _c0; }
/** A round crown clump, shaded light on top and darker underneath like a painted tree. */
/** How finely the leaf clumps are made: 1 (eighty faces) or 0 (twenty, for the trees some way off on a phone). */
let DET = 1;
/** A kind of tree made both ways, coarse for further off and fine for close by (one set of instances: the square of
 *  trees changes which it draws as you come near, main.ts; a computer keeps the fine one out further than a phone). */
function both(make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  DET = 1; const hi = make();
  DET = 0; const lo = make();
  FAR = true; farN = 0; const far = make(); FAR = false; DET = 1;   // and a third, for trees some 450 m off and more
  if (CLEAR) lo.userData.wild = true;   // (in a steep jungle seen from across a valley, Dudhsagar's, the bare balls showed as green crystals: there these trees hand over to pictures of themselves, bakedTree below)
  if (CLEAR && FAST) { FAR = LEAFY = true; farN = 0; lo.userData.wild = make(); FAR = LEAFY = false; MID = true; farN = 0; lo.userData.mid = make(); MID = false; }   // (and before that, from some way off, to two lighter leafy makes: world/cull.ts)
  lo.userData.hi = hi; lo.userData.far = far; return lo;
}
/** Making the far kind: only the first two clumps of a crown, a little larger (the same outline from far off, a
 *  quarter of the faces: full trees out to 700 m were most of what a phone drew over a town). */
let FAR = false, LEAFY = false, farN = 0;
/** Making the middle kind, for the woods from high up: five clumps of the crown, their leaves nearly as small as close by (world/cull.ts). */
let MID = false;
function emptyLike(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const e = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) e.setAttribute(k, new THREE.BufferAttribute(new Float32Array(0), (g.attributes[k] as THREE.BufferAttribute).itemSize));
  return e;
}

/** (the clear look) A leaf's real green: deeper and greyer than the painted one. And how much of a crown is in flower. */
const muted = (hex: number) => new THREE.Color(hex).offsetHSL(-0.012, -0.1, -0.045).getHex();
let bloomShare = 0;

function clump(r: number, x: number, y: number, z: number, hex: number, sy = 0.94): THREE.BufferGeometry {
  if (MID) return ++farN > 5 ? emptyLike(clump0()) : leaves(r * 1.1, x, y, z, muted(hex), Math.round(5.2 * r * r), 0.92, x * 3.1 + y * 7.7 + z * 5.3 + 1, sy, bloomShare, 0xd2472a);
  if (FAR && ++farN > 2) return emptyLike(clump0());
  if (FAR) r *= 1.3;
  if (CLEAR && DET && !FAR) return leaves(r, x, y, z, muted(hex), Math.round(26 * r * r * (sy < 0.8 ? 0.8 : 1)), 0.44, x * 3.1 + y * 7.7 + z * 5.3 + 1, sy, bloomShare, 0xd2472a);   // real leaf sprays close by
  if (CLEAR && !FAR) return leaves(r, x, y, z, muted(hex), Math.round(7 * r * r), 0.85, x * 3.1 + y * 7.7 + z * 5.3 + 1, sy, bloomShare, 0xd2472a);   // fewer, bigger sprays further off
  if (CLEAR && LEAFY) return leaves(r * 0.95, x, y, z, muted(hex), 26, 1.25, x * 3.1 + y * 7.7 + z * 5.3 + 1, sy);
  if (CLEAR) hex = muted(hex);
  const g = new THREE.IcosahedronGeometry(r, DET).scale(1.08, sy, 1.08).toNonIndexed(), p = g.attributes.position, c = new THREE.Color(hex), a = new Float32Array(p.count * 3);   // (phones: twenty faces a clump, not eighty: a whole wood in view from the plane)
  if (REAL) for (let i = 0; i < p.count; i++) {   // a rough, leafy outline: each point pushed in or out (the same amount wherever faces share it)
    const h = Math.abs(Math.sin(Math.round(p.getX(i) * 7 + x * 3) * 12.9898 + Math.round(p.getY(i) * 7 + y * 3) * 78.233 + Math.round(p.getZ(i) * 7 + z * 3) * 37.719) * 43758.5453) % 1;
    const k = 0.72 + 0.5 * h; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.translate(x, y, z);
  for (let i = 0; i < p.count; i++) {
    const k = 0.8 + 0.32 * Math.max(0, Math.min(1, (p.getY(i) - (y - r)) / (2 * r))), f = REAL ? 0.8 + 0.36 * (Math.abs(Math.sin(Math.floor(i / 3) * 91.7 + x * 13.1) * 4375.85) % 1) : 1;   // each leaf facet a slightly different green
    a[i * 3] = c.r * k * f; a[i * 3 + 1] = c.g * k * f; a[i * 3 + 2] = c.b * k * f;
  }
  if (REAL) {   // each leaf facet tipped its own way: the light catches some and not others, as on real foliage
    const nm = g.attributes.normal;
    for (let f = 0; f < nm.count; f += 3) {
      const s1 = Math.sin(f * 12.9898 + x * 7.1) * 43758.5453, s2 = Math.sin(f * 78.233 + z * 3.7) * 24634.6345, s3 = Math.sin(f * 37.719 + y * 5.3) * 12345.678;
      const jx = (s1 - Math.floor(s1) - 0.5) * 0.6, jy = (s2 - Math.floor(s2) - 0.5) * 0.6, jz = (s3 - Math.floor(s3) - 0.5) * 0.6;
      for (let v = f; v < f + 3; v++) { const nx = nm.getX(v) + jx, ny = nm.getY(v) + jy, nz = nm.getZ(v) + jz, L = Math.hypot(nx, ny, nz) || 1; nm.setXYZ(v, nx / L, ny / L, nz / L); }
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}

function leafyGeo(crown: number): THREE.BufferGeometry {
  const parts = SPRIG ? wood(4.6, 0.42, 0.27, [[2.4, 6.8, 0.9], [-2.2, 6.9, -1.0], [0.7, 6.6, -2.4], [-0.9, 9.0, 1.1], [-1.6, 6.5, 2.0]], 0x6e5c4a) : [tinted(new THREE.CylinderGeometry(0.35, 0.6, 4.5, 7).translate(0, 2.25, 0), 0x5a4030).toNonIndexed()];
  if (!SPRIG) for (const a of [0.4, 2.5, 4.4]) parts.push(tinted(new THREE.CylinderGeometry(0.18, 0.3, 3, 5).rotateZ(0.55).rotateY(a).translate(Math.cos(a) * 0.7, 5, -Math.sin(a) * 0.7), 0x5a4030).toNonIndexed());
  const c = new THREE.Color(crown), dark = c.clone().multiplyScalar(0.78).getHex(), light = c.clone().lerp(new THREE.Color(0x9ac060), 0.25).getHex();
  const blobs: [number, number, number, number, number][] = [[0, 7.8, 0, 3.3, crown], [2.4, 6.8, 0.9, 2.6, dark], [-2.2, 6.9, -1.0, 2.7, crown], [0.7, 6.6, -2.4, 2.5, dark], [-0.9, 9.2, 1.1, 2.4, light], [-1.6, 6.5, 2.0, 2.3, crown], [1.8, 8.8, -0.8, 2.2, light]];
  for (const [x, y, z, r, col] of blobs) parts.push(clump(r, x, y, z, col));
  return mg(parts)!;
}

/** A dense shrub without a trunk, about 3 m across (on the rock at Dudhsagar). */
export function shrubGeo(): THREE.BufferGeometry {
  return mergeGeometries(([[0, 0.9, 0, 1.25, 0x4a7a2c], [1.1, 0.6, 0.4, 0.95, 0x3b6624], [-0.9, 0.7, -0.6, 1.0, 0x56863a], [-0.3, 0.6, 1.1, 0.9, 0x44702a]] as [number, number, number, number, number][]).map(([x, y, z, r, col]) => clump(r, x, y, z, col)))!;
}

/** A mango tree: a short, thick trunk under a dense, dark, low dome of foliage (the commonest shade tree in a Goan yard). */
function mangoGeo(): THREE.BufferGeometry {
  const parts = SPRIG ? wood(3.0, 0.5, 0.36, [[2.9, 5.4, 0.6], [-2.7, 5.5, -0.8], [0.6, 5.3, -2.9], [-0.8, 5.4, 2.8], [0.2, 7.6, 0.2]], 0x5e4c3c) : [tinted(new THREE.CylinderGeometry(0.45, 0.75, 3.2, 7).translate(0, 1.6, 0), 0x4a3426).toNonIndexed()];
  if (!SPRIG) for (const a of [0.3, 2.2, 4.1]) parts.push(tinted(new THREE.CylinderGeometry(0.2, 0.36, 2.6, 5).rotateZ(0.7).rotateY(a).translate(Math.cos(a) * 0.8, 3.6, -Math.sin(a) * 0.8), 0x4a3426).toNonIndexed());
  const C = 0x2f5a26, D = 0x26491f, L = 0x3d6e2e;
  const blobs: [number, number, number, number, number][] = [[0, 6.6, 0, 3.4, C], [2.9, 5.4, 0.6, 2.6, D], [-2.7, 5.5, -0.8, 2.7, C], [0.6, 5.3, -2.9, 2.6, D], [-0.8, 5.4, 2.8, 2.6, C], [2.0, 6.8, -1.9, 2.3, L], [-1.9, 7.2, 1.6, 2.3, L], [0.4, 8.3, 0.3, 2.2, L], [2.2, 4.6, 2.3, 2.0, D]];
  for (const [x, y, z, r, col] of blobs) parts.push(clump(r, x, y, z, col));
  return mg(parts)!;
}

/** A mangrove: a low, spreading bush of glossy dark-green clumps standing on arching stilt roots over the mud. */
function mangroveGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) { const a = k * 1.047; parts.push(tinted(new THREE.CylinderGeometry(0.06, 0.1, 1.6, 4).rotateZ(0.5).rotateY(a).translate(Math.cos(a) * 0.6, 0.6, -Math.sin(a) * 0.6), 0x5a4a3a).toNonIndexed()); }   // stilt roots
  parts.push(tinted(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 5).translate(0, 1.4, 0), 0x5a4a3a).toNonIndexed());
  const C = 0x3f6e34, D = 0x335c2c, L = 0x4f8040;
  for (const [x, y, z, r, col] of [[0, 2.6, 0, 1.5, C], [1.3, 2.3, 0.4, 1.1, D], [-1.2, 2.3, -0.5, 1.15, C], [0.3, 2.2, -1.3, 1.05, D], [-0.4, 2.2, 1.3, 1.1, L], [0.2, 3.2, 0.2, 1.0, L]] as [number, number, number, number, number][])
    parts.push(clump(r, x, y, z, col, 0.75));
  return mg(parts)!;
}

/** A banyan: several trunks and hanging aerial roots under a wide, flat, spreading crown (by temples, in old squares). */
function banyanGeo(): THREE.BufferGeometry {
  const B = 0x6a5a48, parts: THREE.BufferGeometry[] = [];
  for (const [x, z, r] of [[0, 0, 1.1], [1.4, 0.6, 0.6], [-1.2, -0.8, 0.55], [0.3, -1.5, 0.5]] as [number, number, number][]) parts.push(tinted(new THREE.CylinderGeometry(r * 0.7, r, 6, 7).translate(x, 3, z), B).toNonIndexed());
  for (let k = 0; k < 14; k++) { const a = k * 2.399, d = 3 + (k % 4) * 1.6; parts.push(tinted(new THREE.CylinderGeometry(0.08, 0.12, 4.2 + (k % 3), 4).translate(Math.cos(a) * d, 3.2 + (k % 3) * 0.5, Math.sin(a) * d), 0x7a6a56).toNonIndexed()); }   // aerial roots
  for (const a of [0, 1.6, 3.1, 4.7]) parts.push(tinted(new THREE.CylinderGeometry(0.3, 0.5, 6, 5).rotateZ(1.1).rotateY(a).translate(Math.cos(a) * 2.6, 6.2, -Math.sin(a) * 2.6), B).toNonIndexed());   // spreading limbs
  const C = 0x3a6a2c, D = 0x2e5624, L = 0x4c7e36;
  for (let k = 0; k < 13; k++) { const a = k * 2.399, d = k === 0 ? 0 : 2.5 + (k % 3) * 2.4; parts.push(clump(2.6 + (k % 2) * 0.6, Math.cos(a) * d, 8.2 + (k % 3) * 0.6 - d * 0.08, Math.sin(a) * d, k % 3 === 0 ? D : k % 3 === 1 ? C : L)); }
  return mg(parts)!;
}

/** The new look's coconut palm: a curving ringed trunk and a crown of arching fronds, each a strip of leaflets that
 *  droops towards its tip. */
function palm2Geo(lv: 0 | 1 | 2 = 2): THREE.BufferGeometry {   // lv 2: up close; 1: from some way off; 0: far off
  const parts: THREE.BufferGeometry[] = [];
  let x = 0, y = 0;
  const segs = lv === 2 ? 8 : lv === 1 ? 4 : 2, sides = lv === 2 ? 7 : lv === 1 ? 5 : 4, fronds = lv === 2 ? 12 : lv === 1 ? 10 : 8, pieces = lv === 2 ? 4 : 2;
  for (let i = 0; i < segs; i++) {   // (the same curve whatever the number of pieces: each one longer when there are fewer)
    const f = 8 / segs, lean = 0.04 + (i * f + (f - 1) / 2) * 0.035, h = 1.7 * f, i8 = i * f;
    parts.push(tinted(new THREE.CylinderGeometry(0.24 - (i8 + f) * 0.012, 0.28 - i8 * 0.012, h, sides, 1, lv < 2).rotateZ(-lean).translate(x + Math.sin(lean) * h / 2, y + Math.cos(lean) * h / 2, 0), i % 2 ? 0x8f7a5c : 0x7d6a4e).toNonIndexed());
    x += Math.sin(lean) * h; y += Math.cos(lean) * h;
  }
  for (let k = 0; k < fronds; k++) {
    const a = (k / fronds) * Math.PI * 2 + (k % 2) * 0.2, up = k < fronds / 3 ? 0.5 : 0;   // a few young fronds stand up
    let fx = 0, fy = 0, ang = 0.25 - up;
    for (let sgm = 0; sgm < pieces; sgm++) {                  // the frond in pieces, bending further down each piece (two longer ones off far)
      const L = 1.4 * 4 / pieces, w = 1.25 - sgm * 0.22 * 4 / pieces;
      const piece = new THREE.BoxGeometry(L, 0.04, w).translate(L / 2, 0, 0).rotateZ(-ang).translate(fx, fy, 0).rotateY(a).translate(x, y, 0);
      parts.push(tinted(piece, sgm % 2 ? 0x4c8a36 : 0x3d7a2c).toNonIndexed());
      fx += Math.cos(ang) * L; fy -= Math.sin(ang) * L; ang += 0.32 * 4 / pieces;
    }
  }
  if (lv === 2) for (let k = 0; k < 4; k++) parts.push(tinted(new THREE.SphereGeometry(0.28, 6, 5).translate(x + Math.cos(k * 1.6) * 0.32, y - 0.35, Math.sin(k * 1.6) * 0.32), 0x7a6a2a).toNonIndexed());
  return mg(parts)!;
}

/** The coconut palm in its three makes (as both() gives the other trees): it was a thousand faces wherever it stood. */
function palmLevels(): THREE.BufferGeometry { const lo = palm2Geo(1); lo.userData.hi = palm2Geo(2); lo.userData.far = palm2Geo(0); return lo; }

/** The casuarina of the South Goa beaches (Betalbatim, Colva, Majorda...): planted in belts along the back of the
 *  sand, very tall and thin, every trunk bent inland by the sea wind and more at the top, a few short branches holding
 *  sparse, flattened tufts of grey-green needles, so the sky shows through. Leans along +x (placed turned inland). */
function casuarinaGeo(lv: 0 | 1 | 2 = 2): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], pts: [number, number][] = [[0, 0]];
  const segs = lv === 2 ? 7 : lv === 1 ? 4 : 2, sides = lv === 2 ? 6 : lv === 1 ? 5 : 4, Htot = 14;
  let x = 0, y = 0;
  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs, lean = 0.12 + 0.36 * t * t, h = Htot / segs;
    parts.push(tinted(new THREE.CylinderGeometry(0.2 - 0.15 * (i + 1) / segs, 0.22 - 0.15 * i / segs, h, sides, 1, lv < 2).rotateZ(-lean).translate(x + Math.sin(lean) * h / 2, y + Math.cos(lean) * h / 2, 0), i % 2 ? 0x5e5046 : 0x54473d).toNonIndexed());
    x += Math.sin(lean) * h; y += Math.cos(lean) * h; pts.push([x, y]);
  }
  const at = (t: number): [number, number] => { const f = t * segs, i = Math.min(segs - 1, Math.floor(f)), r = f - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * r, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r]; };
  const greens = [0x56693f, 0x627548, 0x4b5e38];   // grey-olive: the needles are fine and the light comes through
  /** A pad of needles (the photos: uneven flat layers, wider than tall) with a few wispy strands hanging under it. */
  const tufts = (cx: number, cy: number, cz: number, r: number, n: number, seed: number) => {
    parts.push(clump(r * 1.35, cx, cy, cz, greens[seed % 3], 0.42));
    if (lv === 0) return;
    for (let j = 0; j < n - 2; j++) {
      const a = j / (n - 2) * Math.PI * 2 + seed, d = r * 0.6, len = r * (0.7 + 0.4 * ((j + seed) % 3) / 2);
      const cone = new THREE.ConeGeometry(r * 0.22, len, 4).rotateZ(Math.PI).translate(cx + Math.cos(a) * d, cy - r * 0.3 - len / 2, cz + Math.sin(a) * d);
      parts.push(tinted(cone, greens[(j + seed + 1) % 3]).toNonIndexed());
    }
  };
  const det = DET; DET = lv === 2 ? 1 : 0;
  // the crown: bare trunk for more than half its height, then a ragged, drooping mass of tufts at the top, hung on
  // short branches at uneven heights and sides (not tiers: the photos show no two alike)
  const nb = lv === 2 ? 6 : lv === 1 ? 4 : 0, rr = (k: number, s: number) => Math.abs(Math.sin(k * 12.9898 + s * 78.233) * 43758.5453) % 1;
  for (let k = 0; k < nb; k++) {
    const t = 0.58 + 0.38 * rr(k, 1), [bx, by] = at(t), a = rr(k, 2) * Math.PI * 2, L = 0.7 + 1.5 * rr(k, 3), up = 0.25 + 0.4 * rr(k, 4);
    const ex = bx + Math.cos(a) * Math.cos(up) * L + 0.3, ez = -Math.sin(a) * Math.cos(up) * L, ey = by + Math.sin(up) * L;
    const mid = new THREE.Vector3((bx + ex) / 2, (by + ey) / 2, ez / 2), dir = new THREE.Vector3(ex - bx, ey - by, ez).normalize();
    const br = new THREE.CylinderGeometry(0.03, 0.06, L, 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).translate(mid.x, mid.y, mid.z);
    parts.push(tinted(br, 0x54473d).toNonIndexed());
    tufts(ex, ey, ez, 0.9 + 0.6 * rr(k, 5), lv === 2 ? 4 : 3, k);
  }
  const [tx, ty] = at(1);   // the top, and (far off) a couple of big bunches standing for all of them
  tufts(tx + 0.2, ty + 0.3, 0, lv === 0 ? 1.8 : 1.2, lv === 2 ? 5 : 3, 9);
  if (lv === 0) { const [mx, my] = at(0.78); tufts(mx + 0.4, my, 0.3, 1.5, 3, 11); }
  DET = det;
  return mg(parts)!;
}
function casuarinaLevels(): THREE.BufferGeometry { const lo = casuarinaGeo(1); lo.userData.hi = casuarinaGeo(2); lo.userData.far = casuarinaGeo(0); return lo; }
/** The casuarina modelled in Blender (assets/plants/casuarina) at its three detail levels: one tree for the whole belt
 *  (one draw a map square). Null if it didn't load (then the drawn one above stands in). */
function casuarinaModel(): { wood: THREE.BufferGeometry; cards: THREE.BufferGeometry; map: THREE.Texture } | null {
  const [hi, lo, far] = [2, 1, 0].map(l => modelGeo(`casuarina_v0_l${l}`));
  const [chi, clo, cfar] = [2, 1, 0].map(l => modelCards(`casuarina_v0_l${l}`));
  if (!hi || !lo || !far || !chi || !clo || !cfar) return null;
  lo.userData.hi = hi; lo.userData.far = far; clo.geo.userData.hi = chi.geo; clo.geo.userData.far = cfar.geo;
  return { wood: lo, cards: clo.geo, map: clo.map };   // the wood (painted) and the needle cards (cut out of a texture)
}

/** The coconut palm modelled in Blender (assets/plants/coconut): a ringed grey trunk and a crown of arching fronds cut
 *  out of a texture, at three detail levels. Null if it didn't load (then the drawn palm stands in). */
function coconutModel(): { wood: THREE.BufferGeometry; cards: THREE.BufferGeometry; map: THREE.Texture } | null {
  const [hi, lo, far] = [2, 1, 0].map(l => modelGeo(`coconut_v0_l${l}`));
  const [chi, clo, cfar] = [2, 1, 0].map(l => modelCards(`coconut_v0_l${l}`));
  if (!hi || !lo || !far || !chi || !clo || !cfar) return null;
  if (CLEAR) for (const c of [chi, clo, cfar]) {   // the crown lit as one soft round shape, not each card by its own tilt (half of them came out black)
    const p = c.geo.attributes.position, n = c.geo.attributes.normal; c.geo.computeBoundingBox(); const b = c.geo.boundingBox!, mx = (b.min.x + b.max.x) / 2, my = b.min.y + (b.max.y - b.min.y) * 0.25, mz = (b.min.z + b.max.z) / 2;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) - mx, y = p.getY(i) - my + 1.2, z = p.getZ(i) - mz, L = Math.hypot(x, y * 1.6, z) || 1; n.setXYZ(i, x / L, y * 1.6 / L, z / L); } n.needsUpdate = true;
  }
  lo.userData.hi = hi; lo.userData.far = far; clo.geo.userData.hi = chi.geo; clo.geo.userData.far = cfar.geo;
  return { wood: lo, cards: clo.geo, map: clo.map };
}

/** The low dune behind the sand under the casuarinas, grown over with beach creeper: wide, flat green mounds. */
function duneGeo(): THREE.BufferGeometry {
  // soft, smooth-shaded mounds (the faceted clumps read as sharp green rocks on the sand)
  const mound = (r: number, x: number, z: number, hex: number) => {
    const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1.1, 0.3, 1.1).translate(x, 0.05, z);
    const p = g.attributes.position, n = g.attributes.normal, c = new THREE.Color(hex), a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const dx = p.getX(i) - x, dy = (p.getY(i) - 0.05) / 0.3, dz = p.getZ(i) - z, L = Math.hypot(dx, dy, dz) || 1;   // round normals: shaded as a cushion
      n.setXYZ(i, dx / L, dy / L, dz / L);
      const k = 0.85 + 0.25 * Math.min(1, Math.max(0, dy / r));
      a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
  };
  return mg([mound(1.6, 0, 0, 0x55803a), mound(1.2, 1.4, 0.6, 0x5f8a40), mound(1.1, -1.2, -0.5, 0x4c7634)])!;
}

/** A flowering bush: bougainvillea pink or hibiscus red over green. */
function bushGeo(): THREE.BufferGeometry {
  if (SPRIG) return shrub(1.25, 3, 130, 0.21, 0.24, 0xc83a78, 0x46662e);
  if (CLEAR) return mg([leaves(1.0, 0, 0.75, 0, 0x4a7032, 70, 0.3, 3, 0.8, 0.2, 0xc83a78), leaves(0.7, 0.8, 0.55, 0.3, 0x5a7a36, 40, 0.28, 9, 0.8, 0.15, 0xc83a78)])!;
  const g1 = tinted(new THREE.IcosahedronGeometry(1.3, 0).scale(1.2, 0.8, 1.2).translate(0, 0.9, 0), 0x3f7030).toNonIndexed();
  const g2 = tinted(new THREE.IcosahedronGeometry(0.8, 0).translate(0.5, 1.4, 0.3), 0xd8407a).toNonIndexed();
  return mg([g1, g2])!;
}

/** A rain tree, as on Panjim's avenues: a thick dark trunk forking into a broad, spreading, flat-topped canopy. */
function rainTreeGeo(crown: number, bloom: number): THREE.BufferGeometry {
  const parts = SPRIG ? wood(5.6, 0.62, 0.42, Array.from({ length: 9 }, (_, i): [number, number, number] => { const k = i + 1, a = k * 2.399, dd = 2.4 + (k % 4) * 1.7; return [Math.cos(a) * dd, 10.4 + (k % 3) * 0.5 - dd * 0.12, Math.sin(a) * dd]; }), 0x64564a) : [tinted(new THREE.CylinderGeometry(0.7, 1.1, 7, 7).translate(0, 3.5, 0), 0x4a3a2c).toNonIndexed()];
  if (!SPRIG) for (const a of [0.6, 2.7, 4.6]) parts.push(tinted(new THREE.CylinderGeometry(0.35, 0.55, 5, 6).rotateZ(0.7).rotateY(a).translate(Math.cos(a) * 1.4, 8, -Math.sin(a) * 1.4), 0x4a3a2c).toNonIndexed());
  if (CLEAR) {   // the same umbrella; a gulmohar's flowers scattered over all of it
    bloomShare = bloom === 0xe0482a ? 0.42 : 0; for (let k = 0; k < 14; k++) { const a = k * 2.399, d = k === 0 ? 0 : 2.4 + (k % 4) * 1.7; parts.push(clump(2.5 + (k % 2) * 0.6, Math.cos(a) * d, 10.8 + (k % 3) * 0.5 - d * 0.12, Math.sin(a) * d, new THREE.Color(crown).multiplyScalar(k % 2 ? 1 : 0.85).getHex(), 0.72)); }
    bloomShare = 0; return mg(parts)!;
  }
  if (REAL) {   // the rain tree's wide umbrella, as many leafy clumps (flowering ones mixed in on a gulmohar)
    for (let k = 0; k < 12; k++) { const a = k * 2.399, d = k === 0 ? 0 : 2.6 + (k % 3) * 2.0, col = bloom !== crown && k % 3 === 0 ? bloom : k % 2 ? crown : new THREE.Color(crown).multiplyScalar(0.82).getHex();
      parts.push(clump(3.0 + (k % 2) * 0.7, Math.cos(a) * d, 10.8 + (k % 3) * 0.5 - d * 0.12, Math.sin(a) * d, col, 0.7)); }
    return mg(parts)!;
  }
  const blobs: [number, number, number, number][] = [[0, 11, 0, 5.5], [4, 10.2, 1, 4.2], [-3.5, 10.4, -1.8, 4.4], [1, 10, -4, 4], [-1.5, 10.2, 3.8, 4.2]];
  blobs.forEach(([x, y, z, r], i) => parts.push(tinted(new THREE.IcosahedronGeometry(r, 1).scale(1.25, 0.6, 1.25).translate(x, y, z), i === 0 && bloom !== crown ? bloom : i % 2 ? crown : bloom).toNonIndexed()));
  return mg(parts)!;
}

/** A tulsi vrindavan: the square plinth in a Goan front yard, whitewashed with a painted band, the holy basil on top. */
function tulsiGeo(): THREE.BufferGeometry {
  return mg([
    tinted(new THREE.BoxGeometry(1.1, 0.25, 1.1).translate(0, 0.12, 0), 0xb8b0a0).toNonIndexed(),
    tinted(new THREE.BoxGeometry(0.8, 0.9, 0.8).translate(0, 0.7, 0), 0xf2ece0).toNonIndexed(),
    tinted(new THREE.BoxGeometry(0.84, 0.16, 0.84).translate(0, 0.62, 0), 0xc8402a).toNonIndexed(),
    tinted(new THREE.BoxGeometry(0.95, 0.12, 0.95).translate(0, 1.2, 0), 0xe8a838).toNonIndexed(),
    tinted(new THREE.IcosahedronGeometry(0.45, 0).scale(1, 1.2, 1).translate(0, 1.65, 0), 0x3f7a30).toNonIndexed(),
  ])!;
}

/** A scooter on its stand: a coloured body, a black seat, two small wheels and the handlebar. */
function scooterGeo(col: number): THREE.BufferGeometry {
  const w = (x: number) => tinted(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 10).rotateX(Math.PI / 2).translate(x, 0.28, 0), 0x1c1c1c).toNonIndexed();
  return mg([
    w(-0.6), w(0.65),
    tinted(new THREE.BoxGeometry(1.1, 0.35, 0.42).translate(-0.15, 0.55, 0), col).toNonIndexed(),
    tinted(new THREE.BoxGeometry(0.55, 0.12, 0.36).translate(-0.3, 0.8, 0), 0x222222).toNonIndexed(),
    tinted(new THREE.BoxGeometry(0.18, 0.75, 0.38).translate(0.55, 0.65, 0), col).toNonIndexed(),
    tinted(new THREE.BoxGeometry(0.06, 0.06, 0.65).translate(0.6, 1.08, 0), 0x2a2a2a).toNonIndexed(),
  ])!;
}

/** A fishing canoe pulled up on the sand: a long dark hull, a painted band, the outrigger float on its two booms. */
function canoeGeo(band: number): THREE.BufferGeometry {
  // the hull: a long box narrowing to a raised point at each end, dark tarred wood with a painted band along the gunwale
  const hull = new THREE.BoxGeometry(6.4, 0.75, 1.05, 8, 1, 1), hp = hull.attributes.position;
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), t = Math.abs(x) / 3.2; hp.setZ(i, hp.getZ(i) * (1 - Math.pow(t, 3) * 0.85)); if (hp.getY(i) > 0) hp.setY(i, hp.getY(i) + t * t * 0.35); }
  hull.computeVertexNormals(); hull.translate(0, 0.42, 0);
  return mg([
    tinted(hull, 0x3a2c22).toNonIndexed(),
    tinted(new THREE.BoxGeometry(5.2, 0.16, 1.1).translate(0, 0.72, 0), band).toNonIndexed(),
    tinted(new THREE.BoxGeometry(4.8, 0.06, 0.8).translate(0, 0.8, 0), 0x5a4636).toNonIndexed(),
    tinted(new THREE.BoxGeometry(0.1, 0.1, 2.6).translate(-1.4, 0.75, 1.3), 0x6a5a48).toNonIndexed(),
    tinted(new THREE.BoxGeometry(0.1, 0.1, 2.6).translate(1.4, 0.75, 1.3), 0x6a5a48).toNonIndexed(),
    tinted(new THREE.CylinderGeometry(0.16, 0.16, 4.2, 6).rotateZ(Math.PI / 2).translate(0, 0.3, 2.6), 0x5a4a38).toNonIndexed(),
  ])!;
}

export function buildTrees(d: PanjimData, g: Ground, bi: BuildingIndex, si: StreetIndex, houses: Building[] = [], origin: [number, number] = [0, 0]): THREE.Group { const it = treeSteps(d, g, bi, si, houses, origin); let r = it.next(); while (!r.done) r = it.next(); return r.value; }

/** Trees far away: one rounded canopy (20 faces) each, in the tree's own colour, all the kinds in a map square in one
 *  draw call. They stand out to the edge of the haze, so the hills are wooded from the plane instead of bare until the
 *  full trees come in a few hundred metres off. */
/** A far-off tree: a picture of a leafy crown on a card that always faces the camera (an impostor), two triangles. A ball
 *  of twenty faces showed as a pale hexagon at the distance the plane sees the woods from; a crown painted once (many
 *  overlapping leaf clusters, lit from above, darker underneath) reads as a tree there, and costs a tenth as much. */
const FAR_GEO = (() => {
  const g = new THREE.PlaneGeometry(2, 2), n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);   // lit like a crown seen from above (the sun and the sky on it, not on its edge)
  return g;
})();
function crownTexture(): THREE.Texture {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // leaf clusters over a rounded crown: light towards the top (the sun), darker below and at the edge
  for (let k = 0; k < 190; k++) {   // (many small ones: a few big ones read as a round cartoon cloud)
    const a = rnd() * Math.PI * 2, lobe = 0.86 + 0.14 * Math.sin(a * 5 + 1.3) * Math.cos(a * 3), d = Math.sqrt(rnd()) * 0.43 * lobe, cx = 0.5 + Math.cos(a) * d, cy = 0.53 + Math.sin(a) * d * 0.9, r = k < 40 ? 0.085 + rnd() * 0.03 : 0.028 + rnd() * 0.034;
    const lit = Math.max(0, Math.min(1, 0.95 - (cy - 0.25) * 1.25 - d * 0.35)), v = Math.round(Math.min(255, (168 + lit * 88) * (0.86 + rnd() * 0.22)));
    const gr = x.createRadialGradient(cx * S - r * S * 0.3, cy * S - r * S * 0.35, r * S * 0.1, cx * S, cy * S, r * S);
    gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(1, `rgb(${Math.round(v * 0.78)},${Math.round(v * 0.78)},${Math.round(v * 0.78)})`);
    x.fillStyle = gr; x.beginPath(); x.arc(cx * S, cy * S, r * S, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;   // (light and shade only: the tree's own colour comes from the instance)
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const farMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: typeof document === 'undefined' ? null : crownTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
/** Where the child is and how far out the full trees reach (set by main.ts): nearer than that, the far canopies fold
 *  away on the graphics card, so a big square of them can be drawn in one go without doubling the full trees. */
export const farTrees = { eye: { value: new THREE.Vector2() }, near: { value: 0 }, band: { value: 110 }, clear: { value: 0 }, fold: { value: 0 }, grey: { value: 0 }, out: { value: new THREE.Vector3(0, 0, 1e9) } };   // (clear: in the jungle, how far the camera is from you; fold: 0 to 1, how much the trees between shrink away; grey: 0 to 1, the trunks' brown gone grey, as in the Tambdi Surla forest)
/** The hand-over between the full trees and the far canopies: over `band` metres before `near`, each full tree shrinks
 *  away into its spot as its canopy grows in there. The canopy is there first: it grows inside the crown over the first
 *  half of the band, and only then does the full tree go, so no tree is ever gone from the hill (both half size at once,
 *  as it was until 24 Dec 2026, read as trees vanishing in a line that swept over the hills). (It was a pixel-by-pixel stipple until 17 Dec 2026: on phones that ring read as pixelated.)
 *  No line where one kind ends and the other starts, and nothing pops. Shared by both materials. */
const FADE_V = 'uniform vec2 uEye; uniform float uNear; uniform float uBand;\n';
const fadeShare = (near: boolean) => `
    vec4 fadeAt = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float fadeD = distance(fadeAt.xz, uEye);
    float vFade = ${near ? '1.0 - smoothstep(uNear - uBand * 0.5, uNear, fadeD)' : 'smoothstep(uNear - uBand, uNear - uBand * 0.5, fadeD)'};
    float fadeS = sqrt(max(vFade, 0.0));`;
const FADE_CULL = `
    if (vFade <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // wholly the other kind here: nothing to draw`;
/** The full trees' material: fades out towards the far canopies. */
/** Many small leaves cut out of each big leaf spray: cells through the crown's own space, a leaf in each, turned and
 *  shaded its own way, with the light between them. Too small to see (far off), it fades back to the plain spray.
 *  `q`: the place, in leaves; `k`: how much; `thick`: 0 airy, 1 closed. For the Tambdi Surla forest and its bushes. */
export const SMALL_LEAVES = `
vec3 lh(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
bool smallLeaves(vec3 q, vec2 card, float k, float thick, inout vec3 col) {
  float w = length(fwidth(q)), L = exp2(clamp(floor(log2(max(w / 0.42, 1.0))), 0.0, 2.0)); q /= L; w /= L;   // (further off, fewer and bigger leaves: still leaves, never a flat square)
  q.x += 0.5 * mod(floor(q.y), 2.0); float near = k * (1.0 - smoothstep(0.30, 0.95, w)); if (w > 2.0) return false;
  vec3 i = floor(q), h = lh(i + 7.0), f = q - i - 0.5 - (h - 0.5) * 0.46, ax = normalize(h.zxy - 0.5 + vec3(0.01, 0.0, 0.0));
  float along = dot(f, ax), d = length(f - ax * along * 0.52), edge = 0.40 + 0.10 * h.y + 0.16 * thick;
  if (d > edge + (1.0 - near) * 0.9 || abs(card.x) + abs(card.y) + (h.z - 0.62) * 0.95 * k * (1.0 - smoothstep(1.0, 2.0, w)) > 1.02) return true;   // (whole leaves missing along the spray's rim: no square outline)
  float vein = 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.07, length(f - ax * along)));   // the midrib
  col *= mix(1.0, (0.62 + 0.86 * h.x) * vein * (1.12 - 0.5 * smoothstep(edge * 0.4, edge, d)), near); col.r *= 1.0 + (h.z - 0.45) * 0.45 * near; return false; }
`;
/** Marks where each point of a leaf spray (a diamond of two faces) lies across it, for `SMALL_LEAVES`: 0 in its middle, 1 at its rim. */
export function leafCards(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = geo.attributes.position; if (geo.index || geo.attributes.aCard || !p) return geo;
  const a = new Float32Array(p.count * 2), eq = (i: number, j: number) => Math.abs(p.getX(i) - p.getX(j)) + Math.abs(p.getY(i) - p.getY(j)) + Math.abs(p.getZ(i) - p.getZ(j)) < 1e-4, put = (i: number, u: number, v: number) => { a[i * 2] = u; a[i * 2 + 1] = v; };
  for (let i = 0; i + 5 < p.count; i += 6) { const one = eq(i, i + 3) && eq(i + 2, i + 4), two = !one && eq(i, i + 3) && eq(i + 1, i + 5); if (!one && !two) continue; put(i, -1, 0); put(i + 3, -1, 0); if (one) { put(i + 1, 0, 1); put(i + 2, 1, 0); put(i + 4, 1, 0); put(i + 5, 0, -1); } else { put(i + 1, 1, 0); put(i + 2, 0, 1); put(i + 4, 0, -1); put(i + 5, 1, 0); } }
  geo.setAttribute('aCard', new THREE.BufferAttribute(a, 2)); return geo;
}
function nearTreeMaterial(m: THREE.MeshLambertMaterial) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uEye = farTrees.eye; sh.uniforms.uNear = farTrees.near; sh.uniforms.uBand = farTrees.band; sh.uniforms.uClear = farTrees.clear; sh.uniforms.uFold = farTrees.fold; sh.uniforms.uGrey = farTrees.grey;
    sh.vertexShader = FADE_V + 'uniform float uClear; uniform float uFold; uniform float uGrey; varying float vHeart; varying float vLeaf; varying vec3 vHp; attribute vec2 aCard; varying vec2 vCard;\n' + sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
    #ifdef USE_COLOR
    vHeart = 0.0; vHp = position; vCard = aCard; vLeaf = color.r > color.g * 1.12 ? 0.0 : uGrey;
    if (uGrey > 0.0 && color.r > color.g * 1.12) vColor.rgb = mix(vColor.rgb, dot(vColor.rgb, vec3(0.4, 0.4, 0.2)) * vec3(1.75, 1.62, 1.35), 0.85 * uGrey);
    else if (uGrey > 0.0 && color.g < 0.09) { vHeart = uGrey * (1.0 - smoothstep(0.025, 0.05, color.g)); vColor.rgb += vec3(0.42, 1.0, 0.22) * (0.09 - color.g) * 0.8 * uGrey; }   // seen from under the trees, the inside of a crown is dim green, not black
    #endif`).replace('#include <project_vertex>', fadeShare(true) + `
    #ifdef USE_COLOR
    if (uGrey > 0.0 && color.r > color.g * 1.12) transformed.xz *= 1.0 - 0.42 * uGrey;   // tall slim stems, as in that forest
    #endif
    if (uFold > 0.0) { vec3 cv = (viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 6.0, 0.0, 1.0)).xyz; float inWay = uFold * smoothstep(-uClear + 4.0, -uClear + 13.0, cv.z); fadeS *= 1.0 - inWay * (1.0 - smoothstep(5.0, 11.0, length(vec3(cv.xy, max(cv.z, 0.0))))); if (uGrey > 0.0) fadeS *= 1.0 - uFold * uGrey * smoothstep(0.0, 1.0, (uClear - 14.0) / 20.0) * (1.0 - smoothstep(0.58, 0.72, length(cv) / min(uClear, 58.0))); }   // (round the Tambdi Surla temple the trees right at the camera too, or one of them covers half the view)` + '\n    transformed *= fadeS;   // shrinks into its foot\n#include <project_vertex>' + FADE_CULL);
    // ...and the crown's heart is leaves with light between them, not a lump (only in that forest: uGrey)
    sh.fragmentShader = 'varying float vHeart; varying float vLeaf; varying vec3 vHp; varying vec2 vCard;\n' + SMALL_LEAVES + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    if (vLeaf > 0.01 && smallLeaves(vHp * 5.2, vCard, vLeaf, vHeart, diffuseColor.rgb)) discard;`);
  };
  m.customProgramCacheKey = () => 'near-trees';
  return m;
}
/** The forest round Tambdi Surla, where it lies in all of Goa (metres; set when its own map's trees are planted): the next pieces' hills carry it on. */
let forestAt: [number, number, number, number, number] | null = null;
const FOREST = 2300;   // how far from the temple or the falls its own trees grow
/** That forest's far crowns: each grows in at its place over the last 300 m before `out` (never a square of them at once), and the
 *  further off the fewer and the wider, one by one as you go. */
const farForest = (sh: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }) => {
  farShader(sh);
  sh.fragmentShader = 'varying float vOut;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.066, 0.110, 0.028) * (0.55 + 0.45 * clamp(diffuseColor.g / 0.10, 0.0, 2.0)), 0.8 * vOut);   // (the last of them as the wooded hill painted behind them)`);
  sh.vertexShader = 'varying float vOut;\n' + sh.vertexShader.replace('// the card faces the camera', `float turnR = fract(dot(fadeAt.xz, vec2(0.7548777, 0.5698403))), keepS = mix(1.0, 0.36, smoothstep(500.0, 1500.0, fadeD));
    float outS = 1.0 - smoothstep(uOut.z - 400.0, uOut.z, distance(fadeAt.xz, uOut.xy) + 200.0 * (turnR - 0.5)); vOut = smoothstep(uOut.z - 1100.0, uOut.z - 250.0, distance(fadeAt.xz, uOut.xy)); vFade *= outS > 0.0 ? 0.12 + 0.88 * outS : 0.0; vFade *= clamp((keepS * 1.1 - turnR) / 0.1, 0.0, 1.0);
    fadeS = sqrt(max(vFade, 0.0)) * inversesqrt(keepS); if (fract(turnR * 7.0) < 0.5) vMapUv.x = 1.0 - vMapUv.x;
    // the card faces the camera`);   // (half of them the other way round)
};
const farShader = (sh: { uniforms: Record<string, { value: unknown }>; vertexShader: string }) => {
  sh.uniforms.uEye = farTrees.eye; sh.uniforms.uNear = farTrees.near; sh.uniforms.uBand = farTrees.band; sh.uniforms.uOut = farTrees.out;
  sh.vertexShader = FADE_V + 'uniform vec3 uOut;\n' + sh.vertexShader.replace('#include <project_vertex>', fadeShare(false) + `
    if (uOut.z < 1e8) fadeS *= 1.0 - smoothstep(uOut.z - 300.0, uOut.z, distance(fadeAt.xz, uOut.xy));   // (round Tambdi Surla none past where the land is all there)
    // the card faces the camera, centred on the crown, its size the canopy's (the instance's x and y scale), grown in by fadeS
    vec4 bc = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float br = length(vec3(instanceMatrix[0])) * fadeS, bh = max(length(vec3(instanceMatrix[1])), length(vec3(instanceMatrix[0])) * 0.8) * fadeS;
    vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec4 mvPosition = viewMatrix * vec4(bc.xyz + camR * position.x * br * 1.2 + camU * position.y * bh * 1.2, 1.0);
    gl_Position = projectionMatrix * mvPosition;` + FADE_CULL);
};
farMat.onBeforeCompile = farShader; farMat.customProgramCacheKey = () => 'far-trees';

/** The jungle's far canopies (round Dudhsagar, seen across a valley): a picture of the full tree itself, drawn once from
 *  its own leaves as the sun and the sky light them, on a card where the tree stands. The painted crown above, flat and
 *  paler, showed every tree that handed over as gone. `hw`, `hh`: the card's half width and half height, `y`: its
 *  middle's height, for a tree at scale 1. */
interface Baked { mat: THREE.MeshLambertMaterial; hw: number; hh: number; y: number }
const bakedOf = new WeakMap<THREE.BufferGeometry, Baked>();
function bakedTree(geo: THREE.BufferGeometry): Baked {
  const had = bakedOf.get(geo); if (had) return had;
  if (geo.userData.forest) { const { map, ...at } = forestPicture(geo.userData.kind as number), mat = new THREE.MeshLambertMaterial({ map, color: new THREE.Color(1.34, 1.30, 1.5), alphaTest: 0.35, side: THREE.DoubleSide }); mat.onBeforeCompile = farForest; mat.customProgramCacheKey = () => 'far-forest'; const b = { mat, ...at }; bakedOf.set(geo, b); return b; }
  const EL = 0.35, ce = Math.cos(EL), se = Math.sin(EL), pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color, ix = geo.index;
  const n = (ix ? ix.count : pos.count) / 3, at = (k: number) => ix ? ix.getX(k) : k;   // (seen from 20 degrees up, as a hillside across a valley is)
  let x0 = 1e9, x1 = -1e9, v0 = 1e9, v1 = -1e9; const tri: { d: number; p: number[]; c: string }[] = [], tint = new THREE.Color();
  const sun = new THREE.Vector3(0.45, 0.8, 0.4).normalize(), up = 0.58 + 0.42 * sun.y;
  for (let f = 0; f < n; f++) {
    const p: number[] = []; let d = 0, nx = 0, ny = 0, nz = 0, cr = 0, cg = 0, cb = 0, my = 0;
    for (let k = 0; k < 3; k++) {
      const i = at(f * 3 + k), X = pos.getX(i), Y = pos.getY(i), Z = pos.getZ(i), v = Y * ce - Z * se;
      p.push(X, v); d += Z * ce + Y * se; my += Y / 3; nx += nor.getX(i); ny += nor.getY(i); nz += nor.getZ(i); cr += col.getX(i) / 3; cg += col.getY(i) / 3; cb += col.getZ(i) / 3;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const L = Math.hypot(nx, ny, nz) || 1; let dot = (nx * sun.x + ny * sun.y + nz * sun.z) / L; if (nz * ce + ny * se < 0) dot = -dot;   // (a leaf is lit on the side you see)
    const li = (0.38 + 0.2 * ny / L + 0.42 * Math.max(0, dot)) / up * (0.72 + 0.05 * Math.min(8, Math.max(0, my - 3)));   // the sky, the sun, and the shade low down inside a wood
    tint.setRGB(cr * li * BAKE[0], cg * li * BAKE[1], cb * li * BAKE[2]); tri.push({ d, p, c: '#' + tint.getHexString() });
  }
  tri.sort((a, b) => a.d - b.d);
  const S = 128, hw = (x1 - x0) / 2, hh = (v1 - v0) / 2, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!;
  const u = (X: number) => 2 + (X - x0) / (2 * hw) * (S - 4), w = (v: number) => S - 2 - (v - v0) / (2 * hh) * (S - 4); x.lineWidth = 0.7;
  for (const t of tri) { x.fillStyle = x.strokeStyle = t.c; x.beginPath(); x.moveTo(u(t.p[0]), w(t.p[1])); x.lineTo(u(t.p[2]), w(t.p[3])); x.lineTo(u(t.p[4]), w(t.p[5])); x.closePath(); x.fill(); x.stroke(); }
  // the see-through pixels take the leaves' mean colour, or the smaller copies of the picture would get black edges
  const im = x.getImageData(0, 0, S, S), a = im.data; let sr = 0, sg = 0, sb = 0, m = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 200) { sr += a[i]; sg += a[i + 1]; sb += a[i + 2]; m++; }
  for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 8) { a[i] = sr / m; a[i + 1] = sg / m; a[i + 2] = sb / m; }
  const px = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) px.set(a.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
  const map = new THREE.DataTexture(px, S, S); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide }); mat.onBeforeCompile = farShader; mat.customProgramCacheKey = () => 'far-trees';
  const b = { mat, hw, hh, y: (v0 + v1) / 2 / ce }; bakedOf.set(geo, b); return b;
}
const BAKE = [0.84, 0.84, 0.86];   // (matched by measuring one hillside drawn both ways)
/** A kind of tree's canopy: its middle's height, its radius and half-height (at scale 1), and its colour. */
const canopies = new WeakMap<THREE.BufferGeometry, { y: number; r: number; h: number; col: THREE.Color }>();
function canopyOf(geo: THREE.BufferGeometry) {
  let c = canopies.get(geo); if (c) return c;
  geo.computeBoundingBox(); const b = geo.boundingBox!, top = b.max.y, ht = top - b.min.y, from = top - ht * 0.6;
  const pos = geo.attributes.position, col = geo.attributes.color, sum = new THREE.Color(0, 0, 0); let n = 0;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > from && col) { sum.r += col.getX(i); sum.g += col.getY(i); sum.b += col.getZ(i); n++; }
  c = { y: top - ht * 0.3, r: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, h: ht * 0.32, col: n ? sum.multiplyScalar(1 / n) : new THREE.Color(0x4f8a3c) };
  canopies.set(geo, c); return c;
}

/** Three whole numbers to one well-mixed 32-bit number (the same every time). */
function hash3(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0;
}
/** A little sequence of numbers in [0, 1) from a seed (mulberry32). */
function stream(seed: number): () => number {
  let t = seed >>> 0;
  return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

/** Part of a map's trees: only the squares (240 m, counted across all of Goa) that `want` says yes to. Each tree comes from
 *  where it stands, so planted in parts they are the same trees; `keep` holds what the parts share. */
export interface TreePart { want: (i: number, j: number) => boolean; keep: Map<string, unknown>; salt: boolean }
/** The same, in small steps (it pauses at each `yield`): a neighbouring piece's trees, a few milliseconds a frame. */
const UP = new THREE.Vector3(0, 1, 0);
export function* treeSteps(d: PanjimData, g: Ground, bi: BuildingIndex, si: StreetIndex, houses: Building[] = [], origin: [number, number] = [0, 0], part?: TreePart): Generator<void, THREE.Group> {
  const once = <T,>(k: string, make: () => T): T => { if (!part) return make(); if (!part.keep.has(k)) part.keep.set(k, make()); return part.keep.get(k) as T; };   // (the shapes and materials all the parts of a planting share)
  const group = new THREE.Group(); group.name = 'trees';
  // Every choice comes from where it is in Goa (`origin`: where this map's corner lies, in metres across all of Goa), never
  // from the order things were made: the same spot grows the same tree whether it was built as part of the piece you are
  // on or as a block of a neighbouring one (a running sequence gave a different forest each way: it changed as you flew over)
  const [ox, oz] = origin, tx0 = Math.round(ox / T), tz0 = Math.round(oz / T);
  const H = (X: number, Z: number, salt: number) => hash3(Math.round((X + ox) * 10), Math.round((Z + oz) * 10), salt) / 4294967296;
  const inPart = (X: number, Z: number) => !part || part.want(Math.floor((X + ox) / 240), Math.floor((Z + oz) / 240));
  const lawn = openGround(d);
  if (g.fort || lawn) { const at = bi, fort = g.fort; bi = Object.create(at) as typeof bi; bi.solid = (X, Z, r) => at.solid(X, Z, r) || !!fort?.bare(X, Z) || !!lawn?.(X, Z); }   // nothing grows on Fort Aguada's walls and court, nor before Old Goa's churches
  const jungle = jungleOf(d), onRoad = roadClear(d);
  let calls = 0; const country = hasCountry(d);
  if (CLEAR && g.glen?.temple && !g.patch) forestAt = [g.glen.x + ox, g.glen.z + oz, g.glen.temple.x + ox, g.glen.temple.z + oz, g.heightAt(g.glen.temple.x, g.glen.temple.z)];
  const fa = CLEAR && typeof document !== 'undefined' && !g.patch ? forestAt : null, inForest = (X: number, Z: number) => !!fa && Math.min(Math.hypot(X + ox - fa[0], Z + oz - fa[1]), Math.hypot(X + ox - fa[2], Z + oz - fa[3])) < FOREST;
  const spots = function* (letter: string, per: number): Generator<void, [number, number][]> {
    const due = slicer(2), out: [number, number][] = [], salt = 1000 + calls++;   // (the calls come in the same order every time)
    for (let y = 0; y < d.H; y++) for (let x = 0; x < d.W; x++) {
      if (x === 0 && due()) yield;
      if (part && !inPart((x + 0.5) * T, (y + 0.5) * T)) continue;   // (12 tiles to a square, to the metre)
      const river = d.rows[y][x] === 'W' && !!g.glen?.owns((x + 0.5) * T, (y + 0.5) * T), own = river ? 'F' : d.rows[y][x], wild = !!jungle && (own === 'F' || own === 'G') && jungle((x + 0.5) * T, (y + 0.5) * T) > 0.5;   // the jungle round Dudhsagar and along its jeep road: a closed canopy, no coconut palms
      const hill = !wild && !!fa && (own === 'F' || own === 'G') && inForest((x + 0.5) * T, (y + 0.5) * T) && (own === 'F' || g.heightAt((x + 0.5) * T, (y + 0.5) * T) > fa[4] + 30);   // (its hills are wooded to their tops)
      if (wild || hill ? letter !== 'F' || per < 0.9 : own !== letter) continue;
      const rnd = stream(hash3(x + tx0, y + tz0, salt));   // this tile's own
      const tall = wild ? g.wild?.jungle((x + 0.5) * T, (y + 0.5) * T) ?? 0 : 0;   // (round the falls the trees are half as big again, and need fewer to close over)
      for (let k = 0; k < Math.floor((wild ? per * (3 - 0.9 * tall) : hill ? per * (LIGHT ? 1.2 : 1.7) : per) + rnd()); k++) {
        const X = (x + rnd()) * T, Z = (y + rnd()) * T;
        if (wild && (g.wild?.bare(X, Z) || onRoad(X, Z))) continue; if (g.glen?.temple && inBrook(d, g.glen.temple, X, Z, 1.6)) continue;   // (trunks on the banks, none in the water)
        if (!bi.solid(X, Z, 3) && !si.at(X, Z) && !(country && (saltAt(d, X, Z) || (letter === 'G' && farmAt(d, X, Z)))) && !kulaAt(X + ox, Z + oz)) out.push([X, Z]);   // (no trees out in the salt pans or the fields; the plantations have their own palms: world/kula.ts [kula hook])
      }
    }
    return out;
  };
  // trees are grouped into map squares 240 m across, one instanced mesh each, so the squares off-screen or far away are
  // skipped entirely (a single mesh for the whole town meant every tree was drawn every frame)
  const mat = once('mat', () => nearTreeMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !NEW_LOOK })));   // the new look: soft rounded shading; fades into the far canopies
  const farCells = new Map<number, [number, number, number, number, number, THREE.Color][]>();   // far canopies, by map square
  const wildCells = new Map<string, { k: number; b: Baked; list: [number, number, number, number, THREE.Color][] }>();   // the jungle's, by map square and kind of tree
  // (the palm trunks, unshaded, have a material of their own: sharing the shaded trees' one, every square switched it
  // between its two kinds and three.js rebuilt its settings at each switch, about 100 MB of garbage a second in Corlim)
  let plainMat: THREE.Material | null = null;
  // a far canopy's colour: the tree's own; in the jungle as dark as the near trees there, and no two alike
  const farCol = (X: number, Z: number, col: THREE.Color) => { const j = g.wild ? g.wild.jungle(X, Z) : 0; if (!j) return col; const v = 1 - j + j * (0.66 + 0.44 * H(X, Z, 12)); return new THREE.Color(0.115, 0.215, 0.055).lerp(col, 0.35).multiply(new THREE.Color(1 - 0.22 * j, 1 - 0.18 * j, 1 - 0.24 * j)).multiplyScalar(v); };
  const shadeOf = (X: number, Z: number) => { const c = new THREE.Color().setScalar(0.82 + H(X, Z, 3) * 0.32), j = jungle?.(X, Z) ?? 0, w = g.glen?.jungle(X, Z) ?? 0; if (w) { const h = H(X, Z, 15); c.multiply(new THREE.Color(1 + (0.02 + 0.6 * h) * w, 1 + (0.28 + 0.42 * h) * w, 1 - 0.05 * w)); }   // (round the Tambdi Surla falls the light, yellow-green jungle of the user's photograph)
    if (j) c.multiply(new THREE.Color(1 - (0.42 - 0.34 * H(X, Z, 13)) * j, 1 - (0.28 - 0.22 * H(X, Z, 13)) * j, 1 - (0.36 - 0.2 * H(X, Z, 14)) * j)); return c; };
  const wildIds: Baked[] = [], tc = new THREE.Color(), woodTone = (X: number, Z: number) => { const h = H(X, Z, 15), l = 0.74 + 0.5 * H(X, Z, 3); const w = g.glen && Math.hypot(X - g.glen.x, Z - g.glen.z) < 500 ? 0.84 : 1; return tc.clone().setRGB(l * (0.82 + 0.5 * h), l * w, l * (0.95 - 0.3 * h) * w); };   // (in the Tambdi Surla forest no two trees alike: some yellower, some dark)
  const place = function* (geo: THREE.BufferGeometry, list: ([number, number] | [number, number, number])[], scale: [number, number], shade = true, given?: THREE.Material) {   // a map square at a time
    const material = given ?? (shade || !NEW_LOOK ? mat : (plainMat ??= once('plain', () => nearTreeMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !NEW_LOOK })))));
    const C = 240, cells = new Map<number, [number, number][]>();   // (squares of all Goa, so a block and a whole piece group them alike)
    // (the keys count squares from 2048 below zero: the pieces south of Panjim lie at negative z, and k % 4096 broke there)
    for (const q of list) { const k = (Math.floor((q[0] + ox) / C) + 2048) * 4096 + Math.floor((q[1] + oz) / C) + 2048; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(q as [number, number]); }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const cp = shade ? canopyOf(geo) : null, tone = geo.userData.forest ? woodTone : shadeOf;
    for (const [k, items] of cells) {
      if (part && !part.want(Math.floor(k / 4096) - 2048, (k % 4096) - 2048)) continue;
      if (g.glen && !geo.userData.forest) for (const q of [geo, geo.userData.hi, geo.userData.far]) if (q) leafCards(q as THREE.BufferGeometry);
      const mesh = new THREE.InstancedMesh(geo, material, items.length);
      if (geo.userData.hi) mesh.userData.lod = [geo, geo.userData.hi, geo.userData.far ?? geo];   // (phones: coarse here, fine when close: main.ts swaps them)
      // (no far canopy over a street or a house: from high up they covered them)
      const deep = g.wild ? g.wild.jungle(items[0][0], items[0][1]) > 0.3 : false; if ((g.wild || geo.userData.forest) && geo.userData.wild && mesh.userData.lod) mesh.userData.lod[2] = geo;
      const wild = (g.wild || geo.userData.forest) && cp && geo.userData.wild && typeof document !== 'undefined' ? bakedTree(geo) : null; if (wild && !wildIds.includes(wild)) wildIds.push(wild);
      const thin = deep || geo.userData.forest ? 1 : items.length > 150 ? 3 : items.length > 60 ? 2 : 1;   // (round Dudhsagar a far canopy for every tree, where it stands: seen from the air, none may go missing as the full trees hand over)
        // far off, a dense wood needs fewer, bigger canopies (big enough to read as one canopy)

      items.forEach((it, i) => {
        const [X, Z] = it, sc = (scale[0] + H(X, Z, 1) * (scale[1] - scale[0])) * (shade && g.wild && !geo.userData.forest ? 1 + 0.65 * g.wild.jungle(X, Z) * (0.5 + H(X, Z, 8)) : geo.userData.forest ? 1.35 - 0.35 * (jungle?.(X, Z) ?? 0) : 1);   // (outside the thick of it the trees stand wider apart: bigger crowns, or the ground shows between them)
        q.setFromAxisAngle(UP, (it as number[])[2] ?? H(X, Z, 2) * Math.PI * 2);
        m.compose(p.set(X, g.heightAt(X, Z), Z), q, s.set(sc, sc, sc)); mesh.setMatrixAt(i, m);
        if (wild && H(X, Z, 4) * thin < 1) { const fk = (Math.floor((X + ox) / 960) + 2048) * 4096 + Math.floor((Z + oz) / 960) + 2048, id = fk + ':' + wildIds.indexOf(wild); let w = wildCells.get(id); if (!w) wildCells.set(id, w = { k: fk, b: wild, list: [] }); w.list.push([X, g.heightAt(X, Z) + wild.y * sc, Z, sc * Math.sqrt(thin), tone(X, Z)]); }
        else if (!wild && cp && H(X, Z, 4) * thin < 1 && !bi.solid(X, Z, 7) && !si.at(X, Z) && !si.at(X + 6, Z) && !si.at(X - 6, Z) && !si.at(X, Z + 6) && !si.at(X, Z - 6)) { const fk = (Math.floor((X + ox) / 960) + 2048) * 4096 + Math.floor((Z + oz) / 960) + 2048; let far = farCells.get(fk); if (!far) farCells.set(fk, far = []); const k2 = sc * Math.sqrt(thin) * 1.08; far.push([X, g.heightAt(X, Z) + cp.y * sc, Z, cp.r * k2, cp.h * sc * (1 + (Math.sqrt(thin) - 1) * 0.5), farCol(X, Z, cp.col)]); }   // (one in `thin` kept, each wider by its square root: together they cover the ground the full trees did, so the wood stays as thick past where they end)
        if (NEW_LOOK && shade) mesh.setColorAt(i, tone(X, Z));   // no two trees quite the same shade
      });
      mesh.computeBoundingSphere();
      mesh.userData.cell = [(Math.floor(k / 4096) - 2048 + 0.5) * C - ox, ((k % 4096) - 2048 + 0.5) * C - oz];   // for hiding far squares (this map's own metres)
      mesh.visible = false;   // shown by the game's next look round, once the ground under it is made
      mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh); yield;
    }
  };
  // coconut palms: the Blender one where it loaded (its trunk, then its fronds), else the drawn one
  const coco = NEW_LOOK ? coconutModel() : null;
  const frondMat = coco ? once('frond', () => nearTreeMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, map: coco.map, alphaTest: 0.35, ...(CLEAR ? { color: new THREE.Color(1.75, 1.7, 1.35) } : {}) }))) : null;
  const palms = function* (list: ([number, number] | [number, number, number])[], scale: [number, number]) {
    if (coco && frondMat) { yield* place(coco.wood, list, scale, false); yield* place(coco.cards, list, scale, true, frondMat); }
    else yield* place(NEW_LOOK ? palmLevels() : palmGeo(), list, scale);
  };
  if (NEW_LOOK) {
    // woods: dense mixed canopy (the Raj Bhavan hill at Dona Paula, Altinho's slopes), with coconut palms through it
    if (REAL) {
      const s1 = yield* spots('F', 1.6), s2 = yield* spots('F', 1.0), s3 = yield* spots('F', 1.2), all = [s1, s2, s3], inWood = (q: [number, number]) => inForest(q[0], q[1]), grown = !!fa && all.some(l => l.some(inWood));   // the forest round Tambdi Surla: trees of its own (world/forestTree.ts)
      const rest = grown ? all.map(l => l.filter(q => !inWood(q))) : all;
      yield* place(once('both1', () => both(() => leafyGeo(0x4e8034))), rest[0], [0.8, 1.35]); yield* place(once('both2', () => both(() => mangoGeo())), rest[1], [0.8, 1.2]); yield* place(once('both3', () => both(() => leafyGeo(0x669a3e))), rest[2], [0.7, 1.2]);
      if (grown) {
        const wood = all.map(l => l.filter(inWood)), size: [number, number][] = [[0.85, 1.25], [0.85, 1.2], [0.7, 1.25]], tm = g.glen?.temple;
        if (tm) { const row = besideWay(tm).filter(([X, Z]) => inPart(X, Z) && !g.isWet(X, Z) && !inBrook(d, tm, X, Z, 1.6)), bank = besideBrook(d, tm).filter(([X, Z]) => inPart(X, Z)); for (const l of wood) for (let i = l.length; i--;) if (onWay(tm, l[i][0], l[i][1], 6.5)) l.splice(i, 1); for (const k of [0, 1, 2, 3]) { wood.push(row.filter(([X, Z]) => Math.floor(H(X, Z, 21) * 4) === k) as unknown as [number, number][]); size.push([0.85, 1.2]); } for (const k of [0, 1, 2, 3]) { wood.push(bank.filter(([X, Z]) => Math.floor(H(X, Z, 21) * 4) === k) as unknown as [number, number][]); size.push([1.1, 1.5]); } }   // the avenue: tall trees right behind both walls, their branches closed over the path
        if (tm && part) shadeFrom(tm.x, tm.z, wood.flatMap((l, k) => l.map(([X, Z]) => [X, Z, crownOf(k > 6 ? k - 4 : k) * (size[k][0] + size[k][1]) / 2] as [number, number, number])));   // (this piece's trees are made a square at a time)
        for (let k = 0; k < wood.length; k++) { const kind = k > 6 ? k - 4 : k; yield* place(once('forest' + kind, () => forestTree(kind)), wood[k], size[k], true, forestMaterial()); yield; }   // (7 to 10: the same four kinds as the avenue's, along the stream)
      }
    }
    else { yield* place(once('both4', () => both(() => leafyGeo(0x5e963c))), (yield* spots('F', 2.6)), [0.8, 1.35]); yield* place(once('both5', () => both(() => leafyGeo(0x76aa45))), (yield* spots('F', 1.2)), [0.7, 1.2]); } yield* palms((yield* spots('F', 0.5)), [0.95, 1.3]); yield;
  } else yield* place(treeGeo(3.5, 3.4, 0x467a3a), (yield* spots('F', 2)), [0.8, 1.4]); yield;
  yield* place(REAL ? once('both6', () => both(() => mangroveGeo())) : treeGeo(1.2, 2.4, 0x2a4a30), (yield* spots('M', 1)), [0.7, 1.1]); yield;   // the mangroves along the creeks
  // coconut palms over the open ground and along the sand, flowering bushes in the gardens
  yield* palms([...(yield* spots('G', 0.35)), ...(yield* spots('S', 0.06)), ...(yield* spots('B', 0.06))], [0.9, 1.25]); yield;   // a few palms on the sand: Miramar is open beach, casuarinas behind it
  yield* place(once('bushGeo', () => bushGeo()), (yield* spots('G', 0.9)), [0.8, 1.2]); yield;
  if (NEW_LOOK && country) {   // the salt pans: coconut palms along their edges, white heaps of raked salt on the bunds
    const sc = once('salt', () => saltScenery(d, g, origin));   // (each part plants the palms and heaps of its own squares)
    if (sc.palms.length) { yield* palms(sc.palms.filter(([X, Z]) => !bi.solid(X, Z, 3) && !si.at(X, Z)), [0.9, 1.25]); yield; }
    if (!part || part.salt) for (const m of saltBunds(d, g, origin, (X, Z) => !bi.solid(X, Z, 2) && !si.at(X, Z))) group.add(m); yield;   // the bunds, raised
    if (sc.heaps.length) { yield* place(once('saltHeapGeo', () => saltHeapGeo()), sc.heaps.filter(([X, Z]) => !bi.solid(X, Z, 10)).map(([X, Z, k]) => [X, Z, k * 6.28] as [number, number, number]), [0.7, 1.3], false, once('saltHeapMat', () => new THREE.MeshLambertMaterial({ vertexColors: true }))); yield; }
  }
  // the casuarina belt along the back of every beach, leaning inland, and the creeper-covered dune in front of it
  if (NEW_LOOK) {
    const sandy = (c: string | undefined) => c === 'S' || c === 'B';
    const belt: [number, number, number][] = [], dune: [number, number][] = [], rowDue = slicer(2);
    for (let y = 2; y < d.H - 2; y++) {
      if (rowDue()) yield;
      for (let x = 2; x < d.W - 2; x++) {
        if (part && !inPart((x + 0.5) * T, (y + 0.5) * T)) continue;
        const c = d.rows[y][x], land = c === 'G' || c === 'F';
        if (!land && !sandy(c)) continue;
        // which way is the sea from here: the sand and water close by, summed
        let sx = 0, sz = 0, nSand = 0, nLand = 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
          const o = d.rows[y + j][x + i];
          if (sandy(o) || o === 'W') { sx -= i; sz -= j; if (sandy(o)) nSand++; } else if (o === 'G' || o === 'F') nLand++;
        }
        if (land ? nSand < 2 : nLand < 3) continue;   // land just behind the sand, or the sand's back edge
        const farFromSea = seaDistance(d, x, y, 7) * T >= BEACH_WIDTH + 10;   // the trees stand back from the water: open sand, then the dune, then the belt
        const rot = Math.atan2(-sz, sx) + (H(x * T, y * T, 9) - 0.5) * 0.6;   // turned so the lean (+x) points inland
        const rnd = stream(hash3(x + tx0, y + tz0, 7177));
        for (let k = 0, n = land && farFromSea ? 3 : 0; k < n; k++) {   // (none on the sand: it stays open)
          const X = (x + rnd()) * T, Z = (y + rnd()) * T;
          if (!bi.solid(X, Z, 3) && !si.at(X, Z)) belt.push([X, Z, rot]);
        }
        const back = seaDistance(d, x, y, 7) * T >= BEACH_WIDTH - 25;   // the back of the beach (none out on the open sand)
        if (back && (sandy(c) || (land && !farFromSea))) for (let k = 0; k < 8; k++) { const X = (x + rnd()) * T, Z = (y + rnd()) * T; if (!bi.solid(X, Z, 3) && !si.at(X, Z)) dune.push([X, Z]); }   // (eight a tile, on the sand's back edge and the land between it and the trees: the creeper-covered dune runs unbroken)
      }
    }
    const cas = casuarinaModel();
    if (cas) {   // the same tree everywhere, each copy turned, sized and tinted its own way (the wood and the needles placed alike)
      yield* place(cas.wood, belt, [0.9, 1.2], false); yield;
      yield* place(cas.cards, belt, [0.9, 1.2], true, once('cas', () => nearTreeMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, map: cas.map, alphaTest: 0.5 })))); yield;
    } else { yield* place(once('casuarinaLevels', () => casuarinaLevels()), belt, [0.95, 1.35]); yield; }
    yield* place(once('duneGeo', () => duneGeo()), dune, [1.5, 2.4], false); yield;
  }
  // shade trees in the gardens and open plots, and tufts of tall grass everywhere green
  if (REAL) {   // shade trees: mangoes and other broadleaves in the yards, and now and then a great banyan
    yield* place(once('both7', () => both(() => leafyGeo(0x5c9038))), (yield* spots('G', 0.18)), [0.6, 1.0]); yield* place(once('both8', () => both(() => mangoGeo())), (yield* spots('G', 0.15)), [0.6, 0.95]); yield* place(once('both9', () => both(() => banyanGeo())), (yield* spots('G', 0.012)), [0.8, 1.1]); yield;
  } else { yield* place(NEW_LOOK ? leafyGeo(0x6ea442) : treeGeo(3.2, 3.0, 0x4f8a3c), (yield* spots('G', 0.35)), [0.6, 1.0]); yield; }
  const tuft = mg([0, 1, 2].map(k => tinted(new THREE.ConeGeometry(0.35, 1.4, 4).rotateZ((k - 1) * 0.35).translate((k - 1) * 0.3, 0.6, 0), k === 1 ? 0x5f9a3e : 0x4a8434).toNonIndexed()))!;
  // grass: no outline and no shadow (there are tens of thousands), in its own group
  const grass = new THREE.Group(); grass.name = 'grass'; group.add(grass);
  const gl: [number, number][] = [];   // grass tufts read as little pyramids: left out for now
  const gm = new THREE.InstancedMesh(tuft, new THREE.MeshLambertMaterial({ vertexColors: true }), gl.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  gl.forEach(([X, Z], i) => { const k = 0.8 + H(X, Z, 5) * 0.7; Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), H(X, Z, 6) * 6.28); M.compose(P.set(X, g.heightAt(X, Z), Z), Q, S.set(k, k, k)); gm.setMatrixAt(i, M); });
  grass.add(gm);
  // avenues: rain trees lining both sides of the main streets (every fourth one a gulmohar in flame-red bloom)
  const ave: [number, number][] = [], ave2: [number, number][] = [];
  const roadDue = slicer(2);
  for (const [f, w, flags] of d.r) {
    if (roadDue()) yield;
    if (w < 9 || (flags & 1)) continue;
    const L = f.length / 2;
    for (let i = 1; i < L; i++) {
      const ax = f[i * 2 - 2] * T, az = f[i * 2 - 1] * T, bx = f[i * 2] * T, bz = f[i * 2 + 1] * T, len = Math.hypot(bx - ax, bz - az);
      if (len < 1) continue;
      const nx = -(bz - az) / len, nz = (bx - ax) / len, off = w * 0.75 + 5;
      for (let s = 10; s < len; s += 24) for (const sd of [-1, 1]) {
        const X = ax + (bx - ax) * s / len + nx * off * sd, Z = az + (bz - az) * s / len + nz * off * sd;
        if (!inPart(X, Z) || bi.solid(X, Z, 3) || si.at(X, Z) || g.isWet(X, Z)) continue;
        (H(X, Z, 7) < 0.22 ? ave2 : ave).push([X, Z]);
      }
    }
  } yield;
  yield* place(once('both10', () => both(() => rainTreeGeo(0x3c6a2e, 0x4c7a34))), ave, [0.75, 1.05]); yield;
  yield* place(once('both11', () => both(() => rainTreeGeo(0x3c6a2e, 0xe0482a))), ave2, [0.7, 0.95]); yield;
  // the yards: around every ordinary house a coconut palm or two, flowering bushes, now and then a tulsi vrindavan in
  // front, and a scooter parked by the wall (each spot clear of every house and street)
  const yp: [number, number][] = [], yb: [number, number][] = [], yt: [number, number][] = [], ys: [number, number, number][][] = [[], [], [], []];
  const clear = (X: number, Z: number, r: number) => !bi.solid(X, Z, r) && !si.at(X, Z) && !g.isWet(X, Z);
  let hn = 0;
  const houseDue = slicer(2);
  for (const h of houses) { if (++hn % 10 === 0 && houseDue()) yield;
    const [x0, z0, x1, z1] = h.bb, w = x1 - x0, dz = z1 - z0;
    if (w * dz > 600 || w * dz < 30) continue;
    if (part && ![-60, 0, 60].some(a => [-60, 0, 60].some(b => inPart((x0 + x1) / 2 + a, (z0 + z1) / 2 + b)))) continue;   // (a yard reaches some metres past its house: into the next square maybe)
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = Math.max(w, dz) / 2, rnd = stream(Math.floor(H(cx, cz, 8) * 4294967296));   // this house's own
    // a spot in this house's yard: a few tries round the house at the given distance from its walls
    const spot = (gap: () => number, r: number): [number, number, number] | null => {
      for (let k = 0; k < 6; k++) { const a = rnd() * Math.PI * 2, d2 = Math.min(w, dz) / 2 + gap(); const X = cx + Math.cos(a) * (w / 2 + gap() * 0.5 + (d2 - Math.min(w, dz) / 2)), Z = cz + Math.sin(a) * (dz / 2 + gap() * 0.5 + (d2 - Math.min(w, dz) / 2)); if (clear(X, Z, r)) return [X, Z, a]; }
      return null;
    };
    void R;
    let q2: [number, number, number] | null;
    if (rnd() < 0.6 && (q2 = spot(() => 3 + rnd() * 4, 2.5))) yp.push([q2[0], q2[1]]);
    if (rnd() < 0.25 && (q2 = spot(() => 4 + rnd() * 5, 2.8))) yp.push([q2[0], q2[1]]);
    if (rnd() < 0.6 && (q2 = spot(() => 1.6 + rnd() * 2.5, 1.1))) yb.push([q2[0], q2[1]]);
    if (rnd() < 0.25 && (q2 = spot(() => 2 + rnd() * 2, 1.3))) yt.push([q2[0], q2[1]]);
    if (rnd() < 0.3 && (q2 = spot(() => 1.1, 0.8))) ys[Math.floor(rnd() * 4)].push([q2[0], q2[1], q2[2] + Math.PI / 2]);
  }
  yield* palms(yp, [0.8, 1.15]); yield;
  yield* place(once('bushGeo', () => bushGeo()), yb, [0.55, 0.9]); yield;
  yield* place(once('tulsiGeo', () => tulsiGeo()), yt, [0.95, 1.05], false); yield;
  for (const [k, c] of [0xc8302a, 0x2a5fb0, 0xf2f0e8, 0x3a3a3c].entries()) yield* place(once('scooter' + c, () => scooterGeo(c)), ys[k], [1, 1], false);
  // fishing canoes pulled up on the beaches, bows to the sea, every few dozen metres along the water's edge
  const boats: [number, number, number][] = [], bands = [0xd8402a, 0x2a7fc0, 0xe8b838];
  const boatsBy: [number, number, number][][] = [[], [], []];
  for (let y = 1; y < d.H - 1; y++) for (let x = 1; x < d.W - 1; x++) {
    if (d.rows[y][x] !== 'B') continue;
    if (stream(hash3(x + tx0, y + tz0, 9))() > 0.09) continue;
    const rnd = stream(hash3(x + tx0, y + tz0, 9)); rnd();
    let sx = 0, sz = 0; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (d.rows[y + ay][x + ax] === 'W') { sx += ax; sz += ay; }
    if (!sx && !sz) continue;   // only at the water's edge
    const X = (x + 0.5) * T + sx * 7, Z = (y + 0.5) * T + sz * 7;   // at the waterline, just above the wet sand
    if (bi.solid(X, Z, 3) || si.at(X, Z)) continue;
    const a = -Math.atan2(sz, sx) + (rnd() - 0.5) * 0.5;
    boats.push([X, Z, a]); boatsBy[boats.length % 3].push([X, Z, a]);
  }
  for (const [k, b] of boatsBy.entries()) yield* place(once('canoe' + k, () => canoeGeo(bands[k])), b, [0.9, 1.1], false);
  // the far canopies: one mesh a map square, shown from where the full trees end out to the haze (main.ts)
  const farG = new THREE.Group(); farG.name = 'far trees'; group.add(farG); group.userData.far = farG;
  { const C = 960, m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), tint = new THREE.Color();
    for (const [k, list] of farCells) {
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(FAR_GEO, farMat, list.length);
      list.forEach(([X, Y, Z, r, h, col], i) => { m.compose(p.set(X, Y, Z), q, s.set(r, h, r)); mesh.setMatrixAt(i, m); mesh.setColorAt(i, tint.copy(col).multiplyScalar(1.22 + H(X, Z, 10) * 0.3)); });   // (the same greens as the full trees: brighter ones read as a pale, thinner wood)
      mesh.computeBoundingSphere(); mesh.userData.cell = [(Math.floor(k / 4096) - 2048 + 0.5) * C - ox, ((k % 4096) - 2048 + 0.5) * C - oz]; mesh.visible = false;
      farG.add(mesh); yield;
    }
    for (const { k, b, list } of wildCells.values()) {
      const mesh = new THREE.InstancedMesh(FAR_GEO, b.mat, list.length);
      list.forEach(([X, Y, Z, sc, col], i) => { m.compose(p.set(X, Y, Z), q, s.set(b.hw * sc / 1.2, b.hh * sc / 1.2, b.hw * sc / 1.2)); mesh.setMatrixAt(i, m); mesh.setColorAt(i, col); });
      mesh.computeBoundingSphere(); mesh.userData.cell = [(Math.floor(k / 4096) - 2048 + 0.5) * C - ox, ((k % 4096) - 2048 + 0.5) * C - oz]; mesh.visible = false;
      farG.add(mesh); yield;
    } }
  return group;
}

/** The broadleaf trees of a yard, for the compounds (plots.ts): two mangoes' and jackfruits' greens and a yellowing one. */
export function yardTrees(coarse: boolean): THREE.BufferGeometry[] {
  const make = (d: number) => { DET = d; const k = [leafyGeo(0x55803a), mangoGeo(), leafyGeo(0x83903a)]; DET = 1; return k; }, k = make(coarse ? 0 : 1);
  if (!coarse) make(0).forEach((g, i) => { k[i].userData.simple = g; });   // (for their shade from high up: world/cull.ts)
  return k;
}
