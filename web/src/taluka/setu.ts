// Atal Setu as it stands over the Mandovi: two carriageways on one concrete box, a cable-stayed main bridge with four pylons in the
// river, a white mast in the divider at each, and a single row of cables fanning out both ways. At night they glow teal to red.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { packed } from './mats';
import { onMap } from './places';
import type { Deck, World } from './world';

/** The main bridge's two ends (its outline in OpenStreetMap), Panjim's first. */
const A = onMap(15.4979, 73.83733), B = onMap(15.50591, 73.83662), LEN = Math.hypot(B[0] - A[0], B[1] - A[1]), UX = (B[0] - A[0]) / LEN, UZ = (B[1] - A[1]) / LEN;
/** Its spans from Panjim's side, in metres; a pylon stands after each of the 4th to 7th, a plain pier after the first three. */
const PLAN = [85, 85, 85, 75, 150, 150, 150, 75], K = LEN / PLAN.reduce((a, b) => a + b, 0), MAST = 44, STAYS = 11;
export const along = (x: number, z: number) => (x - A[0]) * UX + (z - A[1]) * UZ;
/** Does the main bridge carry the road here, so that no ordinary pillar is wanted? */
export const carried = (x: number, z: number) => { const t = along(x, z); return t > -12 && t < LEN + 12; };

const WHITE = 0xe9e6dd, STONE = 0xb3aea2, UNDER = 0x918c82;
type G = THREE.BufferGeometry;
const tint = (g0: G, c: number | THREE.Color, m = 1) => { const g = g0.index ? g0.toNonIndexed() : g0, q = new THREE.Color(c as number), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([q.r * m / 1.3, q.g * m / 1.3, q.b * m / 1.3], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
export function atalSetu(W: World, decks: Deck[]) {
  if (decks.length < 2) return; const std = () => new THREE.MeshStandardMaterial({ roughness: 0.85 }), solid: G[] = [], lit: G[] = [], ox = A[0], oz = A[1];
  const mid = (t: number) => { const P = decks.map(d => d.near(A[0] + UX * t, A[1] + UZ * t)), n = P.length; return [P.reduce((a, p) => a + p[0], 0) / n - ox, P.reduce((a, p) => a + p[2], 0) / n, P.reduce((a, p) => a + p[1], 0) / n - oz] as const; };
  const yaw = -Math.atan2(UZ, UX), block = (l: number, h: number, w: number, x: number, y: number, z: number, c: number, into = solid) => into.push(tint(new THREE.BoxGeometry(l, h, w).rotateY(yaw).translate(x, y, z), c));
  const beam = (a: THREE.Vector3, b: THREE.Vector3, h: number, w: number, c: number) => { const L = a.distanceTo(b), d = b.clone().sub(a), g = new THREE.BoxGeometry(L + 0.05, h, w).rotateZ(Math.asin(d.y / L)).rotateY(-Math.atan2(d.z, d.x)).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); solid.push(tint(g, c)); };
  // one box under both roads (the divider between them is made with the decks)
  for (let t = 0; t < LEN; t += LEN / 88) { const a = mid(t), b = mid(Math.min(LEN, t + LEN / 88)), v = (p: readonly number[], y: number) => new THREE.Vector3(p[0], p[1] + y, p[2]); beam(v(a, -2.65), v(b, -2.65), 1.9, 9.6, UNDER); beam(v(a, -1.2), v(b, -1.2), 1.1, 15.6, STONE); }
  let acc = 0; PLAN.slice(0, -1).forEach((span, i) => { acc += span * K; const [x, y, z] = mid(acc), foot = Math.min(0, W.land.h(x + ox, z + oz)) - 3;
    if (i < 3) { block(2.6, y - 3.6 - foot, 6, x, (y - 3.6 + foot) / 2, z, STONE); block(3.4, 1.4, 11, x, y - 4.1, z, STONE); return; }
    // in the river: a pile cap at the water, a column, a crossbeam under both roads
    block(12, 2.6, 26, x, 0.5, z, UNDER); block(4.4, y - 3.6 - 1.5, 6.4, x, (y - 3.6 + 1.5) / 2, z, STONE); block(5, 2.2, 15, x, y - 4.6, z, STONE);
    // the mast, tapering
    solid.push(tint(new THREE.CylinderGeometry(0.85, 1.35, MAST + 3, 4, 1).rotateY(Math.PI / 4 + yaw).translate(x, y - 3 + (MAST + 3) / 2, z), WHITE)); for (const s of [-1, 1]) lit.push(tint(new THREE.BoxGeometry(0.3, MAST - 8, 0.3).translate(x + UX * s * 1.05, y + 3 + (MAST - 8) / 2, z + UZ * s * 1.05), new THREE.Color().setHSL(0.52, 1, 0.5)));
    for (const way of [-1, 1]) for (let c = 0; c < STAYS; c++) { const e = mid(Math.max(0, Math.min(LEN, acc + way * (10 + c * 6.2)))), a = new THREE.Vector3(x, y + 21 + c * 2, z), b = new THREE.Vector3(e[0], e[1] + 0.8, e[2]), d = b.clone().sub(a), L = d.length(); block(1.3, 0.55, 0.7, e[0], e[1] + 0.75, e[2], STONE); lit.push(tint(new THREE.CylinderGeometry(0.13, 0.13, L, 6, 1, true).translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z), new THREE.Color().setHSL(way < 0 ? 0.64 - 0.017 * c : 0.78 + 0.02 * c, 1, 0.5))); } });
  const put = (g: G[], m: THREE.Material, name: string) => { const o = new THREE.Mesh(mergeGeometries(g)!, m); o.name = name; o.castShadow = o.receiveShadow = true; W.add(o, ox, oz); };
  put(solid, packed(std(), { frag: '{ float r = jf(vec2(vW.x + vW.z, vW.y * 0.12) * 0.9); diffuseColor.rgb *= 0.88 + 0.2 * jf(vW.xz * 0.2 + vW.y * 0.1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.13), smoothstep(0.55, 0.85, r) * 0.35 * (1.0 - abs(vWN.y))); }' }), 'setu');
  put(lit, packed(std(), { frag: 'vec3 hue = diffuseColor.rgb; diffuseColor.rgb = vec3(0.72, 0.68, 0.5);', rough: 'totalEmissiveRadiance += hue * uAir[3].y * 0.75;' }), 'setuLights');
}
