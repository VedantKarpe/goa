// Happenings: things going on in Goa that you come across, by the game's clock (no goals, nothing to win; they are
// there to be found). Each game day picks, from the real map, where they happen:
//   dawn       the fishermen land the catch on a beach: canoes drawn up, baskets of fish, an auction crowd, gulls
//   afternoon  a game of beach football
//   evening    a wedding: the procession circling its church behind a brass band
//   night      a church feast with fireworks over the village, or a temple's zatra: the lit chariot pulled round
//   morning    a pod of dolphins arcing offshore
//   any time   a rainbow after the real rain (systems/weather.ts)
// Each is built only while it is on and you are near (they cost nothing elsewhere), and shows on the maps while on.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PanjimData, Ground } from '../world/data';
import { T, WATER_Y } from '../world/data';
import type { Cast } from '../entities/cast';
import { audio } from './sfx';

export type Kind = 'catch' | 'football' | 'wedding' | 'feast' | 'zatra' | 'dolphins';
export interface Happening { kind: Kind; name: string; icon: string; x: number; z: number; from: number; to: number; line: string; built?: Built | null; told?: boolean }
interface Built { group: THREE.Group; tick: (dt: number, t: number, night: boolean) => void; dispose?: () => void }
export interface Place { x: number; z: number; name: string; kind: 'church' | 'temple' }

const ICON: Record<Kind, string> = { catch: '🐟', football: '⚽', wedding: '💒', feast: '🎆', zatra: '🪔', dolphins: '🐬' };

// ---- small helpers -------------------------------------------------------------------------------------------------
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function paint(g: THREE.BufferGeometry, hex: number) {
  const gm = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), a = new Float32Array(gm.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  gm.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (gm.attributes.uv) gm.deleteAttribute('uv'); return gm;
}
const lam = () => new THREE.MeshLambertMaterial({ vertexColors: true });
const TOPS = [0xd8443a, 0x2f7fc0, 0xf2c230, 0x3a9a5a, 0xe07a30, 0xc2267a, 0xf6f2e8, 0x6a3a8a, 0x1f8a8a];
const NAMES = ['crowd'];
function someone(i: number, o: Partial<Cast> = {}): Cast {
  const sari = rnd() < 0.35, top = TOPS[Math.floor(rnd() * TOPS.length)];
  return { name: NAMES[0] + i, job: 'crowd', outfit: sari ? 'sari' : rnd() < 0.5 ? 'shirt' : 'tee', top, bottom: sari ? top : rnd() < 0.5 ? 0x2b2b33 : 0x3a4a6a,
    hair: sari ? 'bun' : rnd() < 0.15 ? 'grey' : rnd() < 0.2 ? 'cap' : 'black', skin: (rnd() < 0.3 ? 1 : 2) as 0 | 1 | 2, prop: 'none', hint: 'chatty', lines: [], kid: rnd() < 0.15, ...o };
}

// ---- sound -----------------------------------------------------------------------------------------------------------
function note(f: number, t: number, dur: number, vol: number, type: OscillatorType = 'sawtooth') {
  const a = audio(); if (!a) return;
  const o = a.ctx.createOscillator(), g = a.ctx.createGain(), fl = a.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1800;
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(fl).connect(g).connect(a.out); o.start(t); o.stop(t + dur + 0.05);
}
/** A bar of a brass band's march (trumpet tune, tuba under it), `vol` by how near you are. */
function bandBar(vol: number) {
  const a = audio(); if (!a || vol < 0.01) return;
  const t0 = a.ctx.currentTime, tune = [523, 659, 784, 659, 698, 587, 523, 494], bass = [131, 196, 131, 196];
  tune.forEach((f, i) => note(f, t0 + i * 0.25, 0.22, 0.05 * vol));
  bass.forEach((f, i) => note(f, t0 + i * 0.5, 0.4, 0.07 * vol, 'triangle'));
}
/** A firework: the thump of the launch, then the bang. */
function boom(vol: number) {
  const a = audio(); if (!a || vol < 0.01) return;
  const ctx = a.ctx, len = Math.floor(ctx.sampleRate * 0.8), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0.35 * vol;
  s.connect(f).connect(g).connect(a.out); s.start(ctx.currentTime + 0.4);
}

// ---- the scenes ------------------------------------------------------------------------------------------------------
type Fig = (c: Cast) => { obj: THREE.Group; legs: THREE.Object3D[] };
interface Person { obj: THREE.Group; legs: THREE.Object3D[]; a: number; r: number; v: number; ph: number; y: number }

/** A crowd standing round (x, z): some turning, some shifting about. */
function crowd(fig: Fig, g: Ground, x: number, z: number, n: number, r0: number, r1: number, face: [number, number] | null = null): Person[] {
  const out: Person[] = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283, r = r0 + rnd() * (r1 - r0), m = fig(someone(i)), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    m.obj.position.set(px, g.groundAt(px, pz), pz);
    const fx = face ? face[0] : x, fz = face ? face[1] : z; m.obj.rotation.y = Math.atan2(fx - px, fz - pz);
    out.push({ obj: m.obj, legs: m.legs, a, r, v: 0, ph: rnd() * 6, y: m.obj.position.y });
  }
  return out;
}

function catchScene(fig: Fig, g: Ground, h: Happening, seaDir: number): Built {
  const group = new THREE.Group(), parts: THREE.BufferGeometry[] = [];
  const fx = Math.cos(seaDir), fz = Math.sin(seaDir), sx = -fz, sz = fx;
  for (let k = -3; k <= 3; k++) {   // the canoes, drawn up bows to the sea
    const x = h.x + fx * 14 + sx * k * 6, z = h.z + fz * 14 + sz * k * 6, y = g.groundAt(x, z), rot = -seaDir;
    parts.push(paint(new THREE.CylinderGeometry(0.55, 0.3, 8, 8).scale(1, 1, 0.75).rotateZ(Math.PI / 2).rotateY(rot).translate(x, y + 0.45, z), [0x3a2a1e, 0x2e3a4a, 0x8a3a2a][(k + 3) % 3]));
    parts.push(paint(new THREE.BoxGeometry(5.5, 0.15, 0.2).rotateY(rot).translate(x + sx * 2, y + 0.2, z + sz * 2), 0x5a4030));
  }
  for (let k = 0; k < 14; k++) {   // baskets of the catch on the sand, silver with fish
    const a = rnd() * 6.283, r = 3 + rnd() * 5, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r, y = g.groundAt(x, z);
    parts.push(paint(new THREE.CylinderGeometry(0.55, 0.4, 0.45, 10).translate(x, y + 0.22, z), 0x9a7a4a), paint(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 10).translate(x, y + 0.46, z), 0xc8d0d8));
  }
  const m = new THREE.Mesh(mergeGeometries(parts)!, lam()); m.castShadow = true; group.add(m);
  const people = crowd(fig, g, h.x, h.z, 18, 4, 11);
  for (const p of people) group.add(p.obj);
  // gulls wheeling over it all
  const gulls = new THREE.InstancedMesh(new THREE.ConeGeometry(0.3, 1.6, 3).rotateZ(Math.PI / 2).scale(1, 0.25, 2.4), new THREE.MeshLambertMaterial({ color: 0xf2f4f6 }), 14);
  group.add(gulls); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  return { group, tick: (dt, t) => {
    for (const p of people) { p.ph += dt; p.obj.rotation.y += Math.sin(p.ph * 0.7) * dt * 0.3; }   // bargaining, turning to look
    for (let i = 0; i < 14; i++) { const a = t * (0.4 + (i % 4) * 0.08) + i, r = 8 + (i % 5) * 3; V.set(h.x + Math.cos(a) * r, g.groundAt(h.x, h.z) + 9 + (i % 3) * 3 + Math.sin(t * 2 + i), h.z + Math.sin(a) * r); Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a); M.compose(V, Q, S); gulls.setMatrixAt(i, M); }
    gulls.instanceMatrix.needsUpdate = true;
  } };
}

function footballScene(fig: Fig, g: Ground, h: Happening, seaDir: number): Built {
  const group = new THREE.Group(), parts: THREE.BufferGeometry[] = [];
  const fx = Math.cos(seaDir + Math.PI / 2), fz = Math.sin(seaDir + Math.PI / 2);   // the pitch runs along the beach
  for (const e of [-1, 1]) {   // two goals of bamboo
    const x = h.x + fx * 26 * e, z = h.z + fz * 26 * e, y = g.groundAt(x, z), rot = -(seaDir + Math.PI / 2);
    for (const s of [-2.2, 2.2]) parts.push(paint(new THREE.CylinderGeometry(0.08, 0.08, 2, 6).translate(0, 1, s).rotateY(rot).translate(x, y, z), 0xf2efe6));
    parts.push(paint(new THREE.CylinderGeometry(0.08, 0.08, 4.4, 6).rotateX(Math.PI / 2).translate(0, 2, 0).rotateY(rot).translate(x, y, z), 0xf2efe6));
  }
  group.add(new THREE.Mesh(mergeGeometries(parts)!, lam()));
  const players: Person[] = [];
  for (let i = 0; i < 12; i++) { const m = fig(someone(i, { outfit: 'tee', top: i < 6 ? 0xd8302a : 0x2f6fb8, bottom: 0x2b2b33, kid: rnd() < 0.3 })); group.add(m.obj); players.push({ obj: m.obj, legs: m.legs, a: rnd() * 6.283, r: 0, v: 0, ph: rnd() * 6, y: 0 }); }
  const watchers = crowd(fig, g, h.x - Math.cos(seaDir) * 16, h.z - Math.sin(seaDir) * 16, 8, 0, 10, [h.x, h.z]); for (const p of watchers) group.add(p.obj);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshLambertMaterial({ color: 0xf6f6f2 })); group.add(ball);
  const bp = new THREE.Vector2(h.x, h.z), bv = new THREE.Vector2(3, 1);
  return { group, tick: (dt, t) => {
    // the ball bounces about the pitch; everyone runs after it, each in their own way
    bp.addScaledVector(bv, dt); const along = (bp.x - h.x) * fx + (bp.y - h.z) * fz;
    if (Math.abs(along) > 24 || rnd() < dt * 0.6) bv.set((rnd() - 0.5) * 12, (rnd() - 0.5) * 12);
    if (Math.hypot(bp.x - h.x, bp.y - h.z) > 26) bv.set(h.x - bp.x, h.z - bp.y).setLength(6);
    ball.position.set(bp.x, g.groundAt(bp.x, bp.y) + 0.35 + Math.abs(Math.sin(t * 5)) * 0.8, bp.y);
    players.forEach((p, i) => {
      const tx = bp.x + Math.cos(i * 1.7 + t * 0.3) * (2 + (i % 4) * 3), tz = bp.y + Math.sin(i * 1.7 + t * 0.3) * (2 + (i % 4) * 3);
      if (!p.obj.userData.init) { p.obj.position.set(tx, 0, tz); p.obj.userData.init = 1; }
      const dx = tx - p.obj.position.x, dz = tz - p.obj.position.z, d = Math.hypot(dx, dz), sp = Math.min(d, 5.5 * dt);
      if (d > 0.3) { p.obj.position.x += dx / d * sp; p.obj.position.z += dz / d * sp; p.obj.rotation.y = Math.atan2(dx, dz); p.ph += dt * 12; }
      p.obj.position.y = g.groundAt(p.obj.position.x, p.obj.position.z);
      if (p.legs.length) { const s = Math.sin(p.ph) * 0.7 * Math.min(1, d); p.legs[0].rotation.z = s; p.legs[1].rotation.z = -s; }
    });
  } };
}

function weddingScene(fig: Fig, g: Ground, h: Happening): Built {
  const group = new THREE.Group(), walkers: Person[] = [];
  // the couple (white dress, dark suit), the band in red with gold, then family and friends
  const couple = [someone(0, { outfit: 'frock', top: 0xf8f8f4, bottom: 0xf8f8f4, hair: 'long' }), someone(1, { outfit: 'shirt', top: 0x1c1c24, bottom: 0x1c1c24, hair: 'black' })];
  const band = Array.from({ length: 6 }, (_, i) => someone(10 + i, { outfit: 'uniform', top: 0xc8302a, bottom: 0x1c1c24, hair: 'cap', kid: false }));
  const guests = Array.from({ length: 22 }, (_, i) => someone(20 + i));
  [...band, ...couple, ...guests].forEach((c, i) => { const m = fig(c); group.add(m.obj); walkers.push({ obj: m.obj, legs: m.legs, a: -i * 0.055, r: 30 + (i % 3) * 1.4, v: 0.075, ph: rnd() * 6, y: 0 }); });
  // the band's brass: a gold bell on each
  for (const w of walkers.slice(0, 6)) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 10).rotateZ(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe0b040 })); horn.position.set(0, 1.5, 0.45); horn.rotation.y = Math.PI / 2; w.obj.add(horn); }
  let barT = 0;
  return { group, tick: (dt, t) => {
    for (const w of walkers) {   // the procession, slowly round the church
      w.a += w.v * dt * 0.2; const x = h.x + Math.cos(w.a) * w.r, z = h.z + Math.sin(w.a) * w.r;
      w.obj.position.set(x, g.groundAt(x, z), z); w.obj.rotation.y = Math.atan2(-Math.sin(w.a), Math.cos(w.a)); w.ph += dt * 7;
      if (w.legs.length) { const s = Math.sin(w.ph) * 0.4; w.legs[0].rotation.z = s; w.legs[1].rotation.z = -s; }
    }
    barT -= dt; if (barT <= 0) { barT = 2; const cam = group.userData.camDist as number ?? 9999; bandBar(Math.max(0, 1 - cam / 260)); }
    void t;
  } };
}

function fireworksScene(g: Ground, h: Happening): Built {
  const group = new THREE.Group(), N = 600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N).fill(-1);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 3.4, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
  pts.frustumCulled = false; group.add(pts);
  const base = g.groundAt(h.x, h.z); let next = 0, slot = 0;
  const COLS = [[1, 0.12, 0.1], [0.1, 0.55, 1], [1, 0.7, 0.05], [0.2, 1, 0.25], [1, 0.15, 0.9], [1, 0.95, 0.8]];   // (saturated: added together they still read as their colour)
  return { group, tick: (dt, _t, night) => {
    pts.visible = night; if (!night) return;
    next -= dt;
    if (next <= 0) {   // a shell bursts: a sphere of sparks in one colour
      next = 0.7 + rnd() * 1.4; const cx = h.x + (rnd() - 0.5) * 50, cy = base + 70 + rnd() * 50, cz = h.z + (rnd() - 0.5) * 50, c = COLS[Math.floor(rnd() * COLS.length)];
      for (let k = 0; k < 90; k++) {
        const i = slot++ % N, a = rnd() * 6.283, b = Math.acos(rnd() * 2 - 1), s = 14 + rnd() * 10;
        pos[i * 3] = cx; pos[i * 3 + 1] = cy; pos[i * 3 + 2] = cz; vel[i * 3] = Math.sin(b) * Math.cos(a) * s; vel[i * 3 + 1] = Math.cos(b) * s; vel[i * 3 + 2] = Math.sin(b) * Math.sin(a) * s; life[i] = 1.6 + rnd() * 0.6;
        col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      }
      boom(Math.max(0, 1 - (group.userData.camDist as number ?? 9999) / 900));
    }
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) { pos[i * 3 + 1] = -9999; continue; }
      life[i] -= dt; vel[i * 3 + 1] -= 9 * dt; for (let k = 0; k < 3; k++) { vel[i * 3 + k] *= 1 - dt * 0.9; pos[i * 3 + k] += vel[i * 3 + k] * dt; }
      const f = Math.max(0, life[i] / 2); col[i * 3] *= 0.999; col[i * 3 + 1] *= 0.995 + f * 0.004; col[i * 3 + 2] *= 0.995;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  } };
}

function zatraScene(fig: Fig, g: Ground, h: Happening): Built {
  const group = new THREE.Group(), parts: THREE.BufferGeometry[] = [], lights: THREE.BufferGeometry[] = [];
  // the chariot (rath): a tiered wooden tower on big wheels, hung with marigolds and strings of lights
  parts.push(paint(new THREE.BoxGeometry(4, 1.2, 3).translate(0, 1.6, 0), 0x7a4a2a));
  for (const [sx, sz] of [[-1.6, -1.7], [1.6, -1.7], [-1.6, 1.7], [1.6, 1.7]]) parts.push(paint(new THREE.CylinderGeometry(1, 1, 0.3, 14).rotateX(Math.PI / 2).translate(sx, 1, sz), 0x4a3020));
  for (let k = 0; k < 4; k++) parts.push(paint(new THREE.BoxGeometry(3.4 - k * 0.7, 1.4, 2.6 - k * 0.5).translate(0, 2.9 + k * 1.4, 0), [0xc8302a, 0xe0a030, 0xc8302a, 0xe0a030][k]));
  parts.push(paint(new THREE.ConeGeometry(0.8, 2.2, 8).translate(0, 9.5, 0), 0xe0b040));
  for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283, y = 2.4 + (k % 4) * 1.4, r = 1.8 - (k % 4) * 0.35; lights.push(paint(new THREE.SphereGeometry(0.12, 6, 4).translate(Math.cos(a) * r, y + 0.7, Math.sin(a) * r * 0.8), [0xffd34a, 0xff5a8a, 0x5ad0ff][k % 3])); }
  const rath = new THREE.Group();
  rath.add(new THREE.Mesh(mergeGeometries(parts)!, lam()), new THREE.Mesh(mergeGeometries(lights)!, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  group.add(rath);
  const pullers = crowd(fig, g, h.x, h.z, 26, 2, 9); for (const p of pullers) group.add(p.obj);
  let a = 0;
  return { group, tick: (dt, t) => {
    a += dt * 0.02; const r = 28, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r;   // round the temple, slowly
    rath.position.set(x, g.groundAt(x, z), z); rath.rotation.y = -a; rath.rotation.z = Math.sin(t * 1.3) * 0.02;
    pullers.forEach((p, i) => {   // the crowd walks with it, pulling on the ropes in front, singing behind
      const pa = a + 0.05 + (i % 9) * 0.012, pr = r + ((i % 5) - 2) * 1.6, px2 = h.x + Math.cos(pa) * pr, pz2 = h.z + Math.sin(pa) * pr;
      p.obj.position.set(px2, g.groundAt(px2, pz2), pz2); p.obj.rotation.y = Math.atan2(-Math.sin(pa), Math.cos(pa)); p.ph += dt * 6;
      if (p.legs.length) { const s = Math.sin(p.ph) * 0.35; p.legs[0].rotation.z = s; p.legs[1].rotation.z = -s; }
    });
  } };
}

function dolphinScene(h: Happening): Built {
  const group = new THREE.Group(), n = 6, mats = new THREE.MeshLambertMaterial({ color: 0x6a7a88 });
  const body = mergeGeometries([new THREE.SphereGeometry(0.6, 10, 8).scale(3.2, 0.9, 1), new THREE.ConeGeometry(0.35, 1.2, 4).translate(0, 0.9, 0), new THREE.ConeGeometry(0.4, 1, 4).rotateZ(Math.PI / 2).scale(1, 0.3, 1.6).translate(-2.1, 0, 0)].map(gm => gm.index ? gm.toNonIndexed() : gm).map(gm => { gm.deleteAttribute('uv'); return gm; }))!;
  const fins: THREE.Mesh[] = []; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(body, mats); group.add(m); fins.push(m); }
  return { group, tick: (dt, t) => {
    fins.forEach((m, i) => {   // each leaps in turn: out, over, back in, then a while under
      const ph = (t * 0.45 + i * 0.37) % 2, s = h.x + Math.cos(t * 0.05) * 40 + i * 6, z = h.z + Math.sin(t * 0.05) * 40 + (i % 2) * 5;
      if (ph < 1) { const k = ph; m.visible = true; m.position.set(s + k * 6, WATER_Y + Math.sin(k * Math.PI) * 2.2 - 0.6, z); m.rotation.set(0, 0, Math.cos(k * Math.PI) * 0.8); }
      else m.visible = false;
    });
    void dt;
  } };
}

/** A rainbow: a broad arc of colour standing in the sky opposite the sun, after rain. */
export function rainbow(): THREE.Mesh {
  const geo = new THREE.TorusGeometry(2600, 160, 4, 64, Math.PI);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uA: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uA; varying vec3 vP;
      vec3 hue(float h){ return clamp(abs(mod(h*6.0+vec3(0.0,4.0,2.0),6.0)-3.0)-1.0, 0.0, 1.0); }
      void main(){ float r = (length(vP.xy) - 2440.0) / 320.0; if (r < 0.0 || r > 1.0) discard;
        gl_FragColor = vec4(hue(0.8 - r * 0.8), uA * sin(r * 3.1416) * 0.45); }` });
  const m = new THREE.Mesh(geo, mat); m.name = 'rainbow'; m.visible = false; m.frustumCulled = false; return m;
}

// ---- the day's happenings ------------------------------------------------------------------------------------------
export class Happenings {
  readonly group = new THREE.Group();
  list: Happening[] = [];
  private day = -1;
  private seaDir = new Map<Happening, number>();
  /** Told when you come near one that is on (the message line). */
  say: (text: string) => void = () => {};

  constructor(private d: PanjimData, private g: Ground, private fig: Fig, private places: () => Place[]) { this.group.name = 'happenings'; }

  /** The beaches of this map: sand next to the open sea, and which way the sea is. */
  private beaches(): [number, number, number][] {
    const out: [number, number, number][] = [], d = this.d, W = d.W, H = d.H;
    for (let y = 2; y < H - 2; y += 6) for (let x = 2; x < W - 2; x += 6) {
      const c = d.rows[y][x]; if (c !== 'S' && c !== 'B') continue;
      let best = -1, bd = 99; for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4; for (let r = 1; r < 6; r++) { const X = Math.round(x + Math.cos(ang) * r), Y = Math.round(y + Math.sin(ang) * r); if (X >= 0 && Y >= 0 && X < W && Y < H && this.g.wet[Y * W + X] === 1 && r < bd) { bd = r; best = ang; } } }
      if (best >= 0) out.push([(x + 0.5) * T, (y + 0.5) * T, best]);
    }
    return out;
  }

  /** A new game day: pick what happens where today (the same day number always gives the same happenings). */
  plan(dayNo: number) {
    if (dayNo === this.day) return;
    for (const h of this.list) this.drop(h);
    this.day = dayNo; seed = 1 + ((dayNo * 7919 + this.d.W * 31 + Math.round(this.d.centre[0] * 1000)) % 2147483000);
    const list: Happening[] = [], beaches = this.beaches(), places = this.places();
    const pick = <A>(a: A[]) => a.length ? a[Math.floor(rnd() * a.length)] : null;
    for (let k = 0; k < 2; k++) { const b = pick(beaches); if (b) { const h: Happening = { kind: 'catch', name: 'The catch comes in', icon: ICON.catch, x: b[0], z: b[1], from: 330, to: 500, line: 'The fishing boats are in! The catch is landing on the beach: bangdo, prawns, kingfish. Go and see, patrao.' }; this.seaDir.set(h, b[2]); list.push(h); } }
    { const b = pick(beaches); if (b) { const h: Happening = { kind: 'football', name: 'Beach football', icon: ICON.football, x: b[0], z: b[1], from: 960, to: 1090, line: 'A football match on the beach! Goa loves its football, men.' }; this.seaDir.set(h, b[2]); list.push(h); } }
    const churches = places.filter(p => p.kind === 'church'), temples = places.filter(p => p.kind === 'temple');
    { const c = pick(churches); if (c) list.push({ kind: 'wedding', name: `Wedding at ${c.name}`, icon: ICON.wedding, x: c.x, z: c.z, from: 960, to: 1180, line: `A wedding at ${c.name}! Hear the brass band? The whole village is out.` }); }
    { const c = pick(churches); if (c && rnd() < 0.7) list.push({ kind: 'feast', name: `Feast at ${c.name}`, icon: ICON.feast, x: c.x, z: c.z, from: 1150, to: 1300, line: `The feast of ${c.name}! Fireworks tonight, patrao. Look up!` }); }
    { const t = pick(temples); if (t && rnd() < 0.7) list.push({ kind: 'zatra', name: `Zatra at ${t.name}`, icon: ICON.zatra, x: t.x, z: t.z, from: 1110, to: 1380, line: `The zatra at ${t.name}! The chariot comes out tonight, all lit up.` }); }
    { const b = pick(beaches); if (b && rnd() < 0.8) { const x = b[0] + Math.cos(b[2]) * 900, z = b[1] + Math.sin(b[2]) * 900; if (this.g.landAt(x, z) < 0.2) list.push({ kind: 'dolphins', name: 'Dolphins offshore', icon: ICON.dolphins, x, z, from: 420, to: 690, line: 'Dolphins! A pod of them out at sea, leaping. Fly out low and look.' }); } }
    this.list = list;
  }

  /** Plan today again (the churches and temples have just loaded). */
  replan() { const d = this.day; this.day = -1; if (d >= 0) this.plan(d); }

  /** The happenings on at `min` (for the maps). */
  on(min: number) { return this.list.filter(h => min >= h.from && min < h.to); }

  private drop(h: Happening) { if (h.built) { this.group.remove(h.built.group); h.built = null; } }   // (the figures share their parts with the town's people: not disposed, just let go)

  update(dt: number, t: number, min: number, px: number, pz: number, cam: THREE.Vector3, night: boolean) {
    for (const h of this.list) {
      const on = min >= h.from && min < h.to, dist = Math.hypot(h.x - px, h.z - pz), reach = h.kind === 'feast' ? 3000 : h.kind === 'dolphins' ? 2500 : 1200;
      if (on && dist < reach && !h.built) {
        h.built = h.kind === 'catch' ? catchScene(this.fig, this.g, h, this.seaDir.get(h) ?? 0) : h.kind === 'football' ? footballScene(this.fig, this.g, h, this.seaDir.get(h) ?? 0)
          : h.kind === 'wedding' ? weddingScene(this.fig, this.g, h) : h.kind === 'feast' ? fireworksScene(this.g, h) : h.kind === 'zatra' ? zatraScene(this.fig, this.g, h) : dolphinScene(h);
        this.group.add(h.built.group);
      }
      if (h.built && (!on || dist > reach + 400)) this.drop(h);
      if (h.built) { h.built.group.userData.camDist = Math.hypot(h.x - cam.x, h.z - cam.z); h.built.tick(dt, t, night); }
      if (on && !h.told && dist < (h.kind === 'feast' ? 1500 : 500)) { h.told = true; this.say(h.line); }
      if (!on) h.told = false;
    }
  }
}
