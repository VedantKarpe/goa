// Wheels that turn, brake lamps and indicators, for everything that drives. A vehicle's shape says at every corner whether it belongs
// to a wheel (where its axle is, how big it is) or to a lamp; each one drawn says how far it has rolled and which lamps are lit.
import * as THREE from 'three';

export const BRAKE = 1, LEFT = 2, RIGHT = 4;
/** What a vehicle says: metres rolled (they start again after 1,024), and its lamps. */
export const rolled = (metres: number, lit: number) => ((metres % 1024) + 1024) % 1024 + 1024 * lit;
/** Writes `roll` on every corner under `o`: (axle x, axle y, radius) in a wheel (an object whose userData.axle is its radius), (1 brake, 2 left, 3 right; 0; -1) in a lamp. */
export function marks(o: THREE.Object3D): THREE.Object3D {
  o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color();
  o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; const g = m.geometry = m.geometry.clone(), n = g.attributes.position.count, R = new Float32Array(n * 3); g.setAttribute('roll', new THREE.BufferAttribute(R, 3)); let a: THREE.Object3D | null = m; while (a && !a.userData.axle) a = a === o ? null : a.parent;
    if (a) { v.setFromMatrixPosition(M.multiplyMatrices(inv, a.matrixWorld)); for (let i = 0; i < n; i++) R.set([v.x, v.y, a.userData.axle], i * 3); return; }
    const s = m.material as THREE.MeshStandardMaterial, C = s.vertexColors ? g.attributes.color : undefined, S = g.attributes.surf; if (!s.color || s.transparent || g.attributes.aSec) return; M.multiplyMatrices(inv, m.matrixWorld);
    for (let i = 0; i < n; i++) { c.copy(s.color); if (C) { c.r *= C.getX(i); c.g *= C.getY(i); c.b *= C.getZ(i); } const smooth = S ? S.getX(i) : q.userData.lamp ? 0 : s.roughness; if (smooth > 0.26 || c.r < 0.2) continue; const g1 = c.g / c.r, b1 = c.b / c.r;
      if (g1 < 0.05 && b1 < 0.06 && smooth < 0.21) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(M); if (v.x < -0.7) R.set([1, 0, -1], i * 3); } else if (b1 < 0.03 && g1 > 0.19 && g1 < (q.userData.lamp ? 0.5 : 0.33)) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(M); R.set([v.z < 0 ? 2 : 3, 0, -1], i * 3); } } });
  return o;
}
const HEAD = `
attribute vec3 roll; varying vec3 vLit;
#ifdef USE_INSTANCING
float says() { return instanceMatrix[0].w; } mat4 plainIM() { mat4 m = instanceMatrix; m[0].w = 0.0; return m; }
#define instanceMatrix plainIM()
#else
float says() { return 0.0; }
#endif
vec3 lit() { float f = floor(says() / 1024.0); return mod(floor(vec3(f, f * 0.5, f * 0.25)), 2.0); }
vec2 spun(vec2 p) { float a = mod(says(), 1024.0) / roll.z, s = sin(a), c = cos(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }
`, RED = 'vec3(1.5, 0.0, 0.0)', AMBER = 'vec3(2.2, 0.62, 0.0)';
const done = new WeakSet<THREE.Material>();
/** Teaches a surface to turn with its wheel and to light up. */
export function rolls(m: THREE.Material) {
  if (done.has(m)) return; done.add(m); const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); const car = s.fragmentShader.includes('gAmb');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (roll.z > 0.0) objectNormal.xy = spun(objectNormal.xy);').replace('#include <begin_vertex>', `#include <begin_vertex>\nif (roll.z > 0.0) transformed.xy = roll.xy + spun(transformed.xy - roll.xy);\n${car ? 'vLit = lit();' : `vLit = vec3(0.0); if (roll.z < -0.5) { vec3 l = lit(); vLit = roll.x < 1.5 ? l.x * ${RED} : (roll.x < 2.5 ? l.y : l.z) * ${AMBER}; }`}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${car ? `gRed * (1.0 - gAmb) * vLit.x * ${RED} + gAmb * (vO.z < 0.0 ? vLit.y : vLit.z) * ${AMBER}` : 'vLit'};`); };
  m.customProgramCacheKey = () => 'roll' + key;
}
