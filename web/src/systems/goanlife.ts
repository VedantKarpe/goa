// Everyday Goan life: food from the people who make and sell it, the sounds of a Goan day (church bells at the
// Angelus, temple bells, the poder's horn), festivals by the real calendar (paper stars on the houses at Christmas),
// and the monsoon's rain (June to September, or any time with the ☔ button).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { audio } from './sfx';

// ---- food ------------------------------------------------------------------------------------------------------
export interface Food { id: string; name: string; icon: string; line: string }
export const FOODS: Food[] = [
  { id: 'poee', name: 'Poee', icon: '🥖', line: 'A hot poee, straight from the poder\'s basket. Soft inside, a little crusty outside.' },
  { id: 'chorizopao', name: 'Chorizo pão', icon: '🌭', line: 'Spicy Goan chorizo in a pão. Red fingers, happy face.' },
  { id: 'bhajipav', name: 'Bhaji-pav', icon: '🍲', line: 'Bhaji-pav and a cutting chai: the breakfast of all Goa, bus drivers to bishops.' },
  { id: 'mirchibhaji', name: 'Mirchi bhaji', icon: '🌶️', line: 'A whole green chilli fried in gram flour. Brave, patrao! Water, water!' },
  { id: 'chai', name: 'Cutting chai', icon: '☕', line: 'Half a glass of sweet milky tea. Ten rupees and a little chat.' },
  { id: 'xittcodi', name: 'Xit-codi', icon: '🍛', line: 'Rice and fish curry: Goa\'s lunch every single day. Nobody complains.' },
  { id: 'prawncurry', name: 'Prawn curry rice', icon: '🦐', line: 'Coconut, kokum and fat prawns. Lick your fingers, it is allowed.' },
  { id: 'kingfish', name: 'Fried kingfish', icon: '🐟', line: 'Rava-fried kingfish, crisp outside, soft inside, with a lime.' },
  { id: 'rosomelette', name: 'Ros omelette', icon: '🍳', line: 'An omelette swimming in chicken xacuti gravy, with pão. Night food, street food.' },
  { id: 'cafreal', name: 'Chicken cafreal', icon: '🍗', line: 'Green and spicy, coriander and chilli. Came from Africa long ago, stayed in Goa.' },
  { id: 'bebinca', name: 'Bebinca', icon: '🍰', line: 'Seven layers (or sixteen!) of coconut milk and egg, baked one by one. Christmas in a slice.' },
  { id: 'kokum', name: 'Kokum sherbet', icon: '🥤', line: 'Pink, sweet and sour. The best cure for Goa\'s afternoon heat.' },
  { id: 'pineapple', name: 'Pineapple with salt and chilli', icon: '🍍', line: 'Cut on the beach, with salt and chilli on top. Trust the aunty.' },
  { id: 'mango', name: 'Mankurad mango', icon: '🥭', line: 'The Goan mango, the king of them. Only in summer, and worth the wait.' },
  { id: 'cashew', name: 'Roasted cashews', icon: '🥜', line: 'Goa\'s own cashews, roasted in a pan till the smoke smells sweet.' },
  { id: 'nevri', name: 'Neureos', icon: '🥟', line: 'Little crescent pastries full of coconut and jaggery. Christmas kuswar.' },
];
const F = (id: string) => FOODS.find(f => f.id === id)!;
/** What someone sells or cooks (by their job), and what a shop of a kind serves. */
export function foodOf(job: string): Food[] {
  if (/poder|baker|bakery/i.test(job)) return [F('poee'), F('chorizopao'), F('bebinca'), F('nevri')];
  if (/chai|bhaji|stall/i.test(job)) return [F('bhajipav'), F('mirchibhaji'), F('chai')];
  if (/shack|waiter|cook|restaurant/i.test(job)) return [F('xittcodi'), F('prawncurry'), F('kingfish'), F('kokum')];
  if (/beach vendor|fruit|pineapple/i.test(job)) return [F('pineapple'), F('mango')];
  if (/cashew/i.test(job)) return [F('cashew')];
  if (/cafe|fast_food/i.test(job)) return [F('rosomelette'), F('cafreal'), F('chai'), F('kokum')];
  return [];
}

// ---- sounds (made here, no files) ---------------------------------------------------------------------------------
function ring(partials: [number, number][], dur: number, vol: number, delay = 0) {
  const a = audio(); if (!a || vol < 0.002) return;
  const t = a.ctx.currentTime + delay;
  for (const [f, v] of partials) {
    const o = a.ctx.createOscillator(), g = a.ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (1.2 - v * 0.4));
    o.connect(g).connect(a.out); o.start(t); o.stop(t + dur + 0.1);
  }
}
export const sounds = {
  /** A church bell: a low bronze bell, struck `n` times (the Angelus rings 3, 3, 3 and then 9). */
  churchBell(vol: number, n = 9) { for (let k = 0; k < n; k++) ring([[196, 1], [392, 0.5], [466, 0.35], [587, 0.25], [784, 0.18], [1170, 0.1]], 3.2, vol * 0.18, k * (k < 9 && n > 9 ? 2.6 : 1.7)); },
  /** A small temple bell, rung a few times. */
  templeBell(vol: number) { for (let k = 0; k < 3; k++) ring([[1318, 1], [2637, 0.4], [3520, 0.2]], 1.6, vol * 0.08, k * 0.45); },
  /** The poder's bicycle horn: the rubber bulb, pom-pom. */
  poderHorn(vol: number) {
    const a = audio(); if (!a) return;
    for (const [d, f] of [[0, 520], [0.22, 470]] as [number, number][]) {
      const t = a.ctx.currentTime + d, o = a.ctx.createOscillator(), g = a.ctx.createGain(), fl = a.ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.86, t + 0.16); fl.type = 'bandpass'; fl.frequency.value = 900; fl.Q.value = 2;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(fl).connect(g).connect(a.out); o.start(t); o.stop(t + 0.2);
    }
  },
};

// ---- festivals ----------------------------------------------------------------------------------------------------
export interface Festival { id: string; name: string; line: string }
/** What is on in Goa today (the real date): Christmas season, the feast of St Francis Xavier, São João, Ganesh, Diwali... */
export function festivalsOn(now = new Date()): Festival[] {
  const m = now.getMonth() + 1, d = now.getDate(), out: Festival[] = [];
  if ((m === 12 && d >= 1) || (m === 1 && d <= 6)) out.push({ id: 'christmas', name: 'Christmas in Goa', line: 'Christmas season! Paper stars on every Catholic home, cribs in the yards, carols at night and kuswar sweets in every kitchen.' });
  if (m === 12 && d >= 2 && d <= 3) out.push({ id: 'xavier', name: 'Feast of St Francis Xavier', line: 'The feast of St Francis Xavier at Old Goa: pilgrims from all over, and a big fair by the basilica.' });
  if (m === 6 && d >= 23 && d <= 24) out.push({ id: 'saojoao', name: 'São João', line: 'São João! Flower crowns, and the boys jump into the wells and the overflowing ponds.' });
  if (m === 2) out.push({ id: 'carnival', name: 'Carnival season', line: 'Carnival time: King Momo, floats, music and dancing in the streets of the towns.' });
  if (m === 3) out.push({ id: 'shigmo', name: 'Shigmo', line: 'Shigmo, the spring festival: drums, colour, and big painted floats in the towns.' });
  if (m === 9) out.push({ id: 'ganesh', name: 'Ganesh Chaturthi', line: 'Ganesh Chaturthi (Chovoth): the clay Ganesh in every Hindu home, and fireworks at the immersion.' });
  if (m === 10 || m === 11) out.push({ id: 'diwali', name: 'Diwali and Narkasur', line: 'Diwali season: on the night before, giant Narkasur effigies go up in flames at dawn.' });
  return out;
}

const STAR_COLS = [0xff4a3a, 0xffd23a, 0x3ad0ff, 0xff7ad8, 0x7aff8a, 0xffffff];
/** Christmas: paper star lanterns hung at the front of houses (glowing at night), on about one in five homes. */
export function christmasStars(houses: { bb: [number, number, number, number]; top: number; base: number }[], share: number, seed = 5): THREE.Group {
  const group = new THREE.Group(); group.name = 'christmas stars';
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const shape = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.45 : 1.1; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (k) shape.lineTo(x, y); else shape.moveTo(x, y); }
  const one = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false }).translate(0, 0, -0.15);
  const geo = mergeGeometries([one, one.clone().rotateY(Math.PI / 2)])!;   // two crossed stars: a star from any side
  const small = houses.filter(h => (h.bb[2] - h.bb[0]) < 30), p = share * 0.6;   // about one in four homes in a Catholic area
  const SQ = 600, squares = new Map<string, THREE.Matrix4[] & { cols?: THREE.Color[] }>(), cols = new Map<string, THREE.Color[]>();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (const h of small) {
    if (rnd() >= p) continue;
    const x = (h.bb[0] + h.bb[2]) / 2 + (rnd() - 0.5) * 2, z = h.bb[3] - 0.6, y = h.top + 1.1;   // hung at the front, just over the eaves (seen from above too)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
    const k = `${Math.floor(x / SQ)},${Math.floor(z / SQ)}`;
    if (!squares.has(k)) { squares.set(k, []); cols.set(k, []); }
    squares.get(k)!.push(m.clone().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1.3, 1.3, 1.3)));
    cols.get(k)!.push(c.clone().setHex(STAR_COLS[Math.floor(rnd() * STAR_COLS.length)]));
  }
  // one instanced mesh per map square: only the squares near the child are drawn (main.ts culls them like the trees)
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const [k, list] of squares) {
    const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((mm, i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cols.get(k)![i]); });
    const [i, j] = k.split(',').map(Number); im.userData.cx = (i + 0.5) * SQ; im.userData.cz = (j + 0.5) * SQ; im.frustumCulled = false; group.add(im);
  }
  return group;
}

// ---- the monsoon --------------------------------------------------------------------------------------------------
/** Rain round the camera: thin streaks falling, and its sound. */
export class Rain {
  readonly obj: THREE.LineSegments;
  private pos: Float32Array; private n = 5000; private noiseSrc: AudioBufferSourceNode | null = null;
  on = false;
  constructor() {
    this.pos = new Float32Array(this.n * 6);
    for (let i = 0; i < this.n; i++) this.seed(i, true);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.obj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xdfe8f2, transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
    this.obj.frustumCulled = false; this.obj.visible = false; this.obj.name = 'rain';
  }
  private seed(i: number, anyY = false) {
    const x = (Math.random() - 0.5) * 160, z = (Math.random() - 0.5) * 160, y = anyY ? Math.random() * 90 - 20 : 70;
    const k = i * 6; this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; this.pos[k + 3] = x - 0.5; this.pos[k + 4] = y - 3.4; this.pos[k + 5] = z;
  }
  set(on: boolean) {
    this.on = on; this.obj.visible = on;
    const a = audio();
    if (on && a && !this.noiseSrc) {   // the rain's hiss: filtered noise, looping
      const len = a.ctx.sampleRate * 2, b = a.ctx.createBuffer(1, len, a.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = a.ctx.createBufferSource(); src.buffer = b; src.loop = true; const f = a.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
      const g = a.ctx.createGain(); g.gain.value = 0.05; src.connect(f).connect(g).connect(a.out); src.start(); this.noiseSrc = src;
    } else if (!on && this.noiseSrc) { this.noiseSrc.stop(); this.noiseSrc = null; }
  }
  /** Each frame: the streaks fall round the camera (they follow it). */
  update(dt: number, cam: THREE.Vector3) {
    if (!this.on) return;
    this.obj.position.set(cam.x, cam.y - 30, cam.z);
    for (let i = 0; i < this.n; i++) { const k = i * 6; this.pos[k + 1] -= 85 * dt; this.pos[k + 4] -= 85 * dt; if (this.pos[k + 4] < -40) this.seed(i); }
    (this.obj.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
/** The monsoon months (June to September): it rains. */
export function monsoon(now = new Date()) { const m = now.getMonth() + 1; return m >= 6 && m <= 9; }

// ---- ferries ------------------------------------------------------------------------------------------------------
interface FerryRoute { name: string; line: [number, number][]; len: number; boat: THREE.Group; s: number; dir: 1 | -1; wait: number }
/** Goa's river ferries (public/data/ferries.json, from OpenStreetMap): each boat runs back and forth on its real route
 *  and waits at each ramp. Stand at a ramp and take it: you ride across. */
export class Ferries {
  group = new THREE.Group();
  list: FerryRoute[] = [];
  riding: FerryRoute | null = null;
  private waitingAt: { f: FerryRoute; end: 0 | 1 } | null = null;
  /** You got off at the far side (where to stand). */
  onLanded: (x: number, z: number, name: string) => void = () => {};
  onBoard: (f: FerryRoute) => void = () => {};

  async load(d: { centre: [number, number]; W: number; H: number; kxLat?: number }, T: number, placeName: (x: number, z: number, not?: string) => string) {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}data/ferries.json`); if (!r.ok) return;
      const raw = await r.json() as { name: string; line: [number, number][] }[];
      const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
      for (const f of raw) {
        const line = f.line.map(([la, lo]) => [(lo - clon) * kx + d.W * T / 2, (clat - la) * ky + d.H * T / 2] as [number, number]);
        if (!line.every(([x, z]) => x > 0 && z > 0 && x < d.W * T && z < d.H * T)) continue;
        let len = 0; for (let i = 1; i < line.length; i++) len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
        if (len < 60) continue;
        const a = placeName(...line[0]);
        const name = f.name === 'Ferry' ? `${a} ferry` : f.name;   // unnamed in the map: called after its near bank (the far one is a guess)
        const boat = ferryBoat(); this.group.add(boat);
        this.list.push({ name, line, len, boat, s: Math.random() * len, dir: Math.random() < 0.5 ? 1 : -1, wait: 0 });
      }
    } catch { /* no ferries */ }
  }

  private at(f: FerryRoute, s: number): [number, number, number] {
    let acc = 0;
    for (let i = 1; i < f.line.length; i++) {
      const [ax, az] = f.line[i - 1], [bx, bz] = f.line[i], l = Math.hypot(bx - ax, bz - az);
      if (acc + l >= s) { const t = (s - acc) / (l || 1); return [ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(bz - az, bx - ax)]; }
      acc += l;
    }
    const n = f.line.length; return [f.line[n - 1][0], f.line[n - 1][1], 0];
  }
  /** The ramp (end 0 or 1) nearest (x, z) within 30 m, if any. */
  rampNear(x: number, z: number): { f: FerryRoute; end: 0 | 1; x: number; z: number } | null {
    for (const f of this.list) for (const end of [0, 1] as const) { const [ex, ez] = f.line[end ? f.line.length - 1 : 0]; if (Math.hypot(ex - x, ez - z) < 30) return { f, end, x: ex, z: ez }; }
    return null;
  }
  /** Wait at a ramp: you board when the ferry docks there. */
  wait(f: FerryRoute, end: 0 | 1) {
    const docked = f.wait > 0 && ((end === 0 && f.s <= 0.01) || (end === 1 && f.s >= f.len - 0.01));
    if (docked) { this.riding = f; this.waitingAt = null; this.onBoard(f); } else this.waitingAt = { f, end };
    return docked;
  }

  update(dt: number) {
    for (const f of this.list) {
      if (f.wait > 0) { f.wait -= dt; }
      else {
        f.s += f.dir * 3.2 * dt;   // about 11 km/h, a river ferry's pace
        if (f.s <= 0 || f.s >= f.len) {   // docked: wait half a minute, then back
          f.s = Math.max(0, Math.min(f.len, f.s)); f.wait = 25; f.dir = (f.s <= 0 ? 1 : -1);
          const end = f.s <= 0 ? 0 : 1;
          if (this.riding === f) { const [x, z] = f.line[end ? f.line.length - 1 : 0]; this.riding = null; this.onLanded(x, z, f.name); }
          else if (this.waitingAt?.f === f && this.waitingAt.end === end) { this.riding = f; this.waitingAt = null; this.onBoard(f); }
        }
      }
      const [x, z, h] = this.at(f, f.s);
      f.boat.position.set(x, 0.2, z); f.boat.rotation.y = -h;
    }
  }
  /** While riding: where you stand on the deck. */
  hold(): { x: number; z: number; y: number; heading: number } | null {
    const f = this.riding; if (!f) return null;
    const [x, z, h] = this.at(f, f.s); return { x, z, y: 1.6, heading: h };
  }
}

function ferryBoat(): THREE.Group {
  const g = new THREE.Group(), mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(18, 1.4, 7), mat(0x2a5a9a)); hull.position.y = 0.3; g.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.2, 6.6), mat(0x8a8478)); deck.position.y = 1.1; g.add(deck);
  const band = new THREE.Mesh(new THREE.BoxGeometry(18.1, 0.35, 7.1), mat(0xf2f0ea)); band.position.y = 0.95; g.add(band);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 2.6), mat(0xf2e6c8)); cabin.position.set(0, 2.4, -2.1); g.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.25, 3), mat(0xc8402a)); roof.position.set(0, 3.7, -2.1); g.add(roof);
  for (const s of [-1, 1]) { const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.15, 6.2), mat(0x5a5a5a)); ramp.position.set(s * 9.4, 1.05, 0); ramp.rotation.z = s * 0.35; g.add(ramp); }
  g.traverse(o => { (o as THREE.Mesh).castShadow = true; });
  return g;
}
