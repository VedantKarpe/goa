// A piece of Goa's living layer: its street network and everything that moves on it or stands about (traffic and its
// signals, the townspeople, the everyday crowd, the tasks people ask for, the street lights, the shops and their sales
// assistants, the parked cars, the pets, cows, rental cars, bikes, pumps and the areas with their own scenery). The piece
// you start on gets one at the start (main.ts); the next piece gets its own as you near its edge, made a slice at a time
// while you play, in a group placed where that piece lies on the one Goa grid. Every system inside keeps working in its
// own piece's metres, as it always has: main.ts turns the child's position into them (`ox`, `oz`).
import { FAST } from './look';
import * as THREE from 'three';
import { T, Ground, type PanjimData } from './data';
import { roadSteps, StreetIndex, type Seg } from './roads';
import { BuildingIndex, type Building } from './buildings';
import { Network } from './network';
import { Traffic } from '../entities/traffic';
import { People } from '../entities/people';
import { Crowd } from './crowd';
import { Clock, lampPlaces } from '../systems/clock';
import { Quests } from '../systems/quests';
import { Signals } from '../systems/signals';
import { buildShops, type Shop } from './shops';
import { SalesAssistants } from '../entities/salesAssistants';
import { streetLifeSteps, type ParkedCar } from './streetlife';
import { Pets } from '../entities/pets';
import { Cows } from '../entities/cows';
import { Rentals } from '../entities/rentals';
import { Bikes } from '../entities/bikes';
import { Pumps } from '../entities/pumps';
import { AreaManager } from '../areas/manager';
import { areas, beachSand } from '../areas/registry';
import { beachesOn } from '../areas/beachSpot';
import { townCast, type TownProfile } from '../systems/town';
import { BODY } from '../systems/movement';
import { prepare, type PieceInfo } from './neighbours';

/** What a piece's living layer is made on: its map and ground, and where you can stand on it (its own metres). */
/** Which step is being made (for testing: main.ts notes slow ones). */
export const lifeStage = { now: '' };

export interface PieceBase {
  key: string; r: number; c: number; d: PanjimData; g: Ground;
  segs: Seg[]; si: StreetIndex; bi: BuildingIndex; houses: Building[];
  /** Open ground to stand on (the home piece: the game's own Movement, with Dona Paula's jetty). */
  free: (x: number, z: number) => boolean;
}
export interface WorldOpts {
  phone: boolean;
  /** Its townspeople (systems/town.ts); null: Panjim's own. */
  town: TownProfile | null;
  /** Where the day's tasks are handed out round (its metres). */
  sx: number; sz: number;
  /** The few real lamp lights (only the piece you start on has them: a light more remakes every shader). */
  lights: boolean;
  /** The everyday crowd (off with ?crowd=off). */
  crowd: boolean;
  clock: () => number; points: () => number;
}

export class PieceWorld {
  /** Everything it draws, at its place on the Goa grid (add it to the scene). */
  readonly group = new THREE.Group();
  /** Its place on the grid, in the starting piece's metres. */
  readonly ox: number; readonly oz: number;
  readonly key: string; readonly d: PanjimData; readonly g: Ground;
  readonly si: StreetIndex; readonly bi: BuildingIndex; readonly segs: Seg[]; readonly houses: Building[];
  readonly free: (x: number, z: number) => boolean;
  /** Its name (its biggest town, or the one nearest where you came in). */
  name = '';
  town: TownProfile | null = null;
  net!: Network; traffic!: Traffic; signals!: Signals; people!: People; crowd!: Crowd; lamps!: Clock; quests!: Quests;
  areaMgr!: AreaManager; shops!: { group: THREE.Group; list: Shop[] }; assistants!: SalesAssistants;
  streetLife!: { group: THREE.Group; parked: ParkedCar[]; near: (x: number, z: number, r: number) => void };
  rentals!: Rentals; cows!: Cows; bikes!: Bikes; pets!: Pets; pumps!: Pumps;
  /** Made all through (its systems may be used). */
  ready = false;
  /** Handed over to once already (its day's tasks given out). */
  met = false;

  constructor(b: PieceBase, ox: number, oz: number) {
    this.key = b.key; this.d = b.d; this.g = b.g; this.si = b.si; this.bi = b.bi; this.segs = b.segs; this.houses = b.houses; this.free = b.free;
    this.ox = ox; this.oz = oz; this.group.name = 'piece ' + b.key; this.group.position.set(ox, 0, oz);
  }

  /** People stand about off the road. */
  offRoad = (x: number, z: number) => this.free(x, z) && !this.si.at(x, z) && !this.g.isWet(x, z);

  /** Made a step at a time (yields between the systems: main.ts runs it a few milliseconds a frame). */
  *build(o: WorldOpts): Generator<void, void> {
    const { d, g, si, bi } = this, add = (x: THREE.Object3D) => this.group.add(x);
    this.town = o.town; this.name = o.town?.town ?? d.places[0]?.[0] ?? '';
    lifeStage.now = 'net'; this.net = new Network(); yield* this.net.fill(d, g); this.net.solid = (x, z) => bi.solid(x, z, 0); yield;
    lifeStage.now = 'streetLife'; this.streetLife = yield* streetLifeSteps(this.net, g, (x, z) => this.free(x, z) && (si.at(x, z)?.deck ?? null) === null); add(this.streetLife.group); yield;   // nothing parked on a flyover or its ramps
    lifeStage.now = 'traffic'; this.traffic = new Traffic(this.net, g, 48); this.traffic.parked(this.streetLife.parked); add(this.traffic.group); yield;
    lifeStage.now = 'signals'; this.signals = new Signals(this.net, g, (x, z) => bi.solid(x, z, 1.2)); add(this.signals.group); this.traffic.signals = this.signals; yield;
    lifeStage.now = 'people'; this.people = new People(this.net, g, d, o.town ? townCast(o.town) : undefined); add(this.people.group);
    this.people.offRoad = this.offRoad; this.people.cars = this.traffic.list; yield;
    // the everyday crowd: at the bus stops, markets, churches, temples, cafés, schools, houses and beaches
    lifeStage.now = 'crowd'; this.crowd = new Crowd(d, g, this.net, { phone: o.phone, offRoad: this.offRoad, beaches: beachesOn(d) }); add(this.crowd.group); this.crowd.cars = this.traffic.list; if (o.crowd) this.crowd.load(); yield;
    // the street lights (the piece you start on: the game's own clock; another piece's only light its lamps)
    lifeStage.now = 'lamps'; const lampAt = (x: number, z: number, iron: boolean) => bi.solid(x, z, 1.2) || (!iron && (si.at(x, z)?.half ?? 0) > 2.5);
    const plan = yield* lampPlaces(this.net, g, lampAt); this.lamps = new Clock(this.net, g, lampAt, o.lights, plan); add(this.lamps.lamps); yield;
    lifeStage.now = 'quests'; this.quests = new Quests(d, this.net, g, this.houses, o.sx, o.sz, (x, z) => this.free(x, z), o.town ?? undefined); add(this.quests.group); yield;
    // the areas with their own scenery and characters, loaded as the child comes near them
    lifeStage.now = 'areaMgr'; this.areaMgr = new AreaManager(areas(d), { d, g, houses: this.houses, segs: this.segs, free: (x, z) => this.free(x, z), net: this.net, clock: o.clock, points: o.points, figure: c => this.people.build(c).obj }, this.group as unknown as THREE.Scene);
    // shops from OpenStreetMap, and their sales assistants out front
    yield;
    lifeStage.now = 'shops'; this.shops = buildShops(d, g, this.segs); add(this.shops.group); yield;
    lifeStage.now = 'assistants'; this.assistants = new SalesAssistants(this.shops.list, c => this.people.build(c), this.people.group, this.offRoad, (x, z) => g.heightAt(x, z)); yield;
    // drunk tourists in rental cars: avoid them at all times
    lifeStage.now = 'rentals'; this.rentals = new Rentals(this.net, g, (x, z) => !bi.solid(x, z, 1) && !g.isWet(x, z)); add(this.rentals.group);
    // the cows: some resting by the market and the church square, the rest out on the streets (and on Miramar's sand)
    const restAt = d.places.filter(([n]) => n === 'Panjim Bazaar' || n === 'Church Square').map(([, x, y]) => [x * T, y * T] as [number, number]);
    this.cows = new Cows(this.net, g, (x, z) => this.free(x, z), restAt); add(this.cows.group); this.traffic.cows = this.cows.list;
    const sand = beachSand(d); for (let i = 0; i < sand.length && i < 60; i += 9) { const [x, z] = sand[i]; this.cows.addAt(x + 3, z + 2, i % 2 === 0); }
    yield;
    lifeStage.now = 'bikes'; this.bikes = new Bikes(this.net, g, (x, z) => this.free(x, z) && !si.at(x, z), false); add(this.bikes.group); while (!this.bikes.more(40)) yield; yield;
    lifeStage.now = 'pets'; this.pets = new Pets(this.net, (x, z) => g.heightAt(x, z), (x, z) => this.free(x, z) && !si.at(x, z)); add(this.pets.group); yield;
    lifeStage.now = 'pumps'; this.pumps = new Pumps(this.net, g, (x, z) => !bi.solid(x, z, 9) && !g.isWet(x, z) && !si.at(x, z)); add(this.pumps.group);
    this.ready = true;
  }

  /** The small things moving about (people show and hide themselves). */
  get smallStuff() { return [this.bikes.group, this.cows.group, this.pumps.group, this.traffic.group, this.pets.group]; }

  /** The lamps and signals are instanced over the whole piece (thousands): draw only the ones near the child. */
  private cull: THREE.InstancedMesh[] | null = null; private cullAt: [number, number] = [-1e9, -1e9];
  cullInstances(px: number, pz: number, r: number) {
    if (FAST) this.lamps.thinHeads(px, pz, r);
    if (Math.hypot(px - this.cullAt[0], pz - this.cullAt[1]) < 40) return; this.cullAt = [px, pz];
    if (!this.cull) { this.cull = []; for (const g of [this.lamps.lamps, this.signals.group]) g.traverse(o => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.count > 400 && !m.instanceColor) this.cull!.push(m); }); }   // (lamp heads and glow pools are recoloured by index at dusk: left whole)
    for (const m of this.cull) {
      const u = m.userData as { all?: Float32Array; n?: number };
      if (!u.all) { u.all = (m.instanceMatrix.array as Float32Array).slice(); u.n = m.count; }
      const src = u.all, dst = m.instanceMatrix.array as Float32Array; let k = 0;
      for (let i = 0; i < u.n!; i++) { const dx = src[i * 16 + 12] - px, dz = src[i * 16 + 14] - pz; if (dx * dx + dz * dz < r * r) { dst.set(src.subarray(i * 16, i * 16 + 16), k * 16); k++; } }
      m.count = k; m.instanceMatrix.needsUpdate = true;
    }
  }

  /** Everything gone (far behind): its meshes freed. */
  dispose() {
    this.group.removeFromParent();
    this.group.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); });
  }
}

/** The ground and the street and house layout of another piece of Goa, for its living layer: fetched and worked out in
 *  the worker (world/groundWorker.ts), the streets a step at a time here. The houses are their outlines only (the blocks
 *  of world/neighbours.ts draw them). */
export function* pieceBase(p: PieceInfo, got: { d: PanjimData; wet: Uint8Array; corner: Float32Array }): Generator<void, PieceBase> {
  lifeStage.now = 'ground'; const d = got.d, g = Ground.from(d, got.wet, got.corner); yield;
  lifeStage.now = 'roads';
  const { segs } = yield* roadSteps(d, g, { roads: new Set(), paths: new Set(), bollards: false });   // (the layout only: the surfaces are the blocks')
  lifeStage.now = 'streetIndex'; const si = new StreetIndex(); yield* si.fill(segs); yield;
  lifeStage.now = 'houses';
  const houses: Building[] = [];
  for (let i = 0; i < d.b.length; i++) {
    const f = d.b[i][0], p2: [number, number][] = []; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, b0 = 1e9;
    for (let k = 0; k < f.length; k += 2) { const x = f[k] * T, z = f[k + 1] * T; p2.push([x, z]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (const [x, z] of p2) b0 = Math.min(b0, g.heightAt(x, z));
    houses.push({ p: p2, bb: [x0, z0, x1, z1], base: b0, top: b0 + Math.max(1, d.b[i][1] || 1) * 3.2 + 1.5 });
    if (i % 1500 === 1499) yield;
  }
  lifeStage.now = 'buildingIndex'; const bi = new BuildingIndex(houses); yield;
  const W = d.W * T, H = d.H * T;
  const free = (x: number, z: number) => x > T && z > T && x < W - T && z < H - T && (!!si.at(x, z) || (!g.isWet(x, z) && !bi.solid(x, z, BODY)));
  return { key: p.key, r: p.r, c: p.c, d, g, segs, si, bi, houses, free };
}

/** Fetch a whole piece and work out its ground, off the main thread. */
export function fetchPiece(p: PieceInfo) {
  const url = `${import.meta.env.BASE_URL}data/${p.key === 'r0c0' ? 'panjim' : 'goa/' + p.key}.json`;
  return prepare(url, 0, 0, p.W, p.H, true) as Promise<{ d: PanjimData; wet: Uint8Array; corner: Float32Array; error?: string }>;
}

/** The town people of a piece belong to: the town or village nearest where the child comes in, about 2 km inside
 *  (among the piece's main places, the first 50 on its list: never a colony or an estate), so the people you meet
 *  walking in are that town's. The piece's map with that place first (systems/town.ts centres its people on it). */
export function townFirst(d: PanjimData, lx: number, lz: number): PanjimData {
  const W = d.W * T, H = d.H * T, cx = Math.max(0, Math.min(W, lx)), cz = Math.max(0, Math.min(H, lz));
  // two kilometres in from the edge you come in by
  const ix = cx < 1 ? 2000 : cx > W - 1 ? W - 2000 : cx, iz = cz < 1 ? 2000 : cz > H - 1 ? H - 2000 : cz;
  let best = -1, bd = 1e18;
  d.places.slice(0, 50).forEach((q, i) => { if (/colony|estate|nagar|industrial|barrage|bridge|station/i.test(q[0])) return; const dd = Math.hypot(q[1] * T - ix, q[2] * T - iz); if (dd < bd) { bd = dd; best = i; } });
  if (best <= 0) return d;
  const places = [d.places[best], ...d.places.filter((_, i) => i !== best)];
  return { ...d, places };
}
