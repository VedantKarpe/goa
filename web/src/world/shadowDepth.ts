// Shadows drawn without the garbage. three.js draws every shadow with ONE depth material, and before each mesh it copies
// that mesh's own settings onto it (a texture or not, cut-out or not, which faces, instanced or not, coloured per copy
// or not). Our meshes alternate kinds all through the scene (houses with their facade texture and without, palm trunks
// and fronds, trees with a shade each), so that one material changed kind at almost every draw and three.js worked its
// shader settings out again each time: about 2 MB of garbage a frame in Corlim, cleared away in hitches (18 Dec 2026).
// Here each kind of mesh gets a depth material of its own, so the copied settings never change it.
import * as THREE from 'three';

const kinds = new Map<number, THREE.MeshDepthMaterial>();
const given = new WeakMap<THREE.Object3D, THREE.Material>();

/** The depth material for this mesh's kind (a number made from its settings: nothing new is made per draw). */
function depthFor(o: THREE.Object3D): THREE.Material | undefined {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh) return undefined;
  const m = mesh.material as THREE.Material & { map?: THREE.Texture | null; alphaMap?: THREE.Texture | null; displacementMap?: THREE.Texture | null };
  if (!m || Array.isArray(m)) return undefined;
  const im = mesh as THREE.InstancedMesh, geo = mesh.geometry;
  const k = (im.isInstancedMesh ? 1 : 0) | (im.isInstancedMesh && im.instanceColor ? 2 : 0) | ((mesh as THREE.SkinnedMesh).isSkinnedMesh ? 4 : 0) |
    (geo?.morphAttributes?.position ? 8 : 0) | (m.map ? 16 : 0) | (m.alphaMap ? 32 : 0) | (m.alphaTest > 0 ? 64 : 0) | (m.displacementMap ? 128 : 0) |
    (m.side << 8) | ((m.shadowSide ?? 3) << 10) | ((m.clippingPlanes?.length ?? 0) << 12);
  let d = kinds.get(k);
  if (!d) { d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); kinds.set(k, d); }
  return d;
}

// (a mesh's own customDepthMaterial, where one is set, still wins; three.js reads this for every shadow it draws)
Object.defineProperty(THREE.Object3D.prototype, 'customDepthMaterial', {
  get(this: THREE.Object3D) { return given.get(this) ?? depthFor(this); },
  set(this: THREE.Object3D, v: THREE.Material | undefined) { if (v) given.set(this, v); else given.delete(this); },
  configurable: true,
});
