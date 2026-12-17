// Getting the graphics card ready for scenery before it comes into view. three.js makes a material's shader the first
// time it is drawn, and on the way into the next piece of Goa that was a frame of a quarter to half a second (17 Dec
// 2026: walking from Panjim into Corlim, 250-450 ms at the edge). Here the shaders of everything under `root`, hidden
// squares too, are made ahead: at the start (under the loader) and as each block of the next piece comes in.
// The shaders must be made just as the game's own pass draws (world/look.ts): into a picture of its own (the new
// look: no tone mapping there) and clipped to the ring round the child (eight planes once the far land is there).
import * as THREE from 'three';
import { NEW_LOOK, HORIZON } from './look';

const empty = new THREE.Scene();
let rt: THREE.WebGLRenderTarget | null = null;
const ring = Array.from({ length: 8 }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e9));

export function warm(renderer: THREE.WebGLRenderer, root: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene, clip: THREE.Plane[]) {
  const hidden: THREE.Object3D[] = [];
  root.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });   // (three.js only compiles what is shown)
  const was = renderer.getRenderTarget(), wasClip = renderer.clippingPlanes, ac = renderer.autoClear;
  try {
    if (NEW_LOOK) { rt ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); renderer.setRenderTarget(rt); }
    // (an empty draw sets three.js's clipping and target the way the game's pass has them; compile reads them from there)
    renderer.clippingPlanes = clip.length ? clip : HORIZON ? ring : []; renderer.autoClear = false; renderer.render(empty, camera);
    void renderer.compileAsync(root, camera, scene);   // (the compiling itself is synchronous; the promise only waits for the card)
  } catch (e) { console.warn('warm', e); }
  finally {
    for (const o of hidden) o.visible = false;
    renderer.setRenderTarget(was); renderer.clippingPlanes = wasClip; renderer.autoClear = ac;
  }
}

/** The same for materials whose meshes are made later (a stretch of track as you come near it): on a stand-in. */
export function warmMaterials(renderer: THREE.WebGLRenderer, mats: THREE.Material[], camera: THREE.Camera, scene: THREE.Scene, clip: THREE.Plane[]) {
  const geo = new THREE.BufferGeometry(), g = new THREE.Group();
  for (const m of mats) { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); }
  scene.add(g); warm(renderer, g, camera, scene, clip); scene.remove(g); geo.dispose();
}
