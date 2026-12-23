// The realistic pilot's speed (?aaa=1): trees, yard plants, railings and lamps are drawn in blocks of up to 240 m, so a
// block with one tree in sight drew them all, twice (its shadows too). Here each block's own list is put in order as the
// view moves: first those in view, then others near enough to cast a shadow you can see, which only the shadow
// pass draws. Trees some way off go to a twin of the block in their simpler make.
import * as THREE from 'three';

interface Block { m: THREE.InstancedMesh; n: number; M: Float32Array; C: Float32Array | null; r: number; shade: number; far: THREE.InstancedMesh | null; twin: (() => THREE.InstancedMesh) | null; on: boolean; D: Float32Array; ord: number[] }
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
/** For the shadow pass alone: the triangles of a leafy thing with every other leaf card left out (its shade looks the same, for half the drawing). */
const half = new WeakMap<THREE.BufferGeometry, THREE.BufferAttribute>();
function halfLeaves(g: THREE.BufferGeometry): THREE.BufferAttribute {
  let out = half.get(g); if (out) return out;
  const uv = g.attributes.uv, I = g.index, n = I ? I.count : g.attributes.position.count, at = (i: number) => I ? I.getX(i) : i, keep: number[] = []; let c = 0;
  for (let i = 0; i < n;) { const card = uv && uv.getX(at(i)) > 1.5 && i + 5 < n, k = card ? 6 : 3; if (!card || c++ % 2 === 0) for (let j = 0; j < k; j++) keep.push(at(i + j)); i += k; }
  out = new THREE.BufferAttribute(new Uint32Array(keep), 1); half.set(g, out); return out;
}
/** Big merged meshes (a 240 m block of houses in one): the shadow pass draws only the triangles near you. Their list is put in 16 m squares once. */
interface Near { m: THREE.Mesh; squares: { x: number; z: number; r: number; I: Uint32Array }[]; list: THREE.BufferAttribute | null; x: number; z: number }
const nears = new Map<THREE.Mesh, Near>();
function takeNear(m: THREE.Mesh): void {
  const g = m.geometry, p = g.attributes.position, I = g.index, n = I ? I.count : p.count, at = (i: number) => I ? I.getX(i) : i, by = new Map<number, number[]>(); m.updateWorldMatrix(true, false); const e = m.matrixWorld.elements;
  for (let i = 0; i + 2 < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3, z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3, k = Math.floor(x / 16) * 65536 + Math.floor(z / 16); let l = by.get(k); if (!l) by.set(k, l = []); l.push(a, b, c); }
  const N: Near = { m, squares: [], list: null, x: 1e9, z: 1e9 };
  for (const [k, l] of by) { const x = (Math.floor(k / 65536) + 0.5) * 16, z = (k - Math.floor(k / 65536) * 65536 + 0.5) * 16; let r = 12; for (const v of l) r = Math.max(r, Math.abs(p.getX(v) - x), Math.abs(p.getZ(v) - z)); N.squares.push({ x: x + e[12], z: z + e[14], r, I: new Uint32Array(l) }); }
  let was: THREE.BufferAttribute | null = null; m.onBeforeShadow = () => { if (N.list) { was = g.index; g.index = N.list; } }; m.onAfterShadow = () => { if (N.list) g.index = was; };
  nears.set(m, N);
}
function nearList(N: Near, px: number, pz: number, R: number): void {
  if (N.list && Math.hypot(px - N.x, pz - N.z) < 8) return; N.x = px; N.z = pz;
  const l = N.squares.filter(s => Math.abs(s.x - px) < R + s.r && Math.abs(s.z - pz) < R + s.r), out = new Uint32Array(Math.max(3, l.reduce((a, s) => a + s.I.length, 0))); let o = 0; for (const s of l) { out.set(s.I, o); o += s.I.length; }
  N.list = new THREE.BufferAttribute(out, 1);   // (only made anew every eight metres you walk)
}
const HI = 42;   // metres: nearer than this a tree is drawn in its fine make

function take(m: THREE.InstancedMesh, tree: boolean): void {
  m.updateWorldMatrix(true, false); const w = m.matrixWorld.elements; if (Math.abs(w[12]) + Math.abs(w[14]) > 0.01 || w[0] !== 1) return;   // (the next pieces' blocks lie at an offset of their own: left as they are)
  const n = m.count; if (n < 3 || blocks.has(m)) return;
  if (!m.boundingSphere) m.computeBoundingSphere(); const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
  const b: Block = { m, n, M: (m.instanceMatrix.array as Float32Array).slice(0, n * 16), C: m.instanceColor ? (m.instanceColor.array as Float32Array).slice(0, n * 3) : null, r: g.boundingSphere!.radius + g.boundingSphere!.center.length(), shade: 0, far: null, twin: null, on: false, D: new Float32Array(n), ord: Array.from({ length: n }, (_, i) => i) };
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // the shadow pass draws only the first `shade` of them
  let all = 0, was: THREE.BufferAttribute | null = null, gg: THREE.BufferGeometry | null = null; m.onBeforeShadow = () => { all = m.count; m.count = b.shade; if (m.geometry.userData.leafUv && b.shade) { gg = m.geometry; was = gg.index; gg.index = halfLeaves(gg); } }; m.onAfterShadow = () => { m.count = all; if (gg) { gg.index = was; gg = null; } };
  if (tree ? m.userData.lod : g.userData.leafUv) b.twin = () => {   // (made when first needed)
    const f = new THREE.InstancedMesh(tree ? m.userData.lod[0] : thinned(g), m.material as THREE.Material, n); f.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (b.C) f.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    f.boundingSphere = m.boundingSphere; f.receiveShadow = m.receiveShadow; f.castShadow = false; f.count = 0; f.frustumCulled = m.frustumCulled; f.name = 'far twin'; f.matrixAutoUpdate = false; f.matrixWorld.copy(m.matrixWorld); twins.add(f); m.add(f); return b.far = f;
  };
  blocks.set(m, b);
}

const P = new THREE.Matrix4(), F = new THREE.Frustum(), at = new THREE.Vector3(), dir = new THREE.Vector3(), wide = new THREE.PerspectiveCamera(), S = new THREE.Sphere();
const last = { p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), fov: 0, x: 1e9, z: 1e9, reach: 0 };
let look = 0;

/** Before each frame. `px`, `pz`: the player; `reach`: how far the shadow map goes round them. */
export function aaaCull(scene: THREE.Scene, cam: THREE.PerspectiveCamera, px: number, pz: number, reach: number, dt: number): void {
  let fresh = false;
  if ((look -= dt) <= 0) {   // what has been built, or taken away, since
    look = 0.5; let took = false;
    const walk = (o: THREE.Object3D, inside: string) => {
      if (!o.visible) return; const im = o as THREE.InstancedMesh; if (im.isInstancedMesh) { if (!twins.has(o)) { if (!blocks.has(im)) { take(im, inside === 'trees'); fresh = true; } } return; }
      if ((o as THREE.Mesh).isMesh && o.name === 'bridgeStructure') {   // (kilometres of bridge: a shadow only from the part near you)
        const p = (o as THREE.Mesh).geometry.attributes.position; let near = false; for (let i = 0; i < p.count && !near; i += 30) near = Math.abs(p.getX(i) - px) < 150 && Math.abs(p.getZ(i) - pz) < 150; o.castShadow = near;
      }
      const me = o as THREE.Mesh; if (me.isMesh && me.castShadow && inside !== 'bridges' && !nears.has(me) && (me.geometry.index?.count ?? me.geometry.attributes.position.count) > 12000 && !took) { took = true; takeNear(me); }   // (one at a time)
      for (const c of o.children) walk(c, inside);
    };
    const find = (o: THREE.Object3D, deep: number) => { for (const c of o.children) if (GROUPS.has(c.name) || c.name === 'bridges') walk(c, c.name); else if (deep) find(c, deep - 1); };
    find(scene, 2);
    if (took) look = 0.1;
    for (const m of nears.keys()) { let o: THREE.Object3D = m; while (o.parent) o = o.parent; if (o !== scene) nears.delete(m); }
    for (const m of blocks.keys()) { let o: THREE.Object3D = m; while (o.parent) o = o.parent; if (o !== scene) blocks.delete(m); }
  }
  for (const b of blocks.values()) { const on = b.m.visible && b.m.parent?.visible !== false; if (on !== b.on) { b.on = on; if (on) fresh = true; } }
  for (const N of nears.values()) if (N.m.visible && N.m.parent?.visible !== false) nearList(N, px, pz, reach * 1.25);
  cam.getWorldDirection(dir); at.copy(cam.position);
  if (!fresh && at.distanceToSquared(last.p) < 4 && dir.dot(last.d) > 0.9985 && last.fov === cam.fov && Math.hypot(px - last.x, pz - last.z) < 4 && last.reach === reach) return;
  last.p.copy(at); last.d.copy(dir); last.fov = cam.fov; last.x = px; last.z = pz; last.reach = reach;
  wide.copy(cam, false); wide.fov = Math.min(140, cam.fov + 8); wide.aspect = cam.aspect * 1.08; wide.updateProjectionMatrix(); wide.updateMatrixWorld(true);   // (a little wider than the view, so nothing is missed until the next sorting)
  F.setFromProjectionMatrix(P.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse));
  const R = reach * 1.25;
  for (const b of blocks.values()) {
    if (!b.on) continue; const m = b.m, A = m.instanceMatrix.array as Float32Array, K = m.instanceColor?.array as Float32Array | undefined;
    let n = 0, k = 0;
    const put = (i: number) => { A.set(b.M.subarray(i * 16, i * 16 + 16), n * 16); if (K && b.C) K.set(b.C.subarray(i * 3, i * 3 + 3), n * 3); n++; };
    // the near ones in view go first and are drawn on screen; after them the rest that can cast a shadow you see, which only the
    // shadow pass draws; those in view farther off are drawn on screen by the simpler twin
    const cast: number[] = [], away: number[] = [], D = b.D, near = b.ord, far = m.userData.lod ? HI : 32; for (let i = 0; i < b.n; i++) D[i] = Math.hypot(b.M[i * 16 + 12] - at.x, b.M[i * 16 + 14] - at.z); near.sort((p, q) => D[p] - D[q]);   // (nearest first: what they cover is not painted)
    for (const i of near) {
      const o = i * 16, x = b.M[o + 12], y = b.M[o + 13], z = b.M[o + 14], sc = Math.hypot(b.M[o + 4], b.M[o + 5], b.M[o + 6]), casts = Math.abs(x - px) < R && Math.abs(z - pz) < R; S.center.set(x, y, z); S.radius = b.r * sc;
      const seen = F.intersectsSphere(S), twin = seen && !!b.twin && D[i] > far;
      if (seen && !twin) put(i); else if (casts) cast.push(i);
      if (twin) away.push(i);
    }
    const shown = n; for (const i of cast) put(i); b.shade = n; n = shown;
    const f = b.far ?? (away.length ? b.twin!() : null);
    if (f) { const FA = f.instanceMatrix.array as Float32Array, FK = f.instanceColor?.array as Float32Array | undefined; if (m.userData.lod) f.geometry = m.geometry === m.userData.lod[2] ? m.userData.lod[2] : m.userData.lod[0]; for (const i of away) { FA.set(b.M.subarray(i * 16, i * 16 + 16), k * 16); if (FK && b.C) FK.set(b.C.subarray(i * 3, i * 3 + 3), k * 3); k++; } }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    if (f) { f.count = k; f.visible = k > 0; f.instanceMatrix.needsUpdate = true; if (f.instanceColor) f.instanceColor.needsUpdate = true; }
  }
}

/** Draw with only the blocks of trees now shown in the list: three.js otherwise looks at all forty thousand, three times a frame. */
export function aaaDraw(trees: THREE.Object3D, draw: () => void): void {
  const all = trees.children; trees.children = all.filter(c => c.visible); try { draw(); } finally { trees.children = all; }
}
