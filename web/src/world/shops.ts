// Panjim's shops from OpenStreetMap: a coloured signboard over each shop's door, turned to its street, and for the
// well-known places to eat a big board you can read from down the street. Walk near a shop and what it sells shows.
// Never a real business's name: only what kind of shop it is.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T, type PanjimData, type Ground } from './data';
import type { Seg } from './roads';

const KIND: Record<string, number> = { clothes: 0x2f7fc1, jewelry: 0xd8a62a, supermarket: 0x2c9a52, general: 0x2c9a52, bakery: 0xc8642a, electronics: 0x5a4ab0, mobile_phone: 0x5a4ab0, wine: 0x8a2a4a, travel_agency: 0x18a0a0, nuts: 0xb07a3a };

/** What a shop is called in the game, by what it sells. */
const PLAIN: Record<string, string> = { clothes: 'Cloth House', jewelry: 'Jewellers', supermarket: 'Supermarket', convenience: 'General Store', general: 'General Store', yes: 'Shop', kiosk: 'Corner Shop', electronics: 'Electronics', electrical: 'Electricals',
  hairdresser: 'Barber', beauty: 'Beauty Parlour', cosmetics: 'Cosmetics', travel_agency: 'Travel Agent', ticket: 'Tickets', mobile_phone: 'Mobile Phones', car: 'Car Showroom', car_repair: 'Garage', car_parts: 'Motor Parts', motorcycle: 'Bikes and Scooters', motorcycle_repair: 'Bike Garage',
  wine: 'Wine Shop', alcohol: 'Wine Shop', beverages: 'Cold Drinks', copyshop: 'Xerox', gift: 'Gift Shop', greengrocer: 'Fruit and Vegetables', confectionery: 'Sweets', pastry: 'Cake Shop', bakery: 'Bakery', nuts: 'Cashews', computer: 'Computers', tyres: 'Tyres', tailor: 'Tailor', shoes: 'Shoes', optician: 'Optician',
  laundry: 'Laundry', butcher: 'Butcher', chemist: 'Medical Store', books: 'Bookshop', houseware: 'Household Goods', florist: 'Flowers', gas: 'Gas Agency', photo: 'Photo Studio', wholesale: 'Wholesale', dairy: 'Dairy', bag: 'Bags', toys: 'Toys', restaurant: 'Restaurant', cafe: 'Café', fast_food: 'Snacks', bar: 'Bar' };
const EATING = ['Fish Thali', 'Family Restaurant', 'Goan Food', 'Bar & Restaurant', 'Pure Veg', 'Restaurant'];
function plain(kind: string, i: number): string {
  if (kind === 'restaurant') return EATING[i % EATING.length];
  if (PLAIN[kind]) return PLAIN[kind]; const w = kind.replace(/_/g, ' ').trim(); return w ? w[0].toUpperCase() + w.slice(1) + ' Shop' : 'Shop';
}

/** `name`: what the game shows. `was`: the map's own name for it, to match listings and tell shops from places, never shown. */
export interface Shop { name: string; was: string; kind: string; x: number; z: number; famous: boolean }

export function buildShops(d: PanjimData, g: Ground, segs: Seg[]): { group: THREE.Group; list: Shop[] } {
  const group = new THREE.Group(); group.name = 'shops';
  const list: Shop[] = (d.shops ?? []).map(([was, kind, x, y, f], i) => ({ name: plain(kind, i), was, kind, x: x * T, z: y * T, famous: !!f }));
  const boards: THREE.Matrix4[] = [], cols: THREE.Color[] = [];
  // the streets by squares of C metres, so each shop looks only at the streets round it (looking at every street for every
  // shop took a second in Panjim)
  const C = 50, grid = new Map<number, Seg[]>(), cell = (i: number, j: number) => i * 65536 + j;
  let lo = 1e9, hi = -1e9;
  for (const q of segs) {
    if (q.half < 2.5) continue;
    const i0 = Math.floor(Math.min(q.ax, q.bx) / C), i1 = Math.floor(Math.max(q.ax, q.bx) / C), j0 = Math.floor(Math.min(q.az, q.bz) / C), j1 = Math.floor(Math.max(q.az, q.bz) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { let a = grid.get(cell(i, j)); if (!a) grid.set(cell(i, j), a = []); a.push(q); }
    lo = Math.min(lo, i0, j0); hi = Math.max(hi, i1, j1);
  }
  for (const s of list) {
    // face the nearest street, and hang the board on the frontage toward it: the squares round the shop, ring by ring, until
    // the next ring is farther than the nearest street found
    let best = 1e9, fx = 0, fz = 1;
    const ci = Math.floor(s.x / C), cj = Math.floor(s.z / C), seen = new Set<Seg>();
    for (let r = 0; grid.size && r <= Math.max(Math.abs(ci - lo), Math.abs(ci - hi), Math.abs(cj - lo), Math.abs(cj - hi)) + 1; r++) {
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        for (const q of grid.get(cell(i, j)) ?? []) {
          if (seen.has(q)) continue; seen.add(q);
          const vx = q.bx - q.ax, vz = q.bz - q.az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((s.x - q.ax) * vx + (s.z - q.az) * vz) / L2));
          const px = q.ax + vx * t, pz = q.az + vz * t, dd = Math.hypot(px - s.x, pz - s.z);
          if (dd < best) { best = dd; fx = (px - s.x) / (dd || 1); fz = (pz - s.z) / (dd || 1); }
        }
      }
      if (best <= r * C) break;
    }
    const k = Math.max(0, Math.min(best - q0(best), 14)), x = s.x + fx * k, z = s.z + fz * k, y = g.heightAt(x, z), ang = Math.atan2(fx, fz);
    s.x = x; s.z = z;
    if (s.famous) { group.add(nameBoard(s.name, x, y, z, ang)); continue; }
    boards.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 3.6, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang), new THREE.Vector3(1, 1, 1)));
    cols.push(new THREE.Color(KIND[s.kind] ?? [0xd0342c, 0x2f7fc1, 0x2c9a52, 0xd8a62a][s.was.length % 4]));
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(2.8, 0.9, 0.15), new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, boards.length));
  im.count = boards.length;
  boards.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, cols[i]); });
  im.castShadow = true; group.add(im);
  return { group, list };
}

// stop the board a few metres short of the street's centre line, at its frontage
const q0 = (best: number) => Math.min(best, 7);

// a big painted board with the name on both faces, up on two poles
function nameBoard(name: string, x: number, y: number, z: number, ang: number): THREE.Group {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#7a1e1e'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#f2c230'; c.lineWidth = 8; c.strokeRect(6, 6, 500, 116);
  c.fillStyle = '#fff4d8'; c.textAlign = 'center'; c.textBaseline = 'middle';
  let fs = 64; do { fs -= 4; c.font = `700 ${fs}px Georgia, serif`; } while (c.measureText(name).width > 470 && fs > 20);
  c.fillText(name, 256, 66);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Group();
  const face = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 }), edge = new THREE.MeshLambertMaterial({ color: 0x3a2a1a });
  const board = new THREE.Mesh(new THREE.BoxGeometry(7, 1.75, 0.2), [edge, edge, edge, edge, face, face]); board.position.y = 6; o.add(board);
  for (const px of [-3, 3]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6, 5), edge); p.position.set(px, 3, -0.1); o.add(p); }
  o.position.set(x, y, z); o.rotation.y = ang; o.traverse(m => { m.castShadow = true; });
  return o;
}

/** The big "I ❤ GOA" letters on a plinth, as people pose with by the river. */
export function buildLoveSign(x: number, y: number, z: number, ang: number): THREE.Group {
  const o = new THREE.Group(); o.name = 'love sign';
  const parts: [string, string, number][] = [['I', '#ffffff', -4.6], ['♥', '#e0252e', -2.2], ['G', '#f2a51a', 0.6], ['O', '#1aa05a', 2.8], ['A', '#1f6fd1', 5.0]];
  for (const [ch, col, px] of parts) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d')!; c.fillStyle = col; c.font = '900 230px Arial Black, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 128, 140);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const side = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xc8c8c8 });
    const front = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 });
    // block letters: the same cut-out stacked in thin layers, the outer faces lit brighter
    // (two draws a letter, not eleven: the sign was 56 of the 600 draws of every frame anywhere in town)
    const layer = (k: number) => new THREE.PlaneGeometry(3, 3).translate(px, 2.9, -0.4 + k * 0.08);
    const outer = new THREE.Mesh(mergeGeometries([layer(0), layer(10)])!, front), inner = new THREE.Mesh(mergeGeometries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(layer))!, side); inner.castShadow = true; o.add(outer, inner);
  }
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(13, 1.1, 2.2), new THREE.MeshLambertMaterial({ color: 0x8a8076 })); plinth.position.y = 0.55; plinth.castShadow = plinth.receiveShadow = true; o.add(plinth);
  o.position.set(x, y, z); o.rotation.y = ang; o.scale.setScalar(1.6);
  return o;
}
