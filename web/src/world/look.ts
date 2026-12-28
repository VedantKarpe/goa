// The game's look (soft, painterly, warm Goan light); ?look=old still shows the old cartoon one. The new look: filmic colour, a real sky the sun moves across, soft contact shadows in the
// corners (ambient occlusion), a gentle glow on bright lamps at night, and no hard cel bands or ink outlines.
import { RIDE } from '../entities/rideFlag';
import * as THREE from 'three';
import './noise'; import './quickLight';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { AAA, aaaTone } from './aaa';

// The haze, as it really is over Goa: thick close by, then hardly thicker for tens of kilometres, so the far hills
// still show through it. Past the middle of the fog's range the distance counts for very little (every material in
// the game, the far land and sea included, uses the same curve, so the near town and the far hills meet in one haze).
export const HORIZON = typeof location === 'undefined' || !location.search.includes('horizon=off');   // ?horizon=off: the old look, haze to white
if (HORIZON) THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(
  'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );',
  'float fogMid = 0.5 * ( fogNear + fogFar ); float fogD = vFogDepth < fogMid ? vFogDepth : fogMid + ( vFogDepth - fogMid ) * 0.015; float fogFactor = smoothstep( fogNear, fogFar, fogD );');
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** The painted finish, after tone mapping: thin soft brown outlines where the colour changes sharply (roof edges, walls
 *  against the sky, people against the road), a warmer and gently muted palette, and shadows lifted a little, like a
 *  hand-painted city-builder. One full-screen pass, nine taps. */
const PaintShader = {
  uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1, 1) }, ink: { value: 0.7 }, levels: { value: 0 }, lo: { value: 0.14 }, hi: { value: 0.38 }, sat: { value: 0.78 },
    tint: { value: new THREE.Vector3(0.95, 0.94, 0.86) }, lift: { value: new THREE.Vector3(0.07, 0.065, 0.045) }, con: { value: 0 }, vig: { value: 0 }, up: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 px; uniform float ink; uniform float levels; uniform float lo; uniform float hi; uniform float sat; uniform vec3 tint; uniform vec3 lift; uniform float con; uniform float vig; uniform float up; varying vec2 vUv;
    float L(vec2 o){ return dot(texture2D(tDiffuse, vUv + o * px).rgb, vec3(.299, .587, .114)); }
    /** From the drawn size up to the screen's: a Catmull-Rom curve through the pixels and a touch of sharpening, never brighter
        or darker than what is there (plain stretching looks soft). */
    vec3 UP(){
      vec2 p = vUv / px, m = floor(p - 0.5) + 0.5, f = p - m, w0 = f * (-0.5 + f * (1. - 0.5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2. - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
      vec2 a = (m - 1.) * px, b = (m + w2 / w12) * px, d = (m + 2.) * px;
      vec3 C = texture2D(tDiffuse, b).rgb, l = texture2D(tDiffuse, vec2(a.x, b.y)).rgb, r = texture2D(tDiffuse, vec2(d.x, b.y)).rgb, u = texture2D(tDiffuse, vec2(b.x, a.y)).rgb, v = texture2D(tDiffuse, vec2(b.x, d.y)).rgb;
      float k = w12.x * w12.y, kl = w0.x * w12.y, kr = w3.x * w12.y, ku = w12.x * w0.y, kv = w12.x * w3.y;
      vec3 o = (C * k + l * kl + r * kr + u * ku + v * kv) / (k + kl + kr + ku + kv);
      vec3 A = texture2D(tDiffuse, vUv + vec2(px.x, 0.)).rgb, B = texture2D(tDiffuse, vUv - vec2(px.x, 0.)).rgb, D = texture2D(tDiffuse, vUv + vec2(0., px.y)).rgb, E = texture2D(tDiffuse, vUv - vec2(0., px.y)).rgb;
      vec3 lo = min(C, min(min(A, B), min(D, E))), hi = max(C, max(max(A, B), max(D, E)));
      return clamp(o + (o - (A + B + D + E) * 0.25) * 0.35, lo, hi);
    }
    void main(){
      vec3 c = up > 0. ? UP() : texture2D(tDiffuse, vUv).rgb;
      float edge = 0.;
      if (ink > 0.) {   // (the realistic look draws no lines: it skips the eight extra taps)
        float a = L(vec2(-1., -1.)), b = L(vec2(0., -1.)), d = L(vec2(1., -1.)), e = L(vec2(-1., 0.)), f = L(vec2(1., 0.)), g = L(vec2(-1., 1.)), h = L(vec2(0., 1.)), i = L(vec2(1., 1.));
        float gx = (d + 2. * f + i) - (a + 2. * e + g), gy = (g + 2. * h + i) - (a + 2. * b + d);
        edge = smoothstep(lo, hi, length(vec2(gx, gy)));
      }
      float l = dot(c, vec3(.299, .587, .114));
      c = mix(vec3(l), c, sat);                                     // a touch less saturated
      c = c * tint + lift;                                          // warm, with the darks lifted
      c = mix(c, c * c * (3. - 2. * c), con);                       // a gentle S-curve: solid, not washed out
      vec2 v = vUv - .5; c *= 1. - vig * dot(v, v) * 1.6;           // and a soft darkening towards the corners
      c = mix(c, c * vec3(0.42, 0.33, 0.27), edge * ink);          // the soft brown line
      if (levels > 0.) c = floor(c * levels + 0.5) / levels;      // pixel-art mode: a limited palette
      gl_FragColor = vec4(c, 1.);
    }`,
};

/** The tilt-shift (a model town on a table): a band across the picture stays sharp, and above and below it blurs more
 *  and more, with a touch more colour. Thirteen taps on a ring that grows with the distance from the band. */
const TiltShader = {
  uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1, 1) }, mid: { value: 0.55 }, band: { value: 0.12 }, amount: { value: 14 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 px; uniform float mid; uniform float band; uniform float amount; varying vec2 vUv;
    void main(){
      float d = max(0.0, abs(vUv.y - mid) - band), r = amount * smoothstep(0.0, 0.35, d);
      vec3 c = texture2D(tDiffuse, vUv).rgb; float n = 1.0;
      if (r > 0.3) for (int i = 0; i < 12; i++) {
        float a = float(i) * 2.39996, k = sqrt(float(i + 1) / 12.0);
        c += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * k * r * px).rgb; n += 1.0;
      }
      c /= n;
      float l = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l), c, 1.12);   // miniatures look a little more colourful
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const q = location.search;
export const NEW_LOOK = !q.includes('look=old');   // the new look is the game's look; ?look=old shows the cartoon one
/** The solid, realistic city-builder look (warm sun, cool sky light, corner shadows, no ink lines); ?look=paint shows the painted one. */
export const REAL = NEW_LOOK && (!q.includes('look=paint') || q.includes('look=painted'));
/** The game's look (December 2026): the town drawn as a bright hand-painted mobile game. Soft two-tone shading with
 *  coloured (blue-violet) shade in place of grey, saturated turquoise water with painted white foam along the shore, and
 *  a brighter, more colourful grade. ?look=real shows the realistic look it grew from. */
export const PAINTED = REAL && !q.includes('look=real');
/** The clear look (22 December 2026, after the user's city-builder picture): the same town in crisp, natural light. Real
 *  December sun and sharp shadows, true tile and plaster colours, a compound round every house. The
 *  game's look since then; ?look=painted shows the painted look before it. */
/** The scooter ride where the realistic look is off (phones): the painted look's daylight is made for looking down on the town. */
export const PHONE_RIDE = RIDE && !AAA;
export const CLEAR = PAINTED && !q.includes('look=painted');
if (PAINTED && !CLEAR) THREE.ShaderChunk.lights_lambert_pars_fragment = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) ); dotNL = mix( dotNL, smoothstep( 0.02, 0.32, dotNL ), 0.75 );');   // soft toon bands: lit or in shade, with a gentle gradient between
/** Phones and weak GPUs: the look without the costly occlusion pass. */
/** The light look: only when asked for in the link (?lite). The game always draws at full quality, phones too. */
export const LIGHT = q.includes('lite');
/** The detail setting (December 2026): High draws the close-up street detail where a town has it (Fontainhas and
 *  Panjim's centre, areas/streetDetail.ts and highDetail.ts); Light draws the plain town. The device picks it, the player
 *  can change it (remembered on this device), and ?detail=street or ?detail=light chooses it for one visit. */
export type Quality = 'high' | 'light';
const MOBILE = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
/** What the device gets if the player has not chosen: High on a computer with 4 GB or more, and on a phone that says it
 *  has 6 GB or more (Android Chrome does); Light on smaller phones and on iPhones and iPads, which do not say. */
export const AUTO_QUALITY: Quality = (() => {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (!MOBILE) return mem !== undefined && mem < 4 ? 'light' : 'high';
  return mem !== undefined && mem >= 6 ? 'high' : 'light';
})();
const SAVED_Q = (() => { try { const v = localStorage.getItem('vg_detail'); return v === 'high' || v === 'light' ? v : null; } catch { return null; } })();
export const QUALITY: Quality = /[?&]detail=street(&|$)/.test(q) ? 'high' : /[?&]detail=(light|off|plain)(&|$)/.test(q) ? 'light' : SAVED_Q ?? AUTO_QUALITY;
/** Where the player's choice came from: their own pick, the link, or the device. */
export const QUALITY_FROM: 'link' | 'player' | 'device' = /[?&]detail=/.test(q) ? 'link' : SAVED_Q ? 'player' : 'device';
export function saveQuality(v: Quality) { try { localStorage.setItem('vg_detail', v); } catch { /* private mode */ } }
export const STREET_DETAIL = QUALITY === 'high';
/** (the pilot) Is the camera up high (the reel's view, 45 m or more over the child)? main.ts sets it every frame; the
 *  detail is then drawn out to the edge of that view instead of only near the child. */
export const detailView = { high: false };
/** The faster drawing (24 December 2026, 30 frames a second everywhere): the same picture for less work. ?speed=old draws as before, to compare. */
export const FAST = REAL && !LIGHT && !q.includes('speed=old');
/** Is the camera well up over the child (45 m or more)? main.ts sets it every frame, at every detail setting. */
export const viewUp = { on: false, far: false };   // far: from there, does the far land show?

export class Look {
  sky: Sky | null = null;
  /** 0..1: in the Ghats' forest you look up at the sky, well over the horizon: there it is the paler blue of the photographs. */
  upland = 0;
  /** How far the camera stands under a closed forest (0..1): there the eye opens up, as a camera does in the shade. */
  underTrees = 0;
  /** How much it is sunset (0 to 1), for the clouds. */
  get dusk(): number { return this.dome ? (this.dome.material as THREE.ShaderMaterial).uniforms.dusk.value : 0; }
  /** The far land and the sky, drawn first (its own camera reaches hundreds of kilometres). */
  far: THREE.Scene | null = null;
  private farCam = new THREE.PerspectiveCamera();
  /** How near the far land is drawn: further off deep in a valley, where its coarse hills would stand over the camera (main.ts). */
  farNear = 60;
  /** Smooth edges on the far hills (they are drawn at half size: against the sky their ridge showed as stairs). */
  farSmooth = false;
  private mainPass: RenderPass | null = null;
  private dome: THREE.Mesh | null = null;
  /** With the far land behind, the game is drawn only within this ring round the child (an octagon of planes): past it
   *  the far land shows, not the bare water sheet and the roads lying on it. */
  private clip: THREE.Plane[] = [];
  /** The ring's planes (world/warm.ts gets shaders ready with the same number). */
  get clipPlanes() { return this.clip; }
  setClip(x: number, z: number, r: number) {
    if (!this.far) return;
    if (!this.clip.length) for (let i = 0; i < 8; i++) this.clip.push(new THREE.Plane());
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, nx = -Math.cos(a), nz = -Math.sin(a); this.clip[i].normal.set(nx, 0, nz); this.clip[i].constant = r - (nx * x + nz * z); }   // kept: within r of (x, z) towards each side
  }
  private composer: EffectComposer | null = null;
  private ao: GTAOPass | null = null;
  private aoFromDepth = false;
  private aoDepth: THREE.Texture | null = null;
  private bloom: UnrealBloomPass | null = null;
  private paint: ShaderPass | null = null;
  private tilt: ShaderPass | null = null;
  private scale = 1;            // drawn at this share of the screen's pixels (lowered when frames run slow)
  private size: [number, number, number] = [1, 1, 1];

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    if (!NEW_LOOK) return;
    renderer.toneMapping = PAINTED ? THREE.NeutralToneMapping : REAL ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;   // AgX: natural highlights, no orange-shifted brights
    this.sky = new Sky(); this.sky.scale.setScalar(20000); this.sky.name = 'sky';
    const u = this.sky.material.uniforms;
    u.turbidity.value = 7; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.86;   // a humid, hazy tropical sky
    scene.add(this.sky);
    // the effects draw into a multisampled target (smooth edges) at no more than 1x the screen's pixels: drawing them at
    // the 2x the plain game uses made a big screen four times the work
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: LIGHT ? 0 : 4, depthTexture: new THREE.DepthTexture(1, 1) }));   // (the depth is kept: the corner shadows are worked out from it)   // phones: no multisampling (the ink outlines hide the steps)
    this.mainPass = new RenderPass(scene, camera);
    const mp = this.mainPass, rr = this.renderer, clip = () => this.clip;
    const draw = mp.render.bind(mp);   // the game's pass, clipped to the ring when the far land is behind it
    mp.render = (...a: Parameters<RenderPass['render']>) => { const o = rr.clippingPlanes; rr.clippingPlanes = clip(); draw(...a); rr.clippingPlanes = o; };
    this.composer.addPass(this.mainPass);
    if (!LIGHT && (REAL ? !q.includes('ao=off') : q.includes('ao'))) {   // the soft corner shadows: desktops (the first thing dropped when frames run slow)
      this.ao = new GTAOPass(scene, camera, 1, 1);
      this.ao.updateGtaoMaterial({ radius: 2.2, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: 8 });
      this.ao.blendIntensity = AAA ? 1 : CLEAR ? 0.8 : PAINTED ? 0.45 : REAL ? 0.75 : 0.85;
      if (REAL) {
        this.aoFromDepth = true;   // the corner shadows from the game's own depth (normals rebuilt from it), not a second drawing of the whole town
        // and worked out at half the pixels with fewer samples: soft shadows need no more, and the full pass cost two thirds of a frame
        this.ao.updateGtaoMaterial({ radius: 2.2, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: 6 }); this.ao.updatePdMaterial({ samples: 6, rings: 2 });
        const ao = this.ao, size = ao.setSize.bind(ao);
        ao.setSize = (w: number, h: number) => {
          size(w, h); const hw = Math.max(1, Math.round(w / 2)), hh = Math.max(1, Math.round(h / 2));
          ao.gtaoRenderTarget.setSize(hw, hh); ao.pdRenderTarget.setSize(hw, hh); (ao as unknown as { normalRenderTarget: THREE.WebGLRenderTarget }).normalRenderTarget.setSize(1, 1);   // (not drawn into)
          ao.gtaoMaterial.uniforms.resolution.value.set(hw, hh); ao.pdMaterial.uniforms.resolution.value.set(hw, hh);
        };
      }
      this.composer.addPass(this.ao);
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.6, 0.92);
    this.bloom.enabled = !LIGHT;   // phones: no glow (five extra passes over the screen)
    if (FAST) { const b = this.bloom, size = b.setSize.bind(b); b.setSize = (w: number, h: number) => size(Math.round(w / (AAA ? 4 : 2)), Math.round(h / (AAA ? 4 : 2))); if (AAA) b.radius = 0.35; }   // (the glow is a blur anyway: worked out at half the size, a quarter in the realistic look, spread as wide as before)
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    if (!q.includes('paint=off')) { this.paint = new ShaderPass(PaintShader); this.composer.addPass(this.paint); }
    this.tilt = new ShaderPass(TiltShader); this.tilt.enabled = false; this.composer.addPass(this.tilt);   // the camera's tilt-shift (off unless chosen)
    // phones: the few pixels of a far roof or lane all count as edges, and the lines turned the view from the plane into a muddy scribble
    if (this.paint && LIGHT) { const u = this.paint.uniforms; u.ink.value = 0.4; u.lo.value = 0.3; u.hi.value = 0.65; u.sat.value = 0.9; }
    if (this.paint && REAL) {   // no ink, a light warm grade, a little contrast and a soft vignette
      const u = this.paint.uniforms; u.ink.value = 0; u.sat.value = 0.9; u.con.value = 0.35; u.vig.value = 0.35;
      u.tint.value.set(1.0, 0.98, 0.93); u.lift.value.set(0.012, 0.012, 0.016);
      if (PAINTED) { u.sat.value = 1.12; u.con.value = 0.1; u.vig.value = 0.12; u.tint.value.set(1.04, 1.01, 0.95); u.lift.value.set(0.035, 0.03, 0.045); }   // bright and cheerful but soft (1.25 / 0.2 burnt the roofs on phones), the shade lifted and a little violet
      if (CLEAR) { u.sat.value = 0.98; u.con.value = 0.32; u.vig.value = 0.1; u.tint.value.set(1.16, 1.12, 1.06); u.lift.value.set(0.004, 0.006, 0.014); }   // natural colour, solid darks: the light does the work
      if (AAA) { renderer.toneMapping = THREE.NeutralToneMapping; u.sat.value = 1.06; u.con.value = 0.15; u.vig.value = 0.16; u.tint.value.set(1.04, 1.02, 0.98); u.lift.value.set(0, 0, 0); u.up.value = 1; }   // (the realistic pilot: a neutral film grade)
    }
  }

  /** The sun's direction (towards the sun) and how dark it is (0 day, 1 night): the sky and the glow follow. */
  /** From high above (systems/fromAbove.ts) the glow and the soft corner shadows are too small to see: they rest. */
  rest(on: boolean) {
    if (on === !!this.resting) return;
    if (on) { this.resting = [this.ao?.enabled ?? false, this.bloom?.enabled ?? false]; if (this.ao) this.ao.enabled = false; if (this.bloom) this.bloom.enabled = false; }
    else { const [a, b] = this.resting!; this.resting = null; if (this.ao) this.ao.enabled = a; if (this.bloom) this.bloom.enabled = b; }
  }
  private resting: [boolean, boolean] | null = null;
  /** It is raining (0 to 1): the sky and the haze go grey. */
  wet = 0;
  setSun(dir: THREE.Vector3, dark: number) {
    if (this.dome) {
      // strong colours on purpose: the painted look washes them out and warms them (a plain blue came out cream)
      const u = (this.dome.material as THREE.ShaderMaterial).uniforms, dusk = Math.max(0, 1 - Math.abs(dir.y) * 3.2) * (1 - dark * 0.7);
      u.sun.value.copy(dir); u.dusk.value = dusk;
      // (linear values: the effects brighten and soften them a lot on the way to the screen)
      (u.top.value as THREE.Color).setRGB(0.012, 0.07, 0.62).lerp(new THREE.Color(0.06, 0.03, 0.22), dusk * 0.75).lerp(new THREE.Color(0.002, 0.005, 0.03), dark);   // deep blue overhead; violet at dusk; night
      (u.low.value as THREE.Color).setRGB(0.1, 0.27, 0.78).lerp(new THREE.Color(0.01, 0.02, 0.06), dark);                                                    // blue lower down
      if (this.upland > 0) { const k = this.upland * (1 - dark) * (1 - dusk * 0.8); (u.top.value as THREE.Color).lerp(new THREE.Color(0.36, 0.46, 0.60), k); (u.low.value as THREE.Color).lerp(new THREE.Color(0.64, 0.71, 0.78), k); }
      (u.warm.value as THREE.Color).setRGB(1.4, 0.3, 0.01).multiplyScalar(1 - dark * 0.6);    // the sunset's orange
      (u.rose.value as THREE.Color).setRGB(0.72, 0.13, 0.3).multiplyScalar(1 - dark * 0.7);    // and pink the other way
      if (this.scene.fog) (u.hz.value as THREE.Color).copy((this.scene.fog as THREE.Fog).color);
      (u.glow.value as THREE.Color).setRGB(1, 0.78 - dusk * 0.35, 0.5 - dusk * 0.35).multiplyScalar(1 - dark * 0.9);
    }
    if (AAA && this.dome) {   // (the realistic pilot: a real sky's paler, less purple blue)
      const u = (this.dome.material as THREE.ShaderMaterial).uniforms, dusk = Math.max(0, 1 - Math.abs(dir.y) * 3.2), k = (1 - dark) * (1 - dusk) * (1 - this.wet);
      (u.top.value as THREE.Color).lerp(new THREE.Color(0.11, 0.27, 0.66), k); (u.low.value as THREE.Color).lerp(new THREE.Color(0.5, 0.7, 0.95), k);
    }
    if (PHONE_RIDE && this.dome) {   // (from the saddle, on a phone: the sky is half the picture, so a real one's blue, paler towards the roofs)
      const u = (this.dome.material as THREE.ShaderMaterial).uniforms, dusk = Math.max(0, 1 - Math.abs(dir.y) * 3.2), k = (1 - dark) * (1 - dusk) * (1 - this.wet);
      (u.top.value as THREE.Color).lerp(new THREE.Color(0.1, 0.26, 0.62), k); (u.low.value as THREE.Color).lerp(new THREE.Color(0.36, 0.58, 0.86), k);
    }
    if (!this.sky) return;
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(dir).multiplyScalar(1000);
    u.rayleigh.value = 1.4 + dark * 1.2;
    this.scene.background = null; if (this.far) this.far.background = null;
    // a clear tropical blue haze by day, warm at dusk, deep blue at night. A strong blue on purpose: the painted finish
    // warms and lifts it, and the old pale blue (0.6, 0.74, 0.94) came out as a grey-beige band along the horizon. As the
    // sun goes down it eases back to that pale blue before turning warm (blue and orange together made a slate grey)
    if (this.scene.fog) {
      const dusk = Math.max(0, 1 - Math.abs(dir.y) * 3.2) * (1 - dark * 0.7), fc = (this.scene.fog as THREE.Fog).color;
      fc.setRGB(0.22 - dark * 0.12, 0.42 - dark * 0.28, 0.9 - dark * 0.62);
      if (this.dome) fc.lerp(new THREE.Color(0.6 - dark * 0.5, 0.74 - dark * 0.6, 0.94 - dark * 0.66), Math.min(1, dusk * 1.6)).lerp(new THREE.Color(0.95, 0.6, 0.48), dusk * 0.75);
      if (this.upland > 0) fc.lerp(new THREE.Color(0.47, 0.515, 0.60).multiplyScalar(1 - dark * 0.88), this.upland * (1 - dusk * 0.6));   // round Dudhsagar cloud and spray, grey, not the blue of dry air
    }
    if (PHONE_RIDE && this.scene.fog) (this.scene.fog as THREE.Fog).color.lerp(new THREE.Color(0.5, 0.68, 0.88), (1 - dark) * (1 - this.wet) * 0.7);
    if (AAA && this.scene.fog) (this.scene.fog as THREE.Fog).color.lerp(new THREE.Color(0.6, 0.74, 0.9), (1 - dark) * (1 - this.wet) * 0.75);
    this.renderer.toneMappingExposure = (AAA ? 1 + 0.12 * (1 - dark) : 1) - dark * (CLEAR ? 0.12 : 0.4) - this.wet * 0.12 + 0.95 * this.underTrees * (1 - 0.6 * dark);
    if (CLEAR && !AAA && this.paint) { const u = this.paint.uniforms; u.con.value = 0.32 - 0.16 * dark; u.lift.value.set(0.004 + 0.006 * dark, 0.006 + 0.010 * dark, 0.014 + 0.026 * dark); if (PHONE_RIDE) u.con.value = 0.12; }   // the night's darks stay open and blue
    if (this.wet > 0) {   // the monsoon: a low grey sky, the haze closing in grey
      const grey = new THREE.Color(0.42 - dark * 0.35, 0.46 - dark * 0.38, 0.5 - dark * 0.4);
      if (this.scene.fog) (this.scene.fog as THREE.Fog).color.lerp(grey, 0.7 * this.wet);
      if (this.dome) { const u = (this.dome.material as THREE.ShaderMaterial).uniforms; (u.top.value as THREE.Color).lerp(grey, 0.85 * this.wet); (u.low.value as THREE.Color).lerp(grey, 0.8 * this.wet); (u.hz.value as THREE.Color).lerp(grey, 0.8 * this.wet); u.dusk.value *= 1 - this.wet; (u.glow.value as THREE.Color).multiplyScalar(1 - 0.85 * this.wet); }
    }
    if (this.bloom) { this.bloom.strength = (REAL ? 0.12 : 0.2) + dark * 0.25; this.bloom.threshold = (REAL ? 0.88 : 0.95) - dark * 0.08; }   // only the lamps themselves glow, not what they light
  }

  /** The moon (world/moon.ts): where it is, where the sun truly is (for its phase), how full, how dark the sky. */
  setMoon(dir: THREE.Vector3, sun: THREE.Vector3, lit: number, dark: number) {
    if (!this.dome) return; const u = (this.dome.material as THREE.ShaderMaterial).uniforms;
    u.moon.value.copy(dir); u.msun.value.copy(sun); u.mlit.value = lit;
    u.mshow.value = Math.min(1, Math.max(0, dir.y / 0.03)) * (0.3 + 0.7 * dark) * (1 - this.wet * 0.9);   // faint by day, hidden under the horizon and in the monsoon
  }

  /** Golden hour in the camera: a warmer, richer grade over the low evening sun (false: the game's own grade). */
  private graded: [THREE.Vector3, THREE.Vector3, number, number] | null = null;
  golden(on: boolean) {
    if (!this.paint) return; const u = this.paint.uniforms;
    if (on && !this.graded) { this.graded = [u.tint.value.clone(), u.lift.value.clone(), u.sat.value, u.con.value]; u.tint.value.set(1.08, 0.96, 0.8); u.lift.value.set(0.02, 0.012, 0.006); u.sat.value = 1.05; u.con.value = 0.45; }
    else if (!on && this.graded) { u.tint.value.copy(this.graded[0]); u.lift.value.copy(this.graded[1]); u.sat.value = this.graded[2]; u.con.value = this.graded[3]; this.graded = null; }
  }

  /** The camera's tilt-shift, as if Goa were a model on a table (photo mode and the flyover). */
  tiltShift(on: boolean) { if (this.tilt) this.tilt.enabled = on; }
  get tiltOn() { return !!this.tilt?.enabled; }

  /** The photo: for the one frame of a shot, draw at `pr` pixels a point (about 2160 on the long side), with smooth edges
   *  (not on phones: the memory) and the glow, then back to the game's own settings. */
  shoot(on: boolean, pr = 2) {
    if (!this.composer) return;
    const c = this.composer as unknown as { renderTarget1: THREE.WebGLRenderTarget; renderTarget2: THREE.WebGLRenderTarget };
    const [w, h, p0] = this.size;
    for (const t of [c.renderTarget1, c.renderTarget2]) { t.samples = on ? (LIGHT ? 0 : 4) : (LIGHT ? 0 : 4); t.dispose(); }
    if (this.bloom) this.bloom.enabled = on ? true : !LIGHT;
    if (on) {
      this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
      if (this.paint) this.paint.uniforms.px.value.set(1 / (w * pr), 1 / (h * pr));
      this.tilt?.uniforms.px.value.set(1 / (w * pr), 1 / (h * pr)); if (this.tilt) this.tilt.uniforms.amount.value = 14 * pr;   // the same blur in the bigger picture
    } else { this.setSize(w, h, p0); if (this.tilt) this.tilt.uniforms.amount.value = 14; }
  }

  setSize(w: number, h: number, pr: number) {
    if (!this.composer) return;
    this.size = [w, h, pr];
    if (FAST) {   // up to 1.25 pixels a point, fewer when frames run slow (never under 0.7), sharpened up to the screen's
      const full = Math.min(1.25, pr), r = Math.max(0.7, full * Math.sqrt(this.share)); this.composer.setPixelRatio(r); this.composer.setSize(w, h);
      this.paint?.uniforms.px.value.set(1 / Math.floor(w * r), 1 / Math.floor(h * r)); if (this.paint) this.paint.uniforms.up.value = r < full - 0.01 ? 1 : 0; this.tilt?.uniforms.px.value.set(1 / (w * r), 1 / (h * r)); return;
    }
    // phones have 2-3 pixels per point: drawing at 1 made them blurry. Phones (no occlusion pass) get up to 2, other
    // screens up to 1.25; frames running slow lower `scale`
    this.composer.setPixelRatio(Math.max(LIGHT ? 0 : Math.min(1, pr), Math.min(LIGHT ? 1.75 : 1.25, pr) * this.scale));   // a desktop never drops below its own pixels (blocky)
    this.composer.setSize(w, h);
    { const r = Math.max(LIGHT ? 0 : Math.min(1, pr), Math.min(LIGHT ? 1.75 : 1.25, pr) * this.scale); this.paint?.uniforms.px.value.set(1 / (w * r), 1 / (h * r)); this.tilt?.uniforms.px.value.set(1 / (w * r), 1 / (h * r)); }
  }

  private share = 1;            // of its pixels (FAST)
  private onScooter = false;
  /** On the scooter (computers): the corner shadows worked out from the picture are left out (the ride's street has its own,
   *  baked in) and edges are smoothed 2x, not 4x. Together a quarter of the frame, for what nobody sees at 40 km/h. */
  private get strong(): boolean { return this.card ??= (() => { const gl = this.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return /NVIDIA|GeForce|Quadro|Radeon (RX|Pro)|Apple M\d/i.test(String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER))); })(); }
  private card: boolean | null = null;
  riding(on: boolean) { if (!FAST || this.onScooter === on || this.strong) return;   // (a graphics card of its own has room for all of it: 10 ms a frame on a GTX 1650, 30 on the processor's own graphics)
     this.onScooter = on; this.smooth = on ? 2 : 4; if (this.ao) this.ao.enabled = !on;
    if (on && this.share > 0.61) { this.share = 0.61; this.setSize(...this.size); }   // (a step down while riding holds a frame a tenth of a second or more: so down at once, and up from there where the chip has room)
  }
  /** There is time to spare: give back what was given up, the last thing first. False: nothing was missing. */
  improve(): boolean {
    if (this.resting) return false;
    if (this.share < 0.6) { this.share = this.share < 0.55 ? this.share + 0.1 : 0.61; this.setSize(...this.size); return true; }
    if (this.bloom && !this.bloom.enabled) { this.bloom.enabled = true; return true; }
    if (this.ao && !this.ao.enabled && !this.onScooter) { this.ao.enabled = true; return true; }
    if (this.share < 1) { this.share = Math.min(1, this.share + 0.13); this.setSize(...this.size); return true; }
    return false;
  }
  /** What is drawn now, for tests. */
  get state() { return { share: this.share, ao: !!this.ao?.enabled, bloom: !!this.bloom?.enabled }; }
  /** Frames are running slow: give up the costliest effect still on (the occlusion first, then the glow). Returns false
   *  when there is nothing left to drop. */
  degrade(): boolean {
    if (FAST) {
      if (this.share > 0.62) { this.share -= 0.13; this.setSize(...this.size); return true; }   // a few pixels fewer before any effect goes
      if (this.ao?.enabled) { this.ao.enabled = false; return true; }
      if (this.bloom?.enabled) { this.bloom.enabled = false; return true; }
      if (this.share > 0.4) { this.share -= 0.1; this.setSize(...this.size); return true; }
      return false;
    }
    if (this.ao?.enabled) { this.ao.enabled = false; return true; }
    if (this.bloom?.enabled) { this.bloom.enabled = false; return true; }
    if (this.composer && this.scale > (LIGHT ? 0.8 : 0.5)) { this.scale -= 0.1; this.setSize(...this.size); return true; }   // phones: never below 80% (it went blurry)
    return false;
  }

  /** Pixel-art mode: hard edges (no smoothing in the effects' target), a limited palette and a firmer outline. The
   *  low resolution itself is the renderer's pixel ratio (main.ts), shown with nearest-neighbour scaling. */
  setPixel(on: boolean) {
    if (!this.composer) return;
    const c = this.composer as unknown as { renderTarget1: THREE.WebGLRenderTarget; renderTarget2: THREE.WebGLRenderTarget };
    for (const t of [c.renderTarget1, c.renderTarget2]) { t.samples = on || LIGHT ? 0 : 4; t.dispose(); }
    if (this.paint) { this.paint.uniforms.levels.value = on ? 24 : 0; this.paint.uniforms.ink.value = on ? 0.45 : REAL ? 0 : LIGHT ? 0.4 : 0.7; }
    if (this.bloom) this.bloom.enabled = !on && !LIGHT;   // at a few hundred pixels the glow spreads into a haze
    this.setSize(...this.size);
  }

  /** Draw `far` (the horizon) behind the game: the sky moves into it, and the game is drawn over it. */
  addFar(far: THREE.Scene) {
    this.far = far; far.fog = this.scene.fog;
    if (this.sky) { this.scene.remove(this.sky); }
    // the sky over the far land: blue overhead, melting into the haze at the horizon, warm round the sun
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(300000, 32, 16), new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color(0x6aa2d8) }, low: { value: new THREE.Color(0xc8d8e4) }, sun: { value: new THREE.Vector3(0, 1, 0) }, moon: { value: new THREE.Vector3(0, -1, 0) }, msun: { value: new THREE.Vector3(0, -1, 0) }, mshow: { value: 0 }, mlit: { value: 0 }, glow: { value: new THREE.Color(0xffe0a8) }, warm: { value: new THREE.Color(0xff7a30) }, rose: { value: new THREE.Color(0xd8708a) }, dusk: { value: 0 }, hz: { value: new THREE.Color(0xc8d8e4) } },
      vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 top; uniform vec3 low; uniform vec3 sun; uniform vec3 moon; uniform vec3 msun; uniform float mshow; uniform float mlit; uniform vec3 glow; uniform vec3 warm; uniform vec3 rose; uniform float dusk; uniform vec3 hz; varying vec3 vD;
        void main() {
          vec3 d = normalize(vD); float h = max(d.y, 0.0);
          // towards the sun round the horizon (1) or away from it (-1): at sunset the sun's side burns orange, the rest goes pink
          vec2 a = normalize(d.xz + 1e-5), b = normalize(sun.xz + 1e-5); float side = dot(a, b);
          vec3 lo = mix(low, mix(rose, warm, smoothstep(-0.3, 0.85, side)), min(1.0, dusk * 1.3) * (1.0 - smoothstep(0.0, 0.5, h)));
          vec3 c = mix(lo, top, pow(smoothstep(0.02, 0.3, h), 0.8));
          c = mix(mix(hz, lo, 0.35 + dusk * 0.5), c, smoothstep(0.0, 0.045, h));   // a thin pale band where the sky meets the haze
          float s = max(dot(d, normalize(sun)), 0.0);
          c += glow * (pow(s, 6.0) * (0.25 + dusk * 1.4) + pow(s, 600.0) * 3.0);   // the glow round the sun (a big one at sunset), and its disc
          if (mshow > 0.001) {   // the moon (world/moon.ts): a disc about four times its real size, lit on the sun's side, so its phase shows; a soft halo
            vec3 m = normalize(moon), ax = normalize(cross(m, vec3(0.0, 1.0, 0.0)) + vec3(1e-4)), ay = cross(ax, m);
            vec2 q = vec2(dot(d, ax), dot(d, ay)) / 0.02; float r = length(q), cm = dot(d, m);
            float disc = (1.0 - smoothstep(0.92, 1.0, r)) * step(0.0, cm);
            vec3 nrm = q.x * ax + q.y * ay - m * sqrt(max(0.0, 1.0 - r * r));   // the moon's own surface, facing us
            float lit = smoothstep(-0.06, 0.1, dot(nrm, normalize(msun)));
            float mare = 0.86 + 0.14 * sin(q.x * 5.0 + 1.3) * sin(q.y * 4.0 - 0.7);   // a little shading on its face
            vec3 mc = mix(vec3(0.025, 0.03, 0.045), vec3(1.35, 1.38, 1.3) * mare, lit);
            c = mix(c, mc, disc * mshow);
            float ms = max(cm, 0.0); c += vec3(0.32, 0.38, 0.5) * (pow(ms, 900.0) * 0.6 + pow(ms, 60.0) * 0.08) * mshow * mlit;   // the halo, as bright as it is full
          }
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false }));
    this.dome.renderOrder = -10; this.dome.frustumCulled = false; far.add(this.dome);
    if (this.scene.background) { far.background = this.scene.background; this.scene.background = null; }
    if (this.composer && this.mainPass) {
      this.farPass = new RenderPass(far, this.farCam); this.composer.insertPass(this.farPass, 0);
      this.mainPass.clear = false; this.mainPass.clearDepth = true;
    }
  }

  private sceneRT: THREE.WebGLRenderTarget | null = null; private smooth = 4;
  /** Only the game's own picture needs smooth edges: it gets a target of its own with 4x smoothing,
   *  and the effects after it take turns between two plain ones (drawing each of them four times over showed nothing). */
  private targets() {
    const c = this.composer as unknown as { renderTarget1: THREE.WebGLRenderTarget; renderTarget2: THREE.WebGLRenderTarget; readBuffer: THREE.WebGLRenderTarget; writeBuffer: THREE.WebGLRenderTarget; swapBuffers: () => void };
    const a = c.renderTarget1, b = c.renderTarget2;
    if (!this.sceneRT) {
      this.sceneRT = new THREE.WebGLRenderTarget(a.width, a.height, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(a.width, a.height) });
      for (const t of [a, b]) { t.dispose(); t.depthTexture?.dispose(); t.depthTexture = null as unknown as THREE.DepthTexture; t.depthBuffer = false; }
      c.swapBuffers = () => { const w = c.writeBuffer; c.writeBuffer = w === a ? b : a; c.readBuffer = w; };
    }
    for (const t of [a, b]) if (t.samples) { t.samples = 0; t.dispose(); }
    const s = this.sceneRT, n = this.paint && this.paint.uniforms.levels.value > 0 ? 0 : this.smooth; if (s.samples !== n) { s.samples = n; s.dispose(); }
    if (s.width !== a.width || s.height !== a.height) s.setSize(a.width, a.height);
    c.readBuffer = s; c.writeBuffer = a;
  }
  private farPass: RenderPass | null = null; private farRT: THREE.WebGLRenderTarget | null = null;
  /** Down in the streets the far land and the sky are nearly all behind houses, yet at full quality
   *  they were two fifths of the frame: drawn first at half the size instead, and laid in as the backdrop. */
  private backdrop() {
    const low = !viewUp.far; if (!this.far || !this.farPass || !this.composer) return;
    this.farPass.enabled = !low; if (this.mainPass) this.mainPass.clear = low;   // (three.js clears the depth alone before it turns to this pass's own picture: with no far pass before it, that cleared the wrong one)
    if (!low) { this.scene.background = null; return; }
    const r = this.renderer, t = (this.composer as unknown as { renderTarget1: THREE.WebGLRenderTarget }).renderTarget1, w = Math.max(1, t.width >> 1), h = Math.max(1, t.height >> 1);
    this.farRT ??= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); if (this.farSmooth && !this.farRT.samples) { this.farRT.samples = 4; this.farRT.dispose(); } if (this.farRT.width !== w || this.farRT.height !== h) this.farRT.setSize(w, h);
    const o = r.getRenderTarget(), nu = r.shadowMap.needsUpdate, au = r.shadowMap.autoUpdate, ac = r.autoClear; r.shadowMap.needsUpdate = r.shadowMap.autoUpdate = false; r.autoClear = true;
    r.setRenderTarget(this.farRT); r.render(this.far, this.farCam); r.setRenderTarget(o); r.shadowMap.needsUpdate = nu; r.shadowMap.autoUpdate = au; r.autoClear = ac;
    this.scene.background = this.farRT.texture;
  }

  render() {
    if (this.far) {
      const c = this.camera, f = this.farCam;
      f.position.copy(c.position); f.quaternion.copy(c.quaternion); this.dome?.position.copy(c.position); f.fov = c.fov; f.aspect = c.aspect; f.near = this.farNear; f.far = 400000; f.updateProjectionMatrix(); f.updateMatrixWorld();   // (a nearer near-plane makes the far layers fight: flicker)
    }
    if (this.composer) {
      if (FAST) { this.targets(); this.backdrop(); }
      if (AAA) { this.renderer.toneMappingExposure = aaaTone.expose; if (this.paint && !this.graded) { this.paint.uniforms.sat.value = aaaTone.sat; this.paint.uniforms.con.value = aaaTone.con; } }
      if (this.ao && this.aoFromDepth) {   // the depth the game's pass draws into this frame (the composer's buffers take turns)
        const t = (this.composer as unknown as { readBuffer: THREE.WebGLRenderTarget }).readBuffer.depthTexture;
        if (t && t !== this.aoDepth) { this.aoDepth = t; this.ao.setGBuffer(t, undefined); }
      }
      this.composer.render(); return;
    }
    if (!this.far) { this.renderer.render(this.scene, this.camera); return; }
    const r = this.renderer, ac = r.autoClear;
    r.autoClear = false; r.clear(); r.render(this.far, this.farCam); r.clearDepth(); r.clippingPlanes = this.clip; r.render(this.scene, this.camera); r.clippingPlanes = []; r.autoClear = ac;
  }
}
