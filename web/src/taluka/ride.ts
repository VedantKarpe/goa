// Riding Tiswadi: the game's own scooter and boy on any road of the map. Pavements, fields, sand and open ground too, slower and
// bumpier than the road; walls, houses, trees, water and whatever stands about are solid.
import * as THREE from 'three';
import { Scooter } from '../entities/scooter';
import { Mirrors } from '../entities/mirrors';
import { Player } from '../entities/player';
import { DESIGNS, type Kind } from '../entities/scooters';
import { gloss } from '../entities/scooters/kit';
import type { World } from './world';
import type { Place } from './places';

const inside = (p: number[], x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
export class Ride {
  readonly bike: Scooter; private boy: Player; private keys = new Set<string>(); private mirrors: Mirrors; private back = new THREE.PerspectiveCamera(40, 2, 0.3, 200); private look = 0; private dial = document.createElement('div'); private note = document.createElement('div'); private slope = 0; readonly holder = new THREE.Group(); private told = ''; road = ''; private tick = 0;
  /** For the test rides: pressed keys as if by hand. */ auto: { go: number; brake: number; steer: number } | null = null; onMenu: () => void = () => {};
  constructor(scene: THREE.Scene, private cam: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, private world: World, kind: Kind = 'activa') {
    const b = this.bike = new Scooter(kind, Object.keys(DESIGNS[kind].paints)[0], false), shiny = gloss(null); shiny.envMapIntensity = 1.1; b.obj.rotation.order = 'YXZ'; this.holder.add(b.obj); scene.add(this.holder);
    this.boy = new Player({ env: scene.environment, scale: 1, fine: 1 }); this.boy.boy.obj.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.envMap = null; m.envMapIntensity = 1; } }); this.boy.ride(b.model);
    b.obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).type === 'MeshLambertMaterial') m.material = shiny; m.castShadow = false; if (m.isMesh) m.receiveShadow = true; });
    this.mirrors = new Mirrors(renderer, scene, 1, 512); b.mirror(this.mirrors.picture); b.mount(); b.seen(0);
    this.dial.style.cssText = 'position:fixed;left:18px;bottom:16px;color:#fff;font:600 15px system-ui;text-shadow:0 1px 4px #000a;display:flex;gap:14px;align-items:baseline;pointer-events:none'; this.dial.innerHTML = '<b style="font-size:26px"></b><span></span><i style="font-style:normal;opacity:.85;transition:opacity 1.5s">W go &nbsp; S brake &nbsp; A D steer &nbsp; V view &nbsp; H horn &nbsp; N map &nbsp; T later &nbsp; M places, time and weather</i>'; this.note.style.cssText = 'position:fixed;left:0;right:0;top:22%;text-align:center;color:#fff;font:600 22px system-ui;text-shadow:0 1px 6px #000c;pointer-events:none'; document.body.append(this.dial, this.note); setTimeout(() => { (this.dial.lastChild as HTMLElement).style.opacity = '0'; }, 14000);
    const K = (e: KeyboardEvent) => ({ ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd', ' ': 's' } as Record<string, string>)[e.key] ?? e.key.toLowerCase(); addEventListener('keydown', e => { const k = K(e); if ('wasd'.includes(k)) e.preventDefault(); if (!e.repeat && k === 'v') b.first = !b.first; if (!e.repeat && k === 'm') this.onMenu(); this.keys.add(k); }); addEventListener('keyup', e => this.keys.delete(K(e))); addEventListener('blur', () => this.keys.clear()); addEventListener('mousemove', e => { if (e.buttons & 1) this.look += e.movementX * 0.004; });
  }
  /** On the road nearest a place, facing along it on its left side. The squares there must be in already. */
  start(p: Place) {
    if (p.id === 'atal') { const d = this.world.decks.filter(q => q.len > 1500 && q.p[0][1] > q.p[q.p.length - 1][1]).sort((a, b) => Math.hypot(a.p[0][0] - p.x, a.p[0][1] - p.z) - Math.hypot(b.p[0][0] - p.x, b.p[0][1] - p.z))[0]; if (d) { const a = d.p[12], b = d.p[16], h = Math.atan2(b[1] - a[1], b[0] - a[0]); this.y = a[2]; this.bike.place(a[0] + Math.sin(h) * d.w * 0.22, a[1] - Math.cos(h) * d.w * 0.22, h, () => this.y); this.slope = this.grade(); return true; } }
    const W = this.world, cand: { d: number; x: number; z: number; h: number }[] = []; for (const c of W.cells.values()) { if (Math.hypot(c.group.x + 80 - p.x, c.group.z + 80 - p.z) > 330) continue; for (const l of c.lines) { if (l.w < 4) continue; const small = l.w < 7 && p.h === undefined ? 45 : 0; for (let i = 2; i < l.p.length; i += 2) { const ax = l.p[i - 2] + c.group.x, az = l.p[i - 1] + c.group.z, vx = l.p[i] + c.group.x - ax, vz = l.p[i + 1] + c.group.z - az, L = Math.hypot(vx, vz); if (L < 1) continue; for (let t = 1; t < L; t += 3) { const a = p.h !== undefined && Math.cos(p.h) * vx + Math.sin(p.h) * vz < 0 ? -1 : 1, dx = vx / L * a, dz = vz / L * a, x = ax + vx * t / L + dz * l.w * 0.22, z = az + vz * t / L - dx * l.w * 0.22; cand.push({ d: small + Math.hypot(x - p.x, z - p.z) + (p.h === undefined ? 0 : 60 * (1 - Math.abs(Math.cos(p.h) * dx + Math.sin(p.h) * dz))), x, z, h: Math.atan2(dz, dx) }); } } } }
    cand.sort((a, b) => a.d - b.d); for (const c of cand) { this.y = W.land.h(c.x, c.z) + 0.02; if ([-1, 0, 1, 3, 6].every(t => this.open(c.x + Math.cos(c.h) * t, c.z + Math.sin(c.h) * t))) { this.bike.place(c.x, c.z, c.h, () => this.y); this.slope = this.grade(); return true; } } return false;
  }
  private y = 0; /** Throttle this moment. */ gas = 0; private free = true; onBump: (k: number) => void = () => {}; get height0() { return this.y; }
  /** May a wheel be here? */
  open = (x: number, z: number): boolean => { const W = this.world; if (!inside(W.index.edge, x, z)) return false; const h = W.floor(x, z, this.y, 0.3, true); if (h === null || W.wall(x, z, h)) return false; const g = W.land.h(x, z); if (h > g + 0.6) return true; for (const [a, b] of [[0.28, 0], [-0.28, 0], [0, 0.28], [0, -0.28]]) if (W.at(x + a, z + b) !== 1 && W.floor(x + a, z + b, this.y, 0, true) === null) return false; return !W.under(x, z, h); };
  private fits(x: number, z: number, h: number, way: number) { const X = x + Math.cos(h) * way * 0.8, Z = z + Math.sin(h) * way * 0.8; return this.open(x, z) && this.open(X, Z) && !(this.free && this.hits(x, z, X, Z)); }
  private hits(x: number, z: number, X: number, Z: number) { const L = this.world.life; return !!(L.hit(x, z, this.y) || L.hit(X, Z, this.y)); }
  private hold(x: number, z: number, h: number, v: number, dt: number) {
    const b = this.bike, way = Math.sign(b.v || v || 1); if (this.fits(b.x, b.z, b.h, way) || (!this.fits(x, z, h, way) && this.open(b.x, b.z) && this.fits(b.x, b.z, b.h, -way) && Math.abs(b.v) < 0.5)) return;
    const step = v * dt; let on = false; for (const a of [0, 0.03, -0.03, 0.07, -0.07, 0.13, -0.13, 0.22, -0.22, 0.34, -0.34]) { const H = h + a, X = x + Math.cos(H) * step * 0.95, Z = z + Math.sin(H) * step * 0.95; if (!this.fits(X, Z, H, way)) continue; b.x = X; b.z = Z; b.h = H; b.v = v * (1 - Math.abs(a) * 0.8 - 0.01); on = true; break; }
    if (!on) { if (Math.abs(v) > 2) this.onBump(Math.min(1, Math.abs(v) / 11)); b.x = x; b.z = z; b.h = h; b.v = -v * 0.1; } b.obj.position.x = b.x; b.obj.position.z = b.z; b.obj.rotation.y = -b.h;
  }
  /** Off the road just now? */ off = false;
  private paved = (x: number, z: number) => { const W = this.world, k = W.at(x, z); return k === 1 || W.floor(x, z, this.y, 0) !== null; };
  private height = (x: number, z: number) => { const h = this.world.floor(x, z, this.y, 0, true); return h === null ? this.y : this.off ? h + 0.022 * (Math.sin(x * 2.1 + z * 0.7) + Math.sin(z * 2.9 - x * 1.3)) : h; };
  private grade() { const b = this.bike, c = Math.cos(b.h) * 0.65, s = Math.sin(b.h) * 0.65; return Math.atan2(this.height(b.x + c, b.z + s) - this.height(b.x - c, b.z - s), 1.3); }
  step(dt: number, coarse = 0, draw = true) {
    const b = this.bike, W = this.world, k = this.keys, a = this.auto, go = a ? a.go : k.has('w') ? 1 : 0, br = a ? a.brake : k.has('s') ? 1 : 0, st = a ? a.steer : (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), n = Math.max(1, Math.ceil(dt / 0.02)); this.gas = go; { const w = Math.sign(b.v || 1) * 0.8; this.free = !this.hits(b.x, b.z, b.x + Math.cos(b.h) * w, b.z + Math.sin(b.h) * w); }
    this.off = !this.paved(b.x, b.z) && this.world.at(b.x, b.z) !== 2;
    for (let i = 0; i < n; i++) { const x = b.x, z = b.z, h = b.h, v = b.v; b.update(dt / n, go, br, st, false, this.open, this.height, this.paved); this.hold(x, z, h, v, dt / n); this.y = this.height(b.x, b.z); }
    this.slope += (Math.max(-0.3, Math.min(0.3, this.grade())) - this.slope) * Math.min(1, dt * 9); b.obj.rotation.z = this.slope; this.holder.position.set(-W.ox, 0, -W.oz); this.holder.updateMatrixWorld(true);
    this.boy.boy.own(b.first); this.boy.update(dt, Math.abs(b.v), false); b.camera(this.cam, dt, this.look, (x, z) => { const q = W.at(x, z); return q !== 3; }, 0); this.look = 0; if (!b.first) { this.cam.position.x -= W.ox; this.cam.position.z -= W.oz; const g = W.land.h(this.cam.position.x + W.ox, this.cam.position.z + W.oz) + 0.7; if (this.cam.position.y < g) this.cam.position.y = g; } this.cam.rotateX(this.slope * (b.first ? 0.85 : 0.6)); this.cam.updateMatrixWorld(true);
    if (++this.tick % 12 === 0) { const r = W.roadAt(b.x, b.z), f = [b.x + Math.cos(b.h) * 5, b.z + Math.sin(b.h) * 5]; this.road = r?.n ?? ''; const t = !inside(W.index.edge, f[0], f[1]) ? f[1] < 6400 && f[0] < 10400 && f[0] > 8900 ? 'Porvorim side. The road ends here for now. Turn round, patrao.' : 'Tiswadi ends here. Turn round, patrao.' : ''; if (t !== this.told) this.note.textContent = this.told = t; }
    (this.dial.firstChild as HTMLElement).textContent = Math.round(b.kmh) + ' km/h'; if (!draw) return;
    if (b.first) { const e = b.eyeAt, c = this.back; c.position.copy(e); c.lookAt(e.x - Math.cos(b.h) * 10, e.y - 0.5, e.z - Math.sin(b.h) * 10); c.updateMatrixWorld(true); c.updateProjectionMatrix(); this.mirrored(c, e, coarse); }
  }
  private wait = 0; private mirrored(c: THREE.PerspectiveCamera, e: THREE.Vector3, _coarse: number) { if (++this.wait % 3) return; this.world.props.update(this.world.groups(), c, this.world.ox, this.world.oz, 1); this.mirrors.draw(e.x, e.y, e.z, this.bike.h, this.bike.lean, [], [this.bike.obj], 0, 0); }
}
