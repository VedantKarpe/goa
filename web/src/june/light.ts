// The sky, the sun, the air between, and what shiny things mirror.
import * as THREE from 'three';

export interface Hour { az: number; el: number; sun: THREE.Color; power: number; top: THREE.Color; low: THREE.Color; warm: THREE.Color; fill: number; expose: number; haze: number; cloud: THREE.Color; shade: THREE.Color }
const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
export const HOURS: Record<string, Hour> = {
  eve: { az: 287, el: 24, sun: C(1, 0.7, 0.42), power: 13, top: C(0.10, 0.25, 0.56), low: C(0.5, 0.58, 0.66), warm: C(1.15, 0.72, 0.42), fill: 0.62, expose: 0.95, haze: 0.0013, cloud: C(1.7, 1.25, 0.92), shade: C(0.5, 0.5, 0.6) },
  late: { az: 282, el: 34, sun: C(1, 0.78, 0.53), power: 14, top: C(0.045, 0.17, 0.52), low: C(0.46, 0.6, 0.76), warm: C(0.95, 0.75, 0.55), fill: 1.3, expose: 0.85, haze: 0.0014, cloud: C(1.75, 1.42, 1.1), shade: C(0.55, 0.58, 0.68) },
  noon: { az: 300, el: 60, sun: C(1, 0.94, 0.84), power: 12, top: C(0.07, 0.22, 0.6), low: C(0.42, 0.62, 0.86), warm: C(0.7, 0.78, 0.85), fill: 0.6, expose: 0.8, haze: 0.0007, cloud: C(1.7, 1.66, 1.6), shade: C(0.62, 0.68, 0.78) },
};
export const sunDir = (h: Hour) => { const a = h.az * Math.PI / 180, e = h.el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

export const SKY = `
uniform vec3 uSun, uTop, uLow, uWarm, uCloud, uShade; uniform float uEnv;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float s = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 7; i++) { s += a * vn(p); p = m * p; a *= 0.5; } return s; }
float cover(vec2 p) { float big = fb(p * 0.55 + 3.7), n = fb(p * 2.1 + 11.0); return smoothstep(0.585, 0.75, big * 0.66 + n * 0.5 - 0.02); }
vec3 skyAt(vec3 d) {
  float y = max(d.y, 0.0), s = max(dot(d, uSun), 0.0), az = max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), 0.0);
  vec3 c = mix(uLow, uTop, 1.0 - exp(-y * 3.4)); float hor = exp(-y * 5.5);
  c = mix(c, uWarm, hor * (0.22 + 0.68 * pow(az, 3.0)) * 0.85); c += uWarm * (0.28 * pow(s, 9.0) + 0.8 * pow(s, 70.0));
  if (d.y > 0.012) { vec2 p = d.xz / (d.y + 0.13) * 1.25; float a = cover(p); if (a > 0.004) { vec2 to = normalize(uSun.xz) * 0.16; float b = cover(p + to), e = cover(p + to * 2.6); float lit = exp(-(b * 1.5 + e * 0.9)) ; lit = mix(lit, 1.0, 0.12);
      vec3 cc = mix(uShade, uCloud, clamp(lit * 1.25, 0.0, 1.0)); cc += uWarm * pow(s, 12.0) * (1.0 - a) * 1.5; a *= smoothstep(0.012, 0.09, d.y); c = mix(c, cc, a * 0.94); } }
  return c;
}`;
const VS = 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }';

export function buildLight(scene: THREE.Scene, renderer: THREE.WebGLRenderer, H: Hour, mid: THREE.Vector3, reach: number) {
  const dir = sunDir(H), u = { uSun: { value: dir }, uTop: { value: H.top }, uLow: { value: H.low }, uWarm: { value: H.warm }, uCloud: { value: H.cloud }, uShade: { value: H.shade }, uEnv: { value: 0 } };
  const mk = (env: boolean) => new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: !env, fog: false, toneMapped: false, vertexShader: env ? 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }' : VS,
    fragmentShader: `varying vec3 vD; ${SKY} void main() { vec3 d = normalize(vD); vec3 c = skyAt(d);
      ${env ? `// what stands round a shiny thing in the street: the road under it and the fronts either side, lit and shaded
      float az = atan(d.z, d.x); vec3 g = mix(vec3(0.19, 0.17, 0.15), uWarm * 0.16, 0.45); float roof = 0.17 + 0.13 * vn(vec2(az * 6.0, 2.0)) ; vec2 al = normalize(vec2(-0.87, 0.5)); float along = abs(dot(normalize(d.xz), al)); roof *= smoothstep(1.0, 0.86, along) * 1.5;
      vec3 wall = mix(vec3(0.34, 0.27, 0.2), vec3(0.52, 0.36, 0.22), vn(vec2(az * 9.0, 7.0))) * (0.5 + 0.8 * vn(vec2(az * 24.0, d.y * 22.0))); c = mix(c, wall * 0.75, smoothstep(roof + 0.015, roof - 0.015, d.y)); c = mix(c, g, smoothstep(0.02, -0.03, d.y));` : 'c = min(c + vec3(1.0, 0.85, 0.6) * 30.0 * smoothstep(0.99985, 0.99994, dot(d, uSun)), vec3(30.0));'}
      gl_FragColor = vec4(c, 1.0); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mk(false)); dome.frustumCulled = false; dome.renderOrder = 10; dome.name = 'sky'; scene.add(dome);
  const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mk(true))); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 0.1, 50).texture; scene.environmentIntensity = H.fill; pm.dispose();
  const sun = new THREE.DirectionalLight(H.sun, H.power); sun.position.copy(mid).addScaledVector(dir, 160); sun.target.position.copy(mid); sun.castShadow = true; const s = sun.shadow; s.mapSize.set(4096, 4096); const c = s.camera; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 10; c.far = 360; s.bias = -0.0003; s.normalBias = 0.03; s.radius = 2.2; scene.add(sun, sun.target); scene.add(new THREE.HemisphereLight(0xfff0dc, 0xd09a68, 1.15));   // (light thrown back by sunlit walls and road)
  // the air: far things pale towards the sky behind them, warm and bright towards the sun
  scene.fog = new THREE.FogExp2(0xffffff, H.haze);
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogV;\n#endif'; THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth = length(mvPosition.xyz); vFogV = mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogV; uniform float fogDensity;\n#endif`;
  const v = (a: THREE.Color, k = 1) => `vec3(${(a.r * k).toFixed(4)},${(a.g * k).toFixed(4)},${(a.b * k).toFixed(4)})`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    { vec3 fD = normalize((vec4(vFogV, 0.0) * viewMatrix).xyz); float fS = max(dot(fD, vec3(${dir.x.toFixed(4)},${dir.y.toFixed(4)},${dir.z.toFixed(4)})), 0.0), fF = 1.0 - exp(-fogDensity * length(vFogV));
      vec3 fC = mix(${v(H.low, 0.95)}, ${v(H.warm)}, 0.18 + 0.5 * pow(fS, 3.0)) + ${v(H.warm)} * 0.35 * pow(fS, 24.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, fC, fF); }
  #endif`;
  return { sun, dir, dome, u };
}
