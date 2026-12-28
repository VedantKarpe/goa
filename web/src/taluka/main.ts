// All of Goa to ride, a part at a time (areas.ts), in 18th June Road's look (opened from the town, systems/realRide.ts, or by itself). Real roads, outlines,
// storeys and hills; shop fronts, colours and people made up. ?at=oldgoa (see places.ts)  ?scooter=  ?cap=  ?still for pictures.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Sky, Rain, WEATHERS } from './sky';
import { Lamps } from './lamps';
import { Birds } from './birds';
import { Sound } from './sound';
import { MiniMap } from './map';
import { fetchSkins, keepSkins, paintAhead, setAniso } from '../june/tex';
import { missed, noteCuts, readCuts } from '../june/slim';
import { get, unzip } from '../june/unzip';
import { MeshoptSimplifier } from 'meshoptimizer';
import { fetchLimbs } from './walk';
import CUTS from './cuts.binz?url';
import { AREA, Land, type Index } from './land';
import { AREAS, onward, type Area } from './areas';
import { water } from './mats';
import { Grass, Props } from './props';
import { Sights } from './sights';
import { World } from './world';
import { Ride } from './ride';
import { Rules } from './rules';
import { Street, type StreetData } from './street';
import { placesIn, PLACES as TISWADI, type Place } from './places';

const q = new URLSearchParams(location.search), t0 = performance.now(), live = !q.has('still'), TOUCH = matchMedia('(pointer: coarse)').matches, PHONE = q.has('phone') || (TOUCH && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)), CAP = Number(q.get('cap') ?? (PHONE ? 31 : 40)), BASE = '/' + AREA.base;
let PLACES: Place[] = TISWADI;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); setAniso(renderer.capabilities.getMaxAnisotropy()); document.body.appendChild(renderer.domElement);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.08, 6000), mark = (w: string) => console.info('MARK', w, Math.round(performance.now() - t0));
const GRADE = { uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uPx; varying vec2 vUv; float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; vec3 b = (texture2D(tDiffuse, vUv + vec2(uPx.x, 0)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0)).rgb + texture2D(tDiffuse, vUv + vec2(0, uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0, uPx.y)).rgb) * 0.25; c += (c - b) * 0.25;
    float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 0.9); c = c + 0.014 * (1.0 - l); c *= mix(vec3(0.98, 0.995, 1.03), vec3(1.015, 1.0, 0.98), smoothstep(0.1, 0.7, l));
    vec2 v = vUv - 0.5; c *= 1.0 - 0.25 * dot(v, v); c += (h(mod(gl_FragCoord.xy, 977.0) * 0.731) - 0.5) * 0.014; gl_FragColor = vec4(c, 1.0); }` };
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(renderer, rt), ao = new GTAOPass(scene, camera, 4, 4), grade = new ShaderPass(GRADE);
comp.addPass(new RenderPass(scene, camera)); ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 8 }); ao.updatePdMaterial({ samples: 8, rings: 2, radius: 5 }); ao.blendIntensity = 0.95; { const g = (ao as any).gtaoMaterial as THREE.ShaderMaterial, was = 'ao = pow(ao, scale);'; if (g.fragmentShader.includes(was)) g.fragmentShader = g.fragmentShader.replace(was, was + ' ao = mix(ao, 1.0, smoothstep(22.0, 60.0, -viewPos.z));'); else console.warn('corner shading not eased off'); }   // (far off it only shimmers)
{ rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); comp.renderTarget2.depthTexture = rt.depthTexture.clone(); ao.setGBuffer(rt.depthTexture); const was = ao.render.bind(ao), sz = ao.setSize.bind(ao); ao.setSize = (w: number, h: number) => sz(Math.ceil(w / 2), Math.ceil(h / 2)); ao.render = ((r: THREE.WebGLRenderer, w: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, dt: number, m: boolean) => { (ao as any).gtaoMaterial.uniforms.tDepth.value = b.depthTexture; (ao as any).pdMaterial.uniforms.tDepth.value = b.depthTexture; was(r, w, b, dt, m); }) as any; }
if (q.get('ao') !== '0') comp.addPass(ao); const glow = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.16, 0.7, 1.1); comp.addPass(glow); comp.addPass(new OutputPass()); comp.addPass(grade);
let sharp = 1, seenW = 0, seenH = 0; function size() { seenW = innerWidth; seenH = innerHeight; const w = Number(q.get('w')) || innerWidth, h = Number(q.get('h')) || innerHeight, r = (Number(q.get('r')) || (PHONE ? Math.min(1.6, devicePixelRatio || 1) : 1)) * sharp;   /* a phone's points are three pixels wide */ renderer.setPixelRatio(r); renderer.setSize(w, h); comp.setPixelRatio(r); comp.setSize(w, h); grade.uniforms.uPx.value.set(1 / w / r, 1 / h / r); camera.aspect = w / h; camera.updateProjectionMatrix(); } size(); addEventListener('resize', size);

/** At least thirty pictures a second: when it falls short, one thing less at a time, sharpness last. */
const LESS: [string, () => void][] = [['moving shadows drawn less often', () => { J.casts = 3; }], ['edges a little less smooth', () => edges(2)], ['no glow round bright things', () => { glow.enabled = false; }], ['full houses nearer only', () => { if (world) world.reach.chunk = 70; }], ['trees and vehicles coarser', () => { coarse = 1; }], ['no grass blades', () => grass.show(false)], ['no soft shading in corners', () => { ao.enabled = false; }], ['a little less sharp', () => { sharp = 0.85; size(); }], ['less sharp', () => { sharp = 0.72; size(); }], ['edges not smoothed', () => edges(0)], ['least sharp', () => { sharp = 0.6; size(); }]];
let level = 0, coarse = 0, count = 0, span = 0, skip = 3; function edges(n: number) { for (const t of [comp.renderTarget1, comp.renderTarget2]) { t.samples = n; t.dispose(); } }
function lower() { if (level < LESS.length) { console.info('less detail:', LESS[level][0]); LESS[level++][1](); } }
function pace(dt: number) { if (!live || document.hidden || dt > 1) { count = span = 0; return; } count++; span += dt; if (span < 1.6) return; const each = span / count; count = span = 0; if (skip > 0) { skip--; return; } if (each > 1 / 29) { lower(); skip = 1; } }

let grass: Grass, sights: Sights, world: World | null = null, ride: Ride | null = null, props: Props, sea: THREE.Mesh, sun: THREE.DirectionalLight, dir: THREE.Vector3, sea2: THREE.ShaderMaterial, sky: Sky, rain: Rain, lamps: Lamps, birds: Birds, sound: Sound, map: MiniMap, turned = false, last = 0, moving = false;
const J = (window as any).TIS = { comp, scene, camera, renderer, THREE, AREA, get PLACES() { return PLACES; }, ready: false, error: '', ms: 0, get world() { return world; }, get ride() { return ride; }, get props() { return props; }, get level() { return level; }, get sky() { return sky; }, get sound() { return sound; }, get map() { return map; }, when, uncap: () => { free = true; }, missed, casts: 1, get coarse() { return coarse; }, lower, frame, go: (p: string | Place) => go(typeof p === 'string' ? PLACES.find(o => o.id === p)! : p), look, fill, shadows: 0, shadeTick: 0, shade: () => shadows(true) };

// ---- shadows: one picture from the sun of what stands within reach, drawn again when you have moved on
let free = false; const REACH = 115, casters = new THREE.Scene(), blind = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1), dot = new THREE.WebGLRenderTarget(1, 1), shadowAt = new THREE.Vector3(1e9, 0, 0); casters.matrixWorldAutoUpdate = false; blind.position.set(0, 9000, 0); blind.lookAt(0, 9999, 1); blind.updateMatrixWorld(true); let since = 0;
function shadows(force = false) {
  const W = world!, c = camera.position, ahead = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld).setY(0).normalize(), mid = new THREE.Vector3(c.x, 0, c.z).addScaledVector(ahead, REACH * 0.55); mid.y = W.land.h(mid.x + W.ox, mid.z + W.oz); since++; const far = mid.distanceTo(shadowAt); if (!force && !(far > 24 || (W.changed && since > 25))) return false; W.changed = false; since = 0; shadowAt.copy(mid);
  const tx = REACH * 2 / sun.shadow.mapSize.x, r = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), u = new THREE.Vector3().crossVectors(dir, r), a = Math.round(mid.dot(r) / tx) * tx, b = Math.round(mid.dot(u) / tx) * tx, d = mid.dot(dir); mid.set(0, 0, 0).addScaledVector(r, a).addScaledVector(u, b).addScaledVector(dir, d); sun.target.position.copy(mid); sun.position.copy(mid).addScaledVector(dir, 230); sun.updateMatrixWorld(true); sun.target.updateMatrixWorld(true);
  props.update(W.groups(), camera, W.ox, W.oz, 1, REACH * 1.45); casters.children = [sun, ...W.root.children.filter(o => (o as THREE.Mesh).castShadow || o.userData.sight), props.holder]; const was = renderer.getRenderTarget(); for (const o of props.holder.children) o.frustumCulled = true; renderer.shadowMap.needsUpdate = true; const auto = renderer.autoClear; renderer.setRenderTarget(dot); renderer.render(casters, blind); renderer.info.render.frame++; /* (else three.js takes the lists of trees and vehicles as sent already, and the street is drawn with the shadows' own) */ renderer.setRenderTarget(was); renderer.autoClear = auto; for (const o of props.holder.children) o.frustumCulled = false; J.shadows++; return true;
}
let asked = 0; const next = () => { cancelAnimationFrame(asked); asked = requestAnimationFrame(frame); };
/** Now and then a browser stops asking for pictures, and the ride stood still for good: after a second and a half without one, ask again. */
setInterval(() => { const t = performance.now(); if (!live || !ride || moving || document.hidden || !last || Math.abs(t - last) < 1500) return; console.warn('ride: no picture for', Math.round(t - last), 'ms; asked again'); last = 0; frame(t); }, 700);
function frame(now = 0) {
  if (live && ride && !free && now >= last && now - last < 1000 / CAP - 3) { next(); return; } const real = (now - last) / 1000, dt = Math.min(0.15, real); last = now; if (innerWidth !== seenW || innerHeight !== seenH) size(); renderer.info.reset(); const W = world!;
  if (ride && !moving && live) { ride.step(dt, coarse); const b = ride.bike; W.live(dt, b.x, b.z, ride.height0, b.h, b.v); sound.off = ride.off; sound.update(dt, W, sky, b.x, b.z, b.h, b.v, ride.gas, bells); map.update(now, b.x, b.z, b.h, b.v, ride.road); pace(real); W.want(b.x, b.z); if (++over % 20 === 0) crossing(); } if (ride && W.settle(camera.position.x + W.ox, camera.position.z + W.oz)) { ride.step(0, coarse, false); shadowAt.x = 1e9; }
  if (ride && live) { grass.update(W, ride.bike.x + Math.cos(ride.bike.h) * 14, ride.bike.z + Math.sin(ride.bike.h) * 14, false); sights.update(ride.bike.x, ride.bike.z); } W.upload(); if (sky.update(dt)) turned = true; air(dt); if (shadows(turned || (J.casts > 0 && J.shadeTick++ % J.casts === 0 && sky.sun.intensity > 0.3))) turned = false; draw(now); if (live) next();
}
const bells: [number, number][] = []; let over = 0;
/** On into another part of Goa: the page opens again there, at this spot, speed and hour. */
function move(a: Area, at: Record<string, string>) {
  if (moving) return; moving = true; const w = document.getElementById('wait')!; w.textContent = `Riding on to ${a.name}, patrao…`; w.style.opacity = '1'; const u = new URL(location.href), s = Object.entries(WEATHERS).find(([, v]) => v === sky.weather)?.[0]; for (const k of ['x', 'z', 'face', 'v', 'behind', 'at', 'area']) u.searchParams.delete(k);
  for (const [k, v] of Object.entries({ area: a.key, hour: sky.hour.toFixed(2), weather: s ?? 'clear', ...at })) u.searchParams.set(k, v); setTimeout(() => location.replace(u.href), 250);
}
/** Well over the line into the next part? Not from a bridge, while there is ground left to ride on. */
function crossing() { const b = ride!.bike, a = onward(AREA, b.x, b.z); if (!a) return; const g = AREA.grid, left = Math.min(b.x - g[0], b.z - g[1], g[0] + g[2] * 1280 - b.x, g[1] + g[3] * 1280 - b.z); if (left > 480 && world!.decks.some(d => d.at(b.x, b.z, -1) !== null)) return; move(a, { x: b.x.toFixed(1), z: b.z.toFixed(1), face: b.h.toFixed(3), v: b.v.toFixed(1), ...(b.first ? {} : { behind: '1' }) }); }
/** The hour's light on the sea, the lamps, the rain and the eye. */
function air(dt: number) { const W = world!, u = sea2.uniforms, r = ride?.holder.visible ? ride : null, c = camera.position; renderer.toneMappingExposure = sky.expose * (0.94 + 0.36 * sky.now.night); u.uHaze.value = (scene.fog as THREE.FogExp2).density; u.uBright.value = sky.u.uDay.value; u.uS.value.copy(sky.sun.color).multiplyScalar(Math.min(1, sky.sun.intensity / 8)); const f = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld); if (r) lamps.update(W, sky.now.night, r.bike.x, r.height0, r.bike.z, r.bike.h, W.life.cars, true); else lamps.update(W, sky.now.night, c.x + W.ox, c.y - 1.2, c.z + W.oz, Math.atan2(f.z, f.x), W.life.cars, false); birds.update(dt, c.x + W.ox, c.z + W.oz, W.ox, W.oz, (x, z) => W.land.h(x, z), Math.max(0, 1 - sky.now.night * 1.6) * (1 - Math.min(1, sky.now.rain * 1.3))); rain.update(sky, camera, dt, W.ox, W.oz, (x, z) => W.land.h(x, z)); }
/** For pictures and the menu: this hour, this weather, at once. */
function when(hour: number, weather = 'clear') { sky.hour = hour; sky.weather = WEATHERS[weather]; sky.settle(); sky.update(0); turned = true; }
function draw(now: number) { const W = world!; props.update(W.groups(), camera, W.ox, W.oz, coarse); sea2.uniforms.uT.value = now / 1000; sea.position.set(camera.position.x, 0, camera.position.z); sea2.uniforms.uOff.value.set(W.ox % 8192, W.oz % 8192); for (const b of W.blocks.values()) for (const m of b.meshes) if (m.userData.many) { const p = m.userData.at, d = Math.hypot(p[0] + 640 - camera.position.x - W.ox, p[1] + 640 - camera.position.z - W.oz); (m.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.ceil(m.userData.many * (d < 1100 ? 1 : Math.max(0.35, 1100 / d))); } comp.render(); }
/** Everything wanted round a point, all of it, before going on. */
async function fill(x: number, z: number, near = false) { const W = world!, was = W.reach; if (near) W.reach = { cell: 200, chunk: 60, far: 900 }; for (let quiet = 0; quiet < 3;) { W.want(x, z, true); W.upload(4e5); await new Promise(r => setTimeout(r, 12)); quiet = W.waiting ? 0 : quiet + 1; if (W.errors.length > 8) throw new Error(W.errors[0]); } W.reach = was; }
/** For pictures: the eye at (x, z) in the map's metres, `up` above the ground, looking `yaw` round and `pitch` up. */
async function look(x: number, z: number, up: number, yaw: number, pitch = 0, fov = 58) { const W = world!; W.settle(x, z); await fill(x, z); camera.position.set(x - W.ox, W.land.h(x, z) + up, z - W.oz); camera.fov = fov; camera.updateProjectionMatrix(); camera.up.set(0, 1, 0); camera.lookAt(camera.position.x + Math.cos(yaw), camera.position.y + Math.tan(pitch), camera.position.z + Math.sin(yaw)); camera.updateMatrixWorld(true); if (ride) ride.holder.visible = false; grass.update(W, x + Math.cos(yaw) * 14, z + Math.sin(yaw) * 14, true); await sights.update(x, z); W.life.fresh(x, z, -99, yaw); W.live(0.01, x, z, -99, yaw, 0); for (let i = 0; i < 12; i++) air(0.06); renderer.info.reset(); shadows(true); draw(5000); map.update(1e9, x, z, yaw, 0, W.roadAt(x, z)?.n ?? ''); }
let noRoad = false;
async function go(p: Place) { moving = true; const w = document.getElementById('wait')!; w.style.opacity = '1'; w.textContent = p.name; world!.settle(p.x, p.z); await fill(p.x, p.z, true); noRoad = !ride!.start(p); if (noRoad) console.warn('no road free at', p.id); await sights.update(p.x, p.z); grass.update(world!, p.x, p.z, true); ride!.holder.visible = true; ride!.step(0.001, 0, false); { const b = ride!.bike; world!.life.fresh(b.x, b.z, ride!.height0, b.h); } shadowAt.x = 1e9; moving = false; skip = 4; w.style.opacity = '0'; }

/** The menu's upper part: the hour, the weather, sound; and the keys for them. */
function extras(menu: HTMLElement) {
  const box = document.createElement('div'); box.className = 'extras'; box.innerHTML = '<label><span id="clock"></span><input id="hour" type="range" min="0" max="24" step="0.05" aria-label="Time of day"></label><div class="row" id="sky"></div>'; menu.prepend(box); const S = box.querySelector('input')!, C = box.querySelector('#clock')!, R = box.querySelector('#sky')!, row: HTMLButtonElement[] = [];
  const show = () => { C.textContent = sky.clock; if (document.activeElement !== S) S.value = String(sky.hour); for (const b of row) b.classList.toggle('on', b.dataset.k ? WEATHERS[b.dataset.k] === sky.weather : sound.on); }; for (const [k, w] of Object.entries(WEATHERS)) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = w.name; b.onclick = () => { sky.weather = w; b.blur(); show(); }; row.push(b); R.append(b); } const m = document.createElement('button'); m.textContent = 'Sound'; m.onclick = () => { sound.toggle(); m.blur(); show(); }; row.push(m); R.append(m); S.oninput = () => { sky.hour = Number(S.value) % 24; turned = true; show(); }; S.onchange = () => S.blur(); setInterval(show, 500); show();
  addEventListener('keydown', e => { if (e.repeat) return; const k = e.key.toLowerCase(); if (k === 't') { sky.hour = (Math.floor(sky.hour) + 1) % 24; turned = true; } if (k === 'n') { menu.style.display = 'none'; map.toggle(); } if (k === 'k') sound.toggle(); if (k === 'h') sound.press(true); }); addEventListener('keyup', e => { if (e.key.toLowerCase() === 'h') sound.press(false); }); addEventListener('blur', () => sound.press(false));
}

/** Opened over the town (systems/realRide.ts): getting off, by the button or F, goes back there. */
const OVER = q.has('over') && parent !== window;
function tellTown(m: object) { parent.postMessage(m, location.origin); }
/** On a touch screen: the horn, the view, and places, time and weather. */
function touchButtons() {
  const box = document.createElement('div'), css = 'font:600 15px system-ui;color:#fff;background:#000a;border:0;border-radius:22px;min-width:78px;min-height:44px;padding:0 14px;touch-action:none'; box.id = 'pads'; document.body.append(box);
  const at = () => { box.style.cssText = `position:fixed;right:${innerWidth > innerHeight ? 164 : 14}px;bottom:${innerWidth > innerHeight ? '18px' : '31%'};display:flex;flex-direction:${innerWidth > innerHeight ? 'row' : 'column'};gap:10px;z-index:4`; }; at(); addEventListener('resize', at);
  const add = (t: string, f: () => void) => { const b = document.createElement('button'); b.textContent = t; b.style.cssText = css; b.onclick = f; box.append(b); return b; };
  const h = add('Horn', () => {}); h.onpointerdown = e => { h.setPointerCapture(e.pointerId); sound.press(true); }; h.onpointerup = h.onpointercancel = () => sound.press(false); add('View', () => ride?.swapView()); add('Menu', () => ride?.onMenu());
}
function offButton() {
  const two = document.createElement('button'); two.textContent = TOUCH ? '3D view' : '3D view (G)'; two.style.cssText = 'position:fixed;left:16px;top:62px;z-index:6;font:600 15px system-ui;color:#fff;background:#000a;border:0;border-radius:10px;padding:9px 16px;cursor:pointer'; document.body.append(two);
  const b = document.createElement('button'); b.textContent = TOUCH ? 'Get off' : 'Get off (F)'; b.style.cssText = 'position:fixed;left:16px;top:14px;z-index:6;font:600 15px system-ui;color:#fff;background:#000a;border:0;border-radius:10px;padding:9px 16px;cursor:pointer'; document.body.append(b);
  const off = (riding: boolean) => { const r = ride?.bike; if (J.ready && r) tellTown({ vg: 'ride-off', x: r.x, z: r.z, h: r.h, min: sky.hour * 60, riding }); }; b.onclick = () => off(false); two.onclick = () => off(true); addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (!e.repeat && (k === 'f' || k === 'g')) off(k === 'g'); });
}

async function start() {
  mark('start'); props = new Props(); props.fetch(); fetchLimbs(); const skins = fetchSkins().then(() => paintAhead(['bark', 'asphalt', 'plaster', 'slabs', 'pavers', 'tiles', 'soil', 'concrete'], PHONE ? 2 : 3)).then(() => mark('surfaces')), sums = q.has('cuts') ? void ((window as any).CUTS = noteCuts()) : unzip(CUTS).then(readCuts).catch(e => console.warn('cuts: worked out here', e));
  const [idx, gb, st] = await Promise.all([get(BASE + 'index.json').then(r => r.json()) as Promise<Index>, unzip(BASE + 'ground.bin'), get(BASE + 'street.json').then(r => r.json()) as Promise<StreetData>, AREA === AREAS[0] ? 0 : placesIn(AREA).then(p => { PLACES = p; }), sums, MeshoptSimplifier.ready]); mark('data');
  sky = new Sky(scene, renderer, REACH); sun = sky.sun; dir = sky.drawn; if (q.has('hour')) sky.hour = Number(q.get('hour')); if (q.has('pace')) sky.pace = Number(q.get('pace')); sky.weather = WEATHERS[q.get('weather') ?? ''] ?? WEATHERS.clear; sky.settle(); sky.update(0); mark('sky');
  const here = q.has('x') && q.has('z') ? { id: 'here', name: 'Getting the scooter out, patrao…', x: Number(q.get('x')), z: Number(q.get('z')), h: Number(q.get('face') ?? 0) } : null, first: Place = here ?? PLACES.find(p => p.id === q.get('at')) ?? PLACES[0] ?? { id: 'middle', name: AREA.name, x: (AREA.own[0] + AREA.own[2]) / 2, z: (AREA.own[1] + AREA.own[3]) / 2 };
  // the streets are built beside all the rest: between one thing and the next, more of them are asked for and taken in
  let sent = 0; const ready = (o: THREE.Object3D) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.compile(o, camera, scene); renderer.setRenderTarget(was); };   // (told early what will be drawn, the graphics card gets it ready meanwhile)
  const breathe = async () => { for (const c = props.holder.children; sent < c.length; sent++) ready(c[sent]); if (world) { world.want(first.x, first.z, true); world.upload(4e5); } await new Promise(r => setTimeout(r)); };
  scene.add(props.holder); const lean = props.parked(0.12, breathe); await skins; props.trees(); props.photograph(renderer); mark('trees'); const land = new Land(gb, idx.step); land.river(idx.quay); world = new World(scene, land, idx, props, gb, BASE, PHONE ? 2 : 3); world.life.street = new Street(world, st); grass = new Grass(scene); sights = new Sights(world); mark('world'); void keepSkins();
  for (const s of sights.all) if (['church', 'secathedral', 'bomjesus'].includes(s.file)) bells.push([s.x, s.z]); rain = new Rain(scene); lamps = new Lamps(scene); birds = new Birds(scene); sea2 = water(sky.u as any, 0.0015, sky.u.uLow.value, sky.u.uWarm.value, new THREE.Color()); world.lakes = sea2; sea = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000, 8, 8).rotateX(-Math.PI / 2), sea2); sea.frustumCulled = false; sea.name = 'water'; scene.add(sea);
  { const near = world.reach; world.reach = { cell: 200, chunk: 60, far: 900 }; world.deep = 4; world.settle(first.x, first.z); ready(world.samples()); ready(scene); await breathe(); await lean; mark('parked'); await props.others(breathe); await breathe(); world.reach = near; } mark('things');
  ride = new Ride(scene, camera, renderer, world, (q.get('scooter') ?? 'activa') as any); const menu = document.getElementById('menu')!; const list = document.createElement('div'); list.className = 'list'; for (const p of PLACES) { const b = document.createElement('button'); b.textContent = p.name; b.onclick = () => { menu.style.display = 'none'; b.blur(); void go(p); }; list.append(b); } menu.append(list); { const h = document.createElement('label'), l = document.createElement('div'); h.textContent = 'Other parts of Goa'; l.className = 'list'; for (const a of AREAS) if (a !== AREA) { const b = document.createElement('button'); b.textContent = a.name; b.onclick = () => { menu.style.display = 'none'; move(a, {}); }; l.append(b); } menu.append(h, l); } sound = new Sound(q.get('scooter') ?? 'activa'); world.life.onHonk = (x, z, k) => sound.honk(x, z, k); ride.onBump = k => sound.bump(k); ride.street = world.life.street; ride.onRed = () => sound.whistle(); { const r = ride, k = r.rules = new Rules(world, st.limits, t => r.tell(t)); world.life.limit = w => k.of(w); } sky.thunder = f => sound.thunder(f); map = new MiniMap(world, PLACES); map.go = p => void go(p); extras(menu); ride.onMenu = () => { map.toggle(false); menu.style.display = menu.style.display === 'flex' ? 'none' : 'flex'; };
  if (here && q.has('v')) here.name = `Riding on to ${AREA.name}, patrao…`;
  if (OVER) offButton(); if (TOUCH) touchButtons();
  if (PHONE) { while (level < 7) lower(); sun.shadow.mapSize.set(2048, 2048); world.reach = { ...world.reach, cell: 260 }; }   // (a phone starts light: no grass blades, corner shading or glow; and still less if it falls short)
  await go(first); world.deep = 2; if (q.has('v')) { ride.bike.v = Number(q.get('v')); ride.bike.first = !q.has('behind'); } mark('streets'); renderer.setRenderTarget(rt); const made = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); await made; { const h = sky.hour, w = sky.weather, k = Object.keys(WEATHERS).find(k => WEATHERS[k] === w)!; when(21, 'monsoon'); for (let i = 0; i < 3; i++) { air(0.05); shadows(true); draw(0); } when(h, k); sky.now.wet = w.rain > 0 ? 1 : 0; air(0); shadows(true); draw(0); } mark('compiled ' + renderer.info.programs?.length);
}
start().then(() => { if (OVER && noRoad) { tellTown({ vg: 'ride-failed' }); return; } frame(); J.ready = true; J.ms = performance.now() - t0; if (OVER) tellTown({ vg: 'ride-ready' }); }).catch(e => { J.error = String(e?.stack ?? e); console.error(e); if (OVER) tellTown({ vg: 'ride-failed' }); });
