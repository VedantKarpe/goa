// Scenery that never moves (the trees, the ground, the houses, the roads, the neighbouring blocks) told so: three.js
// otherwise works out every object's place in the world again every frame. With some forty thousand of them (the
// trees alone are tens of thousands of squares of instances) that was 11 ms a frame on a desktop, several times that
// on a phone: the stutter flying low over Panjim. Frozen, each is placed once, and again only when something is added
// below it (a square of ground or houses built as you come near, a neighbouring block loaded).
import * as THREE from 'three';

function fix(o: THREE.Object3D) { o.traverse(c => { c.matrixAutoUpdate = false; c.updateMatrix(); watch(c); }); }

/** Place anything added below `o` from now on (once), and freeze it too. */
function watch(o: THREE.Object3D) {
  if (o.userData.frozenWatch || (o as THREE.Mesh).isMesh) return;
  o.userData.frozenWatch = true;
  o.addEventListener('childadded', (e: { child: THREE.Object3D }) => { const c = e.child; fix(c); c.updateMatrixWorld(true); });
}

/** Freeze a group of scenery that never moves: placed now, never again unless something is added below it. */
export function freeze(root: THREE.Object3D) {
  fix(root);
  root.updateMatrixWorld(true);
  root.matrixWorldAutoUpdate = false;
  root.updateMatrixWorld = () => {};   // (three.js still walks through everything below a group so marked, every frame: with 39,000 blocks of trees that walk alone was 10 ms)
}
