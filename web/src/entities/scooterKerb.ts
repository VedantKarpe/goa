// The four town scooters standing at the kerb, in their light shape (scooters/parked.ts). Kept apart from the ridden one:
// the towns' streets fetch only this (computers; a phone keeps the plain box-built one, made in areas/streetDetail.ts).
import * as THREE from 'three';
import { PARKED } from './scooters/parked-data';
import { parked } from './scooters/parked';
import type { Kind } from './scooters';

const kinds = Object.keys(PARKED) as Kind[], shapes = new Map<Kind, ReturnType<typeof parked>>();
const shapeOf = (k: Kind) => { let s = shapes.get(k); if (!s) shapes.set(k, s = parked(k)); return s; };
let mat: THREE.Material | null = null;
/** Each kind is drawn at once (two draws: its paint, the rest), every one in a colour of its own. `only`: all of this one kind. */
export function parkedScooters(at: THREE.Matrix4[], only = -1): THREE.InstancedMesh[] {
  const c = new THREE.Color(); mat ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  return kinds.flatMap((k, i) => {
    const mine = only < 0 ? at.filter((_, j) => (j * 7 + (j >> 1)) % kinds.length === i) : only % kinds.length === i ? at : []; if (!mine.length) return [];
    const { paint, rest, paints } = shapeOf(k);
    return [paint, rest].map((g, q) => { const m = new THREE.InstancedMesh(g, mat!, mine.length); mine.forEach((a, j) => { m.setMatrixAt(j, a); if (!q) m.setColorAt(j, c.setHex(paints[(j * 2 + i) % paints.length])); }); m.name = 'parked scooter'; m.receiveShadow = true; m.userData.hasInk = true; m.computeBoundingSphere(); return m; });
  });
}
