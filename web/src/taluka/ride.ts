// Riding Goa: the game's own scooter and boy on any road of the map. Pavements, fields, sand and open ground too, slower and
// bumpier than the road; walls, houses, trees, water and whatever stands about are solid.
import type { Rules } from './rules';
import * as THREE from 'three';
import { Scooter } from '../entities/scooter';
import { Mirrors } from '../entities/mirrors';
import { Player } from '../entities/player';
import { Arms } from '../june/arms';
import { Body } from '../june/rider';
import { DESIGNS, type Kind } from '../entities/scooters';
import { gloss } from '../entities/scooters/kit';
import type { World } from './world';
import type { Ride1 } from './life';
import { BRAKE } from './roll';
import type { Place } from './places';
import type { Street } from './street';
import { AREA } from './land';
import { known } from './areas';
import { Sticks } from './sticks';
import { Fall } from './fall';
import { BACK, Marks, spun, touchAt, weight, YOU, YOURS } from './crash';
import { Thrown } from './thrown';
import { Car, HALF, MINE, SIDE } from './car';

export class Ride {
  bike: Scooter; /** The car, once you have driven it; and are you in it? */ private auto1: Car | null = null; private scoot!: Scooter; inCar = false; onSwap: (car: boolean) => void = () => {}; private boy: Player; readonly arms: Arms; readonly body: Body; private keys = new Set<string>(); private mirrors: Mirrors; private back = new THREE.PerspectiveCamera(40, 2, 0.3, 200); private look = 0; private dial = document.createElement('div'); private note = document.createElement('div'); private slope = 0; readonly holder = new THREE.Group(); private told = ''; road = ''; private tick = 0;
  street: Street | null = null; onRed: () => void = () => {}; private hop = 0; private up = 0; private over = false; private say = 0; rules: Rules | null = null; readonly fall = new Fall(); /** He, when he is off it. */ man!: Thrown; /** Looking at the map: rolled to a stop, keys not listened to. */ hold1 = false; get wet() { return this.fall.wet; } set wet(v: number) { this.fall.wet = v; }
  /** For the test rides: pressed keys as if by hand. */ auto: { go: number; brake: number; steer: number } | null = null; onMenu: () => void = () => {};
  /** The joysticks, on a touch screen. */ sticks: Sticks | null = null;
  private touch(el: HTMLElement) {
    el.style.touchAction = 'none'; document.body.style.userSelect = document.body.style.webkitUserSelect = 'none'; el.addEventListener('contextmenu', e => e.preventDefault()); this.dial.id = 'rideDial'; this.note.id = 'rideNote';
    if (matchMedia('(pointer: coarse)').matches) { this.sticks = new Sticks(); const t = this.dial.lastChild as HTMLElement; t.textContent = ''; }
  }
  /** The gear, which changes by itself: up at 32 km/h, down again at 21. */ gear = 1; onGear: (g: number) => void = () => {}; private since = 0;
  /** Out of one and into the other, on the same spot. */
  use(car: boolean) {
    if (car === this.inCar) return; const a = this.bike, first = this.man.active ? this.fall.view : a.first; this.man.clear(); this.fall.clear();
    if (car && !this.auto1) { this.auto1 = new Car(); this.auto1.mirror(this.mirrors.picture); this.holder.add(this.auto1.obj); }
    const b = this.bike = car ? this.auto1 as unknown as Scooter : this.scoot; this.inCar = car; this.wob = this.slip = this.spin = 0; if (this.marks) { this.marks.clean(); (this.inCar ? this.skin : this.scoot.model.obj).add(this.marks.scratch); if (!this.skin.parent) this.holder.add(this.skin); } b.place(a.x, a.z, a.h, () => this.y); b.mount(); b.first = first; a.v = 0; a.on = false; a.obj.visible = false; b.obj.visible = true; this.boy.obj.visible = this.boy.boy.obj.visible = !car; if (!car) this.arms.show(first, true);
    this.world.life.mine = null; this.world.life.body = car ? [HALF, SIDE] : [0.9, 0.36]; this.gear = 1; { const g = this.dial.children[1] as HTMLElement; g.textContent = 'Gear 1'; g.style.display = car && this.sticks ? 'none' : ''; } if (car && !this.fits(b.x, b.z, b.h, 1)) this.start({ id: 'here', name: '', x: b.x, z: b.z, h: b.h } as Place); this.onSwap(car);
  }
  private change(dt: number) { if (this.inCar) { const to = this.auto1!.shift(); if ((this.since += dt) < 0.5 || to === this.gear) return; this.gear = to; this.since = 0; (this.dial.children[1] as HTMLElement).textContent = `Gear ${to}`; return; } const v = Math.abs(this.bike.v) * 3.6, to = this.gear === 1 ? v > 32 ? 2 : 1 : v < 21 ? 1 : 2; if ((this.since += dt) < 0.7 || to === this.gear || this.fall.down) return; this.gear = to; this.since = 0; this.onGear(to); (this.dial.children[1] as HTMLElement).textContent = `Gear ${to}`; }
  swapView() { if (this.man.active) this.fall.view = !this.fall.view; else this.bike.first = !this.bike.first; }
  constructor(scene: THREE.Scene, private cam: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, private world: World, kind: Kind = 'activa') {
    const W0 = world, b = this.bike = this.scoot = new Scooter(kind, Object.keys(DESIGNS[kind].paints)[0], false), shiny = gloss(null); shiny.envMapIntensity = 1.1; b.obj.rotation.order = 'YXZ'; this.holder.add(b.obj, this.fall.bits); scene.add(this.holder);
    this.boy = new Player({ env: scene.environment, scale: 1, fine: 1 }); this.boy.boy.obj.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.envMap = null; m.envMapIntensity = 1; } }); this.boy.ride(b.model); this.holder.add(this.boy.obj); this.man = new Thrown(this.boy, { y: (x, z) => W0.floor(x, z, this.y, 0, true) ?? W0.land.h(x, z) + 0.02, solid: (x, z, up) => { const k = W0.at(x, z); if (k === 3 || !known(AREA, x, z)) return true; const c = W0.life.hit(x, z, this.y, 0.12); if (c && up < (c.m.wide < 0.5 ? 0.95 : c.m.len > 6 ? 3 : 1.5)) return true; return up < 1.6 && Math.abs(this.y - W0.land.h(x, z)) < 0.8 && W0.touch(x, z, 0.15) > 0; } }); this.man.onLand = k => this.onBump(k); this.arms = new Arms(this.boy.boy); if (!new URLSearchParams(location.search).has('oldarms')) void this.arms.load().catch(e => console.warn('arms: the plain ones stay', e)); this.body = new Body(this.boy.boy); if (!new URLSearchParams(location.search).has('oldrider')) void this.body.load().then(() => { this.arms.real = true; this.arms.show(b.first, true); }).catch(e => console.warn('rider: the plain one stays', e));
    b.obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).type === 'MeshLambertMaterial') m.material = shiny; m.castShadow = false; if (m.isMesh) m.receiveShadow = true; });
    this.mirrors = new Mirrors(renderer, scene, 1, 512); this.mirrors.steady = true; this.mirrors.far = 90; b.mirror(this.mirrors.picture); b.mount(); b.seen(0);
    this.dial.style.cssText = 'position:fixed;left:18px;bottom:16px;color:#fff;font:600 15px system-ui;text-shadow:0 1px 4px #000a;display:flex;gap:14px;align-items:baseline;pointer-events:none'; this.dial.innerHTML = '<b style="font-size:26px;white-space:nowrap"></b><span style="white-space:nowrap">Gear 1</span><i style="font-style:normal;opacity:.85;transition:opacity 1.5s">W go &nbsp; S brake &nbsp; A D steer &nbsp; V view &nbsp; H horn &nbsp; N map &nbsp; T later &nbsp; M places, time and weather</i>'; this.note.style.cssText = 'position:fixed;left:0;right:0;top:22%;text-align:center;color:#fff;font:600 22px system-ui;text-shadow:0 1px 6px #000c;pointer-events:none'; document.body.append(this.dial, this.note); { const t = document.createElement('div'); t.textContent = 'Beta'; t.title = 'The realistic ride is still being made'; t.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);background:#f2c230;color:#1d2126;font:700 13px system-ui;border-radius:7px;padding:3px 10px;pointer-events:none;z-index:3'; document.body.append(t); } this.touch(renderer.domElement); setTimeout(() => { (this.dial.lastChild as HTMLElement).style.opacity = '0'; }, 14000);
    const K = (e: KeyboardEvent) => ({ ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd', ' ': 's' } as Record<string, string>)[e.key] ?? e.key.toLowerCase(); addEventListener('keydown', e => { const k = K(e); if ('wasd'.includes(k)) e.preventDefault(); if (this.hold1) return; if (!e.repeat && k === 'v') this.swapView(); if (!e.repeat && k === 'm') this.onMenu(); this.keys.add(k); }); addEventListener('keyup', e => this.keys.delete(K(e))); addEventListener('blur', () => this.keys.clear()); addEventListener('mousemove', e => { if (e.buttons & 1) this.look += e.movementX * 0.004; });
  }
  /** On the road nearest a place, facing along it on its left side. The squares there must be in already. */
  start(p: Place) {
    this.rules?.fresh(); if (this.man.active) this.bike.first = this.fall.view; this.man.clear(); this.fall.clear(); this.wob = this.slip = this.spin = 0; if (this.marks) { this.marks.clean(); (this.inCar ? this.skin : this.scoot.model.obj).add(this.marks.scratch); if (!this.skin.parent) this.holder.add(this.skin); }
    if (p.id === 'atal') { const d = this.world.decks.filter(q => q.len > 1500 && q.p[0][1] > q.p[q.p.length - 1][1]).sort((a, b) => Math.hypot(a.p[0][0] - p.x, a.p[0][1] - p.z) - Math.hypot(b.p[0][0] - p.x, b.p[0][1] - p.z))[0]; if (d) { const a = d.p[12], b = d.p[16], h = Math.atan2(b[1] - a[1], b[0] - a[0]); this.y = a[2]; this.bike.place(a[0] + Math.sin(h) * d.w * 0.22, a[1] - Math.cos(h) * d.w * 0.22, h, () => this.y); this.slope = this.grade(); return true; } }
    const W = this.world, cand: { d: number; x: number; z: number; h: number }[] = []; for (const c of W.cells.values()) { if (Math.hypot(c.group.x + 80 - p.x, c.group.z + 80 - p.z) > 330) continue; for (const l of c.lines) { if (l.w < 4) continue; const small = l.w < 7 && p.h === undefined ? 45 : 0; for (let i = 2; i < l.p.length; i += 2) { const ax = l.p[i - 2] + c.group.x, az = l.p[i - 1] + c.group.z, vx = l.p[i] + c.group.x - ax, vz = l.p[i + 1] + c.group.z - az, L = Math.hypot(vx, vz); if (L < 1) continue; for (let t = 1; t < L; t += 3) { const a = !(l.f & 4) && !(p.id === 'here' && (l.f & 6)) && p.h !== undefined && Math.cos(p.h) * vx + Math.sin(p.h) * vz < 0 ? -1 : 1, dx = vx / L * a, dz = vz / L * a, x = ax + vx * t / L + dz * l.w * 0.22, z = az + vz * t / L - dx * l.w * 0.22; cand.push({ d: small + Math.hypot(x - p.x, z - p.z) + (p.h === undefined ? 0 : (p.id === 'here' ? 6 : 60) * (1 - Math.abs(Math.cos(p.h) * dx + Math.sin(p.h) * dz))), x, z, h: Math.atan2(dz, dx) }); } } } }
    cand.sort((a, b) => a.d - b.d); for (const r of this.inCar ? [0.85, 0.36] : [0.36]) for (const c of cand) { this.y = W.land.h(c.x, c.z) + 0.02; if ([-1, 0, 1, 3, 6].every(t => this.open(c.x + Math.cos(c.h) * t, c.z + Math.sin(c.h) * t) && W.touch(c.x + Math.cos(c.h) * t, c.z + Math.sin(c.h) * t, r) === 0)) { this.bike.place(c.x, c.z, c.h, () => this.y); this.slope = this.grade(); return true; } } return false;
  }
  private y = 0; /** Throttle this moment. */ gas = 0; onBump: (k: number) => void = () => {}; get height0() { return this.y; }
  /** May a wheel be here? */
  open = (x: number, z: number): boolean => { const W = this.world; if (!known(AREA, x, z) || this.street?.post(x, z)) return false; const h = W.floor(x, z, this.y, 0.3, true); if (h === null || W.wall(x, z, h)) return false; const g = W.land.h(x, z); if (h > g + 0.6) return true; if (W.touch(x, z, 0.3, true) > 0) return false; for (const [a, b] of [[0.28, 0], [-0.28, 0], [0, 0.28], [0, -0.28]]) if (W.at(x + a, z + b) === 3 && W.floor(x + a, z + b, this.y, 0, true) === null) return false; return !W.under(x, z, h); };
  /** The car's own corners, at the end it is going to, and its sides. */
  private corners(x: number, z: number, h: number, way: number, wide: number, ok: (x: number, z: number) => boolean) { const C = Math.cos(h), S = Math.sin(h); for (const [f, s] of [[HALF - 0.1, wide], [HALF - 0.1, -wide], [HALF, 0], [0.4, wide], [0.4, -wide]]) if (!ok(x + C * f * way - S * s, z + S * f * way + C * s)) return false; return true; }
  private fits(x: number, z: number, h: number, way: number) { if (this.inCar) return this.corners(x, z, h, way, 0.66, this.open); const X = x + Math.cos(h) * way * 0.8, Z = z + Math.sin(h) * way * 0.8; return this.open(x, z) && this.open(X, Z); }
  /** Is a vehicle on the road between the two spots? */ hits(x: number, z: number, X: number, Z: number) { const L = this.world.life; return !!(L.hit(x, z, this.y, 0.3) || L.hit(X, Z, this.y, 0.3)); }
  /** The bare middle of the scooter: what it may not go into. (`open` is the whole of it, bars and mirrors too.) */
  private core(x: number, z: number, h: number, way: number) { if (this.inCar) return this.corners(x, z, h, way, 0.6, this.bare); for (const n of [0, 0.35]) if (!this.bare(x + Math.cos(h) * way * n, z + Math.sin(h) * way * n)) return false; return true; }
  private bare = (X: number, Z: number): boolean => { const W = this.world; if (!known(AREA, X, Z) || this.street?.post(X, Z)) return false; const f = W.floor(X, Z, this.y, 0.3, true); return !(f === null || W.wall(X, Z, f) || W.under(X, Z, f) || (f < W.land.h(X, Z) + 0.6 && W.touch(X, Z, 0.06, true) > 0)); };
  /** Knocked down by this vehicle. */ onStruck: (c: Ride1) => void = () => {}; private met = 0; private thud = 0; private knocks = 0;
  /** What a blow leaves behind; the shapes your own car is drawn with from outside. */ marks: Marks | null = null; shell: () => THREE.Object3D[] = () => []; private skin = new THREE.Group(); onCrash: (k: number) => void = () => {};
  /** Sliding sideways (m/s, to the right) and turning round after a blow. */ private slip = 0; private spin = 0; /** The bars shaking: how badly, and to which side it was pushed. Steer against it and it stops; brake hard or steer into it and you are down. */ wob = 0; private wobAt = 0; private wobTo = 1;
  private weave(dt: number, st: number, br: number) {
    const b = this.bike; if (this.wob <= 0 || this.inCar) return false; this.wobAt += dt * 11.5; const v = Math.min(1, Math.abs(b.v) / 5), into = st * this.wobTo; this.wob += (-0.6 - (into < -0.2 ? 0.75 : 0) + (into > 0.35 ? 1.05 : 0) + (br > 0.75 && b.v > 6 ? 0.95 : 0)) * dt; if (b.v < 1.5) this.wob -= dt * 2; if (this.wob <= 0) { this.wob = 0; return false; }
    b['yaw'] += (Math.cos(this.wobAt) * 3.4 + this.wobTo * 0.9) * this.wob * v * dt; if (this.wob < 1.3) return false; this.wob = 0; return true;
  }
  /** Shoved sideways or round: the wheels scrub it off, and the way it moves turns with the way it points. */
  private shoved(dt: number) {
    const b = this.bike; if (!this.slip && !this.spin) return; const g = this.inCar ? 7 : 8, d = this.spin * dt, C1 = Math.cos(d), S1 = Math.sin(d), v = b.v, h = b.h + d; const x = b.x - Math.sin(b.h) * this.slip * dt, z = b.z + Math.cos(b.h) * this.slip * dt;
    if (this.fits(x, z, h, Math.sign(v) || 1) && this.core(x, z, h, 1)) { b.x = x; b.z = z; b.h = h; b.v = v * C1 + this.slip * S1; this.slip = this.slip * C1 - v * S1; } else { if (Math.abs(this.slip) > 2) this.onBump(0.4); this.slip *= -0.25; this.spin *= -0.2; }
    this.slip -= Math.sign(this.slip) * Math.min(Math.abs(this.slip), g * dt); this.spin -= Math.sign(this.spin) * Math.min(Math.abs(this.spin), (this.inCar ? 2.6 : 6) * dt); if (Math.abs(this.slip) < 0.02) this.slip = 0; this.place();
  }
  private wheels(br: number) {
    const M = this.marks, b = this.bike; if (!M || this.world.at(b.x, b.z) !== 1 && this.world.floor(b.x, b.z, this.y, 0) === null) return; const C = Math.cos(b.h), S = Math.sin(b.h);
    if (this.inCar) { const k = Math.max(Math.abs(this.slip) / 3, Math.abs(this.spin) * 0.6, br > 0.85 && b.v > 7 ? 0.45 : 0); if (k > 0.25) for (const [f, s] of [[1.2, 0.62], [1.2, -0.62], [-1.2, 0.62], [-1.2, -0.62]]) M.rub(`${f}${s}`, b.x + C * f - S * s, this.y, b.z + S * f + C * s, 0.16, Math.min(0.62, 0.28 + k * 0.3)); return; }
    if (this.fall.down) { if (Math.abs(b.v) > 1.2) M.rub('side', b.x - S * this.fall.side * 0.25, this.y, b.z + C * this.fall.side * 0.25, 0.05, 0.4); } else if (this.fall.skid > 0.22 && b.v > 4) M.rub('back', b.x - C * 0.62, this.y, b.z - S * 0.62, 0.08, 0.3 + this.fall.skid * 0.3);
  }
  /** Scratched where it was hit: (nx, nz) points from what you hit to you; `k` how badly. */
  private scar(px: number, pz: number, nx: number, nz: number, k: number) {
    const M = this.marks, b = this.bike; if (!M) return; const C = Math.cos(b.h), S = Math.sin(b.h), dx = px - b.x, dz = pz - b.z, u = dx * C + dz * S, v = dz * C - dx * S, a = nx * C + nz * S, c = nz * C - nx * S, front = Math.abs(a) > 0.7;
    if (this.inCar) { const o = this.shell(); if (!o.length) return; if (o[0].parent !== this.skin) for (const q of o) { q.visible = false; this.skin.add(q); } M.scrape(o, this.skin, Math.max(-1.9, Math.min(1.9, u)), 0.55, Math.max(-0.8, Math.min(0.8, v)), a, c, k); if (front && k > 0.45) M.scrape(o, this.skin, u, 0.68, Math.sign(v || 1) * 0.6, a, c, 1, true); return; }
    const o = b.model.obj.children.filter(q => q !== this.boy.boy.obj && q !== M.scratch); M.scrape(o, b.model.obj, Math.max(-0.8, Math.min(0.7, u)), 0.55, Math.max(-0.3, Math.min(0.3, v)), a, c, k); if (front && a < 0 && k > 0.5) M.scrape(o, b.model.obj, u, 0.8, 0, a, c, 1, true);
  }
  /** Other vehicles, moving or parked, are as solid as they look: the scooter's whole outline is kept out of theirs. What speed there was into them is lost;
   *  gently, it is a bump; harder, it comes back a little and shakes the bars; at more than some 30 km/h it throws you off. */
  private meet(x0: number, z0: number, real: boolean) {
    const b = this.bike, W = this.world, L = this.inCar ? HALF : 0.88, B = this.inCar ? SIDE : 0.33, near: { x: number; z: number; C: number; S: number; l: number; w: number; vx: number; vz: number; car: (typeof W.life.cars)[number] | null }[] = [];
    for (const c of W.life.cars) if (Math.abs(c.x - b.x) + Math.abs(c.z - b.z) < 9 && Math.abs(c.y - this.y) < 2.2) { const C = Math.cos(c.h), S = Math.sin(c.h); near.push({ x: c.x, z: c.z, C, S, l: c.m.len / 2, w: c.m.wide, vx: c.shock ? c.shock.vx : C * c.v, vz: c.shock ? c.shock.vz : S * c.v, car: c }); }
    if (this.y < W.land.h(b.x, b.z) + 0.8) { const q: number[][] = []; for (const t of [0, L, -L]) W.boxes(b.x + Math.cos(b.h) * t, b.z + Math.sin(b.h) * t, q); for (const o of q) near.push({ x: o[0], z: o[1], C: o[2], S: o[3], l: o[4], w: o[5], vx: 0, vz: 0, car: null }); }
    if (!near.length) return; const C = Math.cos(b.h), S = Math.sin(b.h);
    for (let turn = 0; turn < 2; turn++) for (const o of near) {
      const dx = b.x - o.x, dz = b.z - o.z, k = Math.abs(C * o.C + S * o.S), n = Math.abs(S * o.C - C * o.S); let deep = 9, nx = 0, nz = 0, soft = 9, sx = 0, sz = 0; for (const [ux, uz, most] of [[o.C, o.S, o.l + k * L + n * B], [-o.S, o.C, o.w + n * L + k * B], [C, S, L + k * o.l + n * o.w], [-S, C, B + n * o.l + k * o.w]]) { const d = dx * ux + dz * uz, e = most - Math.abs(d), s = d < 0 ? -1 : 1; if (e < deep) { deep = e; nx = ux * s; nz = uz * s; } if (Math.abs(ux * C + uz * S) < 0.5 && e < soft) { soft = e; sx = ux * s; sz = uz * s; } }
      if (deep > 0.005 && soft < 0.26) { deep = soft; nx = sx; nz = sz; }   // (only a corner caught: it is pushed aside, not stopped)
      if (deep <= 0.005) continue; const X = b.x + nx * deep, Z = b.z + nz * deep; if (this.core(X, Z, b.h, 1)) { b.x = X; b.z = Z; } else { b.x = x0; b.z = z0; }
      const vx = C * b.v - S * this.slip - o.vx, vz = S * b.v + C * this.slip - o.vz, into = -(vx * nx + vz * nz), was = b.v; if (into <= 0) { this.place(); continue; }
      // the lighter of the two gets more of it; off the middle, it turns them round
      const mine = this.inCar ? YOURS : YOU, still = !o.car && !W.loose.is(o.x, o.z), his = still ? 1e9 : weight(o.l, o.w, !o.car), share = his / (mine + his), back = into > 1.2 ? 1 + BACK : 1, dv = into * share * back; b.v += dv * (C * nx + S * nz); this.place(); if (!real || into < 1.2) continue;
      const [px, pz] = touchAt(b.x, b.z, C, S, L, B, o.x, o.z, o.C, o.S, o.l, o.w), fresh = !this.thud; this.slip += dv * (C * nz - S * nx) * (this.inCar ? 1 : 0.55); if (this.inCar) this.spin = Math.max(-2.8, Math.min(2.8, this.spin + spun(px - b.x, pz - b.z, nx * dv * mine, nz * dv * mine, mine, L, B) * 0.85)); const bvx = Math.cos(b.h) * was, bvz = Math.sin(b.h) * was;
      if (!still) { const e = into * (1 - share) * back, q = spun(px - o.x, pz - o.z, -nx * e * his, -nz * e * his, his, o.l, o.w); if (o.car) { if (o.car.wild) { o.car.honk = 9; o.car.v *= 0.4; } else if (!o.car.down) W.life.struck(o.car, -nx * e, -nz * e, q, into); } else { const p = W.loose.take(o.x, o.z, o.l, o.w); if (p) W.loose.push(p, -nx * e, -nz * e, q); } }
      if (fresh && into > 2.6) { const k = Math.min(1, into / 12); this.scar(px, pz, nx, nz, k); if (into > 4.5) { this.marks?.burst(px, this.y + 0.55, pz, bvx * 0.4, bvz * 0.4, Math.round(3 + k * 14), 0xc8c8c4); this.onCrash(k); } } const face = -(C * nx + S * nz), most = o.car?.wild && o.car.v > 2.5 ? 3 * share : this.inCar ? 4 : face > 0.75 ? 6.8 : face < -0.6 ? 7 : 5.2; if (into * share > most) { if (o.car?.wild) this.onStruck(o.car); if (this.inCar) { this.crunch(o.car?.wild ? 'That was close to a new bumper, patrao!' : o.car ? 'Arre, right into them! Who will pay, patrao?' : 'That one was parked, patrao!'); return; } this.blow(was, nx, nz, into * share, o.x - b.x, o.z - b.z); this.toppled(o.car?.wild ? 'Up you get, patrao. Nothing broken.' : o.car ? 'Arre, right into them! You all right, patrao?' : 'That one was parked, patrao!'); return; }
      if (!this.inCar) { const k = Math.max(-1, Math.min(1, C * nz - S * nx)); this.wobTo = Math.abs(k) > 0.15 ? Math.sign(k) : this.tick % 2 ? 1 : -1; this.wob = Math.min(1.1, Math.max(this.wob, 0.28 + 0.8 * into * share / most)); if (this.wob > 0.7 && this.say <= 0) this.say1('Hold it, patrao! Steer against it!'); }
      if (!this.thud) { this.onBump(Math.min(1, into / 8)); this.knocks++; } this.thud = 0.4;
    }
  }
  /** A hard knock in the car: a crash, most of the speed gone, a word. */
  private crunch(why: string) { if (this.thud) { this.thud = 0.6; return; } this.onBump(1); this.hop = 0.03; this.up = 0.5; this.thud = 0.6; this.say1(why); }
  /** A hard blow from the side (nx, nz) points away from: the scooter comes off it, slowed and spun; he goes on the way he was going. */
  private blow(v: number, nx: number, nz: number, into: number, ox: number, oz: number) {
    const b = this.bike, C = Math.cos(b.h), S = Math.sin(b.h), vx = C * v, vz = S * v, bx = (vx + nx * into * 1.22) * 0.72, bz = (vz + nz * into * 1.22) * 0.72, across = C * oz - S * ox, side = Math.abs(across) > 0.12 ? -Math.sign(across) : this.tick % 2 ? 1 : -1;
    b.v = Math.min(9, Math.hypot(bx, bz)); this.fall.knock(b.v > 0.3 ? Math.atan2(bz, bx) : b.h, side, side * (0.16 + 0.1 * Math.min(1, Math.abs(across)))); const face = -(C * nx + S * nz), k = face > 0.75 ? 0.74 : 0.62; /* (square on: over the bars; from the side: off to the other one) */ this.off1(vx * k + nx * into * (face > 0.75 ? 0.04 : 0.24), (face > 0.75 ? 2.1 : 1.3) + Math.min(2.6, into * 0.17), vz * k + nz * into * (face > 0.75 ? 0.04 : 0.24)); this.wob = this.slip = this.spin = 0; this.onBump(1);
  }
  /** Out of the saddle, with a speed of his own. */
  private off1(vx: number, vy: number, vz: number) { const b = this.bike, s = b.model.d.seat; this.man.go(b.model, b.x + Math.cos(b.h) * s[0], this.y, b.z + Math.sin(b.h) * s[0], b.h, vx, vy, vz); }
  /** Touching something. A brush: straight on, eased aside. A slant: along it, turning only as fast as a scooter turns. Square on: it stops. The way you face never jumps. */
  private hold(x: number, z: number, h: number, v: number, dt: number, go: number, br: number) {
    const W3 = (X: number, Z: number) => this.world.at(X, Z), b = this.bike, face = h + b['yaw'] * dt; this.met = Math.max(0, this.met - dt); this.thud = Math.max(0, this.thud - dt); if (Math.abs(v) < 2) v += (go ? 4 : br ? (v > 0.1 ? -6 : -2) : 0) * dt; const way = Math.sign(v || b.v || 1), step = v * dt, nx = x + Math.cos(face) * step, nz = z + Math.sin(face) * step;
    if (this.fits(nx, nz, face, way)) { if (b.bump > 0 || Math.hypot(b.x - nx, b.z - nz) > 0.1) { b.x = nx; b.z = nz; b.h = face; b.v = v; } return this.place(); }
    const most = 2.6 * dt, right = (X: number, Z: number, s: number) => [X - Math.sin(face) * s, Z + Math.cos(face) * s] as const, room = (s: number) => { let k = 0.1; for (; k < 0.75; k += 0.1) { const [X, Z] = right(nx, nz, s * k); if (this.fits(X, Z, face, way)) break; } return k; };
    const R = room(1), L = room(-1), side = R < L ? 1 : -1, first = !this.met; this.met = 0.35; b.h = face;
    if (!this.core(x, z, face, way)) { let f = Math.max(-1.4, Math.min(1.4, v)); const r = this.inCar ? HALF : 0.4, house = (d: number) => { const X = x + Math.cos(face) * d, Z = z + Math.sin(face) * d; return W3(X, Z) === 3 && this.world.floor(X, Z, this.y, 0.3, true) === null; }; if (house(way * r) && !house(0) && !house(-way * r)) f = -way * 0.5;   // (its nose in a wall: backwards, never on through)
      b.x = x + Math.cos(face) * f * dt; b.z = z + Math.sin(face) * f * dt; b.v = f; return this.place(); }   // (caught in something that came to it: out at a walk)
    for (const a of [0, 0.05, 0.1, 0.16, 0.24, 0.34, 0.46, 0.6]) for (const s of a ? [side, -side] : [side]) {
      if (Math.abs(step) * Math.sin(a) > most) continue; let X = x + Math.cos(face + a * s * way) * step, Z = z + Math.sin(face + a * s * way) * step; if (!this.core(X, Z, face, way)) continue;
      if (!a && Math.min(R, L) < 0.75) { const q = right(X, Z, side * Math.min(1.3, 0.3 + Math.abs(v) * 0.2) * dt); if (this.core(q[0], q[1], face, way)) [X, Z] = q; }
      b.x = X; b.z = Z; b.h = face + Math.min(a, 2.2 * dt) * s * way; b.v = v * (1 - Math.min(0.5, (0.5 + 7 * a) * dt)); if (first && a > 0.1 && Math.abs(v) > 3) this.onBump(Math.min(0.5, Math.abs(v) / 30)); return this.place();
    }
    if (v > 8.5) { const k = W3(x + Math.cos(face) * 1.1, z + Math.sin(face) * 1.1); if (this.inCar) { if (!this.thud) { this.crunch(k === 3 ? 'That is somebody\'s house, patrao!' : 'Mind the paint, patrao!'); this.scar(x + Math.cos(face) * HALF, z + Math.sin(face) * HALF, -Math.cos(face), -Math.sin(face), Math.min(1, v / 14)); this.marks?.burst(x + Math.cos(face) * 1.9, this.y + 0.6, z + Math.sin(face) * 1.9, -Math.cos(face), -Math.sin(face), 10, 0x2a4f8c); this.onCrash(Math.min(1, v / 14)); this.spin = side * Math.min(2, v * 0.12) * (Math.abs(R - L) > 0.05 ? 1 : 0.3); this.slip = side * v * 0.12; } b.x = x; b.z = z; b.v = -v * 0.14; return this.place(); } if (k === 3 || k === 4) { b.x = x; b.z = z; this.blow(v, -Math.cos(face), -Math.sin(face), v, Math.cos(face) - Math.sin(face) * side * 0.4, Math.sin(face) + Math.cos(face) * side * 0.4); this.toppled(k === 3 ? 'That is somebody\'s house, patrao!' : 'Right into the wall! You all right, patrao?'); return this.place(); } }   // (a house or a wall you can see; nothing smaller throws you)
    if (!this.thud && Math.abs(v) > 2) this.onBump(Math.min(1, Math.abs(v) / 11)); this.thud = 0.5; b.x = x; b.z = z; b.v = Math.abs(v) < 1.2 ? 0 : v * Math.pow(0.5, dt / 0.02); this.place();
  }
  private place() { const b = this.bike; b.obj.position.x = b.x; b.obj.position.z = b.z; b.obj.rotation.y = -b.h; }
  /** Off the road just now? */ off = false;
  private paved = (x: number, z: number) => { const W = this.world, k = W.at(x, z); return k === 1 || W.floor(x, z, this.y, 0) !== null; };
  private height = (x: number, z: number) => { const h = this.world.floor(x, z, this.y, 0, true); return h === null ? Math.max(this.y, this.world.land.h(x, z) + 0.02) /* (nothing known to stand on: never under the hill) */ : this.off ? h + 0.022 * (Math.sin(x * 2.1 + z * 0.7) + Math.sin(z * 2.9 - x * 1.3)) : h + (this.street && h - this.world.land.h(x, z) < 0.3 ? this.street.rise(x, z) : 0); };
  private grade() { const b = this.bike, r = this.inCar ? 1.25 : 0.65, c = Math.cos(b.h) * r, s = Math.sin(b.h) * r; return Math.atan2(this.height(b.x + c, b.z + s) - this.height(b.x - c, b.z - s), r * 2); }
  /** Bars or wheel let go of on a road, near enough along it already: it keeps to the way the road goes, bends and all. */
  private along(st: number, touch: boolean) {
    const b = this.bike; if (Math.abs(st) > 0.05 || b.v < 4 || this.off || this.fall.skid > 0.2) { this.kept = 0; return st; } const t = 0.35 + b.v * 0.03, w = this.world.wayAt(b.x + Math.cos(b.h) * b.v * t, b.z + Math.sin(b.h) * b.v * t); if (!w) { this.kept *= 0.9; return this.kept; }
    const to = Math.atan2(w[1], w[0]), d = Math.atan2(Math.sin(to - b.h), Math.cos(to - b.h)), e = Math.abs(d) > Math.PI / 2 ? d - Math.sign(d) * Math.PI : d, want = Math.abs(e) > 0.5 ? 0 : Math.max(-0.45, Math.min(0.45, e * (0.6 + b.v * 0.09))) * (touch ? 1 : 0.8); this.kept += (want - this.kept) * 0.25; return this.kept;
  }
  private kept = 0;
  step(dt: number, coarse = 0, draw = true) {
    const b = this.bike, W = this.world, k = this.keys, f = this.sticks?.on, a = this.auto ?? (f ? this.sticks!.drive(b.v, b.feel.top) : null), go = this.hold1 ? 0 : a ? a.go : k.has('w') ? 1 : 0, br = this.hold1 ? (b.v > 0.3 ? 0.7 : 0) : a ? a.brake : k.has('s') ? 1 : 0, st = this.along(this.hold1 ? 0 : a ? a.steer : (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), !!f), n = Math.max(1, Math.ceil(dt / 0.02)); this.change(dt); if (this.inCar || !this.fall.down) b.gear = this.gear; if (this.hold1) { this.keys.clear(); } this.gas = this.fall.down ? 0 : go; 
    this.off = !this.paved(b.x, b.z) && this.world.at(b.x, b.z) !== 2;
    const X = b.x, Z = b.z; for (let i = 0; i < n; i++) { if (this.fall.down) { this.lie(dt / n); continue; } const x = b.x, z = b.z, h = b.h, v = b.v; const over = this.weave(dt / n, st, br); b.update(dt / n, this.spin && Math.abs(this.spin) > 1 ? 0 : go, br, st, !!f, this.open, this.height, this.paved); this.hold(x, z, h, v, dt / n, go, br); if (!this.fall.down) this.shoved(dt / n); if (!this.fall.down) this.meet(x, z, true); if (over && !this.fall.down) { this.fall.knock(b.h, this.wobTo, this.wobTo * 0.1); this.off1(Math.cos(b.h) * b.v * 0.9, 0.9, Math.sin(b.h) * b.v * 0.9); this.toppled('Nearly had it, patrao!'); } this.y = this.height(b.x, b.z); this.jolt(dt / n); if (!this.inCar && !this.fall.down && this.fall.ask(dt / n, b.v, b.h, b.v * b['yaw'], br && b.v > 0.3 ? b.feel.brake * br : 0, this.off)) { this.off1(Math.cos(b.h) * b.v * 0.92, 0.7, Math.sin(b.h) * b.v * 0.92); this.toppled(); } if (this.fall.down) break; }
    { const off = this.man.active; this.man.update(dt, b.x, b.z, b.h, this.fall.side, go > 0); if (off && !this.man.active) b.first = this.fall.view; } W.life.thrown = this.man.active && this.man.stage !== 'on' ? this.man : null;
    this.fall.show(dt, b.x, this.y, b.z, b.h, b.v, this.off); this.wheels(br); if (this.marks) { if (this.inCar) { this.skin.position.set(b.x, this.y + this.hop, b.z); this.skin.rotation.set(0, -b.h, this.slope, 'YXZ'); this.skin.visible = !b.first; this.skin.updateMatrixWorld(true); } else this.skin.visible = false; this.marks.update(dt); }
    if (!this.fall.down && this.street?.jumped(X, Z, b.x, b.z)) this.rules?.broke('red', this.road); if (!this.fall.down) this.rules?.update(dt, b.x, b.z, this.y, b.h, b.v, this.road); if (this.say > 0 && (this.say -= dt) <= 0) this.note.textContent = this.told;
    this.slope += (Math.max(-0.3, Math.min(0.3, this.grade())) - this.slope) * Math.min(1, dt * 9); b.obj.rotation.z = this.slope; this.holder.position.set(-W.ox, this.hop, -W.oz); { const q = this.fall, w = q.down ? 0 : q.skid; b.obj.rotation.y = -b.h - w * (q.side * 0.2 + Math.sin(this.tick * 0.9) * 0.035); } W.life.mine = this.inCar && !b.first ? { id: MINE, x: b.x, y: this.y + this.hop, z: b.z, h: b.h, lean: Math.tan(this.slope), far: this.auto1!.far, lit: br > 0 && b.v > 0.3 ? BRAKE : 0 } : null; this.holder.updateMatrixWorld(true);
    if (!this.inCar) { this.boy.boy.own(b.first); this.arms.show(b.first); this.body.show(b.first); } if (!this.inCar && (!this.man.active || this.man.stage === 'on')) { this.boy.update(dt, Math.abs(b.v), false); this.man.settle(); } if (!this.inCar) this.arms.pose(); b.camera(this.cam, dt, this.look, (x, z) => { const q = W.at(x, z); return q !== 3; }, 0); this.look = 0; if (!b.first) { this.clear(dt); this.follow(dt); this.cam.position.x -= W.ox; this.cam.position.z -= W.oz; const g = W.land.h(this.cam.position.x + W.ox, this.cam.position.z + W.oz) + 0.7; if (this.cam.position.y < g) this.cam.position.y = g; } this.cam.position.y += this.hop * 1.2; this.cam.rotateX(this.slope * (b.first ? 0.85 : 0.6)); this.cam.updateMatrixWorld(true); if (this.inCar) this.auto1!.last(this.cam);
    if (++this.tick % 12 === 0) { const r = W.roadAt(b.x, b.z), f = [b.x + Math.cos(b.h) * 5, b.z + Math.sin(b.h) * 5]; this.road = r?.n ?? ''; const t = !known(AREA, f[0], f[1]) ? 'The map ends here. Turn round, patrao.' : ''; if (t !== this.told) { this.told = t; if (this.say <= 0) this.note.textContent = t; } }
    (this.dial.firstChild as HTMLElement).textContent = Math.round(b.kmh) + ' km/h'; if (!draw) return;
    if (b.first) { const e = b.eyeAt, c = this.back; c.position.copy(e); c.lookAt(e.x - Math.cos(b.h) * 10, e.y - 0.5, e.z - Math.sin(b.h) * 10); c.updateMatrixWorld(true); c.updateProjectionMatrix(); this.mirrored(c, e, coarse); }
  }
  private gap = 9;
  /** Seen from behind with something driving close at his back: the camera comes in between the two, gently, and goes out again when the road is clear. */
  private clear(dt: number) {
    const b = this.bike, c = this.cam, dx = c.position.x - b.x, dz = c.position.z - b.z, D = Math.hypot(dx, dz) || 1, L = this.world.life; let g = 9; for (let q = 1.2; q < D + 0.6; q += 0.3) if (L.hit(b.x + dx / D * q, b.z + dz / D * q, this.y, 0.1)) { g = Math.max(1.7, q - 0.35); break; }
    this.gap = Math.min(this.gap, D + 0.2) + (g - Math.min(this.gap, D + 0.2)) * Math.min(1, dt * (g < this.gap ? 9 : 1.4)); if (this.gap >= D) return;
    c.position.x = b.x + dx / D * this.gap; c.position.z = b.z + dz / D * this.gap; c.lookAt(b.x - dx / D * 2.4, b['y'] + 1.45, b.z - dz / D * 2.4); c.rotateZ(-b.lean * 0.14);
  }
  private aim = 0;
  /** While he is off it: both of them in the picture. */
  private follow(dt: number) {
    const m = this.man, b = this.bike, c = this.cam; this.aim += ((m.active && m.stage !== 'on' ? 1 : 0) - this.aim) * Math.min(1, dt * 3); if (this.aim < 0.01) return; const D = Math.hypot(m.x - b.x, m.z - b.z), k = this.aim, dx = c.position.x - b.x, dz = c.position.z - b.z, L = Math.hypot(dx, dz) || 1, more = Math.min(3, D * 0.45) * k; let out = 0; for (let q = 0.5; q <= more; q += 0.5) { if (this.world.at(c.position.x + dx / L * q, c.position.z + dz / L * q) === 3) break; out = q; }
    c.position.x += dx / L * out; c.position.z += dz / L * out; const x = (m.x + b.x) / 2, z = (m.z + b.z) / 2, q0 = c.quaternion.clone(); c.up.set(0, 1, 0); c.lookAt(x, b['y'] + 0.7, z); const q1 = c.quaternion.clone(); c.quaternion.copy(q0).slerp(q1, k * 0.85);
  }
  /** Over a breaker: the faster, the harder it throws you, and the more speed it takes. */
  private jolt(dt: number) { const b = this.bike, on = !!this.street && this.street.rise(b.x, b.z) > 0.06; if (on && !this.over) { const k = Math.max(0, Math.min(1, (Math.abs(b.v) - 3.5) / 11)); this.up += 0.2 + 1.1 * k; b.v *= 1 - 0.14 * k; if (k > 0.05) this.onBump(0.25 + 0.6 * k); } this.over = on; this.up += (-this.hop * 170 - this.up * 11) * dt; this.hop += this.up * dt; if (this.hop < -0.05) { this.hop = -0.05; this.up = 0; } }
  /** Down: seen from behind till it stands again, whichever view was chosen. */
  private toppled(why = '') { const b = this.bike; if (this.man.stage !== 'on') this.fall.view = b.first; b.first = false; this.say1(why || (this.off ? 'Loose ground, patrao. Go easy.' : this.fall.wet > 0.4 ? 'Wet road, patrao. Susegad!' : 'Too fast for that turn, patrao!')); }
  private lie(dt: number) {
    const b = this.bike, q = this.fall.slide(dt, b.v, this.off, this.man.lift), nx = b.x + Math.cos(q.way) * q.v * dt, nz = b.z + Math.sin(q.way) * q.v * dt; const X = b.x, Z = b.z; b.v = q.v; b['yaw'] = 0; b.pitch = 0; b.h += q.turn; b.lean = q.lean;
    if (this.fits(nx, nz, q.way, 1)) { b.x = nx; b.z = nz; } else { if (q.v > 2) this.onBump(Math.min(0.6, q.v / 14)); b.v = 0; } this.meet(X, Z, false); b.v = Math.max(0, b.v); this.y = this.height(b.x, b.z); b['y'] = this.y + q.lift; b['pose'](0); if (!this.fall.down) { b.lean = 0; b['y'] = this.y; b['pose'](0); }
  }
  /** A word to the rider. */
  say1(t: string) { this.say = 3.6; this.note.textContent = t; }
  /** A word to the rider, and the whistle. */
  tell(t: string) { this.say = 3.6; this.note.textContent = t; this.onRed(); }
  private wait = 0; /** The mirrors are drawn once in so many frames. */ often = 1;
  private mirrored(c: THREE.PerspectiveCamera, e: THREE.Vector3, _coarse: number) { if (++this.wait < this.often) return; this.world.props.update(this.world.groups(), c, this.world.ox, this.world.oz, 1); if (this.mirrors.draw(e.x, e.y, e.z, this.bike.h, this.bike.lean, [], [this.bike.obj], 0, 0)) this.wait = 0; }
}
