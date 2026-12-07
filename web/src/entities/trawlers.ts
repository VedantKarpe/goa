// Fishing trawlers out on the Arabian Sea off Goa: wooden hulls painted blue, red and green, a wheelhouse aft, a tall
// mast with its booms and nets, working slowly up and down the coast a kilometre or more offshore, rocking on the swell.
// At night their riding lights dot the dark sea. Kept round the child, out in the open sea (never in a river).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PanjimData, Ground } from '../world/data';
import { T, WATER_Y } from '../world/data';

const HULLS = [0x2f6fb8, 0xc8343a, 0x2f8a5a, 0x1f8a9a, 0xe0a030];
interface Boat { obj: THREE.Group; light: THREE.Mesh; x: number; z: number; h: number; v: number; t: number; turn: number }

function paint(g: THREE.BufferGeometry, hex: number) {
  const gm = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), a = new Float32Array(gm.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  gm.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (gm.attributes.uv) gm.deleteAttribute('uv'); return gm;
}

function trawler(i: number): { obj: THREE.Group; light: THREE.Mesh } {
  const p: THREE.BufferGeometry[] = [], hull = HULLS[i % HULLS.length];
  // the hull: a long box narrowing to the bow, painted, with a white band at the gunwale
  const h = new THREE.CylinderGeometry(2.6, 1.6, 17, 6, 1).rotateZ(Math.PI / 2).scale(1, 0.55, 1).translate(0, 0.6, 0);
  p.push(paint(h, hull));
  p.push(paint(new THREE.ConeGeometry(2.2, 4, 6).rotateZ(-Math.PI / 2).scale(1, 0.55, 1).translate(10.4, 0.8, 0), hull));
  p.push(paint(new THREE.BoxGeometry(18, 0.3, 4.2).translate(0.5, 2.0, 0), 0xf2efe6));
  // the wheelhouse aft, white with dark windows
  p.push(paint(new THREE.BoxGeometry(4, 2.6, 3).translate(-4.5, 3.4, 0), 0xf2efe6), paint(new THREE.BoxGeometry(4.05, 0.7, 3.05).translate(-4.5, 3.9, 0), 0x1c2430));
  p.push(paint(new THREE.BoxGeometry(4.4, 0.25, 3.4).translate(-4.5, 4.8, 0), hull));
  // the mast, the booms swung out to each side, the nets heaped on deck
  p.push(paint(new THREE.CylinderGeometry(0.15, 0.18, 9, 6).translate(1.5, 6.5, 0), 0x8a6a4a));
  for (const s of [-1, 1]) p.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 9, 5).rotateX(Math.PI / 2 - s * 0.5).translate(1.5, 6.2, s * 3.6), 0x8a6a4a));
  p.push(paint(new THREE.BoxGeometry(5, 0.9, 2.6).translate(4.5, 2.6, 0), 0x3a5a6a));
  const obj = new THREE.Group();
  const m = new THREE.Mesh(mergeGeometries(p)!, new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = true; obj.add(m);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff2c0, toneMapped: false }));
  light.position.set(1.5, 11.2, 0); obj.add(light);
  return { obj, light };
}

export class Trawlers {
  readonly group = new THREE.Group();
  private list: Boat[] = [];
  private placeT = 0;
  constructor(private d: PanjimData, private g: Ground, n = 9) {
    this.group.name = 'trawlers';
    for (let i = 0; i < n; i++) { const { obj, light } = trawler(i); obj.visible = false; this.group.add(obj); this.list.push({ obj, light, x: 0, z: 0, h: 0, v: 1.5 + Math.random() * 1.5, t: Math.random() * 10, turn: 0 }); }
  }
  /** Open sea: wet, the sea's own water, and no land for `clear` metres round. */
  private open(x: number, z: number, clear = 600) {
    if (x < 0 || z < 0 || x > this.d.W * T || z > this.d.H * T) return false;
    for (let a = 0; a < 6.283; a += 0.785) { const X = x + Math.cos(a) * clear, Z = z + Math.sin(a) * clear; if (X > 0 && Z > 0 && X < this.d.W * T && Z < this.d.H * T && this.g.landAt(X, Z) > 0.3) return false; }
    return this.g.landAt(x, z) < 0.2;
  }
  update(dt: number, px: number, pz: number, night: boolean) {
    this.placeT -= dt;
    for (const b of this.list) {
      if (b.obj.visible && Math.hypot(b.x - px, b.z - pz) > 6000) b.obj.visible = false;
      if (!b.obj.visible) {
        if (this.placeT > 0) continue;
        for (let k = 0; k < 25; k++) {   // a spot out at sea, 1.5 to 5 km away
          const a = Math.random() * 6.283, r = 1500 + Math.random() * 3500, x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
          if (this.open(x, z)) { b.x = x; b.z = z; b.h = Math.random() * 6.283; b.obj.visible = true; break; }
        }
        continue;
      }
      // working along slowly; when land comes near, a gentle turn back out to sea
      const ax = b.x + Math.cos(b.h) * 250, az = b.z + Math.sin(b.h) * 250;
      if (!this.open(ax, az, 300)) b.turn = 0.25; else if (Math.random() < dt * 0.02) b.turn = (Math.random() - 0.5) * 0.1; else if (b.turn > 0.2) b.turn = 0;
      b.h += b.turn * dt; b.x += Math.cos(b.h) * b.v * dt; b.z += Math.sin(b.h) * b.v * dt; b.t += dt;
      b.obj.position.set(b.x, WATER_Y + Math.sin(b.t * 0.9) * 0.25, b.z);
      b.obj.rotation.set(Math.sin(b.t * 0.8) * 0.05, -b.h, Math.sin(b.t * 0.6 + 1) * 0.035);
      b.light.visible = night;
    }
    if (this.placeT <= 0) this.placeT = 3;
  }
}
