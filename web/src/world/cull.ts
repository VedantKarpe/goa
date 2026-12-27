// Drawing only what is seen: trees, yard plants, railings and lamps are drawn in blocks of up to 240 m, so a
// block with one tree in sight drew them all, twice (its shadows too). Here each block's own list is put in order as the
// view moves: first those in view, then others near enough to cast a shadow you can see, which only the shadow
// pass draws. Trees some way off go to a twin of the block in their simpler make.
import * as THREE from 'three';
import { viewUp } from './look';
import { farTrees } from './trees';
import { rough } from './rough';
import { skylineFrom, skylineHides, skylineOn } from './skyline';

interface Block { m: THREE.InstancedMesh; n: number; M: Float32Array; C: Float32Array | null; r: number; shade: number; far: THREE.InstancedMesh | null; twin: (() => THREE.InstancedMesh) | null; faint: THREE.InstancedMesh | null; on: boolean; due: boolean; out: boolean; full: THREE.BufferGeometry | null; D: Float32Array; ord: number[]; shades: (THREE.InstancedMesh | (() => THREE.InstancedMesh))[] | null }
/** The trees' shade: shown to the shadow pass alone. */
const shades = new THREE.Group(); shades.name = 'shades'; shades.visible = false; shades.matrixAutoUpdate = false;
const blocks = new Map<THREE.InstancedMesh, Block>(), twins = new WeakSet<THREE.Object3D>();
const GROUPS = new Set(['buildings', 'trees', 'plots', 'promenade', 'street life']);   // (not the street lights: main.ts thins those itself, and two sortings of one list lose posts from under their lamps)
/** Leaf cards thinned to one in `every`, each wider to fill the gaps: a bush or a yard's tree seen from some way off. */
const thin = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function thinned(g0: THREE.BufferGeometry, every = 3): THREE.BufferGeometry {
  let out = thin.get(g0); if (out) return out;
  const g = g0.index ? g0.toNonIndexed() : g0, uv = g.attributes.uv, n = g.attributes.position.count, keep: number[] = [], wide: number[] = []; let c = 0;
  for (let i = 0; i < n;) { if (uv && uv.getX(i) > 1.5 && i + 5 < n) { if (c++ % every === 0) for (let k = 0; k < 6; k++) { keep.push(i + k); wide.push(i); } i += 6; } else { for (let k = 0; k < 3; k++) { keep.push(i + k); wide.push(-1); } i += 3; } }
  out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) { const z = a.itemSize, A = new Float32Array(keep.length * z); keep.forEach((q, j) => { for (let k = 0; k < z; k++) A[j * z + k] = a.array[q * z + k]; }); out.setAttribute(name, new THREE.BufferAttribute(A, z)); }
  const p = out.attributes.position, f = Math.sqrt(every) * 0.95;
  for (let j = 0; j < keep.length; j++) if (wide[j] >= 0) { const s0 = j - (keep[j] - wide[j]); if (j !== s0) continue; const mid = [0, 0, 0]; for (let k = 0; k < 6; k++) { mid[0] += p.getX(s0 + k) / 6; mid[1] += p.getY(s0 + k) / 6; mid[2] += p.getZ(s0 + k) / 6; } for (let k = 0; k < 6; k++) p.setXYZ(s0 + k, mid[0] + (p.getX(s0 + k) - mid[0]) * f, mid[1] + (p.getY(s0 + k) - mid[1]) * f, mid[2] + (p.getZ(s0 + k) - mid[2]) * f); }
  out.userData = { ...g0.userData }; delete out.userData.hi; delete out.userData.far; out.computeBoundingSphere(); thin.set(g0, out); return out;
}
/** Big merged meshes (a 240 m block of houses in one): the shadow pass draws only the triangles near you. Their list is put in 16 m squares once. */
interface Near { m: THREE.Mesh; squares: { x: number; z: number; r: number; I: Uint32Array }[]; list: THREE.BufferAttribute | null; x: number; z: number }
const nears = new Map<THREE.Mesh, Near>();
function takeNear(m: THREE.Mesh): void {
  const g = m.geometry, p = g.attributes.position, I = g.index, n = I ? I.count : p.count, at = (i: number) => I ? I.getX(i) : i, by = new Map<number, number[]>(); m.updateWorldMatrix(true, false);
  for (let i = 0; i + 2 < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3, z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3, k = Math.floor(x / 16) * 65536 + Math.floor(z / 16); let l = by.get(k); if (!l) by.set(k, l = []); l.push(a, b, c); }
  const N: Near = { m, squares: [], list: null, x: 1e9, z: 1e9 };
  for (const [k, l] of by) { const x = (Math.floor(k / 65536) + 0.5) * 16, z = (k - Math.floor(k / 65536) * 65536 + 0.5) * 16; let r = 12; for (const v of l) r = Math.max(r, Math.abs(p.getX(v) - x), Math.abs(p.getZ(v) - z)); N.squares.push({ x, z, r, I: new Uint32Array(l) }); }
  let was: THREE.BufferAttribute | null = null; m.onBeforeShadow = () => { if (N.list) { was = g.index; g.index = N.list; } }; m.onAfterShadow = () => { if (N.list) g.index = was; };
  nears.set(m, N);
}
function nearList(N: Near, px: number, pz: number, R: number): void {
  const e = N.m.matrixWorld.elements; px -= e[12]; pz -= e[14];   // (the next pieces of Goa lie at an offset of their own)
  if (N.list && Math.hypot(px - N.x, pz - N.z) < 8) return; N.x = px; N.z = pz;
  const l = N.squares.filter(s => Math.abs(s.x - px) < R + s.r && Math.abs(s.z - pz) < R + s.r), out = new Uint32Array(Math.max(3, l.reduce((a, s) => a + s.I.length, 0))); let o = 0; for (const s of l) { out.set(s.I, o); o += s.I.length; }
  N.list = new THREE.BufferAttribute(out, 1);   // (only made anew every eight metres you walk)
}
const NEAR = 26;   // metres from the player: nearer than this a tree's shade is of its fine make
const WOOD = 80;   // trees of one kind in a 240 m square: a wood (those past 170 m in their lightest leafy make too)
const JUNGLE = 110;   // metres from the camera: past this the thick jungle's trees are drawn in their lightest leafy make (at Dudhsagar four thousand of them were four million triangles, most of them behind the front row)
const HI = 42;   // metres: nearer than this a tree is drawn in its fine make

function take(m: THREE.InstancedMesh, tree: boolean): void {
  m.updateWorldMatrix(true, false); if (m.matrixWorld.elements[0] !== 1) return;
  const n = m.count; if (n < 3 || blocks.has(m)) return;
  if (!m.boundingSphere) m.computeBoundingSphere(); const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
  const b: Block = { m, n, M: (m.instanceMatrix.array as Float32Array).slice(0, n * 16), C: m.instanceColor ? (m.instanceColor.array as Float32Array).slice(0, n * 3) : null, r: g.boundingSphere!.radius + g.boundingSphere!.center.length(), shade: 0, shades: null, far: null, twin: null, faint: null, on: false, due: true, out: false, full: null, D: new Float32Array(n), ord: Array.from({ length: n }, (_, i) => i) };
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // a tree's shade comes from two stand-ins only the shadow pass sees, each with a list of its own: the fine make for the
  // trees by the player, the simpler one for the rest (a forest's shade at the fine make was 2.8 million triangles)
  const lod = tree ? m.userData.lod as THREE.BufferGeometry[] | undefined : undefined, simple = (lod ? lod[0] : g.userData.simple as THREE.BufferGeometry | undefined) ?? null;
  if (simple) b.shades = [null, null].map((_, k) => () => {
    const s = new THREE.InstancedMesh(k ? simple : lod ? lod[1] : g, m.material as THREE.Material, n); s.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    s.count = 0; s.castShadow = true; s.frustumCulled = false; s.name = 'shade twin'; s.visible = false; s.matrixAutoUpdate = false; m.matrixWorld.decompose(s.position, s.quaternion, s.scale); s.updateMatrix(); s.matrixWorld.copy(m.matrixWorld); shades.add(s); return s;
  });
  let all = 0, was: THREE.BufferAttribute | null = null, gg: THREE.BufferGeometry | null = null;
  m.onBeforeShadow = () => {
    all = m.count; m.count = b.shades ? 0 : b.shade; if (!m.count || !viewUp.on) return;
    const g = m.geometry, r = (g.index?.count ?? g.attributes.position.count) > 200 ? rough(g, 0.4) : null; if (r) { gg = g; was = g.index; g.index = r; }
  };
  m.onAfterShadow = () => { m.count = all; if (gg) { gg.index = was; gg = null; } };
  if (tree ? m.userData.lod : g.userData.leafUv) b.twin = () => {   // (made when first needed)
    const f = new THREE.InstancedMesh(tree ? m.userData.lod[0] : thinned(g), m.material as THREE.Material, n); f.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (b.C) f.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    f.boundingSphere = m.boundingSphere; f.receiveShadow = m.receiveShadow; f.castShadow = false; f.count = 0; f.frustumCulled = m.frustumCulled; f.name = 'far twin'; f.renderOrder = -2; f.matrixAutoUpdate = false; f.matrixWorld.copy(m.matrixWorld); twins.add(f); m.add(f); return f;
  };
  blocks.set(m, b);
}

const P = new THREE.Matrix4(), F = new THREE.Frustum(), at = new THREE.Vector3(), dir = new THREE.Vector3(), wide = new THREE.PerspectiveCamera(), S = new THREE.Sphere(), ring = new THREE.Vector3(0, 0, -1);
/** Only the first `n` of a list go to the graphics chip. */
function sent(a: THREE.InstancedBufferAttribute, n: number) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
let wasUp = false;
const last = { p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), fov: 0, x: 1e9, z: 1e9, reach: 0 };
let look = 0, turn = 0, left = false, sorts = 0;

/** Before each frame. `px`, `pz`: the player; `reach`: how far the shadow map goes round them. */
export function cullView(scene: THREE.Scene, cam: THREE.PerspectiveCamera, px: number, pz: number, reach: number, dt: number): void {
  let fresh = false;
  if ((look -= dt) <= 0) {   // what has been built, or taken away, since
    look = 0.5; let took = false;
    const walk = (o: THREE.Object3D, inside: string) => {
      // what stands in front is drawn first: trees, then houses, then the ground, whose dear pattern is then only worked out where it shows (Dudhsagar: 37 ms to 28)
      if (!o.renderOrder && (o as THREE.Mesh).isMesh) { if (inside === 'trees') o.renderOrder = -2; else if (inside === 'buildings') o.renderOrder = -1; }
      if (!o.visible) return; const im = o as THREE.InstancedMesh; if (im.isInstancedMesh) { if (!twins.has(o)) { if (!blocks.has(im)) { take(im, inside === 'trees'); fresh = true; } } return; }
      if ((o as THREE.Mesh).isMesh && o.name === 'bridgeStructure') {   // (kilometres of bridge: a shadow only from the part near you)
        const p = (o as THREE.Mesh).geometry.attributes.position; let near = false; for (let i = 0; i < p.count && !near; i += 30) near = Math.abs(p.getX(i) + o.matrixWorld.elements[12] - px) < 150 && Math.abs(p.getZ(i) + o.matrixWorld.elements[14] - pz) < 150; o.castShadow = near;
      }
      const me = o as THREE.Mesh; if (me.isMesh && me.castShadow && inside !== 'bridges' && !viewUp.far && !nears.has(me) && (me.geometry.index?.count ?? me.geometry.attributes.position.count) > 12000 && !took) { took = true; takeNear(me); }   // (one at a time)
      for (const c of o.children) walk(c, inside);
    };
    const find = (o: THREE.Object3D, deep: number) => { for (const c of o.children) if (GROUPS.has(c.name) || c.name === 'bridges') walk(c, c.name); else if (deep) find(c, deep - 1); };
    find(scene, 2);
    if (took) look = 0.1;
    for (const m of nears.keys()) { let o: THREE.Object3D = m; while (o.parent) o = o.parent; if (o !== scene) nears.delete(m); }
    for (const m of blocks.keys()) { let o: THREE.Object3D = m; while (o.parent) o = o.parent; if (o !== scene) { for (const s of blocks.get(m)!.shades ?? []) if (typeof s !== 'function') { shades.remove(s); s.dispose(); } blocks.delete(m); } }
  }
  if (fresh || ++turn % 4 === 0) for (const b of blocks.values()) { const on = b.m.visible && b.m.parent?.visible !== false; if (on !== b.on) { b.on = on; if (on) fresh = b.due = true; else if (b.shades) for (const s of b.shades) if (typeof s !== 'function') s.visible = false; } }
  for (const N of nears.values()) if (N.m.visible && N.m.parent?.visible !== false) nearList(N, px, pz, reach * 1.25);
  cam.getWorldDirection(dir); at.copy(cam.position);
  let all = false; if (viewUp.on !== wasUp) { wasUp = viewUp.on; all = true; }
  const go = viewUp.on || viewUp.far ? 14 : 2;   // metres before it is sorted anew (from high up, and flying, the trees are far off)
  all ||= !(at.distanceToSquared(last.p) < go * go && dir.dot(last.d) > 0.9985 && last.fov === cam.fov && Math.hypot(px - last.x, pz - last.z) < Math.max(4, go) && last.reach === reach);
  if (!all && !fresh && !left && !(ring.z > 0 && (Math.abs(ring.z - farTrees.near.value) > 6 || Math.hypot(ring.x - farTrees.eye.value.x, ring.y - farTrees.eye.value.y) > 12))) return;
  if (!all && ring.z > 0 && (Math.abs(ring.z - farTrees.near.value) > 6 || Math.hypot(ring.x - farTrees.eye.value.x, ring.y - farTrees.eye.value.y) > 12)) all = true;
  const high = viewUp.on || viewUp.far, turned = dir.dot(last.d) < 0.996;
  if (all && left && high && !turned) all = false;   // (the last sorting is not done yet)
  if (all) {   // (when only a new block has come in, that one alone is sorted, by the same view: flying, one comes nearly every frame)
  for (const b of blocks.values()) b.due = true; ring.set(farTrees.eye.value.x, farTrees.eye.value.y, farTrees.near.value);
  last.p.copy(at); last.d.copy(dir); last.fov = cam.fov; last.x = px; last.z = pz; last.reach = reach;
  wide.copy(cam, false); wide.fov = Math.min(140, cam.fov + (high ? 12 : 8)); wide.aspect = cam.aspect * (high ? 1.12 : 1.08); wide.updateProjectionMatrix(); wide.updateMatrixWorld(true);   // (a little wider than the view, so nothing is missed until the next sorting)
  F.setFromProjectionMatrix(P.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse)); skylineFrom(at, !high); sorts++;
  }
  // from high up, and flying, a sorting is spread over a few frames: all at once it was four hundred lists sent to the graphics chip in one
  const R = reach * 1.25, until = high && !turned ? performance.now() + 2 : Infinity; left = false;
  for (const b of blocks.values()) {
    if (!b.on || !b.due) continue; if (performance.now() > until) { left = true; break; } b.due = false;
    { const c = b.m.boundingSphere!, e = b.m.matrixWorld.elements; S.center.set(c.center.x + e[12], c.center.y + e[13], c.center.z + e[14]); S.radius = c.radius;   // the whole block out of sight, and too far off to throw a shadow into it: nothing to sort
      if ((Math.abs(S.center.x - px) > R + S.radius || Math.abs(S.center.z - pz) > R + S.radius) && !F.intersectsSphere(S)) {
        if (!b.out) { b.out = true; b.m.count = b.shade = 0; b.m.layers.mask = 0; if (b.far) { b.far.count = 0; b.far.visible = false; } if (b.faint) { b.faint.count = 0; b.faint.visible = false; } if (b.shades) for (const s of b.shades) if (typeof s !== 'function') { s.count = 0; s.visible = false; } }
        continue;
      } b.out = false;
      // the whole block in view and far off: its lists stay what they are, so nothing to sort or send
      const calm = (Math.abs(S.center.x - px) > R + S.radius || Math.abs(S.center.z - pz) > R + S.radius) && Math.hypot(S.center.x - at.x, S.center.z - at.z) - S.radius > 170 && F.planes.every(q => q.distanceToPoint(S.center) > S.radius);
      if (calm && !b.m.geometry.userData.forest && b.full === b.m.geometry && (!skylineOn() || (b.m.id + sorts) % 3)) continue; b.full = calm ? b.m.geometry : null; }
    const m = b.m, past = m.geometry.userData.forest && ring.z > 0 ? ring.z + 18 : Infinity, A =   // (`past`: the forest's trees out there have shrunk to nothing, their pictures standing instead, and were still sent)
      m.instanceMatrix.array as Float32Array, K = m.instanceColor?.array as Float32Array | undefined;
    let n = 0; const E = m.matrixWorld.elements, ex = E[12], ey = E[13], ez = E[14];
    const put = (i: number) => { A.set(b.M.subarray(i * 16, i * 16 + 16), n * 16); if (K && b.C) K.set(b.C.subarray(i * 3, i * 3 + 3), n * 3); n++; };
    // the near ones in view go first and are drawn on screen; after them the rest that can cast a shadow you see, which only the
    // shadow pass draws; those in view farther off are drawn on screen by the simpler twin
    const cast: number[] = [], away: number[] = [], fine: number[] = [], plain: number[] = [], faint: number[] = [], L = m.userData.lod as THREE.BufferGeometry[] | undefined, wild = L?.[0].userData.wild as THREE.BufferGeometry | undefined, deep = !!wild && L![2] === L![0], jungle = !!wild && (deep || b.n >= WOOD), edge = deep ? JUNGLE : 170, D = b.D, near = b.ord, far = m.userData.lod ? HI : 32; for (let i = 0; i < b.n; i++) D[i] = Math.hypot(b.M[i * 16 + 12] + ex - at.x, b.M[i * 16 + 14] + ez - at.z); near.sort((p, q) => D[p] - D[q]);   // (nearest first: what they cover is not painted)
    for (const i of near) {
      const o = i * 16, x = b.M[o + 12] + ex, y = b.M[o + 13] + ey, z = b.M[o + 14] + ez, sc = Math.hypot(b.M[o + 4], b.M[o + 5], b.M[o + 6]), casts = Math.abs(x - px) < R && Math.abs(z - pz) < R; S.center.set(x, y, z); S.radius = b.r * sc;
      const seen = !(past < 1e9 && Math.hypot(x - ring.x, z - ring.y) > past) && F.intersectsSphere(S) && !skylineHides(x, y, z, S.radius), twin = seen && !!b.twin && D[i] > far;
      if (seen && !twin) put(i); else if (casts && !b.shades) cast.push(i);
      if (casts && b.shades) (!viewUp.on && Math.abs(x - px) < NEAR && Math.abs(z - pz) < NEAR ? fine : plain).push(i);
      if (twin) (jungle && D[i] > edge ? faint : away).push(i);
    }
    const shown = n; for (const i of cast) put(i); b.shade = n; n = shown;
    const fill = (f: THREE.InstancedMesh, l: number[]) => {
      const FA = f.instanceMatrix.array as Float32Array, FK = f.instanceColor?.array as Float32Array | undefined; let k = 0;
      for (const i of l) { FA.set(b.M.subarray(i * 16, i * 16 + 16), k * 16); if (FK && b.C) FK.set(b.C.subarray(i * 3, i * 3 + 3), k * 3); k++; }
      f.count = k; f.visible = k > 0; if (k) { sent(f.instanceMatrix, k); if (f.instanceColor) sent(f.instanceColor, k); }
    };
    const f = b.far ??= away.length ? b.twin!() : null, v = b.faint ??= faint.length ? b.twin!() : null;
    if (f) { if (L) f.geometry = m.geometry === L[2] ? L[2] : L[0]; fill(f, away); }
    if (v) { v.geometry = m.geometry === L![2] && L![2] !== L![0] ? wild! : (L![0].userData.mid as THREE.BufferGeometry | undefined) ?? wild!; fill(v, faint); }
    if (b.shades) [fine, plain].forEach((l, q) => {
      let s = b.shades![q]; if (typeof s === 'function') { if (!l.length) return; s = b.shades![q] = s(); }
      const SA = s.instanceMatrix.array as Float32Array; l.forEach((i, c) => SA.set(b.M.subarray(i * 16, i * 16 + 16), c * 16)); s.count = l.length; s.visible = l.length > 0 && m.castShadow; if (l.length) sent(s.instanceMatrix, l.length);
      if (q && jungle) s.geometry = viewUp.on ? wild! : L![0];   // (thick jungle from high up: the lightest leafy make)
    });
    m.layers.mask = n || (b.shade && !b.shades) ? 1 : 0;   // (an empty list still cost a draw: a sixth of them all)
    m.count = n; if (b.shade || n) { sent(m.instanceMatrix, Math.max(n, b.shade)); if (m.instanceColor) sent(m.instanceColor, Math.max(n, b.shade)); }
  }
}

/** Riding on a phone: how far off the small things that move are still drawn, metres (each is several draws of its own, and past this a
 *  few pixels: together a quarter of all there was to draw). They carry on out of sight. */
const SMALL: Record<string, number> = { people: 110, cows: 130, traffic: 220, trawlers: 700, 'christmas stars': 560 };
let trims: { g: THREE.Object3D; r: number; all: THREE.Object3D[]; list: THREE.Object3D[] }[] = [], trimAge = 0;
export function drawNear(scene: THREE.Object3D, px: number, pz: number, draw: () => void): void {
  if (trimAge++ % 90 === 0) { trims = []; const find = (o: THREE.Object3D, deep: number) => { for (const c of o.children) if (SMALL[c.name]) trims.push({ g: c, r: SMALL[c.name], all: [], list: [] }); else if (deep) find(c, deep - 1); }; find(scene, 2); }
  for (const t of trims) { t.all = t.g.children; if (trimAge % 6 === 1 || !t.list.length) { const e = t.g.matrixWorld.elements; t.list = t.all.filter(o => Math.hypot((o.userData.cx ?? o.position.x) + e[12] - px, (o.userData.cz ?? o.position.z) + e[14] - pz) < t.r); } t.g.children = t.list; }
  try { draw(); } finally { for (const t of trims) t.g.children = t.all; }
}

/** Draw with only the blocks of trees now shown in the list: three.js otherwise looks at all forty thousand, three times a frame. */
export function drawShown(trees: THREE.Object3D, draw: () => void): void {
  const all = trees.children; if (listed !== all.length || listAge++ > 5) { list = all.filter(c => c.visible); listed = all.length; listAge = 0; }   // (looked through anew six times slower than it is drawn: that alone was a millisecond)
  trees.children = list; try { draw(); } finally { trees.children = all; }
}
let list: THREE.Object3D[] = [], listed = -1, listAge = 0;
/** Show the trees' shade to the shadow pass, and only to it. */
export function shadePass(r: THREE.WebGLRenderer, scene: THREE.Scene): void {
  scene.add(shades); const sm = r.shadowMap, own = sm.render.bind(sm);
  sm.render = (lights, s, cam) => { shades.visible = s === scene; try { own(lights, s, cam); } finally { shades.visible = false; } };
}
