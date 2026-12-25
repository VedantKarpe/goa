// Getting the graphics card ready for scenery before it comes into view. three.js makes a material's shader the first
// time it is drawn, and on the way into the next piece of Goa that was a frame of a quarter to half a second (17 Dec
// 2026: walking from Panjim into Corlim, 250-450 ms at the edge). Here the shaders of everything under `root`, hidden
// squares too, are made ahead: at the start (under the loader) and as each block of the next piece comes in.
// The shaders must be made just as the game's own pass draws (world/look.ts): into a picture of its own (the new
// look: no tone mapping there) and clipped to the ring round the child (eight planes once the far land is there).
import * as THREE from 'three';
import { NEW_LOOK, HORIZON } from './look';

const empty = new THREE.Scene();
let rt: THREE.WebGLRenderTarget | null = null;
const ring = Array.from({ length: 8 }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e9));

const shapes = new WeakMap<THREE.BufferGeometry, string>();
/** What a geometry carries, as far as a shader minds. */
function shape(g: THREE.BufferGeometry) {
  let s = shapes.get(g); if (s === undefined) shapes.set(g, s = Object.entries(g.attributes).map(([k, a]) => k + a.itemSize + ((a as THREE.BufferAttribute).array?.constructor.name ?? '') + (a.normalized ? 'n' : '')).sort().join(';') + '|' + !!g.index + '|' + Object.keys(g.morphAttributes).join()); return s;
}
/** One thing of each kind under `root` (the same material on the same kind of mesh makes the same shader): a block's
 *  thousands of trees were asked one by one, 58 ms in one frame as each block came in. */
function kinds(root: THREE.Object3D): THREE.Object3D[] {
  const seen = new Set<string>(), out: THREE.Object3D[] = [];
  root.traverse(o => {
    const m = o as THREE.InstancedMesh; if (!m.material) { return; } if (!m.geometry) { out.push(o); return; }
    const k = [m.material].flat().map(q => q.uuid).join() + '|' + o.type + '|' + !!m.isInstancedMesh + !!m.instanceColor + o.receiveShadow + o.castShadow + '|' + shape(m.geometry);
    if (!seen.has(k)) { seen.add(k); out.push(o); }
  });
  return out;
}

export function warm(renderer: THREE.WebGLRenderer, root: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene, clip: THREE.Plane[], draw = true): Promise<void> {
  let done: Promise<void> = Promise.resolve();
  const hidden: THREE.Object3D[] = [];
  const some = kinds(root), only = { traverse: (f: (o: THREE.Object3D) => void) => some.forEach(f), traverseVisible: (f: (o: THREE.Object3D) => void) => some.forEach(f) } as unknown as THREE.Object3D;
  some.forEach(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });   // (three.js only compiles what is shown)
  const was = renderer.getRenderTarget(), wasClip = renderer.clippingPlanes, ac = renderer.autoClear;
  try {
    if (NEW_LOOK) { rt ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); renderer.setRenderTarget(rt); }
    // (an empty draw sets three.js's clipping and target the way the game's pass has them; compile reads them from there)
    renderer.clippingPlanes = clip.length ? clip : HORIZON ? ring : []; renderer.autoClear = false; renderer.render(empty, camera);
    const at = clip.length ? clip : HORIZON ? ring : [];
    done = renderer.compileAsync(only, camera, scene).then(() => { if (draw) drawOnce(renderer, root, some, camera, scene, at); }).catch(() => {});   // (the compiling itself is synchronous; the promise only waits for the card)
  } catch (e) { console.warn('warm', e); }
  finally {
    for (const o of hidden) o.visible = false;
    renderer.setRenderTarget(was); renderer.clippingPlanes = wasClip; renderer.autoClear = ac;
  }
  return done;
}

/** Once the card has the shaders: one thing of each kind under `root` drawn, out of sight, into a picture of its own.
 *  On Windows the graphics driver (ANGLE, over Direct3D) finishes a shader only the first time it actually draws with it,
 *  for that shape of mesh; that was still 30-70 ms a time on the way into the next piece (18 Dec 2026: a country
 *  track's road, the railway bed), with the shaders long made. Everything else in the scene is hidden for the draw,
 *  except the lights (the shaders are made for them), and the shadows are left alone. */
function drawOnce(renderer: THREE.WebGLRenderer, root: THREE.Object3D, some: THREE.Object3D[], camera: THREE.Camera, scene: THREE.Scene, clip: THREE.Plane[]) {
  if (!root.parent && root !== scene) return;   // (dropped meanwhile)
  const props = renderer.properties, reps = new Map<string, THREE.Object3D>();
  some.forEach(o => {
    const m = o as THREE.Mesh; if (!(m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) || !m.geometry || !m.material || Array.isArray(m.material)) return;
    const prog = (props.get(m.material) as { currentProgram?: { id: number } }).currentProgram; if (!prog) return;
    const key = prog.id + '|' + o.type + '|' + shape(m.geometry);
    if (!reps.has(key)) reps.set(key, o);
  });
  if (!reps.size) return;
  const keep = new Set<THREE.Object3D>(), up = (o: THREE.Object3D | null) => { while (o && !keep.has(o)) { keep.add(o); o = o.parent; } };
  scene.traverseVisible(o => { if ((o as THREE.Light).isLight) up(o); });
  for (const o of reps.values()) up(o);
  const changed: [THREE.Object3D, 'visible' | 'frustumCulled', boolean][] = [];
  const only = (p: THREE.Object3D) => { for (const o of p.children) { const v = keep.has(o); if (o.visible !== v) { changed.push([o, 'visible', o.visible]); o.visible = v; } if (v) only(o); } }; only(scene);   // (what is under a hidden thing is not drawn anyway)
  for (const o of reps.values()) if (o.frustumCulled) { changed.push([o, 'frustumCulled', true]); o.frustumCulled = false; }
  const was = renderer.getRenderTarget(), wasClip = renderer.clippingPlanes, ac = renderer.autoClear, sa = renderer.shadowMap.autoUpdate, sn = renderer.shadowMap.needsUpdate;
  try {
    rt ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); renderer.setRenderTarget(rt);   // (always a picture of its own: never a flash on the screen)
    renderer.clippingPlanes = clip; renderer.autoClear = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
    renderer.render(scene, camera);
  } catch (e) { console.warn('warm draw', e); }
  finally {
    for (let i = changed.length - 1; i >= 0; i--) { const [o, k, v] = changed[i]; o[k] = v; }
    renderer.setRenderTarget(was); renderer.clippingPlanes = wasClip; renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sa; renderer.shadowMap.needsUpdate = sn;
  }
}

/** The same for materials whose meshes are made later (a stretch of track as you come near it): on a stand-in, a
 *  single triangle with no area carrying what such meshes carry (corners, normals, colours, a texture's place), so the
 *  off-screen draw really draws (an empty stand-in drew nothing, and the railway's first sight was still 58 ms). It
 *  stays in the scene, hidden, until that draw is done. */
export function warmMaterials(renderer: THREE.WebGLRenderer, mats: THREE.Material[], camera: THREE.Camera, scene: THREE.Scene, clip: THREE.Plane[]) {
  const geo = new THREE.BufferGeometry(), g = new THREE.Group();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(9).fill(1), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
  for (const m of mats) { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); }
  g.visible = false; scene.add(g);
  void warm(renderer, g, camera, scene, clip).finally(() => { scene.remove(g); geo.dispose(); });
}

/** A frame gone through without drawing anything (`draw` renders it): every shader it needs, the shadows', the sky's and the
 *  effects' too, is started, and none is waited for, so the browser makes them side by side. Drawn straight away they were
 *  made one after another, each holding the first picture (25 Dec 2026: 10 s on a first visit). Then wait for `shadersReady`. */
export function rehearse(renderer: THREE.WebGLRenderer, draw: () => void) {
  const gl = renderer.getContext(), par = gl.getExtension('KHR_parallel_shader_compile'); if (!par) return;
  const real = renderer.renderBufferDirect, log = gl.getProgramInfoLog, stop = new Error('not made yet');
  // three.js asks for a new shader's messages the first time it is used, before it keeps anything about it: the place to turn back
  gl.getProgramInfoLog = p => { if (!gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) throw stop; return log.call(gl, p); };
  renderer.renderBufferDirect = function (this: unknown, ...a: Parameters<typeof real>) { try { real.apply(renderer, a); } catch (e) { if (e !== stop) throw e; } } as typeof real;
  try { draw(); } catch (e) { console.warn('rehearse', e); }
  finally { renderer.renderBufferDirect = real; delete (gl as { getProgramInfoLog?: unknown }).getProgramInfoLog; renderer.resetState(); renderer.shadowMap.needsUpdate = true; }
}
/** Are all the shaders asked for so far made? */
export const shadersReady = (renderer: THREE.WebGLRenderer) => (renderer.info.programs as unknown as { isReady(): boolean }[] | null)?.every(p => p.isReady()) ?? true;

/** From the first picture on: a new thing whose shader the card has not made yet is left out for the few frames that takes,
 *  where it used to hold the whole game (25 Dec 2026: 300-700 ms as a street's details came in ahead of the scooter). A
 *  thing drawn before that now needs another shader (the rain comes, the lamps go on) still waits for it, as ever, so
 *  nothing in sight blinks out; nor does this touch the effects' own passes. */
export function patient(renderer: THREE.WebGLRenderer, plain?: (o: THREE.Object3D) => boolean) {
  const gl = renderer.getContext(), par = gl.getExtension('KHR_parallel_shader_compile'); if (!par) return;
  const real = renderer.renderBufferDirect, log = gl.getProgramInfoLog, stop = new Error('not made yet'), seen = new WeakSet<THREE.Object3D>(), shaded = new WeakSet<THREE.Object3D>(), tries = new WeakMap<THREE.Object3D, number>(); let may = false;
  gl.getProgramInfoLog = p => { if (may && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) throw stop; return log.call(gl, p); };
  renderer.renderBufferDirect = function (this: unknown, ...a: Parameters<typeof real>) {
    const o = a[4], m = (o as THREE.Mesh).material, drawn = m === a[3] || Array.isArray(m) ? seen : shaded;   // (on the screen, and into the shadows: each has a shader of its own)
    if (drawn.has(o) || !o.parent) { real.apply(renderer, a); return; }
    if (plain?.(o)) { const n = tries.get(o) ?? 0; if (n < 6) { tries.set(o, n + 1); renderer.shadowMap.needsUpdate = true; return; } }   // (not in its final look yet: three frames at the most, in the picture and in the shadows)
    may = true;
    try { real.apply(renderer, a); drawn.add(o); } catch (e) { if (e !== stop) throw e; renderer.shadowMap.needsUpdate = true; } finally { may = false; }
  } as typeof real;
}
