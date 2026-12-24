// One ready-made picture of random spots for every material's grass, earth, rust and ripples. Each of them works its
// pattern out of the same function (a soft noise over a grid: four random numbers, blended), and doing that sum anew up to
// forty times for each pixel of ground was a third of the frame. The graphics card does the same blend in one look at a
// texture, so here, as a material's shader is put together, its noise function is swapped for that look. Same pattern;
// it repeats after 256 squares, hundreds of metres at the least. ?speed=old works it out as before.
import * as THREE from 'three';

const N = 256, OFF = typeof location !== 'undefined' && location.search.includes('speed=old');
let tex: THREE.DataTexture | null = null;
function picture(): THREE.DataTexture {
  if (tex) return tex;
  const a = new Uint16Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; a[y * N + x] = THREE.DataUtils.toHalfFloat(v - Math.floor(v)); }
  tex = new THREE.DataTexture(a, N, N, THREE.RedFormat, THREE.HalfFloatType); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}
const uniform = { get value() { return picture(); } };
const SUM = /float (\w+)\(vec2 p\) \{ vec2 i = floor\(p\), f = fract\(p\); f = f \* f \* \(3\.0 - 2\.0 \* f\);\s*return mix\(mix\((\w+)\(i\)[^;]*;\s*\}/g;

/** (Dudhsagar's rock has numbers of its own, `dh`, its stains placed by them to match the photographs: left alone.)
 *  Swap a shader's noise sums for looks at the picture. */
export function quickNoise(sh: { fragmentShader: string; uniforms: { [k: string]: THREE.IUniform } }): void {
  if (OFF) return; let any = false;
  const f = sh.fragmentShader.replace(SUM, (all, name: string, hash: string) => { if (hash === 'dh') return all; const first = any ? '' : 'uniform sampler2D uNoisePic;\n'; any = true; return `${first}float ${name}(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return texture2D(uNoisePic, (i + f + 0.5) / ${N}.0).r; }`; });
  if (any) { sh.fragmentShader = f; sh.uniforms.uNoisePic = uniform; }
}

// every material that adds to its shader (onBeforeCompile) gets this at the end of it
type Hook = THREE.Material['onBeforeCompile'];
const hooks = new WeakMap<THREE.Material, Hook>(), plain = THREE.Material.prototype.onBeforeCompile;
if (!OFF) Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', {
  configurable: true,
  get(this: THREE.Material) { return hooks.get(this) ?? plain; },
  set(this: THREE.Material, own: Hook) {
    const both: Hook = function (this: THREE.Material, sh, r) { own.call(this, sh, r); quickNoise(sh); };
    both.toString = () => own.toString();   // (three.js tells materials' shaders apart by this text)
    hooks.set(this, both);
  },
});
