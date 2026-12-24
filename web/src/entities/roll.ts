// Wheels that turn, at no cost in draw calls: a vehicle stays one mesh, and every corner of its wheels knows the axle it
// goes round (the attribute aHub: the axle's x and y, and the wheel's radius; radius 0 for the rest of the body). The
// graphics chip turns them by how far the vehicle has gone. For vehicles facing +x with their wheels on the ground.
import * as THREE from 'three';

/** Say which axle a piece goes round (x, y, radius), or that it is no wheel. Before merging: every piece needs it. */
export function hub(g: THREE.BufferGeometry, x = 0, y = 0, r = 0): THREE.BufferGeometry {
  const n = g.attributes.position.count, a = new Float32Array(n * 3); if (r) for (let i = 0; i < n; i++) { a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = r; }
  g.setAttribute('aHub', new THREE.BufferAttribute(a, 3)); return g;
}
/** The same for a finished model in one piece: a triangle wholly inside one of the wheels (x, y, radius, and how far from
 *  the middle its two faces are) belongs to it. Gives back how many there are. */
export function findHubs(g: THREE.BufferGeometry, wheels: [number, number, number, number, number][]): number {
  hub(g); let found = 0; const p = g.attributes.position, a = g.attributes.aHub as THREE.BufferAttribute;
  for (let i = 0; i + 2 < p.count; i += 3) for (const [x, y, r, z0, z1] of wheels) {
    let all = true; for (let k = i; k < i + 3 && all; k++) { const z = Math.abs(p.getZ(k)); all = Math.hypot(p.getX(k) - x, p.getY(k) - y) < r * 1.02 && z > z0 && z < z1; }
    if (all) { for (let k = i; k < i + 3; k++) a.setXYZ(k, x, y, r); found++; break; }
  }
  return found;
}
/** The most a wheel moves on in one picture, metres: any further and its spokes seem to turn backwards, as in old films. */
const MOST = 0.2;
export const rolled = (metres: number) => Math.max(-MOST, Math.min(MOST, metres));

/** Let a vehicle's wheels turn: gives back the thing to call with the metres it has gone since the last picture. */
export function roller(obj: THREE.Object3D): (metres: number) => void {
  if (obj.userData.roll) return obj.userData.roll;   // (one driven back in from the spare ones)
  const gone = { value: 0 }, own = new Map<THREE.Material, THREE.Material>();
  obj.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry.attributes.aHub || Array.isArray(m.material)) return;
    let mat = own.get(m.material); if (!mat) own.set(m.material, mat = turning(m.material, gone)); m.material = mat;
  });
  return obj.userData.roll = (d: number) => { gone.value += rolled(d); };
}
function turning(base: THREE.Material, gone: { value: number }): THREE.Material {
  const m = base.clone(), key = base.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    base.onBeforeCompile(sh, r); sh.uniforms.uGone = gone;
    sh.vertexShader = `attribute vec3 aHub; uniform float uGone;
mat2 rollM() { float a = aHub.z > 0.0 ? uGone / (aHub.z * length(modelMatrix[0].xyz)) : 0.0; return mat2(cos(a), -sin(a), sin(a), cos(a)); }
` + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal.xy = rollM() * objectNormal.xy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.xy = aHub.xy + rollM() * (transformed.xy - aHub.xy);');
  };
  m.customProgramCacheKey = () => 'rolling ' + key; return m;
}

/** The dark gaps between a wheel's spokes, on both its faces (so that you see it turn): n of them, from r0 to r1 out. */
export function gaps(n: number, r0: number, r1: number, z: number, wide = 0.5): THREE.BufferGeometry {
  const p: number[] = [], N: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, w = Math.PI / n * wide, at = (r: number, b: number) => [Math.cos(a + b) * r, Math.sin(a + b) * r], [A, B, C, D] = [at(r0, -w * 0.8), at(r1, -w), at(r1, w), at(r0, w * 0.8)];
    for (const s of [1, -1]) for (const q of s > 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]) { p.push(q[0], q[1], s * z); N.push(0, 0, s); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
