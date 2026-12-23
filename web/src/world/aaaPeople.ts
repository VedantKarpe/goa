// The realistic pilot's passers-by (?aaa=1): the crowd's nine figures again, with a real body's proportions (a head an
// eighth of the height, shoulders, a waist, arms that bend, cloth that hangs in folds) in place of the toy ones. Same
// parts and colours as the crowd's own (part 0 its own colour, 1 the top, 2 the bottom, 3 skin), so clothes still vary.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** The simple make, for people well off: the same shapes with fewer sides. */
let LOW = false;
type Ring = [y: number, rx: number, rz: number, cx?: number, cz?: number];
/** A body part: ovals one above the other, joined smoothly (`fold`: how deep the cloth's folds are, and how many). */
function loft(R: Ring[], sides = 8, fold = 0, folds = 9): THREE.BufferGeometry {
  if (LOW) { sides = 5; fold = 0; }
  const P: number[] = [], I: number[] = [];
  R.forEach(([y, rx, rz, cx = 0, cz = 0], i) => { for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2, f = 1 + fold * Math.cos(a * folds) * (1 - i / R.length); P.push(cx + Math.cos(a) * rx * f, y, cz + Math.sin(a) * rz * f); } });
  for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < sides; k++) { const a = i * (sides + 1) + k, b = a + sides + 1; if (R[1][0] > R[0][0]) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < R.length; i++) { const a = i * (sides + 1), b = a + sides, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), L = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / L, y / L, z / L); n.setXYZ(b, x / L, y / L, z / L); }
  return g;
}
const ball = (rx: number, ry: number, rz: number, x: number, y: number, z: number, w = 9, h = 6) => new THREE.SphereGeometry(1, LOW ? 5 : w, LOW ? 3 : h).scale(rx, ry, rz).translate(x, y, z);
/** A limb between two points, thick to thin. */
function bone(a: [number, number, number], b: [number, number, number], r0: number, r1: number): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  return new THREE.CylinderGeometry(r1, r0, L, LOW ? 3 : 6, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
}

export function realShape(t: number, low = false): THREE.BufferGeometry { LOW = low; try { return figure(t); } finally { LOW = false; } }
function figure(t: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, part: number, hex = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(part ? 0xffffff : hex);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1)); parts.push(g);
  };
  const HAIR = 0x120e0c, GREY = 0x9c9a96, robe = t === 3 || t === 5 || t === 6, woman = robe || t === 4, w = woman ? 0.88 : 1;
  // the body: hips to collar
  add(loft([[0.8, 0.125, 0.165 * (woman ? 1.02 : 1)], [0.92, 0.125, 0.168], [1.08, 0.105, 0.14 * w], [1.2, 0.118, 0.165 * w], [1.32, 0.122, 0.19 * w], [1.4, 0.1, 0.18 * w], [1.445, 0.07, 0.1], [1.465, 0.052, 0.058]]), 1);
  if (robe) {   // the sari: pleats to the ground, and the pallu across the chest, over the left shoulder and down the back
    add(loft([[0.03, 0.2, 0.215], [0.3, 0.172, 0.195], [0.6, 0.152, 0.185], [0.9, 0.132, 0.17], [1.02, 0.112, 0.15]], 18, 0.07, 6), 2);
    add(loft([[0.92, 0.135, 0.165, 0, 0.02], [1.08, 0.125, 0.14, 0, 0.0], [1.24, 0.135, 0.13, 0, -0.045], [1.38, 0.118, 0.085, 0, -0.105], [1.47, 0.05, 0.04, 0, -0.13]], 9, 0.03, 4), 2);
    add(loft([[0.55, 0.018, 0.1, -0.165, -0.1], [0.9, 0.02, 0.1, -0.155, -0.105], [1.2, 0.022, 0.09, -0.135, -0.11], [1.44, 0.03, 0.07, -0.06, -0.125]], 10, 0.1, 5), 2);
  }
  if (t === 4) add(loft([[0.46, 0.235, 0.25], [0.65, 0.195, 0.215], [0.85, 0.15, 0.18], [1.06, 0.108, 0.13]], 16, 0.08, 5), 2);   // a dress
  if (t === 2) add(loft([[0.5, 0.17, 0.2], [0.7, 0.155, 0.19], [0.95, 0.13, 0.172]], 10, 0.04, 3), 1);   // the kurta's skirt
  if (LEGGED[t]) add(loft([[0.74, 0.115, 0.155], [0.84, 0.13, 0.168], [0.9, 0.12, 0.16]]), 2);   // the trousers' seat
  // the arms: the upper in the sleeve, bent a little at the elbow, bare below
  for (const s of [-1, 1]) {
    const bag = t === 5 || (t === 6 && s > 0), sh: [number, number, number] = [0, 1.385, s * 0.185 * w], el: [number, number, number] = bag ? [0.12, 1.22, s * 0.27] : [-0.025, 1.12, s * 0.232 * w], ha: [number, number, number] = t === 5 ? [0.06, 1.62, s * 0.17] : bag ? [0.25, 1.42, s * 0.12] : [0.07, 0.88, s * 0.225 * w];
    add(ball(0.056, 0.056, 0.054, ...sh, 8, 6), 1); add(bone(sh, el, 0.054 * w, 0.043 * w), 1); add(ball(0.04 * w, 0.04 * w, 0.04 * w, ...el, 7, 5), 3); add(bone(el, ha, 0.038 * w, 0.026 * w), 3); add(ball(0.03, 0.05, 0.02, ha[0] + 0.012, ha[1] - (bag ? -0.03 : 0.04), ha[2], 7, 5), 3);
  }
  // the neck, the head with its jaw, nose and ears
  add(loft([[1.42, 0.054, 0.054], [1.47, 0.047, 0.047], [1.56, 0.046, 0.046]], 9), 3);
  add(ball(0.092, 0.112, 0.074, 0.008, 1.645, 0), 3); add(ball(0.068, 0.062, 0.056, 0.024, 1.572, 0, 9, 7), 3); add(ball(0.018, 0.022, 0.012, 0.102, 1.622, 0, 6, 4), 3); for (const s of [-1, 1]) add(ball(0.016, 0.028, 0.009, -0.004, 1.632, s * 0.076, 6, 4), 3);
  if (!LOW) for (const s of [-1, 1]) add(ball(0.008, 0.006, 0.012, 0.09, 1.652, s * 0.03, 5, 4), 0, 0x140f0c);   // eyes
  const hair = t === 2 ? GREY : HAIR;
  if (t === 1) { add(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, 1.5).scale(0.104, 0.1, 0.086).translate(0, 1.668, 0), 0, 0x24507c); add(new THREE.CylinderGeometry(0.07, 0.07, 0.008, 10).translate(0.105, 1.676, 0), 0, 0x1c3f62); }
  else if (t === 8) { add(new THREE.CylinderGeometry(0.2, 0.21, 0.012, 16).translate(0, 1.71, 0), 0, 0xcbb888); add(new THREE.CylinderGeometry(0.085, 0.1, 0.1, 12).translate(0, 1.76, 0), 0, 0xcbb888); }
  else add(new THREE.SphereGeometry(1, LOW ? 6 : 12, LOW ? 3 : 7, 0, Math.PI * 2, 0, 1.75).rotateZ(0.42).scale(0.103, 0.114, 0.084).translate(-0.008, 1.66, 0), 0, hair);
  if (robe) add(ball(0.045, 0.045, 0.05, -0.115, 1.625, 0, 8, 6), 0, HAIR);   // a bun
  if (t === 4) add(loft([[1.3, 0.02, 0.06, -0.12], [1.45, 0.034, 0.075, -0.1], [1.62, 0.05, 0.08, -0.055]], 9), 0, HAIR);   // long hair
  if (t === 5) { add(new THREE.CylinderGeometry(0.25, 0.17, 0.13, 14).translate(0, 1.82, 0), 0, 0x7d5a34); add(ball(0.22, 0.07, 0.22, 0, 1.89, 0), 0, 0x5d7a35); }   // a basket of greens
  if (t === 6) { add(new THREE.CylinderGeometry(0.008, 0.008, 0.85, 5).translate(0.22, 1.72, 0.12), 0, 0x2a2a2a); add(new THREE.ConeGeometry(0.52, 0.2, 10, 1, true).translate(0.22, 2.18, 0.12), 2); }
  if (t === 7) { add(new THREE.BoxGeometry(0.22, 0.24, 0.08).translate(0, 0.86, 0.25), 0, 0x4a3426); add(bone([0, 0.95, 0.24], [0, 1.44, -0.08], 0.012, 0.012), 0, 0x3a281e); }
  if (t === 8) add(new THREE.BoxGeometry(0.06, 0.07, 0.11).translate(0.14, 1.18, 0), 0, 0x181818);   // a camera
  return mergeGeometries(parts)!;
}
const LEGGED = [true, true, true, false, false, false, false, true, true];

/** One leg, hanging from the hip: trousers to the ankle and a shoe. */
export function realLeg(): THREE.BufferGeometry {
  return mergeGeometries([loft([[0, 0.078, 0.076], [-0.2, 0.07, 0.066], [-0.42, 0.052, 0.05], [-0.6, 0.052, 0.048], [-0.79, 0.05, 0.046]], 9), new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.125, 0.075, 0.046).translate(0.045, -0.85, 0)].map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }))!;
}
