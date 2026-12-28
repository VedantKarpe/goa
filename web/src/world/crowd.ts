// The everyday crowd: the people out on Goa's streets who are not anyone in particular. Shoppers and passers-by on the
// pavements, a queue at the bus stop, aunties chatting outside the church after Mass, kids at the school gate, people
// on the beach in the evening, a neighbour at the gate of a house. They are spread by what is really there, from
// OpenStreetMap (tools/crowd_spots.py: bus stops, markets, places to eat, churches, temples, schools, clinics, banks,
// taxi stands, shops, parks and squares), by the houses on the map and by the beaches' sand, and come and go by the time of day.
// Nobody stands about in an empty field.
//
// Cheap by design: a handful of figure shapes, each drawn as one instanced mesh (every person a copy in their own
// clothes and skin), so hundreds of people cost a few draws. They are made a map square at a time, nearest the child
// first, a little each frame (world/lazy.ts), and only the nearest are drawn and moved.
import { FOLK_K, PACE_K } from './lifeSize';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roadClear, type Network } from './network';
import { T, type Ground, type PanjimData } from './data';
import { LazyChunks } from './lazy';
import { toonRamp, addOutlines } from './toon';
import { STEP } from './aaa'; import { realShape, realLeg } from './aaaPeople'; import { folk, worn, CROWD, LEG_Y, LEG_Z } from '../entities/folk';

/** How big people are drawn: 1 on the street, larger from high above so they can still be seen (systems/fromAbove.ts). */
export const figures = { scale: 1 };

const SQ = 200;                                  // a crowd square, metres
const sqKey = (x: number, z: number) => (Math.floor(x / SQ) + 2048) * 4096 + Math.floor(z / SQ) + 2048;
const CELL = 60;                                 // the streets' index, metres
const cellKey = (x: number, z: number) => (Math.floor(x / CELL) + 8192) * 16384 + Math.floor(z / CELL) + 8192;

// ---- when people are out (by the hour: [hour, how many of them]) ------------------------------------------------
const CURVES: [number, number][][] = [
  /* 0 street */  [[0, 0.04], [5, 0.04], [6.5, 0.4], [8, 0.9], [11, 1], [13, 0.7], [15, 0.75], [17, 1], [20, 1], [22, 0.45], [23.5, 0.06], [24, 0.04]],
  /* 1 market */  [[0, 0], [5.5, 0], [6.5, 0.7], [8, 1], [12, 1], [14, 0.55], [17, 0.85], [20, 0.6], [21, 0], [24, 0]],
  /* 2 worship */ [[0, 0], [5.5, 0], [6.5, 0.85], [8, 0.8], [9.5, 0.55], [16, 0.5], [17.5, 0.95], [19.5, 0.95], [20.5, 0.3], [22, 0], [24, 0]],
  /* 3 beach */   [[0, 0.02], [6, 0.05], [7, 0.35], [9, 0.45], [12, 0.35], [15, 0.6], [16.5, 1], [19, 1], [20, 0.6], [22, 0.2], [24, 0.02]],
  /* 4 school */  [[0, 0], [7, 0], [7.3, 1], [8.4, 1], [9, 0.12], [12.8, 0.12], [13.2, 1], [14, 1], [14.5, 0], [24, 0]],
  /* 5 home */    [[0, 0], [6, 0.05], [7, 0.5], [9, 0.6], [12, 0.35], [16, 0.6], [18, 1], [20.5, 0.8], [22, 0.1], [24, 0]],
  /* 6 eat */     [[0, 0.12], [6, 0.1], [8, 0.6], [12, 0.9], [14, 0.6], [18, 0.8], [20, 1], [23, 0.6], [24, 0.12]],
];
const C_STREET = 0, C_MARKET = 1, C_WORSHIP = 2, C_BEACH = 3, C_SCHOOL = 4, C_HOME = 5, C_EAT = 6;
function curveAt(c: [number, number][], h: number): number {
  for (let i = 1; i < c.length; i++) if (h <= c[i][0]) { const [h0, v0] = c[i - 1], [h1, v1] = c[i]; return v0 + (v1 - v0) * (h - h0) / (h1 - h0 || 1); }
  return c[c.length - 1][1];
}

// ---- what they look like ------------------------------------------------------------------------------------------
// the shapes: 0 man, 1 man in a cap, 2 old man in a kurta, 3 woman in a sari, 4 woman or girl in a dress, 5 woman with
// a basket on her head, 6 woman with an umbrella, 7 man with a shoulder bag, 8 tourist in a straw hat
const NT = 9;
const LEGS = [true, true, true, false, true, false, false, true, true];
const SKIN = [0xd8a880, 0xb8794a, 0x7a4e30];
const TOPS = [0xf6f2e8, 0xd8443a, 0x2f7fc0, 0xf2c230, 0x3a9a5a, 0xe07a30, 0xc2267a, 0x1f8a8a, 0x6a3a8a, 0xe8e0c8, 0x8ab8e0, 0xf08aa8, 0x2b2b33];
const BOTS = [0x2b3a6a, 0x3a3a46, 0x5a4a3a, 0x6a6a70, 0x1d1d22, 0xc8b890, 0x2f4f7f];
const SARIS = [0xc2267a, 0x1f8a8a, 0xe07a30, 0x2e8b57, 0xd8443a, 0x6a3a8a, 0xf2c230, 0x2f7fc0];

/** One shape as a single geometry: each part marked (aPart) as its own colour (0), or the person's top (1), bottom (2)
 *  or skin (3), so every copy wears its own clothes. */
function shape(t: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, part: number, hex: number, x: number, y: number, z = 0, rx = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo; if (rx) g.rotateX(rx); g.translate(x, y, z); g.deleteAttribute('uv');
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(part ? 0xffffff : hex), pa = new Float32Array(n).fill(part);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(pa, 1)); parts.push(g);
  };
  const HAIR = 0x1a1410, GREY = 0xc8c8c8;
  const robe = t === 3 || t === 5 || t === 6;
  if (robe) add(new THREE.CylinderGeometry(0.22, 0.3, 0.9, 8), 2, 0, 0, 0.45);                  // the sari to the ground
  if (t === 4) add(new THREE.CylinderGeometry(0.22, 0.36, 0.6, 8), 2, 0, 0, 0.75);              // a dress to the knee
  add(new THREE.CylinderGeometry(0.2, 0.25, 0.72, 7), 1, 0, 0, 1.2);                            // the top
  if (t === 2) add(new THREE.CylinderGeometry(0.25, 0.28, 0.35, 7), 1, 0, 0, 0.75);             // the kurta's skirt
  if (robe) add(new THREE.BoxGeometry(0.08, 0.9, 0.5), 2, 0, 0.05, 1.15, 0, 0.5);              // the pallu over the shoulder
  add(new THREE.SphereGeometry(0.2, 8, 6), 3, 0, 0, 1.8);                                        // the head
  const cap = (geo: THREE.BufferGeometry, hex: number, y = 1.86) => add(geo, 0, hex, 0, y);
  if (t === 1) { cap(new THREE.SphereGeometry(0.21, 8, 6, 0, Math.PI * 2, 0, 1.4), 0x2f7fc1, 1.88); add(new THREE.BoxGeometry(0.22, 0.03, 0.2), 0, 0x222222, 0.2, 1.9); }
  else if (t === 8) { add(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 10), 0, 0xe8d8a0, 0, 1.98); add(new THREE.CylinderGeometry(0.18, 0.2, 0.15, 8), 0, 0xe8d8a0, 0, 2.05); }
  else cap(new THREE.SphereGeometry(0.21, 8, 6, 0, Math.PI * 2, 0, 1.3), t === 2 ? GREY : HAIR);
  if (t === 3 || t === 5 || t === 6) add(new THREE.SphereGeometry(0.1, 6, 5), 0, HAIR, -0.18, 1.88);   // a bun
  if (t === 4) add(new THREE.BoxGeometry(0.08, 0.4, 0.3), 0, HAIR, -0.18, 1.62);                        // long hair
  if (t === 5) add(new THREE.CylinderGeometry(0.32, 0.22, 0.2, 8), 0, 0x9a6a3a, 0, 2.08);               // a basket on the head
  if (t === 6) { add(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 4), 0, 0x333333, 0.25, 2.0); add(new THREE.ConeGeometry(0.75, 0.3, 8), 2, 0, 0.25, 2.6); }   // an umbrella (in her sari's colour)
  if (t === 7) add(new THREE.BoxGeometry(0.1, 0.3, 0.3), 0, 0x5a3a2a, 0.05, 1.0, 0.3);
  if (t === 8) add(new THREE.BoxGeometry(0.12, 0.1, 0.16), 0, 0x222222, 0.25, 1.35);                    // a camera
  return mergeGeometries(parts)!;
}

// ---- who they are, for a word when you ask --------------------------------------------------------------------
const LINES: Record<string, string[]> = {
  bus: ['Waiting for the bus since twenty minutes, patrao. It will come when it comes.', 'This bus stop has heard more gossip than the confession box, men.', 'If the conductor shouts "chal, chal", you jump in. Don\'t wait for him to stop!'],
  market: ['Come early, patrao! By ten o\'clock the best fish is gone.', 'Bargain a little, but not too much. These aunties know everybody\'s mother.', 'Bhaji, bangdo, bananas: everything here only, no need to go anywhere.'],
  eat: ['Just one cutting chai, then back to work. Ho, maybe one more.', 'The ros omelette here, patrao! Try it once, you will come every day.', 'Sit, sit. Nobody is in a hurry in Goa.'],
  church: ['Mass just got over. Now the real thing: catching up with everyone outside!', 'Did you see who came for the feast? Whole village, men.', 'Fr. preached for one full hour today. My legs are gone.'],
  temple: ['The aarti was so nice today, patrao. Take the prasad, no?', 'Zatra is coming soon. The whole village will be here then.', 'Ring the bell when you go in, it wakes the god up. That\'s what my aaji says.'],
  mosque: ['Salaam, patrao. Prayers are over, now a little chat with the brothers.'],
  school: ['Bell is going to ring! Teacher will kill me if I\'m late!', 'Today we have a test. I didn\'t study. Don\'t tell my mother!', 'After school, cricket in the ground. You want to play?'],
  clinic: ['Only a fever, patrao. The doctor says rest. Who has time to rest?', 'Queue is so long, men. Whole Goa is sick today only.'],
  bank: ['Bank line, patrao. Bring a book, it will take some time.', 'Server down, they said. Every month same story.'],
  taxi: ['Taxi? Where you want to go? Calangute, Anjuna, anywhere.', 'Thirty years I am driving this road. I know every pothole by name.'],
  shop: ['Just buying some things for the house. My wife gave a list as long as the Mandovi.', 'This shop has everything, patrao, if you can find it.'],
  home: ['Arre, whose son are you? Come, have some water, it\'s hot.', 'Our house is two hundred years old, patrao. The roof leaks only a little.', 'See that mango tree? My grandfather planted it. Best mangoes in the ward.'],
  beach: ['Susegad, patrao. Sun, sea, and nothing to do.', 'Evening time the whole of Goa comes to the beach. Look at the sunset, no?', 'Don\'t go too far in the water, the current is strong here.'],
  park: ['Every evening I do ten rounds of this garden. Doctor\'s orders, patrao.', 'Sit on the bench, watch the world go by. What else is there?', 'In my time this was all open ground, we played football here.'],
  walk: ['Busy, busy, patrao! Going to the market, my wife will shout if I\'m late.', 'Hot today, no? Walk on the shady side, patrao.', 'Going to see my cousin. Or maybe to the taverna. We\'ll see.'],
};
const ROLES = Object.keys(LINES);

interface Agent {
  body: number;   // which mesh draws them
  mode: 0 | 1 | 2;                      // walking a street, standing (often chatting in a group), strolling about a place
  x: number; z: number; y: number; a: number; hx: number; hz: number;
  tpl: number; sc: number; top: number; bot: number; skin: number;
  curve: number; u: number; role: number; said: number;
  t: number; v: number;
  e: number; s: number; side: number; ax: number; az: number; leash: number;          // walking
  lk: number; lx: number; lz: number; kx: number; kz: number; cw: number;             // round a corner (by its point, kx kz) or over at a junction, to (lx, lz); cw: waiting to cross (s)
  fa: number; seed: number;                                                            // standing: the way they face
  pts: number[] | null; i: number; wait: number;                                       // strolling: the spots they go between
  slot: number;
}

export interface CrowdOpts {
  phone: boolean;
  /** Can someone stand at (x, z)? (not a building, the road or the water) */
  offRoad: (x: number, z: number) => boolean;
  /** The named beaches of this map: their stretch of sand is busier. */
  beaches: { x: number; z: number }[];
}

export class Crowd {
  readonly group = new THREE.Group();
  /** The traffic's vehicles (set by the piece): no one steps out in front of them. */
  cars?: readonly { x: number; z: number }[];
  /** The squares waiting to be made: built by the game's per-frame budget, with the houses and the ground (main.ts). */
  readonly lazy = new LazyChunks();
  readonly drawR: number; readonly buildR: number; private cap: number;
  private squares = new Map<number, Agent[]>();
  private queued = new Set<number>();
  private spots = new Map<number, number[]>();     // per square: kind, x, z, ...
  private houses = new Map<number, number[]>();    // per square: x, z, ...
  private shore = new Map<number, number[]>();     // per square: x, z, ... (sand by the water)
  private edges = new Map<number, number[]>();     // per cell: edge, s, ...
  private kinds: string[] = [];
  private prep: Generator<void, void> | null = null;
  private ready = false;
  private bodies: THREE.InstancedMesh[] = []; private legs: THREE.InstancedMesh;
  private attr: { top: THREE.InstancedBufferAttribute; bot: THREE.InstancedBufferAttribute; skin: THREE.InstancedBufferAttribute }[] = [];
  private shown: Agent[] = [];
  /** Drawn close to life (round Tambdi Surla: entities/folk.ts), not as the toy figures; and how many makes there are of each figure (the second a simpler one, for people well off). */
  private real = false; private makes = 1; private hip = [0.85, 0.11];
  private legsNear = 0;
  private selT = 0; private regT = 0; private lastSel = [1e9, 1e9];
  private col = new THREE.Color();

  constructor(private d: PanjimData, private g: Ground, private net: Network, private o: CrowdOpts) {
    this.group.name = 'crowd';
    this.drawR = o.phone ? 190 : 260; this.buildR = this.drawR + 160; this.cap = o.phone ? 320 : 900;   // (a figure is about 300 triangles, twice that with its ink)
    this.real = !!g.glen?.temple && STEP < 4; if (this.real || STEP >= 4) this.makes = 2; if (this.real) this.hip = [LEG_Y, LEG_Z];
    const mat = this.real ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
    mat.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute float aPart;\nattribute vec3 aTop;\nattribute vec3 aBot;\nattribute vec3 aSkin;\n' + sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
  vColor.rgb *= aPart < 0.5 ? vec3(1.0) : aPart < 1.5 ? aTop : aPart < 2.5 ? aBot : aSkin;`);
    };
    mat.customProgramCacheKey = () => this.real ? 'crowd-folk' : 'crowd-body';
    for (let t = 0; t < NT * this.makes; t++) {   // (the realistic pilot: each figure twice, the second a simpler make for people well off)
      const geo = this.real ? folk(CROWD[t % NT], t >= NT ? 0.12 : o.phone ? 0.25 : 0.4).body : STEP >= 4 ? realShape(t % NT, t >= NT) : shape(t), n = this.cap;
      const a = { top: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), bot: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), skin: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3) };
      for (const v of Object.values(a)) v.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aTop', a.top); geo.setAttribute('aBot', a.bot); geo.setAttribute('aSkin', a.skin);
      const m = new THREE.InstancedMesh(geo, mat, n); this.prepMesh(m); if (t >= NT) m.castShadow = false; this.bodies.push(m); this.attr.push(a); this.group.add(m);
    }
    const leg = this.real ? folk(CROWD[0], 0.3).leg! : STEP >= 4 ? realLeg() : new THREE.CylinderGeometry(0.08, 0.08, 0.85, 6).translate(0, -0.42, 0);
    this.legs = new THREE.InstancedMesh(leg, this.real ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshToonMaterial({ gradientMap: toonRamp() }), this.cap * 2); this.prepMesh(this.legs);
    this.legs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 6), 3); this.legs.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.legs);
    if (this.makes > 1) { let all = 0; const L = this.legs; L.onBeforeShadow = () => { all = L.count; L.count = this.legsNear; }; L.onAfterShadow = () => { L.count = all; }; }
    if (STEP < 4 && !this.real) addOutlines(this.group, () => false, 0.1);   // the ink rim, as on everyone else (each rim shares its mesh's copies)
    this.group.traverse(o => { o.frustumCulled = false; if (o.userData.ink) { o.visible = false; o.castShadow = false; } });   // (the copies move about: no bounds to cull by)
  }

  private prepMesh(m: THREE.InstancedMesh) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false;
    m.castShadow = !this.o.phone; m.receiveShadow = true;
  }

  /** Fetch where people gather (a small file, after the start: nothing waits for it). */
  load(url = `${import.meta.env.BASE_URL}data/crowd.json`) {
    fetch(url).then(r => (r.ok ? r.json() : null)).then((j: { k: string[]; p: number[][] } | null) => { this.prep = this.prepare(j); }).catch(() => { this.prep = this.prepare(null); });
  }

  // the spots, the streets, the houses and the shore, sorted into squares a little at a time
  private *prepare(j: { k: string[]; p: number[][] } | null): Generator<void, void> {
    const d = this.d, W = d.W * T, H = d.H * T;
    const push = (m: Map<number, number[]>, k: number, ...v: number[]) => { let a = m.get(k); if (!a) m.set(k, a = []); a.push(...v); };
    if (j) {
      this.kinds = j.k;
      const [lat0, lon0] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? lat0) * Math.PI / 180), ky = 110540;
      j.p.forEach((flat, k) => {
        let la = 0, lo = 0;
        for (let i = 0; i < flat.length; i += 2) {
          la += flat[i]; lo += flat[i + 1];
          const x = (lo / 1e5 - lon0) * kx + W / 2, z = (lat0 - la / 1e5) * ky + H / 2;
          if (x > 0 && z > 0 && x < W && z < H) push(this.spots, sqKey(x, z), k, x, z);
        }
      });
    }
    yield;
    // the streets people walk along (not the bridges' decks or the big highways)
    const net = this.net;
    for (let e = 0; e < net.edges.length; e++) {
      const E = net.edges[e]; if (E.deck !== null || E.cls === 0 || E.len < 8) continue;
      for (let s = 4; s < E.len - 2; s += 15) { const p = net.at(e, s); push(this.edges, cellKey(p.x, p.z), e, s); }
      if (e % 400 === 399) yield;
    }
    // the houses (the map's kind 0), and the sand by the water
    for (let i = 0; i < d.b.length; i++) {
      const b = d.b[i]; if (b[2] !== 0 || b[3] < 40) continue;
      const f = b[0]; let sx = 0, sz = 0; const n = f.length / 2; for (let q = 0; q < f.length; q += 2) { sx += f[q]; sz += f[q + 1]; }
      const x = sx / n * T, z = sz / n * T; push(this.houses, sqKey(x, z), x, z);
      if (i % 6000 === 5999) yield;
    }
    const at = (x: number, y: number) => d.rows[y]?.[x];
    const taken = new Set<number>();
    for (let y = 1; y < d.H - 1; y += 2) {
      for (let x = 1; x < d.W - 1; x += 2) {
        const c = at(x, y); if (c !== 'S' && c !== 'B') continue;
        let wet = false; for (let k = 1; k <= 5 && !wet; k++) if (at(x + k, y) === 'W' || at(x - k, y) === 'W' || at(x, y + k) === 'W' || at(x, y - k) === 'W') wet = true;
        if (!wet) continue;
        const ck = Math.floor(x / 2) * 65536 + Math.floor(y / 2); if (taken.has(ck)) continue; taken.add(ck);   // one a 40 m patch
        const X = (x + 0.5) * T, Z = (y + 0.5) * T; push(this.shore, sqKey(X, Z), X, Z);
      }
      if (y % 120 === 119) yield;
    }
    this.ready = true;
  }

  /** The street nearest (x, z) within r metres, as an edge and how far along it (or null). */
  private nearestStreet(x: number, z: number, r: number): { e: number; s: number; d: number } | null {
    let best: { e: number; s: number; d: number } | null = null;
    const c0x = Math.floor(x / CELL), c0z = Math.floor(z / CELL), n = Math.ceil(r / CELL);
    for (let i = -n; i <= n; i++) for (let k = -n; k <= n; k++) {
      const a = this.edges.get((c0x + i + 8192) * 16384 + c0z + k + 8192); if (!a) continue;
      for (let q = 0; q < a.length; q += 2) { const p = this.net.at(a[q], a[q + 1]), dd = Math.hypot(p.x - x, p.z - z); if (dd < r && (!best || dd < best.d)) best = { e: a[q], s: a[q + 1], d: dd }; }
    }
    return best;
  }

  // ---- making a square's people ---------------------------------------------------------------------------------
  private *makeSquare(key: number): Generator<void, void> {
    const list: Agent[] = []; this.squares.set(key, list);
    let seed = (key * 2654435761) >>> 0 || 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sp = this.spots.get(key) ?? [];
    for (let i = 0; i < sp.length; i += 3) { this.gather(this.kinds[sp[i]] ?? 'shop', sp[i + 1], sp[i + 2], list, rnd); if (i % 24 === 21) yield; }
    const hs = this.houses.get(key) ?? [];
    for (let i = 0; i < hs.length; i += 2) {
      const r = rnd();
      if (r < 0.13) this.group_(hs[i], hs[i + 1], rnd() < 0.5 ? 1 : 2, 4, 12, C_HOME, ROLES.indexOf('home'), list, rnd);   // someone at the gate, or two neighbours chatting
      else if (r < 0.27) this.walker(hs[i], hs[i + 1], C_STREET, ROLES.indexOf('walk'), list, rnd);
      if (i % 80 === 78) yield;
    }
    const sh = this.shore.get(key) ?? [];
    for (let i = 0; i < sh.length; i += 2) {
      const x = sh[i], z = sh[i + 1], named = this.o.beaches.some(b => Math.hypot(b.x - x, b.z - z) < 1300);
      const n = named ? 1 + Math.floor(rnd() * 4.5) : rnd() < 0.3 ? 1 : 0;
      for (let k = 0; k < n; k++) {
        if (rnd() < 0.45) this.stroller(x, z, 28, C_BEACH, ROLES.indexOf('beach'), list, rnd, true);
        else this.group_(x, z, 1 + Math.floor(rnd() * 3), 0, 14, C_BEACH, ROLES.indexOf('beach'), list, rnd, true);
      }
      if (i % 20 === 18) yield;
    }
  }

  /** The people a spot brings: who stands there, who strolls about it, who walks the streets round it. */
  private gather(kind: string, x: number, z: number, list: Agent[], rnd: () => number) {
    const role = Math.max(0, ROLES.indexOf(kind)), walk = ROLES.indexOf('walk');
    const groups = (n: number, size: number, r0: number, r1: number, curve: number) => { for (let k = 0; k < n; k++) this.group_(x, z, Math.max(1, Math.round(size * (0.6 + rnd() * 0.8))), r0, r1, curve, role, list, rnd); };
    const strollers = (n: number, r: number, curve: number) => { for (let k = 0; k < n; k++) this.stroller(x, z, r, curve, role, list, rnd); };
    const walkers = (n: number, curve: number) => { for (let k = 0; k < n; k++) if (rnd() < n - k) this.walker(x, z, curve, walk, list, rnd); };
    switch (kind) {
      case 'bus': this.busQueue(x, z, 3 + Math.floor(rnd() * 5), role, list, rnd); walkers(2, C_STREET); break;
      case 'market': groups(5, 3, 4, 34, C_MARKET); strollers(16, 36, C_MARKET); walkers(8, C_MARKET); break;
      case 'eat': groups(rnd() < 0.5 ? 2 : 1, 2.5, 3, 12, C_EAT); walkers(1.2, C_EAT); break;
      case 'church': groups(3, 4, 8, 32, C_WORSHIP); strollers(5, 28, C_WORSHIP); walkers(3, C_WORSHIP); break;
      case 'temple': groups(2, 3, 6, 22, C_WORSHIP); strollers(3, 18, C_WORSHIP); walkers(1.5, C_WORSHIP); break;
      case 'mosque': groups(1, 3, 6, 20, C_WORSHIP); walkers(1, C_WORSHIP); break;
      case 'school': groups(4, 3, 6, 30, C_SCHOOL); walkers(4, C_SCHOOL); break;
      case 'clinic': case 'bank': groups(1, 2, 3, 10, C_STREET); walkers(1.2, C_STREET); break;
      case 'taxi': groups(1, 2.5, 3, 10, C_STREET); break;
      case 'park': groups(rnd() < 0.6 ? 1 : 0, 2.5, 2, 18, C_HOME); strollers(3, 24, C_HOME); walkers(0.3, C_HOME); break;   // the morning and evening walks (a big park is a spot every 35 m: tools/crowd_spots.py)
      default: if (rnd() < 0.65) groups(1, 1.8, 3, 10, C_STREET); walkers(1.3, C_STREET);   // a shop
    }
  }

  /** A new person's looks, by the kind of place (school kids in uniform, tourists on the beach, saris at the temple). */
  private dress(a: Agent, role: string, rnd: () => number) {
    const r = rnd(), pick = <X,>(l: X[]) => l[Math.floor(rnd() * l.length)];
    a.skin = SKIN[rnd() < 0.15 ? 0 : rnd() < 0.55 ? 1 : 2]; a.top = pick(TOPS); a.bot = pick(BOTS); a.sc = 1.22;
    if (role === 'school') { a.tpl = rnd() < 0.5 ? 0 : 4; a.top = 0xf6f4ee; a.bot = rnd() < 0.5 ? 0x2a3a6a : 0x6a2a2a; a.sc = 0.86 + rnd() * 0.1; return; }
    if (role === 'beach') {
      a.tpl = r < 0.32 ? 8 : r < 0.55 ? 4 : r < 0.75 ? 0 : r < 0.85 ? 6 : 3;
      if (a.tpl === 8 || rnd() < 0.3) a.skin = SKIN[rnd() < 0.5 ? 0 : 1];
      if (rnd() < 0.18) { a.sc = 0.86; a.tpl = rnd() < 0.5 ? 0 : 4; }
    } else if (role === 'temple') a.tpl = r < 0.5 ? 3 : r < 0.65 ? 6 : r < 0.85 ? 2 : 0;
    else if (role === 'church') a.tpl = r < 0.35 ? 4 : r < 0.5 ? 3 : r < 0.7 ? 2 : r < 0.9 ? 0 : 7;
    else if (role === 'market') a.tpl = r < 0.3 ? 5 : r < 0.5 ? 3 : r < 0.65 ? 4 : r < 0.75 ? 6 : r < 0.9 ? 0 : 1;
    else if (role === 'taxi') a.tpl = r < 0.5 ? 1 : 0;
    else a.tpl = r < 0.26 ? 0 : r < 0.38 ? 1 : r < 0.48 ? 2 : r < 0.64 ? 3 : r < 0.8 ? 4 : r < 0.88 ? 6 : 7;
    if (a.tpl === 3 || a.tpl === 5 || a.tpl === 6) a.bot = a.top = pick(SARIS);
    if (a.tpl === 4) a.bot = pick(SARIS);
    if (a.tpl === 2) { a.top = rnd() < 0.6 ? 0xf6f2e8 : pick(TOPS); a.bot = 0xe8e0c8; }
    if (role !== 'beach' && rnd() < 0.07) { a.sc = 0.86 + rnd() * 0.1; if (a.tpl === 2 || a.tpl === 5 || a.tpl === 6) a.tpl = 4; }   // a child along with them
  }

  private agent(mode: 0 | 1 | 2, x: number, z: number, curve: number, role: number, rnd: () => number): Agent {
    const a: Agent = { mode, x, z, y: this.g.groundAt(x, z) + 0.15, a: 0, hx: 1, hz: 0, tpl: 0, sc: 1.22, top: 0, bot: 0, skin: 0, body: 0, curve, u: rnd(), role, said: 0, t: rnd() * 6, v: 2.4 + rnd() * 1.1, e: 0, s: 0, side: 1, ax: x, az: z, leash: 160, lk: 0, lx: 0, lz: 0, kx: 0, kz: 0, cw: -1, fa: 0, seed: rnd() * 100, pts: null, i: 0, wait: rnd() * 8, slot: -1 };
    this.dress(a, ROLES[role] ?? 'walk', rnd);
    if (a.sc < 1) a.v *= 1.2;
    return a;
  }

  /** A free spot r0..r1 metres from (x, z), or null. */
  private freeNear(x: number, z: number, r0: number, r1: number, rnd: () => number): [number, number] | null {
    for (let k = 0; k < 10; k++) { const ang = rnd() * 6.283, r = r0 + rnd() * (r1 - r0), X = x + Math.cos(ang) * r, Z = z + Math.sin(ang) * r; if (this.o.offRoad(X, Z)) return [X, Z]; }
    return null;
  }

  /** n people standing together, facing each other (one alone looks about). */
  private group_(x: number, z: number, n: number, r0: number, r1: number, curve: number, role: number, list: Agent[], rnd: () => number, sandOnly = false) {
    const c = this.freeNear(x, z, r0, r1, rnd); if (!c) return;
    if (sandOnly && !this.sand(c[0], c[1])) return;
    const u = rnd(), rad = n === 1 ? 0 : 0.95 + n * 0.12, a0 = rnd() * 6.283;
    for (let k = 0; k < n; k++) {
      const ang = a0 + k * 6.283 / n + (rnd() - 0.5) * 0.4, X = c[0] + Math.cos(ang) * rad, Z = c[1] + Math.sin(ang) * rad;
      if (n > 1 && !this.o.offRoad(X, Z)) continue;
      const a = this.agent(1, X, Z, curve, role, rnd); a.u = Math.min(0.999, u + (rnd() - 0.5) * 0.08);   // a group comes and goes together
      a.fa = n === 1 ? rnd() * 6.283 : -Math.atan2(c[1] - Z, c[0] - X);
      list.push(a);
    }
  }

  private sand(x: number, z: number) { const ch = this.d.rows[Math.floor(z / T)]?.[Math.floor(x / T)]; return ch === 'S' || ch === 'B'; }

  /** Someone pottering between a few spots of their own about a place (the market, the churchyard, the beach). */
  private stroller(x: number, z: number, r: number, curve: number, role: number, list: Agent[], rnd: () => number, sandOnly = false) {
    const pts: number[] = [];
    // each spot reachable from the one before in a straight line on open ground (not through a house or over the road)
    const clear = (ax: number, az: number, bx: number, bz: number) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az)); for (let i = 1; i < n; i++) if (!this.o.offRoad(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false; return true; };
    for (let k = 0; k < 6 && pts.length < 8; k++) { const p = this.freeNear(x, z, 0, r, rnd); if (p && (!sandOnly || this.sand(p[0], p[1])) && (!pts.length || clear(pts[pts.length - 2], pts[pts.length - 1], p[0], p[1]))) pts.push(p[0], p[1]); }
    while (pts.length > 4 && !clear(pts[pts.length - 2], pts[pts.length - 1], pts[0], pts[1])) pts.length -= 2;   // and back round to the first
    if (pts.length < 4 || (pts.length > 4 && !clear(pts[pts.length - 2], pts[pts.length - 1], pts[0], pts[1]))) return;
    const a = this.agent(2, pts[0], pts[1], curve, role, rnd); a.pts = pts; a.i = 0; a.v = (a.sc < 1 ? 2.6 : 1.3) + rnd() * 0.5;
    list.push(a);
  }

  /** Someone walking the streets round a place, on the pavement, not straying far from it. */
  private walker(x: number, z: number, curve: number, role: number, list: Agent[], rnd: () => number) {
    const st = this.nearestStreet(x, z, 70); if (!st) return;
    const E = this.net.edge(st.e), e = rnd() < 0.5 ? st.e : ~st.e, s = e < 0 ? E.len - st.s : st.s;
    const p = this.net.at(e, s);
    const a = this.agent(0, p.x, p.z, curve, role, rnd); a.e = e; a.side = this.net.footClear(e, rnd() < 0.5 ? 1 : -1); a.ax = x; a.az = z; a.leash = 120 + rnd() * 120;
    const [s0, s1] = this.net.footSpan(e, a.side); a.s = Math.min(s1, Math.max(s0, s)); const f = this.net.footAt(e, a.s, a.side); a.x = f.x; a.z = f.z; a.y = this.g.groundAt(a.x, a.z) + 0.15;   // on the pavement from the start
    list.push(a);
  }

  /** A few people waiting at a bus stop, in a loose line along the kerb, looking up the road for the bus. */
  private busQueue(x: number, z: number, n: number, role: number, list: Agent[], rnd: () => number) {
    const st = this.nearestStreet(x, z, 30); if (!st) { this.group_(x, z, n, 0, 6, C_STREET, role, list, rnd); return; }
    const p = this.net.at(st.e, st.s), E = this.net.edge(st.e), side = (x - p.x) * p.dz - (z - p.z) * p.dx >= 0 ? 1 : -1, off = E.width / 2 + 2.6;
    const u = rnd(), look = rnd() < 0.5 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const along = (k - n / 2) * 1.5 + (rnd() - 0.5) * 0.5, o2 = off + rnd() * 1.4;
      const X = p.x + p.dx * along + p.dz * o2 * side, Z = p.z + p.dz * along - p.dx * o2 * side;
      if (!this.o.offRoad(X, Z)) continue;
      const a = this.agent(1, X, Z, C_STREET, role, rnd); a.u = Math.min(0.999, u * 0.8 + rnd() * 0.1);
      a.fa = -Math.atan2(p.dz * look, p.dx * look) + (rnd() - 0.5) * 0.8;   // up the road, the way the bus comes
      list.push(a);
    }
  }

  // ---- every frame ----------------------------------------------------------------------------------------------
  /** Prepare a little, queue the squares coming near, pick who is drawn (a few times a second) and move them. */
  update(dt: number, min: number, px: number, pz: number, hidden: boolean, prepBudget = 1) {
    if (this.prep) { const t0 = performance.now(); while (performance.now() - t0 < prepBudget) if (this.prep.next().done) { this.prep = null; break; } }
    this.group.visible = !hidden;
    if (!this.ready || hidden) return;
    this.regT -= dt;
    if (this.regT <= 0) {
      this.regT = 0.4;
      const r = this.buildR, x0 = Math.floor((px - r) / SQ), x1 = Math.floor((px + r) / SQ), z0 = Math.floor((pz - r) / SQ), z1 = Math.floor((pz + r) / SQ);
      for (let i = x0; i <= x1; i++) for (let k = z0; k <= z1; k++) {
        const cx = (i + 0.5) * SQ, cz = (k + 0.5) * SQ; if (Math.hypot(cx - px, cz - pz) > r + SQ * 0.71) continue;
        const key = (i + 2048) * 4096 + k + 2048; if (this.queued.has(key)) continue;
        this.queued.add(key); this.lazy.add(key, cx, cz, () => this.makeSquare(key));
      }
    }
    this.selT -= dt;
    if (this.selT <= 0 || Math.hypot(px - this.lastSel[0], pz - this.lastSel[1]) > 25) this.select(min, px, pz);
    const now = performance.now() / 1000;
    for (const a of this.shown) this.step(a, dt, now);
    this.write();
  }

  /** Who is drawn: everyone out at this hour within reach, nearest first, up to the cap. */
  private select(min: number, px: number, pz: number) {
    this.selT = 0.3; this.lastSel = [px, pz];
    const h = (min / 60) % 24, cv = CURVES.map(c => curveAt(c, h)), R = this.drawR, out: [Agent, number][] = [];
    for (const [key, list] of this.squares) {
      const cx = (Math.floor(key / 4096) - 2048 + 0.5) * SQ, cz = (key % 4096 - 2048 + 0.5) * SQ;
      if (Math.hypot(cx - px, cz - pz) > R + SQ * 0.75) continue;
      for (const a of list) { if (a.u >= cv[a.curve]) continue; const dd = Math.hypot(a.x - px, a.z - pz); if (dd < R) out.push([a, dd]); }
    }
    if (out.length > this.cap) { out.sort((p, q) => p[1] - q[1]); out.length = this.cap; }
    for (const a of this.shown) a.slot = -1;
    if (this.makes > 1) { out.sort((p, q) => Number(p[1] > 42) - Number(q[1] > 42) || p[0].tpl - q[0].tpl); this.shown = out.map(p => p[0]); }   // (those near you first: only they cast shadows)
    else this.shown = out.map(p => p[0]).sort((p, q) => p.tpl - q.tpl);
    const counts = new Array(NT * this.makes).fill(0); let legs = 0; this.legsNear = 0;
    for (const a of this.shown) {
      a.body = a.tpl + (this.makes > 1 && Math.hypot(a.x - px, a.z - pz) > 42 ? NT : 0);
      a.slot = counts[a.body]++;
      const at = this.attr[a.body], i = a.slot * 3;
      this.col.setHex(a.top); if (this.real) worn(this.col); at.top.array[i] = this.col.r; at.top.array[i + 1] = this.col.g; at.top.array[i + 2] = this.col.b;
      this.col.setHex(a.bot); if (this.real) worn(this.col); at.bot.array[i] = this.col.r; at.bot.array[i + 1] = this.col.g; at.bot.array[i + 2] = this.col.b;
      this.col.setHex(a.skin); at.skin.array[i] = this.col.r; at.skin.array[i + 1] = this.col.g; at.skin.array[i + 2] = this.col.b;
      if (LEGS[a.tpl]) { this.col.setHex(a.tpl === 4 ? a.skin : a.bot); if (this.real && a.tpl !== 4) worn(this.col); for (let k = 0; k < 2; k++) this.legs.setColorAt(legs++, this.col); if (a.body < NT) this.legsNear = legs; }
    }
    for (let t = 0; t < NT * this.makes; t++) { const m = this.bodies[t]; m.count = counts[t]; m.visible = counts[t] > 0; const a = this.attr[t]; a.top.needsUpdate = a.bot.needsUpdate = a.skin.needsUpdate = true; this.inkCount(m); }
    this.legs.count = legs; this.legs.visible = legs > 0; if (this.legs.instanceColor) this.legs.instanceColor.needsUpdate = true; this.inkCount(this.legs);
  }
  private inkCount(m: THREE.InstancedMesh) { for (const c of m.children) if (c.userData.ink) { (c as THREE.InstancedMesh).count = m.count; c.visible = m.visible; } }

  private step(a: Agent, dt: number, now: number) {
    if (a.mode === 0) {   // along the pavement; at a corner, on to another street, turning back towards home if far
      a.t += dt * 7;
      if (a.lk) {   // rounding the corner, or crossing at the junction, to the next street's pavement
        if (a.cw >= 0) {   // at the kerb: across only when the road is clear
          if (!roadClear(this.cars, a.x, a.z, a.lx, a.lz, a.cw)) { a.cw += dt; a.t -= dt * 7; a.a = -Math.atan2(a.lz - a.z, a.lx - a.x); return; }
          a.cw = -1;
        }
        const tx = a.lk === 2 ? a.kx : a.lx, tz = a.lk === 2 ? a.kz : a.lz, dx = tx - a.x, dz = tz - a.z, dd = Math.hypot(dx, dz), st = a.v * PACE_K * dt;
        if (dd <= st) { a.x = tx; a.z = tz; a.lk--; } else { a.x += dx / dd * st; a.z += dz / dd * st; a.hx = dx / dd; a.hz = dz / dd; a.a = -Math.atan2(a.hz, a.hx); }
        a.y = this.g.groundAt(a.x, a.z) + 0.15; return;
      }
      a.s += a.v * PACE_K * dt;
      if (a.s > this.net.footSpan(a.e, a.side)[1]) {   // the pavement ends at the junction: on to another street
        const n = this.net.nodes[this.net.end(a.e)], back = ~a.e;
        const opts = n.out.filter(o => o !== back && this.net.edge(o).deck === null && this.net.edge(o).cls !== 0);
        const far = Math.hypot(n.x - a.ax, n.z - a.az) > a.leash;
        let nx = back;
        if (opts.length) {
          const home = far ? opts.filter(o => { const m = this.net.nodes[this.net.end(o)]; return Math.hypot(m.x - a.ax, m.z - a.az) < Math.hypot(n.x - a.ax, n.z - a.az); }) : opts;
          const l = home.length ? home : opts; nx = l[Math.floor(Math.random() * l.length)];
        }
        const side = this.net.turnSide(a.e, nx, a.side), k = this.net.corner(a.e, nx, a.side, side);
        a.side = side; a.e = nx; a.s = this.net.footSpan(nx, a.side)[0];
        const f = this.net.footAt(nx, a.s, a.side); a.lx = f.x; a.lz = f.z; a.lk = 1; a.cw = 0; if (k) { a.kx = k.x; a.kz = k.z; a.lk = 2; a.cw = -1; } return;
      }
      const p = this.net.footAt(a.e, a.s, a.side);
      a.x = p.x; a.z = p.z; a.hx = p.dx; a.hz = p.dz; a.a = -Math.atan2(a.hz, a.hx);
      a.y = this.g.groundAt(a.x, a.z) + 0.15;
    } else if (a.mode === 2 && a.pts) {   // strolling between their spots, a wait at each
      if (a.wait > 0) { a.wait -= dt; a.a += Math.sin(now * 0.4 + a.seed) * dt * 0.3; return; }
      const tx = a.pts[a.i * 2], tz = a.pts[a.i * 2 + 1], dx = tx - a.x, dz = tz - a.z, dd = Math.hypot(dx, dz);
      if (dd < 0.3) { a.i = (a.i + 1) % (a.pts.length / 2); a.wait = 2 + Math.random() * 9; return; }
      const k = Math.min(1, a.v * PACE_K * dt / dd); a.x += dx * k; a.z += dz * k; a.hx = dx / dd; a.hz = dz / dd; a.a = -Math.atan2(a.hz, a.hx); a.t += dt * (a.sc < 1 ? 10 : 6);
      a.y = this.g.groundAt(a.x, a.z) + 0.15;
    } else {   // standing: chatting, looking about a little
      a.a = a.fa + Math.sin(now * 0.35 + a.seed) * 0.3 + Math.sin(now * 1.3 + a.seed * 3) * 0.06;
    }
  }

  /** The drawn people's places and their legs' swing. */
  private write() {
    let legs = 0; const L = this.legs.instanceMatrix.array as Float32Array;
    for (const a of this.shown) {
      const M = this.bodies[a.body].instanceMatrix.array as Float32Array, o = a.slot * 16, s = a.sc * FOLK_K * figures.scale, c = Math.cos(a.a), sn = Math.sin(a.a);
      const moving = a.mode === 0 || (a.mode === 2 && a.wait <= 0), bob = moving ? Math.abs(Math.sin(a.t)) * 0.05 : 0, y = a.y + bob;
      M[o] = c * s; M[o + 1] = 0; M[o + 2] = -sn * s; M[o + 3] = 0;
      M[o + 4] = 0; M[o + 5] = s; M[o + 6] = 0; M[o + 7] = 0;
      M[o + 8] = sn * s; M[o + 9] = 0; M[o + 10] = c * s; M[o + 11] = 0;
      M[o + 12] = a.x; M[o + 13] = y; M[o + 14] = a.z; M[o + 15] = 1;
      if (!LEGS[a.tpl]) continue;
      const sw = moving ? Math.sin(a.t) * 0.5 : 0;
      for (const side of [-1, 1]) {
        const w = sw * side, cw = Math.cos(w), sw2 = Math.sin(w), pz = this.hip[1] * side, q = legs++ * 16;
        L[q] = s * c * cw; L[q + 1] = s * sw2; L[q + 2] = -s * sn * cw; L[q + 3] = 0;
        L[q + 4] = -s * c * sw2; L[q + 5] = s * cw; L[q + 6] = s * sn * sw2; L[q + 7] = 0;
        L[q + 8] = s * sn; L[q + 9] = 0; L[q + 10] = s * c; L[q + 11] = 0;
        L[q + 12] = a.x + s * sn * pz; L[q + 13] = y + s * this.hip[0]; L[q + 14] = a.z + s * c * pz; L[q + 15] = 1;
      }
    }
    for (const m of this.bodies) if (m.count) m.instanceMatrix.needsUpdate = true;
    if (legs) this.legs.instanceMatrix.needsUpdate = true;
  }

  // ---- a word ---------------------------------------------------------------------------------------------------
  /** Someone of the crowd within talking reach of (x, z), and what they say (a different line each time). */
  talk(x: number, z: number): { line: string; x: number; z: number } | null {
    let best: Agent | null = null, bd = 4.5;
    for (const a of this.shown) { const dd = Math.hypot(a.x - x, a.z - z); if (dd < bd) { bd = dd; best = a; } }
    if (!best) return null;
    const l = LINES[ROLES[best.role]] ?? LINES.walk, line = l[(Math.floor(best.seed) + best.said++) % l.length];
    if (best.mode === 1) best.fa = -Math.atan2(z - best.z, x - best.x);   // they turn to you
    return { line, x: best.x, z: best.z };
  }

  /** How many are made, and drawn now (for the tests). */
  get stats() { let made = 0; for (const l of this.squares.values()) made += l.length; return { squares: this.squares.size, made, shown: this.shown.length }; }
}
