// A rougher make of any shape, out of its own points: points within the same small box count as one, and the triangles
// that shrink to nothing are left out. Only the list of triangles is new, so it can stand in for the shape's own list for
// one draw: for a shadow, or for a thing some way off.
import * as THREE from 'three';

const made = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferAttribute | null>>();
/** Its triangles at `cell` metres (null: hardly fewer than its own). */
export function rough(g: THREE.BufferGeometry, cell: number): THREE.BufferAttribute | null {
  let by = made.get(g); if (!by) made.set(g, by = new Map()); const had = by.get(cell); if (had !== undefined) return had;
  const p = g.attributes.position, H = g.attributes.aHub, I = g.index, n = I ? I.count : p.count, rep = new Int32Array(p.count), box = new Map<number, number>();
  for (let i = 0; i < p.count; i++) { const k = (Math.floor(p.getX(i) / cell) + 1024) * 4194304 + (Math.floor(p.getY(i) / cell) + 1024) * 2048 + Math.floor(p.getZ(i) / cell) + 1024 + (H && H.getZ(i) > 0 ? 17179869184 * (H.getX(i) > 0 ? 1 : 2) : 0), r = box.get(k);   // (a turning wheel's points stay its own: shared with the body's, it pulled the body round)
    if (r === undefined) { box.set(k, i); rep[i] = i; } else rep[i] = r; }
  const out: number[] = [], seen = new Set<string>();
  for (let i = 0; i + 2 < n; i += 3) {
    const a = rep[I ? I.getX(i) : i], b = rep[I ? I.getX(i + 1) : i + 1], c = rep[I ? I.getX(i + 2) : i + 2]; if (a === b || b === c || a === c) continue;
    const k = a < b ? (a < c ? `${a},${b},${c}` : `${c},${a},${b}`) : b < c ? `${b},${c},${a}` : `${c},${a},${b}`; if (seen.has(k)) continue; seen.add(k); out.push(a, b, c);
  }
  const at = out.length < n * 0.75 ? new THREE.BufferAttribute(new Uint32Array(out), 1) : null; by.set(cell, at); return at;
}

/** A moving thing (a moped, a car): its shadow from the rough make, and itself too when the camera is `far` metres off. */
export function roughFar(o: THREE.Object3D, cell: number, far: number, least = 1500): void {
  const w = new THREE.Vector3(); o.updateMatrixWorld(true);
  o.traverse(q => {
    const m = q as THREE.Mesh; if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return; const g = m.geometry; if ((g.index?.count ?? g.attributes.position.count) / 3 < least || g.groups.length > 1) return;
    const k = 1 / m.matrixWorld.getMaxScaleOnAxis();   // (a model comes in units of its own)
    let own: THREE.BufferAttribute | null = null, on = false;
    const put = (c: number) => { const r = rough(g, c * k); if (r) { own = g.index; g.index = r; on = true; } }, back = () => { if (on) { g.index = own; on = false; } };
    m.onBeforeShadow = () => put(cell); m.onAfterShadow = back;
    m.onBeforeRender = (_r, _s, cam) => { const d = w.setFromMatrixPosition(m.matrixWorld).distanceTo(cam.position); if (d > far) put(d > far * 3 ? cell * 2 : cell); }; m.onAfterRender = back;
  });
}
