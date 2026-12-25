// The ride's street in the rain (?ride=1): a wet skin over the road that mirrors the dressed house fronts, puddles where a
// road holds water (along the kerbs and in its hollows) with rings where drops land, and drops on the dial and the
// mirrors. The mirrored houses are the street's own few shapes drawn once more, small, upside down and without lights; the
// traffic and the people are not in it. A phone gets the wet sheen and puddles of the sky's colour only.
import * as THREE from 'three';
import type { Ground } from '../world/data';
import { HALF, LINE } from '../entities/rideFlag';

const NOISE = `float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
const drops: { uWet: { value: number }; uT: { value: number } } = { uWet: { value: 0 }, uT: { value: 0 } };

/** Raindrops on a small round glass (laid just over it): they land, sit and run off. */
export function wetGlass(rx: number, ry: number, seed: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24).scale(rx, ry, 1).translate(0, 0, 0.003), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...drops, uS: { value: seed } },
    vertexShader: 'varying vec2 vP; void main() { vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uWet, uT, uS; ${NOISE}
      void main() { float a = 0.0; vec3 c = vec3(0.0); for (int k = 0; k < 2; k++) { float g = k == 0 ? 3.0 : 6.0; vec2 q = vP * g + uS * 7.3 + float(k) * 3.7, i = floor(q); float r = h21(i + 0.5), life = fract(uT * (0.05 + 0.09 * r) + r * 9.0), run = max(0.0, life - 0.75) * 2.2;
          vec2 o = q - i - vec2(0.3 + 0.4 * h21(i + 3.1), 0.62 - 0.3 * h21(i + 8.2) - run); float R = (0.13 + 0.15 * h21(i + 5.7)) * smoothstep(0.0, 0.05, life) * smoothstep(1.0, 0.9, life), d = length(o * vec2(1.0, 0.85)) / max(R, 1e-3);
          if (d < 1.0 && r < (k == 0 ? 0.5 : 0.42)) { float rim = smoothstep(0.55, 1.0, d); c = mix(vec3(0.62, 0.68, 0.74), vec3(0.1, 0.12, 0.14), rim * smoothstep(-0.4, 0.8, o.y / R)); c += smoothstep(0.35, 0.0, length(o / R - vec2(-0.32, 0.36))) * 0.9; a = 0.14 + 0.5 * rim; } }
        gl_FragColor = vec4(c, a * smoothstep(0.1, 0.5, uWet)); }` })); m.renderOrder = 4; m.userData.hasInk = true; return m;
}

export class RideRain {
  readonly group = new THREE.Group();
  private road: THREE.Mesh; private u; private rt: THREE.WebGLRenderTarget | null = null; private far = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(); private clip = new THREE.Plane(new THREE.Vector3(0, 1, 0)); private tint = new THREE.Color(); private odd = false;
  constructor(street: THREE.Group, g: Ground, phone: boolean) {
    this.group.name = 'ride rain sky';   // ("sky": the realistic look leaves it alone)
    this.u = { ...drops, uRef: { value: null as THREE.Texture | null }, uM: { value: new THREE.Matrix4() }, uSky: { value: new THREE.Color() }, uSkyHi: { value: new THREE.Color() } };
    // the road's own surface, 10 m wide, a point every 3 m
    const P: number[] = [], U: number[] = [], I: number[] = []; let run = 0;
    for (let i = 1; i < LINE.length; i++) { const [ax, az] = LINE[i - 1], [bx, bz] = LINE[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 3)), a0 = LINE[Math.max(0, i - 2)], b1 = LINE[Math.min(LINE.length - 1, i + 1)];
      const nr = (x: number, z: number) => { const l = Math.hypot(x, z) || 1; return [-z / l, x / l]; }, na = nr(bx - a0[0], bz - a0[1]), nb = nr(b1[0] - ax, b1[1] - az);
      for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = g.groundAt(x, z) + 0.235, nx = na[0] + (nb[0] - na[0]) * t, nz = na[1] + (nb[1] - na[1]) * t; for (const s of [-1, 0, 1]) { P.push(x + nx * s * (HALF - 0.05), y, z + nz * s * (HALF - 0.05)); U.push(s, run + L * t); } } run += L; }
    for (let i = 0; i + 5 < P.length / 3; i += 3) for (const o of [0, 1]) I.push(i + o, i + o + 1, i + o + 3, i + o + 1, i + o + 4, i + o + 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeBoundingSphere();
    this.road = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, defines: phone ? {} : { MIRROR: 1 }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: 'varying vec3 vW; varying vec2 vR; void main() { vW = position; vR = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vW; varying vec2 vR; uniform float uWet, uT; uniform sampler2D uRef; uniform mat4 uM; uniform vec3 uSky, uSkyHi; ${NOISE}
        // rings where drops land: a cell each, its own moment and spot
        vec2 ring(vec2 p, float s) { vec2 i = floor(p); float r = h21(i + s), t = fract(uT * (0.7 + 0.5 * r) + r * 7.0); vec2 o = p - i - 0.5 - (vec2(h21(i + s + 1.7), h21(i + s + 4.3)) - 0.5) * 0.5; float d = length(o); return o / max(d, 1e-3) * sin((d - t * 0.42) * 62.0) * smoothstep(0.09, 0.0, abs(d - t * 0.42)) * (1.0 - t); }
        void main() {
          vec3 V = cameraPosition - vW; float far = length(V); V /= far; vec2 p = vW.xz;
          float low = n2(p * 0.23) * 0.62 + n2(p * 0.9 + 9.0) * 0.28 + n2(p * 3.1) * 0.1 + smoothstep(0.72, 1.0, abs(vR.x)) * 0.2, pud = smoothstep(0.6, 0.66, low * (0.72 + 0.33 * uWet)), near = smoothstep(26.0, 5.0, far);
          vec2 n = (ring(p * 2.6, 0.0) + ring(p * 4.1 + 3.3, 11.0)) * near * (0.1 + 0.5 * pud) * uWet, grit = (vec2(n2(p * 41.0), n2(p * 41.0 + 17.0)) - 0.5) * (1.0 - pud) * 0.5 * near; n += grit;
          float f = 0.03 + 0.97 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0); f = mix(f * 0.62 + 0.03, f + 0.1, pud);
          vec3 col = mix(uSky, uSkyHi, clamp(V.y * 1.6, 0.0, 1.0));
          #ifdef MIRROR
          vec4 q = uM * vec4(vW, 1.0); vec2 s = q.xy / q.w + n * 0.05; float b = mix(0.022, 0.004, pud);   // (a rough wet road smears what it mirrors, up and down; a puddle does not)
          vec4 m = texture2D(uRef, s) * 0.4 + texture2D(uRef, s + vec2(0.0, b)) * 0.2 + texture2D(uRef, s - vec2(0.0, b)) * 0.2 + texture2D(uRef, s + vec2(b * 0.3, b * 2.0)) * 0.1 + texture2D(uRef, s - vec2(b * 0.3, b * 2.0)) * 0.1; col = mix(col, m.rgb / max(m.a, 0.01), m.a);
          #else
          col *= 1.0 + (n.x + n.y) * 0.6;
          #endif
          float e = smoothstep(1.0, 0.985, abs(vR.x)) * uWet, dark = mix(0.34, 0.5, pud); col += (n.x - n.y) * 0.16 * pud * uSky;
          gl_FragColor = vec4(col * f * e, clamp(dark + f, 0.0, 1.0) * e); }` }));
    this.road.renderOrder = 1; this.road.visible = false; this.road.userData.hasInk = true; this.group.add(this.road);
    if (!phone) {
      this.rt = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType, generateMipmaps: false }); this.u.uRef.value = this.rt.texture;
      for (const o of street.children) { const m = o as THREE.Mesh; if (!/^ride (solid|cut)/.test(m.name)) continue; const l = m.material as THREE.MeshLambertMaterial, b = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ map: l.map, vertexColors: true, alphaTest: l.alphaTest, side: l.side, color: this.tint, fog: false })); (b.material as THREE.MeshBasicMaterial).color = this.tint; this.far.add(b); }
    }
  }
  /** Each frame, before the picture: `wet` 0..1, `dark` 0 day .. 1 night. */
  update(dt: number, wet: number, dark: number, c: THREE.PerspectiveCamera, r: THREE.WebGLRenderer, y: number, near: boolean) {
    drops.uWet.value = wet; drops.uT.value = (drops.uT.value + dt) % 600; const on = wet > 0.03 && near; this.road.visible = on; if (!on) return;
    const k = 1 - 0.9 * dark; this.u.uSky.value.setRGB(0.56, 0.6, 0.64).multiplyScalar(k); this.u.uSkyHi.value.setRGB(0.32, 0.36, 0.42).multiplyScalar(k); this.tint.setScalar(0.62 * (1 - 0.8 * dark)); if (!this.rt) { this.u.uSky.value.multiplyScalar(0.72); return; }
    if ((this.odd = !this.odd)) return;   // (every other frame: what it shows stays where it is on the road meanwhile)
    // the same view from under the road, looking up
    const m = this.cam, h = y + 0.035, f = new THREE.Vector3(); c.getWorldDirection(f); if (c.position.y < h + 0.1) return;
    m.fov = Math.min(100, c.fov + 14); m.aspect = c.aspect; m.near = 0.3; m.far = 320; m.position.set(c.position.x, 2 * h - c.position.y, c.position.z); m.up.set(0, 1, 0); m.lookAt(m.position.x + f.x, m.position.y - f.y, m.position.z + f.z); m.updateProjectionMatrix(); m.updateMatrixWorld(true);
    this.u.uM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const was = r.getRenderTarget(), ac = r.autoClear, cl = r.clippingPlanes, col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), au = r.shadowMap.autoUpdate, nu = r.shadowMap.needsUpdate; this.clip.constant = -h; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    r.autoClear = true; r.clippingPlanes = [this.clip]; r.setClearColor(0, 0); r.setRenderTarget(this.rt); r.render(this.far, m); r.setRenderTarget(was); r.setClearColor(col, al); r.clippingPlanes = cl; r.autoClear = ac; r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = nu;
  }
}
