// The first quest: escape the drunk rent-a-car. At night, out of nowhere, music and a long horn: a hired car all over the road. Three close
// calls (on your side coming at you; past you and then hard on the brakes; out of a side road), then the police have it at the roadside.
// It goes on, a little faster and in another order each time round, and counts the cars you got away from; one that hits you puts the count
// back to nothing. Stand still or turn off the road for a while and it is over.
import * as THREE from 'three';
import type { World } from './world';
import type { Ride1, Way } from './life';
import type { Ride } from './ride';
import type { Sound } from './sound';
import { Bubbles } from './bubbles';
import { gaitOf } from './walk';

/** A line down the middle of the road, from behind the scooter to well ahead of it. */
interface Track { x: number[]; z: number[]; s: number[]; w: number[]; deck: boolean[]; sides: { s: number; way: Way; i: number; d: number }[] }
type Call = 'wrong side' | 'brakes' | 'side road';
const CALLS: Call[] = ['wrong side', 'brakes', 'side road'], HATCH = 19, LEN = 3.9, WIDE = 0.86, SAFE = 1.75;
const drives = (w: Way) => !w.foot && w.c <= 9 && w.w >= 4.4, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Straight on along the roads from a place, `far` metres; `sides`: the roads that leave it. */
export function along(W: World, x: number, z: number, h: number, far: number): Track | null {
  let best: { w: Way; i: number; d: number } | null = null, bd = 9; const C = Math.cos(h), S = Math.sin(h);
  for (const ways of W.roads.by.values()) for (const w of ways) { if (!drives(w)) continue; for (let i = 0; i + 3 < w.p.length; i += 2) { const ax = w.p[i], az = w.p[i + 1], vx = w.p[i + 2] - ax, vz = w.p[i + 3] - az, L = vx * vx + vz * vz; if (L < 0.01) continue; const t = clamp(((x - ax) * vx + (z - az) * vz) / L, 0, 1), D = Math.hypot(x - ax - vx * t, z - az - vz * t), dot = (vx * C + vz * S) / Math.sqrt(L), e = D + (1 - Math.abs(dot)) * 8 + (w.y ? 1 : 0); if (D < w.w / 2 + 2 && e < bd) { bd = e; best = { w, i: dot > 0 ? i : i + 2, d: dot > 0 ? 1 : -1 }; } } }
  if (!best) return null; let { w, i, d } = best; const T: Track = { x: [w.p[i]], z: [w.p[i + 1]], s: [0], w: [w.w], deck: [!!w.y], sides: [] };
  for (let n = 0; n < 400 && T.s[T.s.length - 1] < far; n++) {
    const m = T.x.length - 1, j = i + d * 2; const px = T.x[m], pz = T.z[m], N = W.roads.node(px, pz); let next: { w: Way; i: number; d: number } | null = j >= 0 && j < w.p.length - 1 ? { w, i, d } : null;
    const hx = m ? px - T.x[m - 1] : C, hz = m ? pz - T.z[m - 1] : S, H = Math.hypot(hx, hz) || 1, bend = (q: { w: Way; i: number; d: number }) => { const k = q.i + q.d * 2; if (k < 0 || k > q.w.p.length - 2) return -2; const vx = q.w.p[k] - px, vz = q.w.p[k + 1] - pz; return (vx * hx + vz * hz) / (Math.hypot(vx, vz) || 1) / H; };
    if (N.length > 1) { let top = next ? bend(next) + 0.35 : -0.45; const mine = next; for (const q of N) for (const e of [1, -1]) { const k = { w: q.w, i: q.i, d: e }, b = bend(k); if (b > -2 && drives(q.w) && q.w !== mine?.w && b > top) { top = b; next = k; } } for (const q of N) for (const e of [1, -1]) { const k = { w: q.w, i: q.i, d: e }, b = bend(k); if (m && drives(q.w) && b > -0.7 && b < 0.6 && !(next && next.w === q.w && next.d === e) && !q.w.y && !w.y) T.sides.push({ s: T.s[m], way: q.w, i: q.i, d: e }); } }
    if (!next) break; ({ w, i, d } = next); i += d * 2; const L = Math.hypot(w.p[i] - px, w.p[i + 1] - pz); if (L < 0.05) continue; T.x.push(w.p[i]); T.z.push(w.p[i + 1]); T.s.push(T.s[m] + L); T.w.push(w.w); T.deck.push(!!w.y);
  }
  return T.x.length > 1 ? T : null;
}
/** The place `s` metres along, `off` to the right of the middle; its direction; the road's width there. */
function at(T: Track, s: number, off = 0) { let i = 0; while (i < T.s.length - 2 && T.s[i + 1] < s) i++; const L = T.s[i + 1] - T.s[i] || 1, t = (s - T.s[i]) / L, dx = (T.x[i + 1] - T.x[i]) / L, dz = (T.z[i + 1] - T.z[i]) / L; return { x: T.x[i] + dx * L * t - dz * off, z: T.z[i] + dz * L * t + dx * off, h: Math.atan2(dz, dx), w: T.w[i + 1], deck: T.deck[i + 1] }; }
/** How far along it (x, z) is, how far to the right, and how far from it. */
function where(T: Track, x: number, z: number) { let b = { s: 0, off: 0, d: 1e9 }; for (let i = 0; i + 1 < T.x.length; i++) { const vx = T.x[i + 1] - T.x[i], vz = T.z[i + 1] - T.z[i], L = Math.hypot(vx, vz) || 1, u = ((x - T.x[i]) * vx + (z - T.z[i]) * vz) / L, t = clamp(u, 0, L), d = Math.hypot(x - T.x[i] - vx / L * t, z - T.z[i] - vz / L * t); if (d < b.d) b = { s: T.s[i] + (i === 0 && u < 0 ? u : t), off: ((z - T.z[i]) * vx - (x - T.x[i]) * vz) / L, d }; } return b; }

/** How deep the car, standing at (x, z) and facing `h`, is in another that stands at (X, Z): 0 or less, not at all. */
function deep(x: number, z: number, h: number, e: Ride1, X = e.x, Z = e.z, pad = 0) { const dx = X - x, dz = Z - z, a = [Math.cos(h), Math.sin(h)], b = [Math.cos(e.h), Math.sin(e.h)], c = Math.abs(a[0] * b[0] + a[1] * b[1]), s = Math.abs(a[0] * b[1] - a[1] * b[0]), L = LEN / 2 + pad, w = WIDE + pad, l = e.m.len / 2, m = e.m.wide; return Math.min(L + l * c + m * s - Math.abs(dx * a[0] + dz * a[1]), w + l * s + m * c - Math.abs(dz * a[0] - dx * a[1]), l + L * c + w * s - Math.abs(dx * b[0] + dz * b[1]), m + L * s + w * c - Math.abs(dz * b[0] - dx * b[1])); }

export class Quest {
  /** '' nothing on; 'quiet' it is coming; 'call' a close call; 'gap' a breather; 'police' the end. */ stage: '' | 'quiet' | 'call' | 'gap' | 'police' = ''; n = 0; hits = 0; readonly bubbles = new Bubbles(); readonly holder = new THREE.Group(); say: string[] = [];
  private T: Track | null = null; private car: Ride1 | null = null; private s = 0; private off = 0; private v = 0; private dir = 1; private t = 0; private wait = 0; private aim = 0; private phase = 0; private done = false; private still = 0; private path: Track | null = null; private struck = false; private horn = 0; private clear = 0; private check: { s: number; x: number; z: number; h: number; w: number } | null = null; private plates = new THREE.Group(); private post = new THREE.Group(); private told = 0; private thin = 0; private ridden = 0; private due = 45 + Math.random() * 70; private night = -1; private tried = 0; private arrow = document.createElement('div');
  constructor(private W: World, private ride: Ride, private sound: Sound, private cam: THREE.PerspectiveCamera) {
    this.board.innerHTML = '<div>Cars avoided</div><b style="display:block;font-size:44px;line-height:1.05;transform-origin:left center">0</b><div style="opacity:.85"></div>'; this.board.style.cssText = 'position:fixed;left:12px;top:12px;padding:8px 16px 9px 14px;border-radius:14px;background:#10151cb8;color:#fff;font:600 14px system-ui;pointer-events:none;display:none;z-index:3'; if (new URLSearchParams(location.search).has('over')) { if (innerWidth > innerHeight) this.board.style.left = '170px'; else this.board.style.top = '112px'; } document.body.append(this.board);
    this.plates.add(plate(1), plate(-1)); this.plates.visible = false; this.holder.add(this.plates, this.post); this.post.visible = false; this.arrow.style.cssText = 'position:fixed;width:0;height:0;border:15px solid transparent;border-left:26px solid #ff4a3a;filter:drop-shadow(0 0 6px #000a);display:none;pointer-events:none;z-index:3'; document.body.append(this.arrow); ride.onStruck = c => { if (c === this.car) this.struck = true; };
  }
  /** The road ahead of a place, for the test rides. */ line(x: number, z: number, h: number, far: number) { return along(this.W, x, z, h, far); } static where = where; static at = at;
  get on() { return this.stage !== ''; }
  /** Now, by hand (the menu). */
  begin(soon = 3.5) {void this.sound.learn(); this.stop(); this.round = 0; this.got = 0; this.order = [...CALLS]; this.score(true); this.told = 0; this.gone = false; this.stage = 'quiet'; this.wait = soon; this.n = this.hits = 0; this.say = []; }
  stop() { this.gone = false; this.away(); this.stage = ''; this.post.visible = false; this.check = null; this.W.life.extra.length = 0; this.W.life.cars = this.W.life.cars.filter(c => !c.wild); this.bubbles.clear(); this.arrow.style.display = 'none'; this.sound.party(0, 0); this.W.life.rate = 1; this.score(false); }
  /** Cars avoided so far, and the most since you came. */ got = 0; best = 0; private round = 0; private order: Call[] = [...CALLS]; private close = 1e9; private board = document.createElement('div'); private hide = 0;
  private score(on: boolean, bump = 0) {
    const d = this.board; if (!d.children.length) return; clearTimeout(this.hide); if (on) d.style.display = 'block'; else if (d.style.display === 'block') this.hide = window.setTimeout(() => { d.style.display = 'none'; }, 9000);
    const n = d.children[1] as HTMLElement; n.textContent = String(this.got); (d.children[2] as HTMLElement).textContent = this.best ? `Best ${this.best}` : ''; if (bump) n.animate([{ transform: 'scale(1.7)', color: bump > 0 ? '#7dff9a' : '#ff6a5a' }, { transform: 'scale(1)', color: '#fff' }], { duration: 700, easing: 'ease-out' });
  }
  private away() { if (this.car) { const i = this.W.life.cars.indexOf(this.car); if (i >= 0) this.W.life.cars.splice(i, 1); this.car = null; this.plates.visible = false; } this.path = null; }
  private made(x: number, z: number, h: number, id = HATCH): Ride1 {
    const c = { m: { len: LEN, wide: WIDE, ids: [id], slow: 1 }, id, x, z, y: this.W.floor(x, z, this.ride.height0, 0, true) ?? this.W.land.h(x, z) + 0.02, h, v: 0, s: 0, P: [], S: [], way: { p: [x, z, x + 1, z], y: null, w: 7, c: 5, one: false, cell: '' }, i: 0, d: 1, stuck: 0, ghost: 1e9, honk: 0, k: 0, rank: 9, off: 0, give: 0, back: 0, pass: 0, goal: 0, far: 0, gain: 0, brake: 0, turns: [], hold: 0, wild: true } as unknown as Ride1; this.W.life.cars.push(c); return c;
  }
  /** Each frame, before the traffic moves. */
  update(dt: number, night: number, day: number) {
    const b = this.ride.bike, W = this.W, rides = Math.abs(b.v) > 3 && !this.ride.man.active; this.holder.position.set(-W.ox, 0, -W.oz); this.bubbles.update(dt, this.cam, W.ox, W.oz); if (this.ride.hold1) return;
    if (this.gone) { this.t += dt; this.drive(dt); if (!this.car) { this.gone = false; W.life.rate = 1; this.arrow.style.display = 'none'; this.sound.party(0, 0); } return; }
    if (!this.on) { if (this.night !== day) { this.night = day; this.ridden = 0; this.due = 45 + Math.random() * 70; } if (night > 0.75 && rides && this.ridden < 1e6) { this.ridden += dt; if (this.ridden > this.due) { this.ridden = 1e9; this.begin(0); } } return; }
    if (this.still > 25 && this.stage !== 'police') { this.still = 0; this.leave(); this.stage = ''; this.score(false); this.say.push('over'); return; }
    if (this.stage === 'call' && this.ride.man.active) this.fell = true;
    this.t += dt; W.life.rate = 0.13; if ((this.thin -= dt) < 0) { this.thin = 0.1; const L = W.life.cars, C = Math.cos(b.h), S = Math.sin(b.h); if (L.length > 15) { const i = L.findIndex(c => { const u = (c.x - b.x) * C + (c.z - b.z) * S, D = Math.hypot(c.x - b.x, c.z - b.z); return !c.wild && (D > 105 || (u < -18 && D > 32)); }); if (i >= 0) L.splice(i, 1); } }   // (the roads go quiet)
    if (this.stage === 'police') { this.police(dt); return; }
    // stopped for good, or off that road: it goes its way
    const p = this.T ? where(this.T, b.x, b.z) : null; this.still = Math.abs(b.v) < 1 && !this.ride.man.active ? this.still + dt : 0; if (this.stage === 'call' && !this.struck && (this.still > 6 || (p && p.d > 26))) { this.stage = 'gap'; this.wait = 4; this.close = 1e9; this.say.push('let go'); return; }
    if (this.stage === 'quiet' || this.stage === 'gap') { this.drive(dt); if (rides) this.wait -= dt; if (this.wait <= 0 && rides && !(this.car && this.seen())) this.next(); return; }
    this.call(dt, p!); this.drive(dt);
  }
  private seen() { const c = this.car!, b = this.ride.bike; return Math.hypot(c.x - b.x, c.z - b.z) < 85; }
  private next() {
    const b = this.ride.bike, T = along(this.W, b.x, b.z, b.h, 320); this.tried++; this.wait = 1.2; if (!T) return; const p = where(T, b.x, b.z), end = T.s[T.s.length - 1]; if (this.n >= 3) { if (this.checkpoint(T, p.s)) return; if (this.tried > 40) this.more(); return; }
    let kind = this.order[this.n]; if (end - p.s < 95 || at(T, p.s + 20).w < 5) return; let side: Track['sides'][number] | undefined;
    if (kind === 'side road') { side = T.sides.find(q => q.s > p.s + 42 && q.s < p.s + 150 && q.way.w >= 4.4); if (!side) { if (this.tried < 16) return; kind = 'wrong side'; } }
    if (kind === 'wrong side' && end - p.s < 120) return;
    this.close = 1e9; this.fell = false; this.away(); this.T = T; this.kind = kind; this.phase = 0; this.t = 0; this.done = this.struck = false; this.clear = 0; this.tried = 0; this.horn = 0; this.jam = 0;
    if (kind === 'side road') { const q = side!, w = q.way, P: number[] = [], far = 46; let i = q.i, L = 0; P.push(w.p[i], w.p[i + 1]); while (L < far) { const j = i + q.d * 2; if (j < 0 || j > w.p.length - 2) break; L += Math.hypot(w.p[j] - w.p[i], w.p[j + 1] - w.p[i + 1]); i = j; P.push(w.p[i], w.p[i + 1]); } if (L < 14) { this.T = null; this.tried = 9; return; }
      // out of it, round the corner, and away along your road
      const line: [number, number][] = []; for (let k = P.length - 2; k >= 0; k -= 2) line.push([P[k], P[k + 1]]); for (let u = q.s + 5; u < Math.min(end, q.s + 170); u += 5) { const c = at(T, u); line.push([c.x, c.z]); } let S = line; for (let r = 0; r < 3; r++) { const o: [number, number][] = [S[0]]; for (let k = 0; k + 1 < S.length; k++) { const [a, c] = [S[k], S[k + 1]]; o.push([a[0] * 0.75 + c[0] * 0.25, a[1] * 0.75 + c[1] * 0.25], [a[0] * 0.25 + c[0] * 0.75, a[1] * 0.25 + c[1] * 0.75]); } o.push(S[S.length - 1]); S = o; }
      const Q: Track = { x: S.map(a => a[0]), z: S.map(a => a[1]), s: [0], w: S.map(() => Math.max(5, at(T, q.s).w)), deck: S.map(() => false), sides: [] }; for (let k = 1; k < S.length; k++) Q.s.push(Q.s[k - 1] + Math.hypot(S[k][0] - S[k - 1][0], S[k][1] - S[k - 1][1])); this.path = Q; this.mouth = q.s; this.dir = 1; this.s = 2.5; this.off = 0; this.v = 0; }
    else if (kind === 'wrong side') { this.dir = -1; this.s = Math.min(end - 4, p.s + 150); this.off = at(T, this.s).w / 4; this.v = 12.5; }
    else { this.dir = 1; const back = along(this.W, b.x, b.z, b.h + Math.PI, 70); if (back && back.x.length > 3) { const X = back.x.slice(2).reverse(), Z = back.z.slice(2).reverse(), w = back.w.slice(2).reverse(), D = back.deck.slice(2).reverse(); T.x = [...X, ...T.x]; T.z = [...Z, ...T.z]; T.w = [...w, ...T.w]; T.deck = [...D, ...T.deck]; const s = [0]; for (let q = 1; q < T.x.length; q++) s.push(s[q - 1] + Math.hypot(T.x[q] - T.x[q - 1], T.z[q] - T.z[q - 1])); T.s = s; } this.s = Math.max(2.5, where(T, b.x, b.z).s - 52); this.off = at(T, this.s).w / 4 * 0.4; this.v = Math.abs(b.v) + 8; }
    const o = at(this.path ?? T, this.s, this.off); this.car = this.made(o.x, o.z, o.h + (this.dir < 0 ? Math.PI : 0)); this.stage = 'call'; this.plates.visible = true; this.say.push(kind);
    // nobody else just where it comes out of the dark
    const c = this.car; this.W.life.cars = this.W.life.cars.filter(e => e === c || Math.hypot(e.x - c.x, e.z - c.z) > 18);
  }
  private kind: Call = 'wrong side'; private mouth = 0;
  /** One close call. */
  private call(dt: number, p: { s: number; off: number; d: number }) {
    const b = this.ride.bike, c = this.car!, D = Math.hypot(c.x - b.x, c.z - b.z), T = this.T!, half = at(T, clamp(p.s, 0, 1e9)).w / 2, vp = Math.max(0, b.v), weave = Math.sin(this.t * 1.9) * 0.9 + Math.sin(this.t * 0.83 + 1) * 0.5; if (this.told <= this.n && (D < 75 || this.phase > 0)) { this.told = this.n + 1; this.bubbles.think(...THOUGHTS[this.n]); }
    if (this.struck) { this.aim = clamp(p.off + (p.off > 0 ? -2.6 : 2.6), -half, half); this.v += (15 - this.v) * Math.min(1, dt * 0.8); this.done = true; if (!this.ride.man.active && !this.seen() && Math.abs(b.v) > 2) this.again(); return; }   // (the same call again)
    if (this.kind === 'wrong side') {
      const gap = this.s - p.s, room = this.still > 1.2 ? p.off + (p.off > 0 ? -2.7 : 2.7) : p.off; if (gap > 62) this.aim = half * 0.45 + weave; else if (gap > 27) this.aim = room + weave * 0.35; else if (this.phase === 0) { this.phase = 1; this.aim = room; } this.v += (13 * this.pace() - this.v) * dt; if (gap < 85) this.blare(dt, 1.5); if (gap < -8) this.passed();
    } else if (this.kind === 'brakes') {
      const gap = this.s - p.s; if (this.phase === 0) { this.v += (Math.max(9, vp + (gap < -14 ? 10 : 7.5)) - this.v) * Math.min(1, dt * 1.6); const r = p.off + 2.5 < half - 0.7 ? 2.5 : -2.5; this.aim = p.off + r + (gap < -22 ? weave * 0.6 : 0); this.blare(dt, 2.2); if (gap > LEN / 2 + 5) this.phase = 1; }
      else if (this.phase === 1) { this.aim = p.off; this.v += (vp + 6 - this.v) * dt * 2; if (gap > 10.5 && Math.abs(this.off - p.off) < 1.1) { this.phase = 2; this.clear = 0; } else if (gap > 32) this.phase = 3; }
      else if (this.phase === 2) { this.v = Math.max(1.2, this.v - 7.2 * dt); this.clear += this.v < 1.6 ? dt : 0; if (this.clear > 1.3 || gap < -3) this.phase = 3; }
      else { this.aim = half * 0.2 + weave; this.v += (17 - this.v) * Math.min(1, dt * 0.55); if (Math.abs(gap) > 30) this.passed(); }
    } else {
      const d = this.mouth - p.s, Q = this.path!, m = where(Q, at(T, this.mouth).x, at(T, this.mouth).z).s, u = m - this.s; if (this.phase === 0) { this.v = 0; if (d < 58 || d < vp * 4.2) { this.phase = 1; this.blare(1, 1.6); } }
      else if (u > -4) { const eta = Math.max(0.25, (d - 13) / Math.max(4, vp)); this.v += (clamp(u / eta, 6, 15) - this.v) * Math.min(1, dt * 3.5); this.aim = 0; this.blare(dt, 1.6); } else { this.v += (15 - this.v) * dt * 0.7; this.aim = 1.1 + weave; if (Math.hypot(c.x - b.x, c.z - b.z) > 34 || d < -10) this.passed(); }
    }
  }
  private again() { this.got = 0; this.score(true, -1); this.hits++; this.stage = 'gap'; this.wait = 2.5; this.say.push('hit'); }
  private passed() { if (this.fell) { this.stage = 'gap'; this.wait = 3; this.tried = 0; this.say.push('crashed'); return; } if (this.close < 30) { this.got++; this.best = Math.max(this.best, this.got); this.score(true, 1); } this.n++; this.stage = 'gap'; this.wait = this.n < 3 ? (3 + Math.random() * 2) / this.pace() : 4; this.tried = 0; this.say.push('escaped'); }
  /** How much quicker it all is this time round. */ private pace() { return Math.min(1.35, 1 + this.round * 0.07); }
  /** The police have that one; there is another. */ private more() { this.away(); this.post.visible = false; this.check = null; this.W.life.extra.length = 0; this.W.life.cars = this.W.life.cars.filter(c => !c.wild); this.sound.party(0, 0); this.round++; this.n = this.tried = this.told = 0; this.order.sort(() => Math.random() - 0.5); this.stage = 'gap'; this.wait = 5; this.say.push('round ' + (this.round + 1)); }
  private leave() { this.gone = true; this.done = true; } private gone = false;
  private blare(dt: number, d: number) { if ((this.horn -= dt) > 0) return; this.horn = d + 1.3 + Math.random() * 1.6; const c = this.car!; this.sound.blare(c.x, c.z, d); }
  /** The car itself, along its line and over to where it means to be, round whatever else is there. */
  private drive(dt: number) {
    const c = this.car; if (!c) { this.arrow.style.display = 'none'; this.sound.party(0, 0); return; } const b = this.ride.bike, Q = this.path ?? this.T!, end = Q.s[Q.s.length - 1], W = this.W;
    if (this.stage !== 'call') { this.v += (15 - this.v) * Math.min(1, dt * 0.8); this.aim = Math.sin(this.t * 1.9) * 0.9 + (this.dir > 0 ? -1 : 1) * at(Q, this.s).w / 5; }
    // which way over is free, a second or so on
    const free = (o: number) => { for (const t of [0.35, 0.8, 1.3]) { const q = at(Q, clamp(this.s + this.dir * (LEN / 2 + 1 + this.v * t), 0, end), this.off + (o - this.off) * Math.min(1, t * 1.6)); for (const e of W.life.cars) { if (e === c || Math.abs(e.x - q.x) + Math.abs(e.z - q.z) > 16 || Math.abs(e.y - c.y) > 3) continue; if (deep(q.x, q.z, q.h, e, e.x + Math.cos(e.h) * e.v * t, e.z + Math.sin(e.h) * e.v * t, 0.22) > 0) return false; } if (!q.deck && (W.touch(q.x, q.z, WIDE + 0.1) > 0 || (Math.abs(o) > 1 && W.at(q.x, q.z) === 3))) return false; } return true; };
    const half = Math.max(0.2, at(Q, clamp(this.s, 0, end)).w / 2 - WIDE - 0.35), want = clamp(this.aim, -half, half); let to = want, ok = false; for (const e of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 2.9, -2.9, 3.8, -3.8]) { const o = want + e; if (Math.abs(o) > half + 0.01) continue; if (free(o)) { to = o; ok = true; break; } } if (!ok && !(this.kind === 'brakes' && this.phase === 2)) this.v = Math.max(0, this.v - 9 * dt);
    // (it never drives over someone who is down)
    const m = this.ride.man; if (m.active) { const f = where(Q, m.x, m.z), a = (f.s - this.s) * this.dir; if (a > -1 && a < 14 && Math.abs(f.off - this.off) < WIDE + 0.9) { to = clamp(f.off + (f.off > 0 ? -SAFE - 0.9 : SAFE + 0.9), -half, half); if (a < 6) this.v = Math.max(0, this.v - 14 * dt); } }
    // while it is still a way off, whoever stands in its line is not there at all: it has to reach you
    if (this.stage === 'call' && !this.done && Math.hypot(c.x - b.x, c.z - b.z) > 42) { const L = W.life.cars; for (let k = L.length - 1; k >= 0; k--) { const e = L[k]; if (e === c || e.wild || Math.hypot(e.x - b.x, e.z - b.z) < 38) continue; const f = (e.x - c.x) * Math.cos(c.h) + (e.z - c.z) * Math.sin(c.h), l = Math.abs((e.z - c.z) * Math.cos(c.h) - (e.x - c.x) * Math.sin(c.h)); if (f > -1 && f < 17 && l < 2.6 + e.m.wide && Math.abs(e.y - c.y) < 3) L.splice(k, 1); } }
    const v0 = c.v, rate = clamp((to - this.off) * 1.7, -1, 1) * Math.min(3.1, this.v * 0.3), x0 = c.x, z0 = c.z, s0 = this.s, o0 = this.off; this.off += rate * dt; this.s += this.dir * this.v * dt; if (this.s > end - 3 || this.s < 2) { this.away(); if (this.stage === 'call') { if (this.struck) this.again(); else this.passed(); } return; }
    const q = at(Q, this.s, this.off), q1 = at(Q, clamp(this.s + this.dir * 2.4, 0, end), this.off), way = q.h + (this.dir < 0 ? Math.PI : 0), ahead = Math.atan2(q1.z - q.z, q1.x - q.x), h = Math.hypot(q1.x - q.x, q1.z - q.z) > 0.5 ? ahead : way;
    const D1 = Math.hypot(q.x - c.x, q.z - c.z), most = (Math.max(this.v, v0) * 1.5 + 0.6) * dt, k = D1 > most && D1 < 9 ? most / D1 : 1, X = c.x + (q.x - c.x) * k, Z = c.z + (q.z - c.z) * k, H = c.h + wrap(h + this.dir * clamp(rate, -3, 3) / Math.max(5, this.v) - c.h) * Math.min(1, dt * 8);   // (round a corner of the line, not in a hop)
    // solid: not into another; into you only as hard as it is (ride.ts does the rest)
    for (const e of W.life.cars) { if (e === c || Math.abs(e.x - q.x) + Math.abs(e.z - q.z) > 16 || Math.abs(e.y - c.y) > 3) continue; const d = deep(X, Z, H, e, e.x, e.z, 0.06); if (d <= 0 || d <= deep(c.x, c.z, c.h, e, e.x, e.z, 0.06) - 0.002) continue; this.s = s0; this.off = o0; this.v = c.v = 0; c.brake = 0.3; this.jam += dt; this.held(b); return; } this.jam = Math.max(0, this.jam - dt * 0.5);
    c.x = X; c.z = Z; c.h = H; c.y = W.floor(c.x, c.z, c.y, 0, true) ?? W.land.h(c.x, c.z) + 0.02; { const C = Math.cos(c.h) * 1.3, S = Math.sin(c.h) * 1.3, f = W.floor(c.x + C, c.z + S, c.y, 0, true), g = W.floor(c.x - C, c.z - S, c.y, 0, true); if (f !== null && g !== null) c.lean = (f - g) / 2.6; } c.far += Math.min(0.13, Math.hypot(c.x - x0, c.z - z0)); c.brake = this.v < c.v - 1.2 * dt ? 0.3 : c.brake - dt; c.v = this.v; this.plates.position.set(c.x, c.y, c.z); this.plates.rotation.set(0, -c.h, c.lean ?? 0, 'YXZ');
    const D = Math.hypot(c.x - b.x, c.z - b.z); if (this.stage === 'call') this.close = Math.min(this.close, D); this.sound.party(this.stage === 'call' && !this.done ? clamp(1.2 - D / 95, 0.3, 1) : clamp(1.05 - D / 75, 0, 1), D < 110 ? this.sound.side(c.x, c.z) : 0); this.point(c, D); if (this.stage !== 'call' && D > 130) this.away();
  }
  private jam = 0; /** You came off in this close call, whoever did it: it does not count as got away from, and comes again. */ private fell = false;
  /** Stuck behind something: that call begins again, once you are not looking at it. */
  private held(b: { x: number; z: number; h: number }) { const c = this.car!, D = Math.hypot(c.x - b.x, c.z - b.z); if (this.stage === 'call' && !this.struck && this.jam > 4 && (D > 45 || (c.x - b.x) * Math.cos(b.h) + (c.z - b.z) * Math.sin(b.h) < -6)) { this.jam = 0; this.away(); this.stage = 'gap'; this.wait = 2; this.say.push('stuck'); } }
  /** Where on the screen the arrow may go (left, right, top, bottom): on a touch screen the part with no map, bubble, button or joystick. */
  private clearing(): [number, number, number, number] { const w = innerWidth, h = innerHeight; if (!matchMedia('(pointer: coarse)').matches) { const R = Math.min(w / 2 - 46, 330), H = Math.min(h / 2 - 90, 230); return [w / 2 - R, w / 2 + R, h / 2 - H, h / 2 + H]; } return h > w ? [32, w - 98, Math.min(330, h * 0.42), h - 268] : [218, w - 196, 128, h - 88]; }
  /** A small arrow at the edge of the picture while it is near and out of view. */
  private point(c: Ride1, D: number) { const a = this.arrow, w = Math.atan2(c.z - (this.cam.position.z + this.W.oz), c.x - (this.cam.position.x + this.W.ox)) - this.ride.bike.h, r = wrap(w), fov = Math.atan(Math.tan(this.cam.fov * Math.PI / 360) * this.cam.aspect), hid = Math.abs(r) > fov * 0.95; if (this.stage !== 'call' || !hid || D > 65 || this.done) { a.style.display = 'none'; return; } const X = Math.sin(r), Y = Math.cos(r), [x0, x1, y0, y1] = this.clearing(); a.style.display = 'block'; a.style.left = `${(x0 + x1) / 2 + X * (x1 - x0) / 2 - 15}px`; a.style.top = `${(y0 + y1) / 2 - Y * (y1 - y0) / 2 - 15}px`; a.style.transform = `rotate(${r - Math.PI / 2}rad) scale(${0.8 + 0.25 * Math.sin(this.t * 9) + clamp(1 - D / 60, 0, 0.6)})`; }

  /** Ahead on your road, on your side of it: barriers, a police car, and the hired car with an officer at its window. */
  private checkpoint(T: Track, s0: number) {
    const end = T.s[T.s.length - 1], W = this.W; for (let s = s0 + 105; s < Math.min(end - 24, s0 + 250); s += 8) {
      const o = at(T, s), far = at(T, s + 14); if (o.w < 5.6 || o.deck || far.deck || Math.abs(wrap(far.h - o.h)) > 0.24 || Math.abs(wrap(at(T, s - 10).h - o.h)) > 0.24 || T.sides.some(q => Math.abs(q.s - s - 2) < 18)) continue; const l = -(o.w / 2 - 1.15); let ok = true; for (let u = -7; u <= 13 && ok; u += 1.5) { const q = at(T, s + u, l); if (W.touch(q.x, q.z, 1.05) > 0) ok = false; } if (!ok) continue;
      this.away(); this.T = T; const c = at(T, s, l), car = this.made(c.x, c.z, c.h), j = at(T, s + 7.4, l + 0.1), jeep = this.made(j.x, j.z, j.h, 17), g = at(T, s + 0.25, l + WIDE + 0.62); jeep.m = { ...jeep.m, len: 4.3 }; car.brake = 1e9; car.m = { ...car.m }; this.W.life.extra.push({ id: 44, x: g.x, y: car.y, z: g.z, h: c.h - Math.PI / 2, f: gaitOf(2.2, 0, 8), tall: 1 });
      const second = at(T, s + 5, l + WIDE + 0.9); this.W.life.extra.push({ id: 55, x: second.x, y: car.y, z: second.z, h: c.h + Math.PI * 0.9, f: gaitOf(1.1, 0, 8), tall: 1.02 });
      this.car = car; this.plates.visible = true; this.plates.position.set(c.x, car.y, c.z); this.plates.rotation.set(0, -c.h, 0, 'YXZ'); this.post.clear(); this.post.visible = true; const put = (o3: THREE.Object3D, u: number, side: number, turn = 0) => { const q = at(T, s + u, side); o3.position.set(q.x, W.floor(q.x, q.z, car.y, 0, true) ?? car.y, q.z); o3.rotation.y = -c.h + turn; this.post.add(o3); }; put(barrier(), -4.6, l + 0.15, 0.12); put(barrier(), 12, l + 0.1, -0.1); for (const [u, e] of [[-6.6, 1.2], [-3.4, 1.55], [0.2, 2.35], [4, 2.45]]) put(cone(), u, l + e); const bar = beacon(); bar.position.set(j.x, jeep.y + 1.72, j.z); bar.rotation.y = -j.h; this.post.add(bar);
      for (const p of [{ g, h: c.h - Math.PI / 2, t: 1 }, { g: second, h: c.h + Math.PI * 0.9, t: 1.02 }]) { const k = cap(); k.position.set(p.g.x, car.y, p.g.z); k.rotation.y = -p.h; k.scale.setScalar(p.t); this.post.add(k); }
      this.check = { s, x: g.x, z: g.z, h: c.h, w: o.w }; this.stage = 'police'; this.phase = 0; this.t = 0; this.say.push('police'); this.W.life.cars = this.W.life.cars.filter(e => e.wild || Math.hypot(e.x - c.x, e.z - c.z) > 16); return true;
    } return false;
  }
  private police(dt: number) {
    const k = this.check!, b = this.ride.bike, D = Math.hypot(k.x - b.x, k.z - b.z), blink = Math.floor(this.t * 5) % 2, bar = this.post.children.find(o => o.userData.lamps); if (bar) bar.children.forEach((m, i) => { if (i < 2) ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = i === blink ? 6 : 0.1; });
    if (bar) { const p = bar.position, s = blink ? -0.4 : 0.4, C = Math.cos(k.h), S = Math.sin(k.h); this.W.life.glows.splice(0, 9, [p.x - S * s, p.y + 0.06, p.z + C * s, 0.5, ...(blink ? [0.15, 0.35, 2.6] : [2.6, 0.12, 0.1])] as number[]); }
    const top = () => [k.x, (this.car?.y ?? 0) + 2.05, k.z] as [number, number, number]; if (this.phase === 0 && D < 30) { this.phase = 1; this.clear = 0; this.bubbles.speak(top, 'Soro piyela?', 'Been drinking?', 2.8); } else if (this.phase === 1 && (this.clear += dt) > 3.3) { this.phase = 2; this.bubbles.speak(top, 'Take a taxi.', '', 3.4); this.say.push('taxi'); }
    this.sound.party(clamp(0.5 - D / 60, 0, 0.4) * (this.phase ? 0.4 : 1), this.sound.side(k.x, k.z)); if ((this.phase === 2 && D > 60) || D > 420 || (this.t > 75 && D > 40) || this.t > 240) { this.W.life.glows.length = 0; this.more(); }
  }
}
/** The rider's own thoughts, one for each close call, and what they mean. The first is the user's; the others wait for theirs. */
const THOUGHTS: [string, string][] = [['Aare tight re?', 'Is he drunk?'], ['Arre, kitem korta?', 'What is he doing?'], ['Baap re!', 'Oh no!']];

function drawn(w: number, h: number, f: (x: CanvasRenderingContext2D) => void) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** A hired car's plate: yellow letters on black. */
function plate(s: 1 | -1) { const t = drawn(256, 64, x => { x.fillStyle = '#0b0b0b'; x.fillRect(0, 0, 256, 64); x.strokeStyle = '#e9b21c'; x.lineWidth = 4; x.strokeRect(4, 4, 248, 56); x.fillStyle = '#f2bd22'; x.font = '700 40px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GA 00 R 0420', 128, 35, 232); }), m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.125), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 })); m.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; m.position.set(s > 0 ? PLATE.front[0] : PLATE.back[0], s > 0 ? PLATE.front[1] : PLATE.back[1], 0); return m; }
const PLATE = { front: [1.945, 0.39], back: [-1.945, 0.69] };
const std = (c: number, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
/** A police barrier, its face across the road. */
function barrier() {
  const g = new THREE.Group(), t = drawn(512, 256, x => { x.fillStyle = '#f0c419'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#111'; for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 64, 256); x.lineTo(i * 64 + 32, 256); x.lineTo(i * 64 + 64, 200); x.lineTo(i * 64 + 32, 200); x.fill(); } x.fillStyle = '#b3141b'; x.fillRect(0, 40, 512, 110); x.fillStyle = '#fff'; x.font = '800 88px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLICE', 256, 98); }), face = new THREE.MeshStandardMaterial({ map: t, color: 0x9a9a9a, roughness: 0.6, side: THREE.DoubleSide }), iron = std(0xd9b21a, 0.5, 0.3), bar = (l: number, y: number, z: number, up: boolean) => { const m = mesh(new THREE.CylinderGeometry(0.022, 0.022, l, 8), iron); if (!up) m.rotation.x = Math.PI / 2; m.position.set(0, y, z); g.add(m); };
  for (const s of [1, -1]) { const p = mesh(new THREE.PlaneGeometry(1.7, 0.8), face); p.rotation.y = s * Math.PI / 2; p.position.set(s * 0.012, 0.74, 0); g.add(p); const f = mesh(new THREE.BoxGeometry(0.62, 0.04, 0.05), iron); f.position.set(0, 0.05, s * 0.78); g.add(f); bar(1.16, 0.6, s * 0.87, true); } bar(1.76, 1.17, 0, false); bar(1.76, 0.3, 0, false); return g;
}
function cone() { const g = new THREE.Group(), a = mesh(new THREE.ConeGeometry(0.15, 0.62, 18, 1, true), std(0xe2521b)), b = mesh(new THREE.CylinderGeometry(0.062, 0.098, 0.15, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.35, emissive: 0x333333 })), c = mesh(new THREE.BoxGeometry(0.36, 0.03, 0.36), std(0x1a1a1a)); a.position.y = 0.33; b.position.y = 0.38; c.position.y = 0.015; g.add(a, b, c); return g; }
/** The lamps on the police car's roof. */
function beacon() { const g = new THREE.Group(); g.userData.lamps = true; for (const [c, s] of [[0xff2010, 1], [0x1840ff, -1]]) { const m = mesh(new THREE.BoxGeometry(0.2, 0.11, 0.42), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.1, roughness: 0.2 })); m.position.set(0, 0.05, s * 0.32); g.add(m); } const k = mesh(new THREE.BoxGeometry(0.22, 0.05, 1.12), std(0x15171a)); k.position.y = -0.03; g.add(k); return g; }
/** An officer's cap, over a head that faces +x. */
function cap() { const g = new THREE.Group(), k = std(0x9a7d4c, 0.85), top = mesh(new THREE.CylinderGeometry(0.128, 0.098, 0.052, 24), k), band = mesh(new THREE.CylinderGeometry(0.097, 0.095, 0.05, 24), std(0x2a2018, 0.7)), peak = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.008, 20, 1, false, 0, Math.PI), std(0x0d0c0b, 0.25)), badge = mesh(new THREE.SphereGeometry(0.014, 8, 6), std(0xd9b24a, 0.3, 0.9)); top.position.y = 0.05; badge.position.set(0.098, 0.012, 0); peak.position.set(0.045, -0.02, 0); peak.rotation.z = -0.22; const h = new THREE.Group(); h.add(top, band, peak, badge); h.position.set(CAP[0], CAP[1], 0); g.add(h); return g; }
const CAP = [0.03, 1.618];
