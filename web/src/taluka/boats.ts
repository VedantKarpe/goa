// Boats out on the rivers and the sea near you: canoes with a fisherman, painted trawlers, small boats, and the Betim ferry between its
// two real landings. They keep to open water, off the banks, the bridges and each other, and ride up and down a little.
import { K, hash, type Land } from './land';
import { leaning, STEP, type Group } from './props';
import { gaitOf } from './walk';
import { onMap } from './places';

/** `u` along the boat, `s` to its right, `y` above the water: who or what is aboard. */
interface Aboard { id: number; dress: number; u: number; s: number; y: number; turn: number }
export interface Float { id: number; x: number; z: number; h: number; v: number; want: number; top: number; phase: number; on: Aboard[]; look: number; deep: number; lamp: [number, number] }
/** By kind of boat: half its length, how fast it goes, how deep it sits, how quickly it turns, where its lamp is. */
export const CANOE = 97, TRAWLER = 98, TRAWLER2 = 99, FERRY = 138;
const SORT: Record<number, { half: number; v: number; deep: number; turn: number; lamp: [number, number] }> = {
  [CANOE]: { half: 3.4, v: 0.35, deep: 0.22, turn: 0.1, lamp: [3.1, 0.92] }, 88: { half: 2.9, v: 0.12, deep: 0.02, turn: 0.05, lamp: [2.5, 0.8] }, 89: { half: 2.9, v: 0.12, deep: 0.02, turn: 0.05, lamp: [2.5, 0.8] },
  [TRAWLER]: { half: 6.6, v: 2.4, deep: 0.72, turn: 0.13, lamp: [-2.4, 5.6] }, [TRAWLER2]: { half: 6.6, v: 2.1, deep: 0.72, turn: 0.13, lamp: [-2.4, 5.6] } };
const FAR = 700, MANY = 17, turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Panaji and Betim ferry landings, from OpenStreetMap; it runs from a quarter past six to ten at night. */
const LANDINGS = [onMap(15.501756, 73.8256942), onMap(15.5057114, 73.8255154)];

export class Boats {
  readonly all: Float[] = []; readonly group: Group = { x: 0, z: 0, r: 900, lo: -4, hi: 12, lists: new Map() };
  private rooms = new Map<number, Float32Array>(); private known = new Map<number, boolean>(); private n = 1; private t = 0; private near = false;
  /** The ferry: where it can lie at each side, how far over it is, which way it goes and how long it still waits. */ ferry: (Float & { a: [number, number]; len: number; ux: number; uz: number; s: number; way: number; wait: number }) | null = null;
  constructor(private W: { land: Land; decks: { at(x: number, z: number, r: number): number | null }[] }) { this.landings(); }
  /** Open water for `r` metres round? */
  clear(x: number, z: number, r = 24): boolean { for (let i = 0; i < 9; i++) if (!this.wet(x + (i ? Math.cos(i * 0.785) * r : 0), z + (i ? Math.sin(i * 0.785) * r : 0))) return false; return true; }
  private wet(x: number, z: number): boolean { const i = Math.floor(x / 10), j = Math.floor(z / 10), k = (i + 20000) * 65536 + j + 20000, was = this.known.get(k); if (was !== undefined) return was; if (this.known.size > 60000) this.known.clear(); const X = i * 10 + 5, Z = j * 10 + 5; let ok = this.W.land.kind(X, Z) === K.Water && this.W.land.h(X, Z) < -0.4 && !this.W.decks.some(d => d.at(X, Z, -14) !== null); const f = this.ferry; if (ok && f) { const u = (X - f.a[0]) * f.ux + (Z - f.a[1]) * f.uz; ok = u < -30 || u > f.len + 30 || Math.abs((Z - f.a[1]) * f.ux - (X - f.a[0]) * f.uz) > 34; } this.known.set(k, ok); return ok; }
  private landings() {
    const [[ax, az], [bx, bz]] = LANDINGS, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, land = this.W.land, wet = (s: number) => [-13, 0, 13].every(e => [-4, 4].every(q => { const x = ax + ux * (s + e) - uz * q, z = az + uz * (s + e) + ux * q; return land.kind(x, z) === K.Water && land.h(x, z) < -0.3; })); let a = -30, b = L + 30; while (a < b && !wet(a)) a++; while (b > a && !wet(b)) b--; if (b - a < 120) return;
    const on: Aboard[] = []; for (let i = 0; i < 9; i++) on.push({ id: 40 + (i * 7 + 3) % 18, dress: i % 8, u: -8 + i * 1.9, s: 2.75 - (i % 3) * 0.35, y: 1.13, turn: i * 2.1 }); for (let i = 0; i < 5; i++) on.push({ id: (i * 5 + 2) % 16, dress: 0, u: -7 + i * 1.5, s: -1.6, y: 1.13, turn: 0.15 }); on.push({ id: 18, dress: 0, u: 3.4, s: -1.2, y: 1.13, turn: 0 }, { id: 23, dress: 0, u: 7.4, s: -1.3, y: 1.13, turn: 0 });
    this.ferry = { id: FERRY, x: 0, z: 0, h: Math.atan2(uz, ux), v: 0, want: 0, top: 3.6, phase: 1, on, look: 0, deep: 0, lamp: [0, 7.1], a: [ax + ux * a, az + uz * a], len: b - a, ux, uz, s: 0, way: 1, wait: 14 }; this.known.clear();
  }
  /** Boats fit for (x, z), wherever you have just come to. */
  fresh() { this.all.length = 0; this.near = true; }
  private add(x: number, z: number, first: boolean) {
    const n = this.n++, a = hash(n, 3, 5) * 6.283, d = first ? 45 + hash(n, 4, 5) * 430 : FAR * 0.93 + hash(n, 4, 5) * 40, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (!this.clear(X, Z, 30) || this.all.some(b => Math.hypot(b.x - X, b.z - Z) < 60)) return;
    const wide = this.clear(X, Z, 50), k = hash(n, 5, 5), id = wide ? k < 0.34 ? TRAWLER : k < 0.62 ? TRAWLER2 : CANOE : k < 0.6 ? CANOE : k < 0.8 ? 88 : 89, s = SORT[id], h = hash(n, 6, 5) * 6.283, who = (u: number, y: number, side = 0): Aboard => ({ id: 40 + MEN[Math.floor(hash(n, 7 + u * 3 | 0, 5) * MEN.length)], dress: Math.floor(hash(n, 8 + u * 3 | 0, 5) * 8), u, s: side, y, turn: hash(n, 9 + u * 3 | 0, 5) * 1.6 - 0.8 });
    this.all.push({ id, x: X, z: Z, h, v: s.v, want: h, top: s.v, phase: hash(n, 10, 5) * 6, on: id === CANOE ? [who(-1.7, 0.3)] : id === TRAWLER || id === TRAWLER2 ? [who(2.2, 1.38, 0.7), who(-5.1, 1.38, -0.5)] : [], look: hash(n, 11, 5) * 0.6, deep: s.deep, lamp: s.lamp });
  }
  update(dt: number, x: number, z: number, hour: number) {
    this.t += dt; if (this.near) { this.near = false; for (let i = 0; i < 160 && this.all.length < MANY; i++) this.add(x, z, true); } else for (let i = 0; i < 3 && this.all.length < MANY; i++) this.add(x, z, false);
    for (let i = this.all.length - 1; i >= 0; i--) { const b = this.all[i], s = SORT[b.id]; if (Math.hypot(b.x - x, b.z - z) > FAR + 60) { this.all.splice(i, 1); continue; }
      if ((b.look -= dt) < 0) { b.look = 0.5; const off = Math.hypot(x - b.x, z - b.z), to = off > 330 && s.half > 5 ? Math.atan2(z - b.z, x - b.x) + Math.sin(b.phase) * 0.7 : b.h; /* (a trawler that has gone far off comes about) */ const free = (h: number) => [12, 30, 52].every(d => { const r = s.half > 5 ? d : d * 0.5, X = b.x + Math.cos(h) * r, Z = b.z + Math.sin(h) * r; return this.clear(X, Z, s.half > 5 ? 15 : 9) && !this.all.some(o => o !== b && Math.hypot(o.x - X, o.z - Z) < s.half + 11); }), near = [0, 0.3, -0.3, 0.7, -0.7], way = [...(off > 330 ? near.sort((p, q) => Math.abs(turnTo(b.h + p, to)) - Math.abs(turnTo(b.h + q, to))) : near), 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI].find(e => free(b.h + e)); b.top = way === undefined ? 0 : s.v * (Math.abs(way) > 1 ? 0.45 : 1); b.want = b.h + (way ?? 0.6); }
      b.v += (b.top - b.v) * Math.min(1, dt * 0.35); const e = turnTo(b.h, b.want), r = s.turn * dt; b.h += Math.max(-r, Math.min(r, e)); const C = Math.cos(b.h), S = Math.sin(b.h), fx = b.x + C * (s.half + 5), fz = b.z + S * (s.half + 5); if (!this.wet(fx, fz) || this.all.some(o => o !== b && Math.hypot(o.x - fx, o.z - fz) < SORT[o.id].half + 3)) b.v = Math.max(0, b.v - dt * 1.2); /* (it stops short, and comes round where it lies) */ b.x += C * b.v * dt; b.z += S * b.v * dt; }
    const f = this.ferry; if (f) { if (f.wait > 0) { f.v = 0; if (hour >= 6.25 && hour < 22) f.wait -= dt; if (f.wait <= 0) f.way = f.s > f.len / 2 ? -1 : 1; } else { const left = f.way > 0 ? f.len - f.s : f.s, v = Math.min(f.top, 0.15 + left * 0.16); f.v += Math.max(-dt, Math.min(dt * 0.4, v - f.v)); f.s = Math.max(0, Math.min(f.len, f.s + f.way * f.v * dt)); if (left < 0.1) f.wait = 24; } f.x = f.a[0] + f.ux * f.s; f.z = f.a[1] + f.uz * f.s; }
    this.rows(x, z);
  }
  /** How far up it is just now, and how its bow is lifted. */
  private ride(b: Float): [number, number] { const k = b.id === FERRY ? 0.25 : b.id === TRAWLER || b.id === TRAWLER2 ? 0.8 : 0.6; return [k * 0.06 * Math.sin(this.t * 0.9 + b.phase) - b.deep, k * 0.022 * Math.sin(this.t * 0.75 + b.phase * 2) + b.v * (b.id === FERRY ? 0 : 0.006)]; }
  private rows(x: number, z: number) {
    const G = this.group, n = new Map<number, number>(); G.x = x - G.r; G.z = z - G.r; const put = (id: number, X: number, y: number, Z: number, h: number, f: number) => { const k = n.get(id) ?? 0; let a = this.rooms.get(id); if (!a || a.length < (k + 1) * STEP) { const b = new Float32Array((k + 1) * STEP * 2 + STEP * 4); if (a) b.set(a); this.rooms.set(id, a = b); } a.set([X - G.x, y, Z - G.z, Math.cos(-h), Math.sin(-h), 1, f], k * STEP); n.set(id, k + 1); };
    for (const b of this.ferry ? [this.ferry, ...this.all] : this.all) { const D = Math.hypot(b.x - x, b.z - z); if (D > FAR + 60) continue; const [y, l] = this.ride(b), C = Math.cos(b.h), S = Math.sin(b.h); put(b.id, b.x, y, b.z, b.h, leaning(1, l)); if (D < 170) for (const p of b.on) { const man = p.id >= 40 && p.id < 58, low = man && b.id === CANOE; /* (he kneels in it, and works his net from side to side) */ put(p.id, b.x + C * p.u - S * p.s, y + p.y + l * p.u + (man ? low ? -0.36 : 0 : 0.01), b.z + S * p.u + C * p.s, b.h + p.turn + (man ? (low ? 0.4 : 0.15) * Math.sin(this.t * 0.6 + b.phase * 3 + p.u) : 0), man ? gaitOf(b.phase + p.u, 0, p.dress) : leaning(1, l)); } }
    G.lists.clear(); for (const [id, k] of n) G.lists.set(id, this.rooms.get(id)!.subarray(0, k * STEP));
  }
  /** Their lamps after dark. */
  lamps(put: (x: number, y: number, z: number, r: number, a: number, b: number, c: number) => void) { for (const b of this.ferry ? [this.ferry, ...this.all] : this.all) { const C = Math.cos(b.h), S = Math.sin(b.h), y = this.ride(b)[0], at = (u: number, s: number, h: number, r: number, c: [number, number, number]) => put(b.x + C * u - S * s, y + h, b.z + S * u + C * s, r, ...c); if (b.id === FERRY) { for (const u of [-8, -3, 3, 8]) at(u, 2.9, 3.05, 0.4, [1.5, 1.35, 1]); at(0, 0, 7.1, 0.4, [1.6, 1.5, 1.3]); } else if (b.lamp[1] > 2) { at(b.lamp[0], 0, b.lamp[1], 0.45, [1.6, 1.5, 1.25]); at(5.4, -0.9, 2.5, 0.25, [1.4, 0.08, 0.04]); at(5.4, 0.9, 2.5, 0.25, [0.06, 1.2, 0.3]); } else if (b.on.length) at(b.lamp[0], 0, b.lamp[1], 0.28, [1.5, 1, 0.45]); } }
}
/** Which of the eighteen people fish. */
const MEN = [3, 4, 7, 10, 14];
