// 18th June Road, a trial of its own (localhost only: this page is not part of the built site). Real outlines, storeys and road;
// everything else made in code. ?view=west|church|shops|square|saddle  ?light=eve|noon  ?w=&h= for a still.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { buildLight, HOURS } from './light';
import { Kit, materials, O, P, LEN } from './kit';
import { house } from './fronts';
import { buildRoad } from './road';
import { SQ } from './square';
import { dress } from './dress';
import { leafMaterial } from './trees';
import { onLine } from '../entities/rideFlag';
import { fetchSkins, keepSkins, setAniso } from './tex';
import { Slim } from './slim';
import { Ride } from './ride';

const q = new URLSearchParams(location.search), t0 = performance.now(), H = HOURS[q.get('light') ?? 'late'];
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); setAniso(renderer.capabilities.getMaxAnisotropy()); document.body.appendChild(renderer.domElement);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = H.expose; renderer.info.autoReset = false;
let sharp = 1; const RIDING = q.has('ride'); let slim: Slim | null = null, ride: Ride | null = null;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.08, 1500);

const VIEWS: Record<string, { s: number; q: number; y: number; to: [number, number, number]; fov: number; mid: number }> = {
  west: { s: 100, q: 1.6, y: 1.55, to: [170, 0.2, 2.6], fov: 56, mid: 140 },          // down the road, into the evening sun
  church: { s: 178, q: 1.4, y: 1.6, to: [60, 0, 3.6], fov: 50, mid: 140 },        // back up it, sun behind you
  shops: { s: 121, q: -3.6, y: 1.6, to: [139, 8, 2.9], fov: 52, mid: 135 },          // across at the shops
  square: { s: 0, q: 2.2, y: 1.55, to: [-20, 0, 4.2], fov: 56, mid: -62 },
  high: { s: 60, q: 0, y: 17, to: [150, 0, 1], fov: 55, mid: 120 },
};
const V = VIEWS[q.get('view') ?? 'west'], at = P(V.s, V.q), to = P(V.to[0], V.to[1]); camera.position.set(at.x, V.y, at.z); camera.fov = V.fov; camera.lookAt(to.x, V.to[2], to.z);

const mark = (w: string) => console.info('MARK', w, Math.round(performance.now() - t0));
async function build() { mark('start'); await fetchSkins();
  const d = await (await fetch('/data/panjim.json')).json(), T = 20, m = P(V.mid, 0), light = buildLight(scene, renderer, H, RIDING ? new THREE.Vector3(-75, 0, 55) : new THREE.Vector3(m.x, 0, m.z), RIDING ? 185 : 75); if (RIDING) { const s = light.sun.shadow; light.sun.position.addScaledVector(light.dir, 100); s.camera.far = 560; s.mapSize.set(8192, 8192); }
  mark('light'); const kit = new Kit(materials()), outlines: [number, number][][] = [];
  mark('materials'); for (const [f, storeys] of d.b as [number[], number][]) { const p: [number, number][] = []; for (let i = 0; i < f.length; i += 2) p.push([f[i] * T, f[i + 1] * T]); if (p.length > 3 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); const D = Math.min(...p.map(a => onLine(...a).d)); if (D > 130) continue; const l = d.lm.find((q2: any) => q2.name === 'church')?.at[0]; if (l && Math.hypot(p[0][0] - l[0] * T, p[0][1] - l[1] * T) < 45) continue; outlines.push(p); const near = p.some(([x, z]) => { const X = x - O[0], Z = z - O[1] - 6, t2 = X * 0.9948 + Z * 0.1021, q2 = -X * 0.1021 + Z * 0.9948; return t2 > 0 && t2 < 125 && Math.abs(q2) < 45; }); house(kit, p, Math.max(1, storeys), D > 26 && !near); }
  buildRoad(kit, d, outlines); mark('houses'); scene.add(kit.build()); mark('kit'); await dress(scene, d, outlines, H); mark('dress'); void keepSkins();
  if (RIDING) { slim = new Slim(scene); await slim.build(); mark('slim'); slim.update(camera, 0, true); renderer.setRenderTarget(rt); const made = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); await made; mark('compiled ' + renderer.info.programs?.length); renderer.shadowMap.needsUpdate = true; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); mark('shadows'); ride = new Ride(scene, camera, renderer, d, outlines, slim, (q.get('scooter') ?? 'activa') as any); mark('ride'); }
  void LEN; void O; void light;
}
const GRADE = { uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uPx; varying vec2 vUv; float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; vec3 b = (texture2D(tDiffuse, vUv + vec2(uPx.x, 0)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0)).rgb + texture2D(tDiffuse, vUv + vec2(0, uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0, uPx.y)).rgb) * 0.25; c += (c - b) * 0.25;
    float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 1.24); c = mix(c, c * c * (3.0 - 2.0 * c), 0.42); c *= mix(vec3(0.97, 0.99, 1.05), vec3(1.03, 1.0, 0.95), smoothstep(0.1, 0.7, l));
    vec2 v = vUv - 0.5; c *= 1.0 - 0.42 * dot(v, v); c += (h(mod(gl_FragCoord.xy, 977.0) * 0.731) - 0.5) * 0.014; gl_FragColor = vec4(c, 1.0); }` };

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(renderer, rt), ao = new GTAOPass(scene, camera, 4, 4), grade = new ShaderPass(GRADE);
comp.addPass(new RenderPass(scene, camera)); ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 16 }); ao.updatePdMaterial({ samples: 12, rings: 2, radius: 5 }); ao.blendIntensity = 0.95; { // the soft-shading pass draws the scene's shapes again: leaves there keep their cut-outs too, so what stands behind them does not show through
  const plain = (ao as any).normalMaterial as THREE.Material, cut = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending }); cut.defines = { USE_UV: '' }; cut.onBeforeCompile = sh => { sh.uniforms.uLeaf = { value: leafMaterial().map }; sh.fragmentShader = sh.fragmentShader.replace('uniform float opacity;', 'uniform float opacity; uniform sampler2D uLeaf;').replace('#include <normal_fragment_begin>', 'if (texture2D(uLeaf, vUv).a < 0.4) discard;\nvec3 normal = vec3(0.0, 0.0, 1.0);').replace('#include <normal_fragment_maps>', ''); };
  (ao as any).renderOverride = (r: THREE.WebGLRenderer, _m: THREE.Material, target: THREE.WebGLRenderTarget) => { const was = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>(), auto = r.shadowMap.autoUpdate, env = scene.environment; scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { was.set(m, m.material); if (m.name === 'sky' || m.userData.noAO) m.visible = false; m.material = m.material === leafMaterial() ? cut : plain; } }); r.shadowMap.autoUpdate = false; scene.environment = null; r.setRenderTarget(target); const c = new THREE.Color(), a = r.getClearAlpha(); r.getClearColor(c); r.setClearColor(0x7777ff, 1); r.clear(); r.render(scene, camera); r.setClearColor(c, a); r.shadowMap.autoUpdate = auto; scene.environment = env; was.forEach((mt, m) => { m.material = mt; if (m.name === 'sky' || m.userData.noAO) m.visible = true; }); };
}
if (RIDING) { // the soft shading from the picture's own depth, at half size: the street is not drawn a second time for it
  rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); comp.renderTarget2.depthTexture = rt.depthTexture.clone(); ao.setGBuffer(rt.depthTexture); ao.updateGtaoMaterial({ samples: 8 }); ao.updatePdMaterial({ samples: 8 }); const was = ao.render.bind(ao), sz = ao.setSize.bind(ao);
  ao.setSize = (w: number, h: number) => sz(Math.ceil(w / 2), Math.ceil(h / 2)); ao.render = ((r: THREE.WebGLRenderer, w: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, dt: number, m: boolean) => { (ao as any).gtaoMaterial.uniforms.tDepth.value = b.depthTexture; (ao as any).pdMaterial.uniforms.tDepth.value = b.depthTexture; was(r, w, b, dt, m); }) as any;
}
if (q.get('ao') !== '0') comp.addPass(ao);
const glow = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.16, 0.7, 1.1); comp.addPass(glow); comp.addPass(new OutputPass()); comp.addPass(grade);
function size() { const w = Number(q.get('w')) || innerWidth, h = Number(q.get('h')) || innerHeight, r = (Number(q.get('r')) || 1) * (RIDING ? sharp : 1); renderer.setPixelRatio(r); renderer.setSize(w, h); comp.setPixelRatio(r); comp.setSize(w, h); grade.uniforms.uPx.value.set(1 / w / r, 1 / h / r); camera.aspect = w / h; camera.updateProjectionMatrix(); }
size(); addEventListener('resize', size);

const keys = new Set<string>(); addEventListener('keydown', e => keys.add(e.key.toLowerCase())); addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
/** At least thirty pictures a second: when it falls short, one thing less at a time, sharpness last. */
const LESS: [string, () => void][] = [['edges a little less smooth', () => edges(2)], ['no glow round bright things', () => { glow.enabled = false; }], ['trees and vehicles coarser', () => { coarse = 1; }], ['no soft shading in corners', () => { ao.enabled = false; }], ['a little less sharp', () => { sharp = 0.85; size(); }], ['less sharp', () => { sharp = 0.72; size(); }], ['edges not smoothed', () => edges(0)], ['least sharp', () => { sharp = 0.6; size(); }]];
let level = 0, coarse = 0, count = 0, span = 0; function edges(n: number) { for (const t of [comp.renderTarget1, comp.renderTarget2]) { t.samples = n; t.dispose(); } }
function lower() { if (level < LESS.length) { console.info('less detail:', LESS[level][0]); LESS[level++][1](); } }
function pace(dt: number) { if (!live || document.hidden || dt > 1) { count = span = 0; return; } count++; span += dt; if (span < 1.6) return; const each = span / count; count = span = 0; if (skip > 0) { skip--; return; } if (each > 1 / 29) { lower(); skip = 1; } } let skip = 2;
let yaw = Math.atan2(to.x - at.x, to.z - at.z), last = 0; const live = !q.has('still');
/** Drawing no faster than this keeps a laptop cool: flat out it overheats in a minute and then everything crawls. */
  const CAP = Number(new URLSearchParams(location.search).get('cap') ?? 40);
  function frame(now = 0) { if (live && ride && now - last < 1000 / CAP - 3) { requestAnimationFrame(frame); return; } const real = (now - last) / 1000, dt = Math.min(ride ? 0.15 : 0.05, real); last = now; if (ride) { ride.step(dt, coarse); pace(real); } else if (keys.size) { yaw += ((keys.has('a') ? 1 : 0) - (keys.has('d') ? 1 : 0)) * dt * 1.6; const v = ((keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0)) * dt * 7; camera.position.x += Math.sin(yaw) * v; camera.position.z += Math.cos(yaw) * v; camera.lookAt(camera.position.x + Math.sin(yaw), camera.position.y + 0.02, camera.position.z + Math.cos(yaw)); }
  renderer.info.reset(); comp.render(); if (live) requestAnimationFrame(frame); }
if ((q.get('view') ?? '') === 'square') { const [x, z] = SQ(50, -1.0), [u, w] = SQ(200, 1.5); camera.position.set(x, 1.8, z); camera.fov = 40; camera.updateProjectionMatrix(); camera.lookAt(u, 8, w); }
const J = (window as any).JUNE = { comp, scene, camera, renderer, THREE, P, frame, ready: false, get ride() { return ride; }, get slim() { return slim; }, get level() { return level; }, lower, error: '', ms: 0, tris: 0, look(s: number, k: number, y: number, s2: number, k2: number, y2: number, fov: number) { const a = P(s, k), b = P(s2, k2); camera.position.set(a.x, y, a.z); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(b.x, y2, b.z); } };
build().then(() => { frame(); J.tris = renderer.info.render.triangles; J.ready = true; J.ms = performance.now() - t0; }).catch(e => { J.error = String(e?.stack ?? e); console.error(e); });
