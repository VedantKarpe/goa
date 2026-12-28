// Riding the clean 18th June Road (june.html?ride=1): the game's own scooter and boy, on the real road; what stands in the way is solid.
import * as THREE from 'three';
import { LEN, O, P } from './kit';
import { HALF } from './square';
import { HALF as ROAD, onLine } from '../entities/rideFlag';
import { Scooter } from '../entities/scooter';
import { Mirrors } from '../entities/mirrors';
import { Player } from '../entities/player';
import { DESIGNS, type Kind } from '../entities/scooters';
import { gloss } from '../entities/scooters/kit';
import type { Slim } from './slim';

export class Ride {
  readonly bike: Scooter; private boy: Player; private keys = new Set<string>(); private mirrors: Mirrors; private back = new THREE.PerspectiveCamera(40, 2, 0.3, 200); private roads: { ax: number; az: number; vx: number; vz: number; l2: number; w: number }[] = []; private homes: { p: [number, number][]; x0: number; x1: number; z0: number; z1: number }[]; private look = 0; private dial: HTMLElement; private note = document.createElement('div'); private told = false;
  /** For the test rides: pressed keys as if by hand. */ auto: { go: number; brake: number; steer: number } | null = null;
  constructor(scene: THREE.Scene, private cam: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, d: any, outlines: [number, number][][], private slim: Slim, kind: Kind = 'activa') {
    for (const f of d.r) { const w = d.names[f[4]] === '18th June Road' ? ROAD : (f[6] ?? f[1]) / 2; for (let i = 2; i < f[0].length; i += 2) { const ax = f[0][i - 2] * 20, az = f[0][i - 1] * 20, bx = f[0][i] * 20, bz = f[0][i + 1] * 20; if (Math.min(onLine(ax, az).d, onLine(bx, bz).d) > 150) continue; const vx = bx - ax, vz = bz - az; this.roads.push({ ax, az, vx, vz, l2: vx * vx + vz * vz || 1, w }); } }
    this.homes = outlines.map(p => ({ p, x0: Math.min(...p.map(a => a[0])), x1: Math.max(...p.map(a => a[0])), z0: Math.min(...p.map(a => a[1])), z1: Math.max(...p.map(a => a[1])) })).filter(h => h.p.some(a => onLine(...a).d < 60));
    const b = this.bike = new Scooter(kind, Object.keys(DESIGNS[kind].paints)[0], false), shiny = gloss(null), world = new THREE.Group(); shiny.envMapIntensity = 1.1; world.position.set(-O[0], 0, -O[1]); world.userData.keep = true; world.add(b.obj); scene.add(world);
    this.boy = new Player({ env: scene.environment, scale: 1, fine: 1 }); (this.boy.boy.obj).traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.envMap = null; m.envMapIntensity = 1; } }); this.boy.ride(b.model);
    b.obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).type === 'MeshLambertMaterial') m.material = shiny; m.castShadow = false; if (m.isMesh) m.receiveShadow = true; });
    this.mirrors = new Mirrors(renderer, scene, 3, 512); b.mirror(this.mirrors.picture); b.mount(); b.seen(0); this.start();
    const el = document.createElement('div'); el.innerHTML = '<b></b><span>W go &nbsp; S brake &nbsp; A D steer &nbsp; V view &nbsp; R start again</span>'; el.style.cssText = 'position:fixed;left:18px;bottom:16px;color:#fff;font:600 15px system-ui;text-shadow:0 1px 4px #000a;display:flex;gap:14px;align-items:baseline;pointer-events:none'; this.dial = el.firstChild as HTMLElement; this.dial.style.fontSize = '26px'; this.note.style.cssText = 'position:fixed;left:0;right:0;top:22%;text-align:center;color:#fff;font:600 22px system-ui;text-shadow:0 1px 6px #000c;pointer-events:none'; document.body.append(el, this.note); setTimeout(() => { (el.lastChild as HTMLElement).style.transition = 'opacity 1.5s'; (el.lastChild as HTMLElement).style.opacity = '0'; }, 12000);
    const K = (e: KeyboardEvent) => ({ ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd', ' ': 's' } as Record<string, string>)[e.key] ?? e.key.toLowerCase(); addEventListener('keydown', e => { const k = K(e); if ('wasd'.includes(k)) e.preventDefault(); if (!e.repeat && k === 'v') b.first = !b.first; if (!e.repeat && k === 'r') this.start(); this.keys.add(k); }); addEventListener('keyup', e => this.keys.delete(K(e))); addEventListener('blur', () => this.keys.clear()); addEventListener('mousemove', e => { if (e.buttons & 1) this.look += e.movementX * 0.004; });
  }
  start(s = 9, q = -2.3, back = false) { const p = P(s, q); this.bike.place(p.x + O[0], p.z + O[1], Math.atan2(p.dz, p.dx) + (back ? Math.PI : 0), () => 0.025); }
  /** May a wheel be here? On a road, not up a kerb, not into anything that stands. (x, z in the home map's metres) */
  open = (x: number, z: number, r = 0.32): boolean => {
    const X = x - O[0], Z = z - O[1], t = X * 0.9948 + (Z - 6) * 0.1021, q = Math.abs(-X * 0.1021 + (Z - 6) * 0.9948), o = onLine(x, z); let on = o.d < ROAD - r && !(o.s <= 0 && t > 6); if (this.beyond(o)) return false;
    if (!on && t > -6 && t < 108) on = t < 3 - r ? q < 9 : q > HALF + r && q < HALF + 7.15 - r; else if (t >= 3 - r && t < 112 && q < HALF + r) on = false;
    if (!on && !(t > 3 && t < 116 && q < HALF + 10)) on = this.roads.some(a => { const u = Math.max(0, Math.min(1, ((x - a.ax) * a.vx + (z - a.az) * a.vz) / a.l2)); return Math.hypot(x - a.ax - a.vx * u, z - a.az - a.vz * u) < a.w - r; });
    if (!on) return false;
    for (const s of this.slim.solids) { const dx = X - s.x, dz = Z - s.z; if (dx * dx + dz * dz > 16) continue; if (Math.abs(dx * s.c + dz * s.s) < s.hx + r * 0.8 && Math.abs(-dx * s.s + dz * s.c) < s.hz + r * 0.8) return false; }
    return !this.inHouse(x, z);
  };
  /** The street and the first few metres of the streets off it; the rest is not made yet. */
  private beyond(o: { s: number; d: number }) { return o.s > LEN - 6 || (o.s > 4 && o.d > 17); }
  private fits(x: number, z: number, h: number, way: number) { return this.open(x, z) && this.open(x + Math.cos(h) * way * 0.8, z + Math.sin(h) * way * 0.8); }
  /** Solid is solid: neither the middle nor the leading wheel ends up in anything. A glancing touch slides along it, a square one stops. */
  private hold(x: number, z: number, h: number, v: number, dt: number) {
    const b = this.bike, way = Math.sign(b.v || v || 1); if (this.fits(b.x, b.z, b.h, way) || (!this.fits(x, z, h, way) && this.open(b.x, b.z) && this.fits(b.x, b.z, b.h, -way) && Math.abs(b.v) < 0.5)) return;
    const step = v * dt; let on = false; for (const a of [0, 0.03, -0.03, 0.07, -0.07, 0.13, -0.13, 0.22, -0.22, 0.34, -0.34]) { const H = h + a, X = x + Math.cos(H) * step * 0.95, Z = z + Math.sin(H) * step * 0.95; if (!this.fits(X, Z, H, way)) continue; b.x = X; b.z = Z; b.h = H; b.v = v * (1 - Math.abs(a) * 0.8 - 0.01); on = true; break; }
    if (!on) { b.x = x; b.z = z; b.h = h; b.v = -v * 0.1; } b.obj.position.x = b.x; b.obj.position.z = b.z; b.obj.rotation.y = -b.h;
  }
  private inHouse(x: number, z: number) { return this.homes.some(({ p, x0, x1, z0, z1 }) => { if (x < x0 || x > x1 || z < z0 || z > z1) return false; let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }); }
  /** One frame: ride, then set the camera, the mirrors and what is to be drawn. */
  step(dt: number, coarse = 0) {
    const b = this.bike, k = this.keys, a = this.auto, go = a ? a.go : k.has('w') ? 1 : 0, br = a ? a.brake : k.has('s') ? 1 : 0, st = a ? a.steer : (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), n = Math.max(1, Math.ceil(dt / 0.02)); for (let i = 0; i < n; i++) { const x = b.x, z = b.z, h = b.h, v = b.v; b.update(dt / n, go, br, st, false, this.open, () => 0.025, () => true); this.hold(x, z, h, v, dt / n); }
    this.boy.boy.own(b.first); this.boy.update(dt, Math.abs(b.v), false); b.camera(this.cam, dt, this.look, (x, z) => !this.inHouse(x, z), 0); this.look = 0; if (!b.first) { this.cam.position.x -= O[0]; this.cam.position.z -= O[1]; this.cam.updateMatrixWorld(true); }
    { const f = onLine(b.x + Math.cos(b.h) * 4, b.z + Math.sin(b.h) * 4), o = this.beyond(f); if (o !== this.told) { this.told = o; this.note.textContent = o ? (f.s > LEN - 7 ? '18th June Road ends here. Turn round, patrao.' : 'This side street is not made yet. Turn round, patrao.') : ''; } }
    this.dial.textContent = Math.round(b.kmh) + ' km/h';
    if (b.first) { const e = b.eyeAt, c = this.back; c.position.copy(e); c.lookAt(e.x - Math.cos(b.h) * 10, e.y - 0.5, e.z - Math.sin(b.h) * 10); c.updateMatrixWorld(true); c.updateProjectionMatrix(); this.slim.update(c, 1); this.mirrors.draw(e.x, e.y, e.z, b.h, b.lean, [], [b.obj], 0, 0); }
    this.slim.update(this.cam, coarse);
  }
}
