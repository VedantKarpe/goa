// The real aircraft over Goa, live: every 15 seconds the game asks its own relay (functions/api/planes.js, from
// adsb.lol's open feed) where the planes are, and draws each one there, at its height and heading, in its airline's
// colours: IndiGo's blue, Air India's red, Akasa's orange, SpiceJet's red tail, white for the rest. Between readings
// each flies on at its own speed. High up, a contrail streams behind. Near enough, its flight number shows.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PanjimData } from '../world/data';
import { T } from '../world/data';

interface Live { f: string; t: string; lat: number; lon: number; alt: number; gs: number; trk: number; vr: number; seen: number }
interface Plane { key: string; obj: THREE.Group; trail: THREE.Mesh; label: THREE.Sprite; x: number; y: number; z: number; vx: number; vz: number; vy: number; h: number; ty: number; age: number }

/** An airline's colours from its call sign: body, belly and tail, tail and engines. */
function livery(f: string): [number, number, number] {
  const p = f.slice(0, 3).toUpperCase();
  if (p === 'IGO') return [0xf4f4f2, 0x1f2a6a, 0x1f2a6a];   // IndiGo
  if (p === 'AIC') return [0xf4f4f2, 0xc8302a, 0xc8302a];   // Air India
  if (p === 'AXB' || p === 'IAD') return [0xf4f4f2, 0xe0601a, 0xc8302a];   // Air India Express
  if (p === 'AKJ') return [0xf4f4f2, 0xe8741a, 0xe8741a];   // Akasa
  if (p === 'SEJ') return [0xf4f4f2, 0x9a9a9a, 0xd8302a];   // SpiceJet
  return [0xf4f4f2, 0xb8bcc2, 0x8a9098];
}

function paint(g: THREE.BufferGeometry, hex: number) {
  const gm = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), a = new Float32Array(gm.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  gm.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (gm.attributes.uv) gm.deleteAttribute('uv'); return gm;
}

/** A narrow-body airliner about 38 m long (the A320 family and 737s that fly to Goa), nose to +x. */
function airliner(f: string): THREE.Group {
  const [body, belly, tail] = livery(f), p: THREE.BufferGeometry[] = [];
  p.push(paint(new THREE.CylinderGeometry(2, 2, 30, 12).rotateZ(Math.PI / 2), body));
  p.push(paint(new THREE.CylinderGeometry(2.02, 2.02, 30, 12, 1, true, Math.PI * 0.6, Math.PI * 0.8).rotateZ(Math.PI / 2), belly));   // the belly's colour
  p.push(paint(new THREE.SphereGeometry(2, 12, 8).scale(2.2, 1, 1).translate(15, 0, 0), body));                                        // nose
  p.push(paint(new THREE.ConeGeometry(2, 8, 12).rotateZ(Math.PI / 2).translate(-19, 0.6, 0), body));                                   // tail cone
  p.push(paint(new THREE.BoxGeometry(6, 0.5, 34).translate(1, -0.8, 0), 0xd8dade));                                                     // wings
  for (const s of [-1, 1]) p.push(paint(new THREE.CylinderGeometry(1.1, 1.1, 4, 10).rotateZ(Math.PI / 2).translate(3, -2, s * 5.5), tail));   // engines
  p.push(paint(new THREE.BoxGeometry(4.5, 7, 0.5).translate(-17, 4.5, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, -0.5, 0, 0)), tail));   // fin
  p.push(paint(new THREE.BoxGeometry(3.5, 0.4, 12).translate(-18, 1.2, 0), body));                                                    // tailplane
  const g = new THREE.Group(); g.add(new THREE.Mesh(mergeGeometries(p)!, new THREE.MeshLambertMaterial({ vertexColors: true })));
  return g;
}

function tag(text: string): THREE.Sprite {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(10,16,32,0.75)'; x.beginPath(); x.roundRect(4, 8, 248, 48, 12); x.fill();
  x.fillStyle = '#fff4d8'; x.font = '700 28px Mukta, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false })); s.scale.set(120, 30, 1); s.renderOrder = 5; return s;
}

export class Airliners {
  readonly group = new THREE.Group();
  private planes = new Map<string, Plane>();
  private toLocal: (lat: number, lon: number) => [number, number];
  private trailMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, fog: false });

  constructor(d: PanjimData) {
    this.group.name = 'airliners';
    const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
    this.toLocal = (lat, lon) => [(lon - clon) * kx + d.W * T / 2, (clat - lat) * ky + d.H * T / 2];
  }

  start() { void this.poll(); setInterval(() => void this.poll(), 15000); }

  private async poll() {
    let list: Live[] = [];
    for (const url of ['/api/planes', 'https://api.adsb.lol/v2/lat/15.45/lon/73.95/dist/160']) {   // (the second: on the local test server, where the relay is not)
      try {
        const r = await fetch(url); if (!r.ok) continue;
        const j = await r.json();
        list = (j.ac || []).map((a: Record<string, unknown>) => 'f' in a ? a : { f: String(a.flight ?? '').trim(), t: a.t ?? '', lat: a.lat, lon: a.lon, alt: a.alt_baro === 'ground' ? 0 : a.alt_baro ?? 0, gs: a.gs ?? 0, trk: a.track ?? 0, vr: a.baro_rate ?? 0, seen: a.seen ?? 0 }) as Live[];
        break;
      } catch { /* try the next */ }
    }
    const seen = new Set<string>();
    for (const a of list) {
      if (typeof a.lat !== 'number' || a.alt <= 0) continue;   // (on the ground at the airport: not drawn)
      const key = a.f || `${a.lat.toFixed(2)},${a.lon.toFixed(2)}`; seen.add(key);
      const [x, z] = this.toLocal(a.lat, a.lon), y = a.alt * 0.3048, h = (a.trk ?? 0) * Math.PI / 180, v = (a.gs ?? 0) * 0.5144;
      let p = this.planes.get(key);
      if (!p) {
        const obj = airliner(a.f), trail = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.3, 1, 6, 1, true).rotateZ(Math.PI / 2).translate(-0.5, 0, 0), this.trailMat);
        const label = tag(a.f ? `${a.f}${a.t ? ' · ' + a.t : ''}` : 'aircraft');
        this.group.add(obj, trail, label);
        p = { key, obj, trail, label, x, y, z, vx: 0, vz: 0, vy: 0, h, ty: y, age: 0 }; this.planes.set(key, p);
      }
      // compass track (0 north, clockwise) to the game's axes (x east, z south)
      p.vx = Math.sin(h) * v; p.vz = -Math.cos(h) * v; p.vy = (a.vr ?? 0) * 0.3048 / 60; p.h = Math.atan2(p.vz, p.vx);
      // ease towards the new reading rather than jump (the reading is a few seconds old)
      p.x += (x - p.x) * 0.5; p.z += (z - p.z) * 0.5; p.ty = y; p.age = 0;
    }
    for (const [k, p] of this.planes) if (!seen.has(k)) { this.group.remove(p.obj, p.trail, p.label); this.planes.delete(k); }
  }

  /** Each frame: each plane flies on; its flight number shows when within `labelR` m of the camera. */
  update(dt: number, cam: THREE.Vector3, labelR = 6000) {
    for (const p of this.planes.values()) {
      p.x += p.vx * dt; p.z += p.vz * dt; p.ty += p.vy * dt; p.y += (p.ty - p.y) * Math.min(1, dt * 0.5); p.age += dt;
      p.obj.position.set(p.x, p.y, p.z); p.obj.rotation.set(0, -p.h, Math.max(-0.12, Math.min(0.12, p.vy / 40)));
      const dist = p.obj.position.distanceTo(cam), s = Math.max(1, dist / 4000);   // far off, drawn a little larger so they can be seen
      p.obj.scale.setScalar(s);
      // a contrail above 8 km: a white streak behind, a few kilometres long
      const len = p.y > 8000 ? 3000 : 0;
      p.trail.visible = len > 0; p.trail.position.copy(p.obj.position); p.trail.rotation.copy(p.obj.rotation); p.trail.scale.set(len, s * 1.5, s * 1.5);
      p.label.visible = dist < labelR; p.label.position.set(p.x, p.y + 25 * s, p.z); p.label.scale.set(120 * s * Math.max(1, dist / 3000), 30 * s * Math.max(1, dist / 3000), 1);
    }
  }
}
