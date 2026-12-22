// The Blender models (exported by tools/blender_export_glb.py): loaded once, their many parts merged into one mesh
// per material so each copy in the world costs only a few draw calls.
import * as THREE from 'three';
import { clearModel } from './facade';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type ModelName = string;
/** Plants modelled in Blender (assets/plants/<name>/build.py), each at three detail levels. One casuarina does for
 *  them all, one coconut palm likewise: the game turns, sizes, tints and leans every copy. */
export const PLANTS = ['casuarina', 'coconut'].flatMap(n => [2, 1, 0].map(l => `${n}_v0_l${l}`));
export const LANDMARKS = ['church', 'secretariat', 'mahalaxmi', 'atalsetu', 'imb', 'postoffice', 'maruti', 'sebastian', 'donbosco', 'kadamba'];
const cache = new Map<ModelName, THREE.Group>();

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

async function loadOne(name: ModelName): Promise<THREE.Group> {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);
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
  const out = new THREE.Group(), painted: THREE.BufferGeometry[] = [], glowing: THREE.BufferGeometry[] = [], cards: THREE.Mesh[] = [];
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
    merged.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const k of Object.keys(merged.attributes)) if (!['position', 'normal', 'color'].includes(k)) merged.deleteAttribute(k);
    (glow ? glowing : painted).push(merged);
  }
  if (painted.length) { const m = new THREE.Mesh(mergeGeometries(painted)!, clearModel(new THREE.MeshLambertMaterial({ vertexColors: true }), name === 'church' ? 0.5 : 0)); m.castShadow = true; out.add(m); }
  if (glowing.length) out.add(new THREE.Mesh(mergeGeometries(glowing)!, new THREE.MeshBasicMaterial({ vertexColors: true })));
  for (const c of cards) { c.castShadow = true; c.userData.cards = true; out.add(c); }
  return out;
}

/** The models every map uses (the people, the bus, the plants). Landmarks come with loadLandmarks, once the map says
 *  which stand on it: away from Panjim the city's ten (about 2.2 MB) aren't downloaded at all. */
export async function loadModels(names: readonly string[] = ['pilot', 'bus', 'child', ...PLANTS]): Promise<void> {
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
