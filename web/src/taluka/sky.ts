// The day over Tiswadi: where the sun stands at each hour, the colours of the sky, the air and the clouds, the moon, the street lamps
// and your own headlamp after dark, rain and wet roads. One small list of numbers (AIR, LAMPS) is read by every surface.
import * as THREE from 'three';
import { HOURS, SKY as FAIR } from '../june/light';

const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b), D = Math.PI / 180;
/** [0] air far off, [1] air towards the sun, [2] where the sun (or moon) is, [3] wet, night, rain, [4] seconds, lightning, spare, [5] sunlight thrown back by road and walls. */
export const AIR = new Float32Array(18);
/** Twelve lamps (x, y, z in the scene, strength), then two beams, yours and that of the car that is after you (quest.ts): where each is and how strong, then which way each points. */
export const LAMPS = new Float32Array(64);
export const SKY = 'uniform float uOver, uDrift;\n' + FAIR.replace('float cover(vec2 p) {', 'float cover(vec2 p) { p += uDrift * vec2(0.9, 0.35);').replace('smoothstep(0.585, 0.75,', 'smoothstep(0.585 - uOver * 0.34, 0.75 - uOver * 0.22,');
interface Key { el: number; sun: THREE.Color; power: number; top: THREE.Color; low: THREE.Color; warm: THREE.Color; fill: number; expose: number; haze: number; cloud: THREE.Color; shade: THREE.Color; back: number }
const K = (h: string, back = 1.15): Key => ({ ...HOURS[h], back });
const KEYS: Key[] = [
  { el: -14, sun: C(0.6, 0.72, 1), power: 0, top: C(0.0045, 0.008, 0.022), low: C(0.018, 0.024, 0.045), warm: C(0.03, 0.026, 0.034), fill: 1.1, expose: 1.55, haze: 0.0013, cloud: C(0.045, 0.05, 0.075), shade: C(0.014, 0.017, 0.028), back: 0.075 },
  { el: -6, sun: C(1, 0.4, 0.2), power: 0, top: C(0.018, 0.034, 0.105), low: C(0.13, 0.12, 0.19), warm: C(0.42, 0.19, 0.13), fill: 1, expose: 1.35, haze: 0.0014, cloud: C(0.22, 0.14, 0.17), shade: C(0.07, 0.07, 0.11), back: 0.2 },
  { el: 0, sun: C(1, 0.4, 0.15), power: 1.6, top: C(0.05, 0.15, 0.32), low: C(0.62, 0.43, 0.27), warm: C(1.5, 0.66, 0.2), fill: 0.95, expose: 1.2, haze: 0.0015, cloud: C(1.25, 0.58, 0.4), shade: C(0.25, 0.22, 0.32), back: 0.5 },
  { el: 9, sun: C(1, 0.62, 0.28), power: 14, top: C(0.05, 0.23, 0.46), low: C(0.7, 0.6, 0.38), warm: C(1.55, 0.92, 0.34), fill: 0.85, expose: 1.04, haze: 0.0015, cloud: C(1.65, 1.02, 0.68), shade: C(0.5, 0.42, 0.44), back: 1.05 },
  { ...K('eve'), el: 22, sun: C(1, 0.72, 0.4), top: C(0.07, 0.25, 0.54), low: C(0.58, 0.6, 0.5), warm: C(1.3, 0.84, 0.4), fill: 0.78, expose: 0.92 }, { ...K('late'), el: 34 }, { ...K('noon'), el: 62, fill: 0.95 }];
/** Weather: how much cloud, how grey, how hard it rains, how thick the air. */
export interface Weather { name: string; over: number; grey: number; rain: number; haze: number; wind: number; storm?: boolean }
export const WEATHERS: Record<string, Weather> = {
  clear: { name: 'Clear', over: 0, grey: 0, rain: 0, haze: 1, wind: 0.3 }, cloudy: { name: 'Cloudy', over: 0.65, grey: 0.6, rain: 0, haze: 1.4, wind: 0.5 },
  drizzle: { name: 'Light rain', over: 0.85, grey: 0.8, rain: 0.35, haze: 2.4, wind: 0.5 }, monsoon: { name: 'Monsoon rain', over: 1, grey: 1, rain: 1, haze: 4.6, wind: 1, storm: true }, mist: { name: 'Morning mist', over: 0.15, grey: 0.25, rain: 0, haze: 7, wind: 0.05 },
};
/** Where the sun is over Goa at an hour of the day, in late May: degrees above the horizon, degrees round from north. */
export function sunAt(hour: number): [number, number] { const la = 15.5 * D, de = 21 * D, H = (hour - 12.6) * 15 * D, el = Math.asin(Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(H)), az = Math.atan2(-Math.cos(de) * Math.sin(H), Math.sin(de) * Math.cos(la) - Math.cos(de) * Math.sin(la) * Math.cos(H)); return [el / D, ((az / D) + 360) % 360]; }
const point = (el: number, az: number, o: THREE.Vector3) => o.set(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D));

/** Every surface reads the air and the lamps. Call before anything is made ready for the card. */
function teach() {
  const S = THREE.ShaderChunk as Record<string, string>; for (const k of ['standard', 'physical', 'lambert', 'phong', 'basic'] as const) Object.assign(THREE.ShaderLib[k].uniforms, { uAir: { value: AIR }, uLamps: { value: LAMPS } });
  S.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogV;\n#endif'; S.fog_vertex = '#ifdef USE_FOG\nvFogDepth = length(mvPosition.xyz); vFogV = mvPosition.xyz;\n#endif';
  S.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogV; uniform float fogDensity; uniform vec3 uAir[6]; uniform vec4 uLamps[16];\n#endif';
  S.fog_fragment = `#ifdef USE_FOG
    { vec3 fD = normalize((vec4(vFogV, 0.0) * viewMatrix).xyz); float fS = max(dot(fD, uAir[2]), 0.0), fF = 1.0 - exp(-fogDensity * length(vFogV)); vec3 fC = mix(uAir[0], uAir[1], 0.18 + 0.5 * pow(fS, 3.0)) + uAir[1] * 0.35 * pow(fS, 24.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, fC, fF); if (!(dot(gl_FragColor.rgb, vec3(1.0)) < 6.0e4)) gl_FragColor.rgb = fC; }
  #endif`;
  S.metalnessmap_fragment += `\n#ifdef USE_FOG\n if (uAir[3].x > 0.01) { diffuseColor.rgb *= 1.0 - 0.22 * uAir[3].x; roughnessFactor *= 1.0 - 0.3 * uAir[3].x; }\n#endif`;
  // sunlight thrown back into the shade: most of it on what faces away from the sun (the lit fronts are across the road from it) and on what faces down
  S.lights_fragment_end += `\n#if defined(STANDARD) && defined(USE_FOG)
  { vec3 bN = (vec4(normal, 0.0) * viewMatrix).xyz; float away = 0.5 - 0.5 * dot(bN.xz, normalize(uAir[2].xz + 1.0e-5)); reflectedLight.indirectDiffuse += uAir[5] * (0.35 + 0.65 * away) * (1.0 - 0.6 * max(bN.y, 0.0)) * BRDF_Lambert(material.diffuseColor); }
  if (uAir[3].y > 0.02) { vec3 lP = (vec4(vFogV, 0.0) * viewMatrix).xyz + cameraPosition, lN = (vec4(normal, 0.0) * viewMatrix).xyz, lV = normalize(cameraPosition - lP), sum = vec3(0.0), gl = vec3(0.0); float al = max(material.roughness * material.roughness, 0.03); al *= al;
    for (int i = 0; i < 14; i++) { if (uLamps[i].w <= 0.0) continue; vec3 l = uLamps[i].xyz - lP; float q = dot(l, l); if (q > (i >= 12 ? 4900.0 : 1900.0)) continue; l *= inversesqrt(q); float e; vec3 col;
      if (i >= 12) { float c = dot(-l, uLamps[i + 2].xyz); e = uLamps[i].w * (smoothstep(0.88, 0.99, c) + 0.1 * smoothstep(0.4, 0.95, c)) * pow(1.0 - q / 4900.0, 2.0) / (q * 0.35 + 45.0); col = vec3(1.0, 0.86, 0.62); } else { bool na = uLamps[i].w > 700.0; e = (na ? uLamps[i].w - 1000.0 : uLamps[i].w) * smoothstep(0.03, 0.42, l.y) * pow(1.0 - q / 1900.0, 2.0) / (q * 0.45 + 36.0); col = na ? vec3(1.0, 0.5, 0.13) : vec3(1.0, 0.87, 0.68); }
      float n = max(dot(lN, l), 0.0); sum += col * e * (i == 13 ? n * 0.5 + 0.3 : n * 0.92 + 0.08); vec3 h = normalize(l + lV); float nh = max(dot(lN, h), 0.0), d = nh * nh * (al - 1.0) + 1.0; gl += col * e * n * min(al / (3.14159 * d * d) * 0.25 * (0.04 + 0.96 * pow(1.0 - max(dot(h, lV), 0.0), 5.0)), 6.0); }
    reflectedLight.directDiffuse += sum * uAir[3].y * BRDF_Lambert(material.diffuseColor); reflectedLight.directSpecular += gl * uAir[3].y; }
  #endif`;
}

/** three throws away the small program that paints the sky's reflections each time they are made, and making it again held the ride up for as much as
 *  half a second, crash or no crash. This one is kept. */
THREE.MeshBasicMaterial.prototype.dispose = function (this: THREE.MeshBasicMaterial) { if (this.name !== 'PMREM.Background') THREE.Material.prototype.dispose.call(this); };

export class Sky {
  /** Hours, 0 to 24. */ hour = 16.45; /** Minutes of the day for each real second; 0: the clock stands. */ pace = 0.5; weather: Weather = WEATHERS.clear; readonly now = { over: 0, grey: 0, rain: 0, haze: 1, wind: 0.3, wet: 0, night: 0, el: 34, flash: 0 }; thunder: (far: number) => void = () => {};
  readonly dir = new THREE.Vector3(); readonly sun: THREE.DirectionalLight; readonly u: Record<string, { value: any }>; private back: THREE.HemisphereLight; private k: Key; private es = new THREE.Scene(); private pm: THREE.PMREMGenerator; private env: THREE.WebGLRenderTarget; private quad: THREE.Mesh; private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private shown = { el: 999, az: 0, over: -1, grey: -1, t: 0 }; private bolt = 9; expose = 0.85;
  constructor(private scene: THREE.Scene, private r: THREE.WebGLRenderer, reach: number) {
    teach(); const c = () => ({ value: C(0, 0, 0) }); this.k = { ...KEYS[5], sun: C(0, 0, 0), top: C(0, 0, 0), low: C(0, 0, 0), warm: C(0, 0, 0), cloud: C(0, 0, 0), shade: C(0, 0, 0) };
    this.u = { uSun: { value: this.dir }, uTop: { value: this.k.top }, uLow: { value: this.k.low }, uWarm: { value: this.k.warm }, uCloud: { value: this.k.cloud }, uShade: { value: this.k.shade }, uEnv: { value: 0 }, uOver: { value: 0 }, uDrift: { value: 0 }, uDisc: c(), uDay: { value: 1 }, uStars: { value: 0 } };
    const mk = (env: boolean) => new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: !env, fog: false, toneMapped: false, vertexShader: env ? 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }' : 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uDisc; uniform float uDay, uStars; ${SKY} void main() { vec3 d = normalize(vD); vec3 c = skyAt(d);
        ${env ? `float az = atan(d.z, d.x); vec3 g = mix(vec3(0.19, 0.17, 0.15) * uDay, uWarm * 0.16, 0.45); float roof = 0.17 + 0.13 * vn(vec2(az * 6.0, 2.0)); roof *= smoothstep(1.0, 0.86, abs(dot(normalize(d.xz), normalize(vec2(-0.87, 0.5))))) * 1.5;
        vec3 wall = mix(vec3(0.34, 0.27, 0.2), vec3(0.52, 0.36, 0.22), vn(vec2(az * 9.0, 7.0))) * (0.5 + 0.8 * vn(vec2(az * 24.0, d.y * 22.0))) * uDay; c = mix(c, wall * 0.75, smoothstep(roof + 0.015, roof - 0.015, d.y)); c = mix(c, g, smoothstep(0.02, -0.03, d.y));` : `float s = dot(d, uSun); vec2 q = d.xz / (d.y + 0.13) * 1.25; float cl = d.y > 0.012 ? cover(q) : 0.0; c += uDisc * smoothstep(0.99985, 0.99994, s) * (1.0 - cl * 0.92);
        if (uStars > 0.01 && d.y > 0.0) { vec3 w = d * 260.0, f = floor(w); float h = h1(f.xy + f.z * 17.3); float st = step(0.994, h) * smoothstep(0.4, 0.05, length(fract(w) - 0.5)); c += vec3(0.85, 0.9, 1.0) * st * uStars * (0.35 + h1(f.yz) * 0.9) * smoothstep(0.02, 0.25, d.y) * (1.0 - cl); } c = min(c, vec3(30.0));`}
        gl_FragColor = vec4(c, 1.0); }` });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mk(false)); dome.frustumCulled = false; dome.renderOrder = 10; dome.name = 'sky'; scene.add(dome); this.es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mk(true)));
    this.sun = new THREE.DirectionalLight(0xffffff, 14); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(4096, 4096); const o = s.camera; o.left = o.bottom = -reach; o.right = o.top = reach; o.near = 10; o.far = 520; s.bias = -0.0003; s.normalBias = 0.05; s.radius = 2.2; scene.add(this.sun, this.sun.target); this.back = new THREE.HemisphereLight(0xfff0dc, 0xd09a68, 1.15); scene.add(this.back); scene.fog = new THREE.FogExp2(0xffffff, 0.0014);
    // what shiny things mirror: made again as the light changes, always into the same picture, so that no surface has to be made ready anew
    this.pm = new THREE.PMREMGenerator(r); this.set(0); const first = this.pm.fromScene(this.es, 0, 0.1, 50); this.env = first; this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; void main() { gl_FragColor = texture2D(t, v); }', depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending })); scene.environment = first.texture;
  }
  private mirror() { const r = this.r, was = r.getRenderTarget(), n = this.pm.fromScene(this.es, 0, 0.1, 50), auto = r.autoClear; (this.quad.material as THREE.ShaderMaterial).uniforms.t.value = n.texture; this.env.viewport.set(0, 0, this.env.width, this.env.height); this.env.scissorTest = false; r.autoClear = false; r.setRenderTarget(this.env); r.render(this.quad, this.flat); r.setRenderTarget(was); r.autoClear = auto; n.dispose(); }
  /** Straight to this weather, not by degrees. */
  settle() { const w = this.weather, n = this.now; n.over = w.over; n.grey = w.grey; n.rain = w.rain; n.haze = w.haze; n.wind = w.wind; n.wet = w.rain > 0 ? 1 : 0; this.shown.el = 999; }
  /** Moves the day on. True when the shadows want drawing afresh. */
  update(dt: number): boolean {
    const n = this.now, w = this.weather, e = Math.min(1, dt / 7); this.hour = (this.hour + dt * this.pace / 60) % 24; for (const k of ['over', 'grey', 'rain', 'haze', 'wind'] as const) n[k] += (w[k] - n[k]) * e; n.wet = n.rain > 0.05 ? Math.min(1, n.wet + dt / 14) : Math.max(0, n.wet - dt / 90); this.u.uDrift.value += dt * (0.0012 + n.wind * 0.004);
    this.bolt -= dt; if (w.storm && n.rain > 0.6 && this.bolt < 0) { this.bolt = 9 + Math.random() * 22; n.flash = 1; this.thunder(0.6 + Math.random() * 3); } n.flash = Math.max(0, n.flash - dt * (n.flash > 0.6 ? 6 : 2.2)); this.set(dt); const s = this.shown; s.t += dt;
    const big = Math.abs(this.hour - (s as any).h) > 0.05 || s.el === 999, moved = Math.abs(n.el - s.el) + Math.abs(n.over - s.over) * 8 + Math.abs(n.grey - s.grey) * 8; if (moved > 1.1 && (s.t > 2 || big)) { s.t = 0; s.el = n.el; s.over = n.over; s.grey = n.grey; (s as any).h = this.hour; this.mirror(); }
    if (this.drawn.distanceTo(this.dir) > 0.009) { this.drawn.copy(this.dir); return true; } return false;
  }
  /** Where the shadows are drawn from: it follows the sun in half-degree steps, since one that crept on with every picture made every shadow's edge shimmer. */
  readonly drawn = new THREE.Vector3();
  private set(_dt: number) {
    const n = this.now, [el, az] = sunAt(this.hour), k = this.k, night = THREE.MathUtils.smoothstep(-el, -3, 7), moon = el < -4; n.el = el; n.night = Math.max(night, THREE.MathUtils.smoothstep(n.grey * n.rain, 0.7, 1) * 0.35);
    let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1].el) i++; const a = KEYS[i], b = KEYS[i + 1], t = THREE.MathUtils.clamp((el - a.el) / (b.el - a.el), 0, 1); for (const q of ['sun', 'top', 'low', 'warm', 'cloud', 'shade'] as const) k[q].lerpColors(a[q], b[q], t); for (const q of ['power', 'fill', 'expose', 'haze', 'back'] as const) k[q] = a[q] + (b[q] - a[q]) * t;
    if (moon) { point(48, 118 + (this.hour < 12 ? 60 : 0), this.dir); k.sun.setRGB(0.6, 0.72, 1); k.power = 0.42 * THREE.MathUtils.smoothstep(-el, 4, 12); } else point(Math.max(el, 1.2), az, this.dir);
    // under cloud: grey from edge to edge, no sun to speak of, softer all round
    const g = n.grey, light = 0.03 + 0.97 * THREE.MathUtils.smoothstep(el, -8, 24), f = n.flash * 0.9; if (g > 0.002) { const L = light * (1 - n.rain * 0.38); const to = (c: THREE.Color, r: number, gg: number, bb: number, s = 1) => c.lerp(tmp.setRGB(r * L, gg * L, bb * L), g * s); to(k.top, 0.3, 0.34, 0.39); to(k.low, 0.5, 0.54, 0.58); to(k.warm, 0.52, 0.53, 0.54); to(k.cloud, 0.62, 0.65, 0.69); to(k.shade, 0.3, 0.33, 0.37); k.power *= 1 - 0.94 * g; k.fill += (1.05 - k.fill) * g; k.back = k.back * (1 - g * 0.45); k.expose *= 1 + 0.2 * g; }
    if (f > 0) for (const c of [k.top, k.low, k.cloud, k.shade]) { c.r += f * 0.7; c.g += f * 0.75; c.b += f * 0.95; }
    this.sun.color.copy(k.sun); this.sun.intensity = k.power + f * 3; { const b = moon ? 0 : k.power * (0.055 + 0.05 * Math.sin(Math.max(el, 0) * D)); const g = (k.sun.r + k.sun.g + k.sun.b) / 3 * 0.45; AIR[15] = (k.sun.r * 0.55 + g) * b; AIR[16] = (k.sun.g * 0.55 + g) * b; AIR[17] = (k.sun.b * 0.55 + g) * b * 0.92; } this.back.intensity = k.back; this.scene.environmentIntensity = k.fill + f; (this.scene.fog as THREE.FogExp2).density = k.haze * n.haze; this.expose = k.expose;
    this.u.uOver.value = n.over; this.u.uDay.value = light; this.u.uStars.value = night * (1 - g); this.u.uDisc.value.setRGB(1, 0.85, 0.6).multiplyScalar(moon ? 1.6 : 30).multiplyScalar(1 - g); if (moon) this.u.uDisc.value.setRGB(1.5, 1.6, 1.8).multiplyScalar(1 - g);
    AIR.set([k.low.r * 0.95, k.low.g * 0.95, k.low.b * 0.95, k.warm.r, k.warm.g, k.warm.b, this.dir.x, this.dir.y, this.dir.z, n.wet, n.night, n.rain]); AIR[12] = performance.now() / 1000 % 1000; AIR[13] = n.flash;
  }
  get clock() { const m = Math.floor(this.hour * 60 + 0.01), h = Math.floor(m / 60) % 24; return `${(h + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; }
}
const tmp = new THREE.Color();

/** Rain falling round the eye, and the rings and crowns it makes on the road. */
export class Rain {
  private fall: THREE.Mesh; private spat: THREE.Mesh; private u = { uT: { value: 0 }, uN: { value: 0 }, uC: { value: C(0.5, 0.5, 0.5) }, uW: { value: 0.3 }, uE: { value: new THREE.Vector3() }, uO: { value: new THREE.Vector2() } }; private at: THREE.InstancedBufferAttribute; private k = 0;
  constructor(scene: THREE.Scene) {
    const n = 5200, g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('s', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    this.fall = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, vertexShader: `attribute vec4 s; uniform float uT, uW, uN; uniform vec3 uE; uniform vec2 uO; varying float vA; void main() { float R = mix(5.0, 22.0, s.w * s.w); vec3 B = vec3(R * 2.0, 14.0, R * 2.0), v = vec3(uW * 2.6, -8.5 - s.w * 2.0, uW * 1.1), e = uE + vec3(uO.x, 0.0, uO.y); vec3 p = mod(s.xyz * B + v * uT - e, B) - B * 0.5; p += uE; vec3 d = normalize(v), side = normalize(cross(d, p - cameraPosition)); float far = distance(p, cameraPosition); p += side * position.x * (0.0016 + far * 0.00055) - d * position.y * 0.42; vA = (0.34 - position.y * 0.2) * smoothstep(0.5, 1.6, far) * (1.0 - smoothstep(14.0, 22.0, far)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); if (s.x * 0.98 + 0.01 > uN) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`, fragmentShader: 'uniform vec3 uC; varying float vA; void main() { gl_FragColor = vec4(uC, vA); }' }));
    const m = 420, h = new THREE.InstancedBufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); h.setIndex([0, 2, 1, 0, 3, 2]); this.at = new THREE.InstancedBufferAttribute(new Float32Array(m * 4), 4); this.at.setUsage(THREE.DynamicDrawUsage); h.setAttribute('s', this.at); h.instanceCount = m;
    this.spat = new THREE.Mesh(h, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, vertexShader: 'attribute vec4 s; uniform float uT, uN; varying vec2 v; varying float vL; void main() { v = position.xz; vL = clamp((uT - s.w) / 0.34, 0.0, 1.0); vec3 p = s.xyz + vec3(position.x, 0.035, position.z) * (0.035 + 0.05 * fract(s.x * 7.3)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); if (vL >= 1.0 || uN < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }', fragmentShader: 'uniform vec3 uC; varying vec2 v; varying float vL; void main() { float r = length(v), a = smoothstep(0.16, 0.0, abs(r - vL * 0.85)) * (1.0 - vL); gl_FragColor = vec4(uC * 1.3, a * 0.32); }' }));
    for (const q of [this.fall, this.spat]) { q.frustumCulled = false; q.renderOrder = 20; q.visible = false; q.userData.noAO = true; scene.add(q); }
  }
  update(sky: Sky, cam: THREE.Camera, dt: number, ox: number, oz: number, height: (x: number, z: number) => number | null) {
    const n = sky.now.rain, on = n > 0.02; this.fall.visible = this.spat.visible = on; if (!on) return; const e = cam.matrixWorld.elements, u = this.u; u.uT.value += dt; if (u.uT.value > 900) u.uT.value = 0; u.uN.value = n; u.uW.value = sky.now.wind; u.uE.value.set(e[12], e[13], e[14]); u.uO.value.set(ox % 1024, oz % 1024); const q = sky.u.uLow.value as THREE.Color; u.uC.value.copy(q).multiplyScalar(1.25).addScalar(0.05 * sky.now.night);
    const a = this.at.array as Float32Array, many = Math.min(60, Math.ceil(n * dt * 1300)), fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz) || 1; for (let i = 0; i < many; i++) { const d = 1.2 + Math.random() ** 1.5 * 13, o = (Math.random() - 0.5) * d * 1.7, x = e[12] + (fx * d - fz * o) / l, z = e[14] + (fz * d + fx * o) / l, y = height(x + ox, z + oz); this.k = (this.k + 1) % 420; a.set([x, y ?? -90, z, u.uT.value], this.k * 4); } this.at.needsUpdate = true;
  }
}
