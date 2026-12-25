import * as THREE from 'three';
/** Shapes thinned beforehand (tools/scooters/bake_parked.mjs), read back: the colour of each part, its points, its triangles. */
export function thinned(data: string, coloured: boolean): THREE.BufferGeometry {
  const u8 = Uint8Array.from(atob(data), c => c.charCodeAt(0)), P: number[] = [], C: number[] = [], S: number[] = [], I: number[] = [], k = new THREE.Color(); let o = 0;
  const num = () => { let v = 0, m = 1, b; do { b = u8[o++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v & 1 ? -(v + 1) / 2 : v / 2; };
  for (let parts = num(); parts > 0; parts--) { if (coloured) k.setHex(num() * 65536 + num() * 256 + num()); const n = num(), t = num(), at = P.length / 3, l = [0, 0, 0]; let top = 0; for (let i = 0; i < n * 3; i++) P.push((l[i % 3] += num()) / 500); for (let i = 0; i < n; i++) { C.push(k.r, k.g, k.b); S.push(0.55, 0); } for (let i = 0; i < t * 3; i++) { const j = top - num(); if (j === top) top++; I.push(at + j); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (coloured) { g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('surf', new THREE.Float32BufferAttribute(S, 2)); } g.setIndex(I); g.computeVertexNormals(); return g;
}
