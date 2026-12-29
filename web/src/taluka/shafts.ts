// Light you can see in the air: where the sun comes through a tree or past a corner, dust shows it. Worked out from the sun's own
// shadows, so a beam stands exactly where its patch of light lies on the road; and a few motes that drift through it close by.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const SHADE = `#include <packing>
  uniform sampler2D tShade; uniform mat4 uSunM; float sunny(vec3 p) { vec4 s = uSunM * vec4(p, 1.0); s.xyz /= s.w; if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return 1.0; return step(s.z - 0.0012, unpackRGBAToDepth(texture2D(tShade, s.xy))); }`;
const STEPS = 14, FAR = 42;
export class Shafts extends Pass {
  /** How thick the dust is; 0: none to be seen. */ power = 1; readonly motes: THREE.Points; private half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); private march: THREE.ShaderMaterial; private lay: THREE.ShaderMaterial; private quad = new FullScreenQuad(); private u: Record<string, { value: any }>;
  constructor(private camera: THREE.PerspectiveCamera) {
    super(); this.needsSwap = false; this.u = { tShade: { value: null }, uSunM: { value: new THREE.Matrix4() }, uSun: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uT: { value: 0 } };
    this.march = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...this.u, tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() } }, vertexShader: VERT, fragmentShader: `${SHADE} varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec3 uEye, uSun, uCol;
      void main() { vec4 w = uInv * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).x * 2.0 - 1.0, 1.0); vec3 r = w.xyz / w.w - uEye; float L = length(r); r /= L; float to = min(L, ${FAR.toFixed(1)}), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0, all = 0.0;
        for (int i = 0; i < ${STEPS}; i++) { float t = to * (float(i) + j) / ${STEPS.toFixed(1)}; vec3 p = uEye + r * t; float k = exp(-t * 0.03) * exp(-max(p.y - uEye.y, 0.0) * 0.05); all += k; sum += sunny(p) * k; }
        float lit = sum / all; sum *= 0.1 + 2.2 * (1.0 - lit);   // (open air stays clear: only where sun and shade meet does it show)
        float c = dot(r, uSun), g = 0.62, ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.25; gl_FragColor = vec4(uCol * sum * to / ${STEPS.toFixed(1)} * (ph * 0.9 + 0.004), 1.0); }` });
    this.lay = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, uniforms: { tIn: { value: this.half.texture }, uPx: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; void main() { vec3 c = vec3(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) c += texture2D(tIn, vUv + uPx * 1.35 * vec2(float(i), float(j))).rgb; gl_FragColor = vec4(c / 9.0, 1.0); }` });
    const n = 260, P = new Float32Array(n * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < n * 3; i++) P[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...this.u, uSize: { value: 600 } }, vertexShader: `${SHADE} uniform vec3 uSun; uniform float uT, uSize; varying float vA;
      void main() { vec3 box = vec3(9.0, 4.0, 9.0), q = position * box + vec3(uT * 0.12 + sin(uT * 0.7 + position.y * 40.0) * 0.12, sin(uT * 0.5 + position.x * 50.0) * 0.1 - uT * 0.02, uT * 0.05 + cos(uT * 0.6 + position.z * 30.0) * 0.12); vec3 p = cameraPosition + mod(q - cameraPosition, box) - box * 0.5; vec3 d = p - cameraPosition; float D = length(d); vA = sunny(p) * smoothstep(4.4, 2.6, D) * smoothstep(0.5, 1.1, D) * (0.12 + pow(max(dot(d / D, uSun), 0.0), 3.0)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); gl_PointSize = min(uSize * (0.0035 + 0.003 * position.x) / D, 7.0); }`,
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uCol * 14.0 * vA * smoothstep(0.5, 0.1, r), 1.0); }' })); this.motes.frustumCulled = false; this.motes.renderOrder = 5; this.motes.visible = false;
  }
  setSize(w: number, h: number) { this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.lay.uniforms.uPx.value.set(2 / w, 2 / h); (this.motes.material as THREE.ShaderMaterial).uniforms.uSize.value = h; }
  /** Before each picture: the sun, its shadows, and how thick the air is. */
  ready(sun: THREE.DirectionalLight, dir: THREE.Vector3, haze: number, night: number, dt: number) {
    const m = sun.shadow.map, on = this.enabled && this.power > 0 && !!m && night < 0.5 && sun.intensity > 0.4; this.motes.visible = on; this.on = on; if (!on) return; this.u.tShade.value = m!.texture; this.u.uSunM.value.copy(sun.shadow.matrix); this.u.uSun.value.copy(dir).normalize(); this.u.uCol.value.copy(sun.color).multiplyScalar(sun.intensity * 0.00165 * this.power * Math.min(2, 0.7 + haze * 0.3)); this.u.uT.value += dt;
  }
  private on = false;
  render(r: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    if (!this.on || !read.depthTexture) return; const u = this.march.uniforms; u.tDepth.value = read.depthTexture; u.uInv.value.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse); u.uEye.value.setFromMatrixPosition(this.camera.matrixWorld);
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.half); this.quad.material = this.march; this.quad.render(r); r.autoClear = auto; r.setRenderTarget(read);
  }
  /** The second half: laid over the picture once the corners are shaded (that step leaves no depths behind to measure by). */
  readonly over = Object.assign(new Pass(), { needsSwap: false, render: (r: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) => { if (!this.on || !this.enabled) return; const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(read); this.quad.material = this.lay; this.quad.render(r); r.autoClear = auto; } });
}
