// Before each picture three.js works out where every thing in the world stands, hidden ones too: seven thousand in Panjim,
// of which some 2,600 could be seen (1,850 were the parts of the scooters parked all over town). Here a hidden thing waits
// until it is shown.
import * as THREE from 'three';

const usual = THREE.Object3D.prototype.updateMatrixWorld;
function place(o: THREE.Object3D, force: boolean): void {
  if (!o.visible) { if (force) o.matrixWorldNeedsUpdate = true; return; }   // (what it hangs on has moved: it is placed anew when it shows)
  if (o.updateMatrixWorld !== usual) { o.updateMatrixWorld(force); return; }   // (bones, cameras: their own way)
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); }
    o.matrixWorldNeedsUpdate = false; force = true;
  }
  const c = o.children; for (let i = 0, l = c.length; i < l; i++) place(c[i], force);
}

/** The scene places only what shows. */
export function placeShown(scene: THREE.Scene): void {
  scene.updateMatrixWorld = (force?: boolean) => {
    if (force) { usual.call(scene, true); return; }
    if (scene.matrixAutoUpdate) scene.updateMatrix(); let f = false;
    if (scene.matrixWorldNeedsUpdate) { scene.matrixWorld.copy(scene.matrix); scene.matrixWorldNeedsUpdate = false; f = true; }
    for (const c of scene.children) place(c, f);
  };
}
