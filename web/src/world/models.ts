// The Blender models (exported by tools/blender_export_glb.py): loaded once, their many parts merged into one mesh
// per material so each copy in the world costs only a few draw calls.
import * as THREE from 'three';
import { clearModel } from './facade';
import { glowMaterial } from './nightGlow';
import { modelBytes } from './modelFile';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type ModelName = string;
/** Plants modelled in Blender (assets/plants/<name>/build.py), each at three detail levels. One casuarina does for
 *  them all, one coconut palm likewise: the game turns, sizes, tints and leans every copy. */
export const PLANTS = ['casuarina', 'coconut'].flatMap(n => [2, 1, 0].map(l => `${n}_v0_l${l}`));
export const LANDMARKS = ['church', 'secretariat', 'mahalaxmi', 'atalsetu', 'imb', 'postoffice', 'maruti', 'sebastian', 'donbosco', 'kadamba'];
const cache = new Map<ModelName, THREE.Group>();
/** White all over: what is brown on them is doors and shutters, never bare laterite. */
const WHITE = new Set(['stcajetan', 'secathedral', 'secretariat']);
const FLOOD: Record<string, number> = { church: 0.5, bomjesus: 0.4, secathedral: 0.45, stcajetan: 0.4, staugustine: 0.35, aguadaupper: 0.3, aguadalower: 0.2, secretariat: 0.35 };   // floodlit at night, how strongly
const EARTHY: Record<string, [number, number]> = { bomjesus: [0.5, 1.35], staugustine: [0.52, 1.05], aguadaupper: [0.58, 0.92], aguadalower: [0.58, 0.92] };   // laterite: the game's strong warm light turns its brown reds orange, so they go in greyer (how much of the colour is kept, how bright)
const PANE = 0x2b2f36;   // a window's glass (used for nothing else in a model): some of them are lit after dark

/** A glTF colour attribute (RGBA, maybe stored as normalized integers) as plain RGB floats, so the parts merge. */
function toRGB(geo: THREE.BufferGeometry) {
  const c = geo.attributes.color as THREE.BufferAttribute, n = c.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.getX(i); a[i * 3 + 1] = c.getY(i); a[i * 3 + 2] = c.getZ(i); }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
}

/** The cut-out texture of a material, if it has one: its own, or for a material named <x>_needles (exported without
 *  its image, so the image ships once for all the detail levels) models/<x>_needles.webp; <x>_fronds likewise. */
const cutouts = new Map<string, THREE.Texture>();
function cutoutMap(mat: THREE.Material): THREE.Texture | null {
  const own = (mat as THREE.MeshStandardMaterial).map; if (own) return own;
  if (!/_(needles|fronds)$/.test(mat.name)) return null;
  let t = cutouts.get(mat.name);
  if (!t) { t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}models/${mat.name}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; cutouts.set(mat.name, t); }
  return t;
}

const isPane = (c: THREE.Color) => { const h = c.getHex(); return [16, 8, 0].every(s => Math.abs((h >> s & 255) - (PANE >> s & 255)) < 3); };
/** Window glass that glows after dark: a third of the windows, each whole window alike. */
function litPanes(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i + 2 < p.count; i += 3) {
    let x = 0, y = 0, z = 0; for (let k = i; k < i + 3; k++) { x += p.getX(k) / 3; y += p.getY(k) / 3; z += p.getZ(k) / 3; }
    const h = Math.sin(Math.round(x / 3) * 12.9898 + Math.round(y / 5) * 78.233 + Math.round(z / 3) * 37.719) * 43758.5453, on = h - Math.floor(h) < 0.34 ? 1 : 0.04;
    for (let k = i; k < i + 3; k++) { a[k * 3] = 0.95 * on; a[k * 3 + 1] = 0.62 * on; a[k * 3 + 2] = 0.26 * on; }
  }
  g.setAttribute('aNight', new THREE.BufferAttribute(a, 3)); return g;
}
// the Old Secretariat's two verandahs at dusk (the user's photograph): the wall behind them washed yellow by the lamps
const BEHIND: [number, number][] = [[-44, 7.5], [-36, 8.7], [-28, 9.4], [-20, 10.4], [-12, 12.9], [-4, 13.9], [4, 14.9], [12, 17.2], [17, 17.6], [21, 15.8], [29, 13.2]];   // where that wall runs: metres east, north
function verandah(g: THREE.BufferGeometry): [THREE.BufferGeometry, THREE.BufferGeometry | null] {
  if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position, c = g.attributes.color, lit: number[] = [], rest: number[] = [], night: number[] = [];
  for (let i = 0; i + 2 < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, n = -(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const lamp = c.getX(i) > 0.95 && c.getZ(i) > 0.3 && c.getZ(i) < 0.42; let on = lamp;
    if (!lamp && x > -42 && x < 29 && y > -0.2 && y < 7.8) { let k = 1; while (k < BEHIND.length - 1 && x > BEHIND[k][0]) k++; const [a, b] = [BEHIND[k - 1], BEHIND[k]], w = b[1] * (x - a[0]) / (b[0] - a[0]) + a[1] * (b[0] - x) / (b[0] - a[0]); on = Math.abs(n - w) < 1.1; }
    for (let k = i; k < i + 3; k++) { (on ? lit : rest).push(k); if (on) { const Y = p.getY(k), up = (Y > 3.9 ? Y - 3.9 : Y) / 3.7, q = lamp ? 1.6 : 0.3 + 0.45 * Math.max(0, up); night.push((lamp ? 1 : c.getX(k)) * q, (lamp ? 0.8 : c.getY(k) * 0.72) * q, (lamp ? 0.45 : c.getZ(k) * 0.3) * q); } }
  }
  const pick = (at: number[]) => { const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const s = g.attributes[k]; if (!s) continue; const a = new Float32Array(at.length * 3); at.forEach((v, i) => { a[i * 3] = s.getX(v); a[i * 3 + 1] = s.getY(v); a[i * 3 + 2] = s.getZ(v); }); o.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return o; };
  if (!lit.length) return [g, null];
  const l = pick(lit); l.setAttribute('aNight', new THREE.Float32BufferAttribute(night, 3)); return [pick(rest), l];
}
async function loadOne(name: ModelName): Promise<THREE.Group> {
  const gltf = await new GLTFLoader().parseAsync(await modelBytes(name), `${import.meta.env.BASE_URL}models/`);
  gltf.scene.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  gltf.scene.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    let geo: THREE.BufferGeometry = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const textured = mats.length === 1 && !!cutoutMap(mats[0]);   // (a textured part, as the casuarina's needle cards: its uv kept)
    for (const k of [textured ? '' : 'uv', 'uv1', 'tangent']) if (k && geo.attributes[k]) geo.deleteAttribute(k);
    if (!geo.attributes.normal) { const flat = geo.index ? geo.toNonIndexed() : geo; flat.computeVertexNormals(); const N = flat.attributes.normal; for (let i = 0; i < N.count; i++) if (!(N.getX(i) ** 2 + N.getY(i) ** 2 + N.getZ(i) ** 2 > 0.5)) N.setXYZ(i, 0, 1, 0); geo = flat; }   // (sent without normals, a third of the size: every face is flat)
    if (geo.attributes.color) toRGB(geo);   // a model painted in Blender (weathered stone): its own colours are kept
    if (mats.length === 1) { const a = byMat.get(mats[0]) ?? []; a.push(geo.index ? geo.toNonIndexed() : geo); byMat.set(mats[0], a); }
    else for (const gr of geo.groups) {
      const part = geo.index ? geo.toNonIndexed() : geo, sub = new THREE.BufferGeometry();
      for (const k of Object.keys(part.attributes)) { const at = part.attributes[k] as THREE.BufferAttribute; sub.setAttribute(k, new THREE.BufferAttribute(at.array.slice(gr.start * at.itemSize, (gr.start + gr.count) * at.itemSize), at.itemSize)); }
      const mt = mats[gr.materialIndex ?? 0], a = byMat.get(mt) ?? []; a.push(sub); byMat.set(mt, a);
    }
  });
  // every part painted with its material's colour and merged into ONE mesh: a model costs one draw call, not twenty
  const out = new THREE.Group(), painted: THREE.BufferGeometry[] = [], glowing: THREE.BufferGeometry[] = [], panes: THREE.BufferGeometry[] = [], cards: THREE.Mesh[] = [];
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos); if (!merged) continue;
    const map = cutoutMap(mat);
    if (map) {   // textured with a cut-out (needle cards): its own mesh, the texture times its painted colours
      if (merged.attributes.color) toRGB(merged);
      cards.push(new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ map, vertexColors: !!merged.attributes.color, alphaTest: 0.5 })));
      continue;
    }
    const src = mat as THREE.MeshStandardMaterial, glow = (src.emissiveIntensity ?? 0) > 0.5 && src.emissive && src.emissive.getHex() !== 0;
    const c = glow ? src.emissive : src.color, n = merged.attributes.position.count, a = new Float32Array(n * 3), own = merged.attributes.color;
    for (let i = 0; i < n; i++) { if (own && !glow) { a[i * 3] = own.getX(i); a[i * 3 + 1] = own.getY(i); a[i * 3 + 2] = own.getZ(i); } else { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } }
    if (EARTHY[name] && !glow) for (let i = 0; i < n * 3; i += 3) { const r = a[i], g = a[i + 1], b = a[i + 2]; if (r > g * 1.35) { const l = 0.2126 * r + 0.7152 * g + 0.0722 * b, walk = name === 'aguadalower' && r > 0.4, s = walk ? 0.78 : EARTHY[name][0], k = walk ? 0.8 : EARTHY[name][1]; a[i] = (l + (r - l) * s) * k; a[i + 1] = (l + (g - l) * s) * k; a[i + 2] = (l + (b - l) * s) * k; } }   // (the bare earth of the walks stays redder)
    merged.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const k of Object.keys(merged.attributes)) if (!['position', 'normal', 'color'].includes(k)) merged.deleteAttribute(k);
    (glow ? glowing : isPane(src.color) ? panes : painted).push(merged);
  }
  let walls = painted.length ? mergeGeometries(painted)! : null;
  if (walls && name === 'secretariat') { const [rest, lit] = verandah(walls); walls = rest; if (lit) { const m = new THREE.Mesh(lit, glowMaterial()); m.castShadow = true; out.add(m); } }
  if (walls) { const m = new THREE.Mesh(walls, clearModel(new THREE.MeshLambertMaterial({ vertexColors: true }), FLOOD[name] ?? 0, !WHITE.has(name))); m.castShadow = true; out.add(m); }
  if (glowing.length) out.add(new THREE.Mesh(mergeGeometries(glowing)!, new THREE.MeshBasicMaterial({ vertexColors: true })));
  if (panes.length) out.add(new THREE.Mesh(litPanes(mergeGeometries(panes)!), glowMaterial()));
  for (const c of cards) { c.castShadow = true; c.userData.cards = true; out.add(c); }
  return out;
}

/** The models every map uses (the people, the bus, the plants). Landmarks come with loadLandmarks, once the map says
 *  which stand on it: away from Panjim the city's ten (about 2.2 MB) aren't downloaded at all. */
export async function loadModels(names: readonly string[] = ['pilot', 'bus', ...PLANTS]): Promise<void> {
  await Promise.all(names.filter(n => !cache.has(n)).map(async n => { try { cache.set(n, await loadOne(n)); } catch (e) { console.warn('model', n, e); } }));
}

/** The landmark models a map places (its `lm` list): only those, so a piece of Goa without them doesn't download them. */
export function loadLandmarks(names: readonly string[]): Promise<void> {
  return loadModels([...new Set(names)].filter(n => (LANDMARKS as readonly string[]).includes(n) && n !== 'atalsetu'));   // (Atal Setu is built from its plan, not the model)
}

/** A copy of a model, sized so it is `height` metres tall (or `length` long), standing on y = 0. */
export function model(name: ModelName, size: { height?: number; length?: number }): THREE.Group | null {
  const t = cache.get(name); if (!t) return null;
  const g = new THREE.Group(), c = t.clone(true);
  const b = new THREE.Box3().setFromObject(c), s = new THREE.Vector3(); b.getSize(s);
  const k = size.height ? size.height / s.y : (size.length ?? 1) / s.x;
  c.scale.setScalar(k); c.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k);
  g.add(c); return g;
}

/** A model only some areas use (a landmark of its own): downloaded the first time one is needed, then kept. */
export async function loadModel(name: ModelName): Promise<THREE.Group | null> {
  if (!cache.has(name)) cache.set(name, await loadOne(name));
  return cache.get(name)!.clone(true);
}

/** A model's one painted mesh as a bare geometry (for instancing, as the trees are), or null if it didn't load. */
export function modelGeo(name: ModelName): THREE.BufferGeometry | null {
  const t = cache.get(name), m = t?.children.find(c => !c.userData.cards) as THREE.Mesh | undefined;
  return m?.isMesh ? m.geometry : null;
}

/** A model's textured cut-out part (the casuarina's needle cards) as a bare geometry and its texture, or null. */
export function modelCards(name: ModelName): { geo: THREE.BufferGeometry; map: THREE.Texture } | null {
  const m = cache.get(name)?.children.find(c => c.userData.cards) as THREE.Mesh | undefined;
  return m ? { geo: m.geometry, map: (m.material as THREE.MeshLambertMaterial).map! } : null;
}

/** A copy of a model as it was built: metres, its origin where the Blender script put it (for landmarks, their map point). */
export function rawModel(name: ModelName): THREE.Group | null { const t = cache.get(name); return t ? t.clone(true) : null; }
