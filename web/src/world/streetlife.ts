// The things that make a street look lived in: cars and scooters parked along the kerb, zebra crossings at the
// junctions, and compound walls of red laterite along the plots. All instanced or merged, so they cost a few draws.
import { CARS, CAR_K } from './lifeSize';
import { unshared } from './flat';
import * as THREE from 'three';
import { buildCar, pick, ROAD_MIX, SPECS } from '../entities/cars';
import { CHUNK } from './buildings';
import { REAL, LIGHT } from './look';
import type { CarModel } from '../entities/cars';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Network } from './network';
import type { Ground } from './data';
import { ROAD, settle } from '../entities/settle';
import { slicer } from './slice';

const SET = new THREE.Object3D(), WHEEL = new THREE.Vector3();

/** A car model's body as one geometry to copy, with its paintwork marked (aBody = 1) and left white, so each copy's own
 *  colour paints the body only, not the glass, lights and tyres. */
const MARK = 0xff00ff;
function carTemplate(model: CarModel): THREE.BufferGeometry {
  const geo = ((buildCar(model, MARK, 'private').obj.children[0] as THREE.Mesh).geometry as THREE.BufferGeometry).clone(); geo.deleteAttribute('aHub');
  const c = geo.attributes.color as THREE.BufferAttribute, body = new Float32Array(c.count);
  for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.99 && c.getY(i) < 0.01 && c.getZ(i) > 0.99) { body[i] = 1; c.setXYZ(i, 1, 1, 1); }
  geo.setAttribute('aBody', new THREE.BufferAttribute(body, 1)); return geo;
}
/** Each copy's own colour on the paintwork only (three.js would tint the whole car with it). */
function bodyColoured(m: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float aBody;\n' + sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
#ifdef USE_BATCHING_COLOR
  vColor.rgb = color.rgb * mix(vec3(1.0), batchingColor.rgb, aBody);
#endif`);
  };
  m.customProgramCacheKey = () => 'parked-car-paint';
  return m;
}
const CAR_COLS = [0xd8d4c8, 0xb02a2a, 0x2a4c8a, 0x1d1d22, 0x8c8c90, 0xe8e2d0, 0x3b6b45, 0xf2efe6, 0x6a2a2a];

function painted(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = unshared(geo), c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}

/** A parked car on the kerb: where it is, what it is, and which copy it is in the parked cars' mesh (`start`), so it can
 *  be taken out when someone drives it away (`mesh` null once it has gone). */
export interface ParkedCar { x: number; z: number; h: number; model: CarModel; col: number; mesh: THREE.BatchedMesh | null; start: number; count: number; /** the street it stands on, how far along, which side of it (1: the left as the street runs) */ e?: number; s?: number; side?: number }

/** Desktops in the realistic look: kerbs lined with parked cars as in a busy Goan town (phones keep fewer: triangles). */
const DENSE = REAL && !LIGHT;

type StreetLife = { group: THREE.Group; parked: ParkedCar[]; near: (x: number, z: number, r: number) => void };

export function buildStreetLife(net: Network, g: Ground, free: (x: number, z: number) => boolean): StreetLife {
  const it = streetLifeSteps(net, g, free); for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/** The same, a little at a time (yielding between bits) for a piece built while you play. */
export function* streetLifeSteps(net: Network, g: Ground, free: (x: number, z: number) => boolean): Generator<void, StreetLife> {
  const group = new THREE.Group(); group.name = 'street life';
  // the zebra crossings merged by map squares (CHUNK metres), so far-off squares are hidden like the buildings'. The parked
  // cars: each model built once, every car a copy of it in its own colour, all in one batched mesh (one draw); copying
  // every car's triangles into its square's mesh made ten million vertices in Panjim, and seconds of work at the start
  const cars: { m: THREE.Matrix4; col: number; pc: ParkedCar }[] = [], zb = new Map<number, THREE.BufferGeometry[]>();
  const key = (x: number, z: number) => Math.floor(x / CHUNK) * 4096 + Math.floor(z / CHUNK);
  const parked: ParkedCar[] = [];
  const templates = new Map<CarModel, THREE.BufferGeometry>();
  let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = (x: number, z: number) => g.heightAt(x, z);
  const due = slicer();
  for (let e = 0; e < net.edges.length; e++) {
    if (e % 150 === 149 || due()) yield;
    const E = net.edges[e];
    if (E.deck !== null) continue;
    // parked cars along the kerb, on whichever side, leaving the junctions clear
    if (E.width >= (DENSE ? 6 : 7) && E.cls > 5 && E.cls < 11) for (let s = 14; s < E.len - 14; s += DENSE ? 7 + rnd() * 16 : 9 + rnd() * 30) {
      if (rnd() < (DENSE ? 0.3 : 0.45)) continue;
      const p = net.at(e, s), sd = E.oneWay ? 1 : rnd() < 0.5 ? 1 : -1, off = E.width / 2 - 1.4 * CAR_K;   // one-way halves: only the outer (left) kerb, never the middle of the road;   // just inside the kerb (E.width is already the drawn width)
      const x = p.x + p.dz * off * sd, z = p.z - p.dx * off * sd;
      // never on the river side: that kerb is the promenade (or the bank)
      let wet = false; for (let k = 2; k <= 30 && !wet; k += 4) if (g.landAt(x + p.dz * sd * k, z - p.dx * sd * k) < 0.5) wet = true;
      if (wet || !free(x, z)) continue;   // and never somewhere taken (a building, a flyover ramp over the kerb)
      const c = CAR_COLS[Math.floor(rnd() * CAR_COLS.length)], ang = -Math.atan2(p.dz, p.dx);
      // a real Goan car (Swift, Alto, Innova, Thar...), parked
      const model = pick(ROAD_MIX, rnd()), cs = SPECS[model].colours, col = Math.random() < 0.5 ? c : cs[Math.floor(Math.random() * cs.length)];   // a common colour, or one the model comes in
      if (!templates.has(model)) templates.set(model, carTemplate(model));
      const top = (X: number, Z: number) => Math.max(0.6, at(X, Z)) + ROAD;
      settle(SET, x, z, -ang, 2.1 * CAR_K, 1.2 * CAR_K, top); SET.scale.setScalar(CARS); SET.updateMatrix();
      if ([[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([k, q]) => { WHEEL.set(k * 2.1 / 1.6, 0, q * 1.2 / 1.6).applyMatrix4(SET.matrix); return Math.abs(WHEEL.y - top(WHEEL.x, WHEEL.z)) > 0.2; })) continue;   // nobody parks across a sharp crease in the road, a wheel in the air
      const pc: ParkedCar = { x, z, h: -ang, model, col, mesh: null, start: 0, count: 1, e, s, side: sd }; parked.push(pc);   // (its colour kept: driven away, it is the same car)
      cars.push({ m: SET.matrix.clone(), col, pc });
    }
  }
  // zebra crossings where three or more streets meet, a few metres into each street
  let nn = 0;
  for (const n of net.nodes) {
    if (++nn % 300 === 0 || due()) yield;
    if (n.out.length < 3) continue;
    for (const e of n.out) {
      const E = net.edge(e); if (E.deck !== null || E.len < 20 || E.width < 7) continue;
      const p = net.at(e, 9), w = E.width - 1, ang = -Math.atan2(p.dz, p.dx), y = Math.max(0.6, at(p.x, p.z)) + 0.26;
      for (let k = -w / 2 + 0.6; k < w / 2; k += 1.4) {
        const st = new THREE.BoxGeometry(2.6, 0.04, 0.7).translate(0, 0, k);
        st.rotateY(ang); st.translate(p.x, y, p.z); const kk = key(p.x, p.z); let b = zb.get(kk); if (!b) zb.set(kk, b = []); b.push(painted(st, 0xf2efe6));
      }
    }
  }
  const lam = (vc: boolean, color = 0xffffff, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ vertexColors: vc, color, ...extra });
  const carMat = bodyColoured(lam(true)), zebraMat = lam(true, 0xffffff, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const place = (m: THREE.Mesh, k: number) => { m.userData.cx = (Math.floor(k / 4096) + 0.5) * CHUNK; m.userData.cz = ((k % 4096 + 4096) % 4096 + 0.5) * CHUNK; group.add(m); };
  let near = (_x: number, _z: number, _r: number) => {};
  if (cars.length) {
    let verts = 0; for (const t of templates.values()) verts += t.attributes.position.count;
    const bm = new THREE.BatchedMesh(cars.length, verts, verts, carMat); bm.name = 'parked cars'; bm.castShadow = true; bm.receiveShadow = true;
    bm.sortObjects = false;   // (opaque: no need to sort thousands of cars every frame)
    const ids = new Map<CarModel, number>(); for (const [model, t] of templates) ids.set(model, bm.addGeometry(t));
    const tint = new THREE.Color();
    yield;
    for (const c of cars) { if (due()) yield; const i = bm.addInstance(ids.get(c.pc.model)!); bm.setMatrixAt(i, c.m); bm.setColorAt(i, tint.set(c.col)); c.pc.mesh = bm; c.pc.start = i; }
    group.add(bm);
    // only the cars within r of (x, z) are drawn (as the squares were); worked out again once you have moved a little
    let was: [number, number, number] = [1e9, 1e9, 0];
    near = (x, z, r) => {
      if (Math.hypot(x - was[0], z - was[1]) < 40 && r === was[2]) return; was = [x, z, r];
      for (const pc of parked) if (pc.mesh) bm.setVisibleAt(pc.start, Math.hypot(pc.x - x, pc.z - z) < r);
    };
  }
  yield;
  let zn = 0;
  for (const [k, z] of zb) { if (++zn % 8 === 0 || due()) yield; const m = new THREE.Mesh(mergeGeometries(z)!, zebraMat); m.receiveShadow = true; place(m, k); }
  void free;
  return { group, parked, near };
}
