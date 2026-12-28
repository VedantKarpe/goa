// The street made light enough to ride: everything that stands in it more than once is drawn in one go, finely near you and coarsely
// further off; walls and wires go into squares, so that what is behind you is not drawn; the shadows are drawn once.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { leafMaterial, barkMaterial } from './trees';
import { parked } from '../entities/scooters/parked';
import type { Kind } from '../entities/scooters';

type G = THREE.BufferGeometry; export interface Piece { g: G; m: THREE.Material; noAO?: boolean; shadow: boolean }
interface Prop { name: string; levels: { parts: THREE.InstancedMesh[]; mat: THREE.InstancedBufferAttribute; col: THREE.InstancedBufferAttribute | null; n: number }[]; near: number[]; max: number; M: Float32Array; C: Float32Array | null; n: number; ctr: Float32Array; R: number; box: THREE.Box3 }
const tris = (g: G) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** The same corners made one: which old corner each new one is, and the faces by the new ones. */
function weld(g: G): { from: Uint32Array; idx: Uint32Array } {
  const names = Object.keys(g.attributes), at = names.map(k => g.attributes[k]), n = at[0].count, cap = 1 << Math.ceil(Math.log2(n * 2 + 16)), tab = new Int32Array(cap).fill(-1), keep = new Uint32Array(n), to = new Uint32Array(n), size = at.reduce((s, a) => s + a.itemSize, 0), Q = new Int32Array(n * size); let c = 0, o = 0;
  for (let k = 0; k < at.length; k++) { const a = at[k], s = a.itemSize, f = names[k] === 'normal' ? 40 : names[k] === 'position' ? 20000 : 500; for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) Q[i * size + o + j] = Math.round(a.getComponent(i, j) * f); o += s; }
  for (let i = 0; i < n; i++) { let h = 2166136261; for (let j = 0; j < size; j++) h = Math.imul(h ^ Q[i * size + j], 16777619); h = (h ^ (h >>> 15)) & (cap - 1); for (;;) { const e = tab[h]; if (e < 0) { tab[h] = c; keep[c] = i; to[i] = c++; break; } let same = true; const b = keep[e] * size, a = i * size; for (let j = 0; j < size; j++) if (Q[a + j] !== Q[b + j]) { same = false; break; } if (same) { to[i] = e; break; } h = (h + 1) & (cap - 1); } }
  const src = g.index, m = src ? src.count : n, idx = new Uint32Array(m); for (let i = 0; i < m; i++) idx[i] = to[src ? src.getX(i) : i]; return { from: keep.slice(0, c), idx };
}
function pick(g: G, from: Uint32Array, idx: Uint32Array): G { // only the corners the faces use
  const map = new Int32Array(from.length).fill(-1), use: number[] = [], I = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) { let q = map[idx[i]]; if (q < 0) { q = map[idx[i]] = use.length; use.push(from[idx[i]]); } I[i] = q; }
  const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], s = a.itemSize, v = new Float32Array(use.length * s); for (let i = 0; i < use.length; i++) for (let j = 0; j < s; j++) v[i * s + j] = a.getComponent(use[i], j); o.setAttribute(k, new THREE.BufferAttribute(v, s)); } o.setIndex(new THREE.BufferAttribute(use.length < 65535 ? new Uint16Array(I) : I, 1)); return o;
}
/** Cuts worked out beforehand (cuts.bin, made by tools/taluka/cuts.mjs): for a shape and its finenesses, the corners each one's faces use; null: the shape as it is. */
type Cut = (Uint32Array | null)[]; let table: Map<string, Cut> | null = null, noted: Map<string, Cut> | null = null; export const missed: string[] = [];
/** The same shape gives the same name: its corners, its faces, and where some of the corners are, to the centimetre. */
function nameOf(g: G, shares: number[], slack: number[]) { const p = g.attributes.position, n = p.count; let h = 2166136261; for (let k = 0; k < 64; k++) { const i = Math.floor(k * n / 64); for (const v of [p.getX(i), p.getY(i), p.getZ(i)]) h = Math.imul(h ^ Math.floor(v * 100 + 0.5037), 16777619); } return [n, g.index?.count ?? 0, h >>> 0, shares.join('/'), slack.slice(0, shares.length).join('/')].join(' '); }
/** Reads cuts.bin (already unpacked): a list of names and lengths, then every corner as the step from the one before. */
export function readCuts(b: ArrayBuffer) { const n = new DataView(b).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as [string, number[]][], d = new Uint8Array(b, 4 + n), m = new Map<string, Cut>(); let o = 0; for (const [k, L] of J) m.set(k, L.map(c => { if (c < 0) return null; const a = new Uint32Array(c); let was = 0; for (let i = 0; i < c; i++) { let v = 0, s = 0, q: number; do { q = d[o++]; v |= (q & 127) << s; s += 7; } while (q > 127); was += (v >>> 1) ^ -(v & 1); a[i] = was; } return a; })); table = m; }
/** While making cuts.bin: every cut is worked out and noted. */
export function noteCuts() { table = null; return noted = new Map<string, Cut>(); }
function take(g: G, list: Uint32Array): G {
  const map = new Int32Array(g.attributes.position.count).fill(-1), use = new Uint32Array(Math.min(list.length, map.length)), I = new Uint32Array(list.length); let c = 0; for (let i = 0; i < list.length; i++) { let q = map[list[i]]; if (q < 0) { q = map[list[i]] = c; use[c++] = list[i]; } I[i] = q; }
  const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) { const a = g.attributes[k] as THREE.BufferAttribute, s = a.itemSize, v = new Float32Array(c * s), A = a.array instanceof Float32Array && !(a as any).isInterleavedBufferAttribute ? a.array : null; for (let i = 0; i < c; i++) for (let j = 0; j < s; j++) v[i * s + j] = A ? A[use[i] * s + j] : a.getComponent(use[i], j); o.setAttribute(k, new THREE.BufferAttribute(v, s)); } o.setIndex(new THREE.BufferAttribute(c < 65535 ? new Uint16Array(I) : I, 1)); return o;
}
const cuts = new Map<string, { from: Uint32Array; idx: Uint32Array[] }>();
/** `g` at several finenesses (shares of its faces). `key`: shapes with the same key differ in colour only, so the sums are done once. */
export function levels(g: G, shares: number[], key?: string, slack = [0.01, 0.04, 0.12]): G[] {
  if (table) { const k = nameOf(g, shares, slack), t = table.get(k); if (t) return t.map(i => i ? take(g, i) : g); missed.push(k); }
  let c = key ? cuts.get(key) : undefined; if (!c) { const w = weld(g), p = new Float32Array(w.from.length * 3), a = g.attributes.position; w.from.forEach((s, i) => { p[i * 3] = a.getX(s); p[i * 3 + 1] = a.getY(s); p[i * 3 + 2] = a.getZ(s); }); c = { from: w.from, idx: shares.map((q, i) => q >= 1 || w.idx.length < 150 ? w.idx : MeshoptSimplifier.simplify(w.idx, p, 3, Math.max(36, Math.floor(w.idx.length * q / 3) * 3), slack[i] ?? 0.1)[0]) }; if (key) cuts.set(key, c); }
  if (noted) noted.set(nameOf(g, shares, slack), c.idx.map((x, i) => (shares[i] >= 1 || c!.idx[i].length === (g.index?.count ?? 0)) && g.index ? null : x.map(q => c!.from[q])));
  return c.idx.map(i => pick(g, c.from, i));
}
/** Leaves: fewer and larger ones further off (a leaf card is six corners). */
export function thin(g: G, share: number): G {
  if (share >= 1) return g; const n = g.attributes.position.count / 6, keep: number[] = []; for (let i = 0; i < n; i++) if ((i * 0.61803398875) % 1 < share) keep.push(i); const o = new THREE.BufferGeometry(), k = Math.min(2.6, Math.pow(1 / share, 0.42));
  for (const name of Object.keys(g.attributes)) { const a = g.attributes[name] as THREE.BufferAttribute, s = a.itemSize, v = new Float32Array(keep.length * 6 * s); keep.forEach((c, i) => v.set((a.array as Float32Array).subarray(c * 6 * s, (c + 1) * 6 * s), i * 6 * s)); if (name === 'position') for (let i = 0; i < keep.length; i++) { const b = i * 18; for (let j = 0; j < 3; j++) { const m = (v[b + j] + v[b + 6 + j]) / 2; for (let q = 0; q < 6; q++) v[b + q * 3 + j] = m + (v[b + q * 3 + j] - m) * k; } } o.setAttribute(name, new THREE.BufferAttribute(v, s)); } return o;
}
const same = (m: THREE.Material) => { const s = m as THREE.MeshPhysicalMaterial; return [m.type, s.color?.getHex(), s.roughness, s.metalness, s.clearcoat ?? 0, m.side, m.opacity, s.map?.uuid ?? '', s.normalMap?.uuid ?? '', m.vertexColors, m.alphaTest, m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? '' : m.uuid, s.emissive?.getHex() ?? 0].join(); };
export function join(gs: G[]): G { // side by side in one, keeping what they all have
  const names = Object.keys(gs[0].attributes).filter(k => gs.every(g => g.attributes[k])), n = gs.reduce((s, g) => s + g.attributes.position.count, 0), o = new THREE.BufferGeometry(), I: number[] = []; for (const k of names) { const s = gs[0].attributes[k].itemSize, v = new Float32Array(n * s); let q = 0; for (const g of gs) { const a = g.attributes[k]; for (let i = 0; i < a.count; i++) for (let j = 0; j < s; j++) v[q++] = a.getComponent(i, j); } o.setAttribute(k, new THREE.BufferAttribute(v, s)); }
  let b = 0; for (const g of gs) { const c = g.attributes.position.count; if (g.index) for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); else for (let i = 0; i < c; i++) I.push(b + i); b += c; } o.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); return o;
}
/** Everything in a group, one piece for each kind of surface, as seen from the group itself. */
export function pieces(o: THREE.Object3D): Piece[] {
  o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(), by = new Map<string, { m: THREE.Material; gs: G[]; no: boolean; sh: boolean }>(); o.traverseVisible(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; const t = m.material as THREE.Material, g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); if (!(t as THREE.MeshStandardMaterial).map) g.deleteAttribute('uv'); g.deleteAttribute('tangent'); g.deleteAttribute('uv1'); const k = same(t); let b = by.get(k); if (!b) by.set(k, b = { m: t, gs: [], no: false, sh: false }); b.gs.push(g); b.no ||= !!m.userData.noAO; b.sh ||= m.castShadow; }); return [...by.values()].map(b => ({ g: join(b.gs), m: b.m, noAO: b.no, shadow: b.sh }));
}

export class Slim {
  props: Prop[] = []; solids: { name: string; x: number; z: number; c: number; s: number; hx: number; hz: number }[] = []; private F = new THREE.Frustum(); private PV = new THREE.Matrix4(); private S = new THREE.Sphere(); report: string[] = [];
  constructor(private scene: THREE.Scene) {}
  private prop(name: string, lv: Piece[][], near: number[], max: number, at: THREE.Matrix4[], col?: Float32Array | null) {
    const n = at.length, box = new THREE.Box3(); lv[0].forEach(p => { p.g.computeBoundingBox(); box.union(p.g.boundingBox!); }); const mid = box.getCenter(new THREE.Vector3()), R0 = box.getSize(new THREE.Vector3()).length() / 2, M = new Float32Array(n * 16), ctr = new Float32Array(n * 3), v = new THREE.Vector3(); let R = 0;
    at.forEach((m, i) => { m.toArray(M, i * 16); v.copy(mid).applyMatrix4(m).toArray(ctr, i * 3); R = Math.max(R, R0 * m.getMaxScaleOnAxis()); });
    const p: Prop = { name, near, max, M, C: col ?? null, n, ctr, R, box, levels: lv.map(ps => { const mat = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16), c = col ? new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3) : null; mat.setUsage(THREE.DynamicDrawUsage); return { mat, col: c, n: 0, parts: ps.map(q => { const I = new THREE.InstancedMesh(q.g, q.m, 0); I.instanceMatrix = mat; if (c) I.instanceColor = c; I.frustumCulled = false; I.castShadow = q.shadow; I.receiveShadow = true; I.name = name; this.scene.add(I); return I; }) }; }) };
    this.props.push(p); this.report.push(`${name} x${n}: ${lv.map(ps => Math.round(ps.reduce((s, q) => s + tris(q.g), 0))).join('/')} in ${lv[0].length}`);
  }
  async build() {
    await MeshoptSimplifier.ready; const scene = this.scene, groups = new Map<string, THREE.Object3D[]>(), cards = new Map<G, THREE.Mesh[]>(), loose = new Map<string, { m: THREE.Material; gs: G[]; sh: boolean; rc: boolean }>(), gone: THREE.Object3D[] = []; scene.updateMatrixWorld(true);
    for (const o of [...scene.children]) { const m = o as THREE.InstancedMesh; if (o.name === 'sky' || (o as THREE.Light).isLight || o.name === 'church' || o.userData.keep) continue;
      if (o.userData.prop) { const k = o.userData.prop as string; (groups.get(k) ?? groups.set(k, []).get(k)!).push(o); gone.push(o); }
      else if (m.isInstancedMesh) { gone.push(m); if (!m.count) continue; const at = Array.from({ length: m.count }, (_, i) => { const q = new THREE.Matrix4(); m.getMatrixAt(i, q); return q; }), t = tris(m.geometry), leaf = m.material === leafMaterial(), sh = m.castShadow, one = (g: G): Piece[] => [{ g, m: m.material as THREE.Material, shadow: sh }], col = m.instanceColor ? new Float32Array(m.instanceColor.array.slice(0, m.count * 3)) : null;
        if (leaf && t > 3000) this.prop('crowns', [0.62, 0.2, 0.055].map(q => one(thin(m.geometry, q))), [22, 60], 1e9, at, col); else if (leaf && t > 400) this.prop('shrubs', [0.7, 0.25, 0.07].map(q => one(thin(m.geometry, q))), [12, 40], 1e9, at, col); else if (leaf) this.prop('weeds', [1, 0.4].map(q => one(thin(m.geometry, q))), [12], 45, at, col);
        else if (m.material === barkMaterial()) this.prop('trunks', levels(m.geometry, [0.7, 0.25, 0.08]).map(one), [22, 60], 1e9, at, col); else this.prop('litter', [one(m.geometry)], [], 40, at, col); }
      else if (m.isMesh && m.material === leafMaterial()) { (cards.get(m.geometry) ?? cards.set(m.geometry, []).get(m.geometry)!).push(m); gone.push(m); }
      else { o.traverseVisible(q => { const w = q as THREE.Mesh; if (!w.isMesh) return; const t = w.material as THREE.Material, k = same(t) + w.castShadow; let b = loose.get(k); if (!b) loose.set(k, b = { m: t, gs: [], sh: w.castShadow, rc: w.receiveShadow }); b.gs.push(w.geometry.clone().applyMatrix4(w.matrixWorld)); }); gone.push(o); } }
    for (const [g, ms] of cards) this.prop('hedge', [0.75, 0.28, 0.07].map(q => [{ g: thin(g, q), m: leafMaterial(), shadow: ms[0].castShadow }]), [12, 38], 1e9, ms.map(m => m.matrixWorld.clone()));
    for (const [k, os] of groups) { const kind = k[0], ps = pieces(os[0]), at = os.map(o => o.matrixWorld.clone()); let lv: Piece[][];
      if (kind === 's') { const [, sk, paint] = k.split(':'), g = levels(ps[0].g, [0.55], 's' + sk, [0.0015])[0], P = parked(sk as Kind), c = new THREE.Color(Number(paint)), far = [P.paint, P.rest].map((q0, i) => { const q = q0.index ? q0.toNonIndexed() : q0.clone(), n = q.attributes.position.count, C = q.attributes.color, a = new Float32Array(n * 3), s = new Float32Array(n * 2); if (!q.attributes.normal) q.computeVertexNormals(); for (let j = 0; j < n; j++) { const e = C ? [C.getX(j), C.getY(j), C.getZ(j)] : [1, 1, 1]; a[j * 3] = e[0] * (i ? 1 : c.r); a[j * 3 + 1] = e[1] * (i ? 1 : c.g); a[j * 3 + 2] = e[2] * (i ? 1 : c.b); s[j * 2] = i ? 0.6 : 0.3; s[j * 2 + 1] = i ? 0 : 0.25; } const o = new THREE.BufferGeometry(); o.setAttribute('position', q.attributes.position); o.setAttribute('normal', q.attributes.normal); o.setAttribute('color', new THREE.BufferAttribute(a, 3)); o.setAttribute('surf', new THREE.BufferAttribute(s, 2)); return o; }); lv = [[{ ...ps[0], g }], [{ ...ps[0], g: join(far) }]]; this.prop(k, lv, [13], 1e9, at); }
      else { const fine = kind === 'p' ? [1, 0.25, 0.06] : [0.35, 0.1, 0.03], all = ps.map(p => ({ p, l: /hair|plait|brow|lash/.test(p.m.name) ? [p.g, p.g, p.g] : levels(p.g, fine) })); lv = [0, 1, 2].map(i => all.filter(({ p }) => !(kind === 'p' && i && /eyes|brow|lash|bindi|phone/.test(p.m.name) && (i > 1 || /lash|bindi/.test(p.m.name)))).map(({ p, l }) => ({ ...p, g: l[i] }))); this.prop(k, lv, kind === 'p' ? [8, 24] : [13, 45], 1e9, at); }
      const P = this.props[this.props.length - 1], q = new THREE.Vector3(); at.forEach(m => { const e = m.elements, L = Math.hypot(e[0], e[2]); P.box.getCenter(q).applyMatrix4(m); const b = P.box, w = kind === 'p' ? 0.24 : 0; this.solids.push({ name: k, x: q.x, z: q.z, c: e[0] / L, s: -e[2] / L, hx: w || (b.max.x - b.min.x) / 2, hz: w || (b.max.z - b.min.z) / 2 }); }); }
    for (const o of gone) scene.remove(o);
    for (const { m, gs, sh, rc } of loose.values()) for (const g of cells(join(gs))) { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = rc; o.name = 'still'; scene.add(o); }
  }
  /** Which of them are in the picture, and how finely. `coarse`: so many levels down; `all`: every one of them (for the shadows). */
  update(cam: THREE.PerspectiveCamera, coarse = 0, all = false) {
    const F = this.F.setFromProjectionMatrix(this.PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), S = this.S, e = cam.matrixWorld.elements, x = e[12], y = e[13], z = e[14], wide = Math.min(1.6, 60 / cam.fov);
    for (const p of this.props) { for (const l of p.levels) l.n = 0; const top = p.levels.length - 1; for (let i = 0; i < p.n; i++) { const a = i * 3, X = p.ctr[a], Y = p.ctr[a + 1], Z = p.ctr[a + 2]; let lv = Math.min(top, 1); if (!all) { const d = (Math.hypot(X - x, Y - y, Z - z) - p.R * 0.5) / wide; if (d > p.max) continue; S.center.set(X, Y, Z); S.radius = p.R; if (!F.intersectsSphere(S)) continue; lv = 0; while (lv < top && d > p.near[lv]) lv++; lv = Math.min(top, lv + coarse); } const l = p.levels[lv], b = l.n * 16, o = i * 16, A = l.mat.array as Float32Array; for (let j = 0; j < 16; j++) A[b + j] = p.M[o + j]; if (l.col) { const c = l.col.array as Float32Array; for (let j = 0; j < 3; j++) c[l.n * 3 + j] = p.C![a + j]; } l.n++; }
      for (const l of p.levels) { for (const m of l.parts) { m.count = l.n; m.visible = l.n > 0; } if (l.n) { l.mat.clearUpdateRanges(); l.mat.addUpdateRange(0, l.n * 16); l.mat.needsUpdate = true; if (l.col) { l.col.clearUpdateRanges(); l.col.addUpdateRange(0, l.n * 3); l.col.needsUpdate = true; } } } }
  }
}
/** Cut into squares of 36 metres. */
function cells(g: G): G[] {
  const p = g.attributes.position, I = g.index!, by = new Map<number, number[]>(); for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2), k = Math.floor((p.getX(a) + p.getX(b) + p.getX(c)) / 108) * 4096 + Math.floor((p.getZ(a) + p.getZ(b) + p.getZ(c)) / 108); (by.get(k) ?? by.set(k, []).get(k)!).push(a, b, c); }
  const id = new Uint32Array(p.count); for (let i = 0; i < id.length; i++) id[i] = i; const out: G[] = []; let few: number[] = []; for (const l of by.values()) if (l.length < 900) few = few.concat(l); else out.push(pick(g, id, new Uint32Array(l))); if (few.length) out.push(pick(g, id, new Uint32Array(few))); return out;
}
