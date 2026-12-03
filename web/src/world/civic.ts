// Goa's public buildings in their real forms, from what OpenStreetMap says each one is (tools/civic_tags.py writes it
// into the map as the building's sixth field): whitewashed baroque church fronts with twin bell towers, chapels with a
// bell-cote, Goan temples with a domed sanctum and a deepstambha (the lamp tower) before the door, mosques, laterite
// fort walls with round bastions and sentry turrets, Portuguese-era civic blocks with pilasters and a pediment, markets
// under wide metal roofs, schools with verandahs, hospitals, stations. Plain boxes and cylinders, all merged into the
// buildings' one mesh per map square, so a phone pays a few hundred triangles a building.
import * as THREE from 'three';
import { solid, rectOf, rectRoof, skirtRoof, hipRoof, convex } from './buildings';
import type { Ground } from './data';

/** The record tools/civic_tags.py adds to a building: class, levels, height m, roof shape, name, main (1 itself / 2 fort walls / 0 a campus hall). */
export type CivicRec = [string, number, number, string, string, number, string?];   // ... and its OpenStreetMap building type when that means a flat roof
export type Cls = 'church' | 'chapel' | 'temple' | 'mosque' | 'fort' | 'civic' | 'market' | 'school' | 'college' | 'hospital' | 'station' | '';

const WHITE = 0xf6f2e8, BAND = 0xe0d4b8, DARK = 0x2a2220, GOLD = 0xe8b830, LATERITE = 0x9c5a3a, LATERITE_TOP = 0x7c4430;
const pick = <T,>(a: T[], i: number) => a[((i % a.length) + a.length) % a.length];

/** How it looks from afar: wall colour, what roof the plain extrusion gets (or 'own': the form builds it), its height. */
export interface Look { wall: number; roof: 'tile' | 'flat' | 'own'; h: number; storeys: number }

export function civicLook(cls: Cls, rec: CivicRec | undefined, lv: number, area: number, idx: number, name: string): Look {
  const H = rec?.[2] || 0, L = rec?.[1] || 0, side = Math.sqrt(area);
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const lev = (min: number, max: number) => clamp(Math.round(L || lv || min), min, max);
  switch (cls) {
    case 'church': { const h = clamp(H ? H * 0.55 : L ? L * 4.5 : side * 0.42, 8, 17); return { wall: /bom jesus/i.test(name) ? LATERITE : WHITE, roof: 'own', h, storeys: 3 }; }
    case 'chapel': { const h = clamp(H ? H * 0.6 : side * 0.5, 5, 8.5); return { wall: WHITE, roof: 'own', h, storeys: 2 }; }
    case 'temple': return { wall: pick([0xf2e6c8, 0xf3d27a, 0xf6f2e8, 0xeeb48a, 0xf2e6c8], idx), roof: 'tile', h: clamp(side * 0.22, 4.5, 7.5), storeys: 2 };
    case 'mosque': return { wall: 0xf4f4ee, roof: 'flat', h: clamp(side * 0.3, 5, 9), storeys: 2 };
    case 'civic': { const s = lev(2, 12); return { wall: s > 3 ? pick([0xdcdcd6, 0xe8e2d2, 0xd6d0c4], idx) : pick([0xe8b83a, 0xeec04a, 0xf3ead2, 0xe8b83a, 0x8fc8e8, 0xf6f2e8], idx), roof: s <= 3 && area < 1600 ? 'tile' : 'flat', h: H || s * (s > 3 ? 3.4 : 4.2), storeys: s }; }
    case 'market': return { wall: pick([0xd8d0c0, 0xcfe0d6, 0xe6d6b0], idx), roof: 'own', h: H || clamp(lev(1, 3) * 4, 5, 9), storeys: 1 };
    case 'school': case 'college': { const s = lev(cls === 'college' ? 2 : 1, 8); return { wall: pick([0xf0e6c8, 0xbfdcea, 0xf3ead2, 0xf2d58a], idx), roof: s <= 2 && area < 2000 ? 'own' : 'flat', h: H || s * 3.6, storeys: s }; }
    case 'hospital': { const s = lev(2, 12); return { wall: pick([0xf2f2ee, 0xe6f0ec, 0xf0ece2], idx), roof: 'flat', h: H || s * 3.5, storeys: s }; }
    case 'station': { const bus = /bus|kadamba|terminus/i.test(name); return { wall: bus ? 0xd6d2c8 : 0xb4704c, roof: bus ? 'flat' : 'tile', h: H || clamp(lev(1, 3) * 4.2, 6, 12), storeys: 1 }; }
  }
  return { wall: 0, roof: 'tile', h: 0, storeys: 0 };
}

/** The best-fitting rectangle (always: the forms orient by it even when the outline is not a rectangle). */
function obb(p: [number, number][]) {
  let best = { cx: 0, cz: 0, ux: 1, uz: 0, vx: 0, vz: 1, a: 1, b: 1 }, bestA = 1e18;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, vx = -uz, vz = ux;
    let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
    for (const q of p) { const s = q[0] * ux + q[1] * uz, t = q[0] * vx + q[1] * vz; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const A = (s1 - s0) * (t1 - t0);
    if (A < bestA) {
      bestA = A; const sm = (s0 + s1) / 2, tm = (t0 + t1) / 2, hs = (s1 - s0) / 2, ht = (t1 - t0) / 2, cx = ux * sm + vx * tm, cz = uz * sm + vz * tm;
      best = hs >= ht ? { cx, cz, ux, uz, vx, vz, a: hs, b: ht } : { cx, cz, ux: vx, uz: vz, vx: -ux, vz: -uz, a: ht, b: hs };
    }
  }
  return best;
}

export interface FormIn {
  cls: Cls; rec?: CivicRec; name: string; p: [number, number][]; base: number; h: number; area: number; idx: number;
  wall: THREE.Color; roof: THREE.Color; look: Look; g: Ground; street: (x: number, z: number) => number;
}

/** Add the building's own form (and its roof, where the look says 'own') to `out`. */
export function civicForm(out: THREE.BufferGeometry[], f: FormIn) {
  const { cls, p, base, h, area, idx, g } = f, main = (f.rec?.[5] ?? 1) > 0;
  const r = obb(p), { a, b } = r;
  // the frame: s along the building's length, t across, y up from its plot
  const yaw = Math.atan2(-r.vz, r.vx);
  const X = (s: number, t: number) => r.cx + r.ux * s + r.vx * t, Z = (s: number, t: number) => r.cz + r.uz * s + r.vz * t;
  const put = (geo: THREE.BufferGeometry, s: number, t: number, y: number, col: number) => out.push(solid(geo.rotateY(yaw).translate(X(s, t), y, Z(s, t)), col));
  const box = (lx: number, ly: number, lz: number, s: number, t: number, y: number, col: number) => put(new THREE.BoxGeometry(lx, ly, lz), s, t, y + ly / 2, col);   // lx across, lz along; y = its foot
  const cyl = (r0: number, r1: number, hh: number, n: number, s: number, t: number, y: number, col: number) => put(new THREE.CylinderGeometry(r0, r1, hh, n), s, t, y + hh / 2, col);
  const dome = (rr: number, s: number, t: number, y: number, col: number, tall = 1, n = 10) => put(new THREE.SphereGeometry(rr, n, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, tall, 1), s, t, y, col);
  /** a triangle (a pediment or gable) wide w, high hh, deep dz, its base at y, facing along s */
  const gable = (w: number, hh: number, dz: number, s: number, t: number, y: number, col: number) =>
    put(new THREE.CylinderGeometry(1, 1, dz, 3).rotateX(-Math.PI / 2).scale(w / Math.sqrt(3), hh / 1.5, 1).translate(0, hh / 3, 0), s, t, y, col);
  const cross = (s: number, t: number, y: number, k = 1) => { box(0.35 * k, 3 * k, 0.35 * k, s, t, y, WHITE); box(1.6 * k, 0.35 * k, 0.35 * k, s, t, y + 1.9 * k, WHITE); };
  /** which end (+1 / -1 along s) or side (along t) is nearer a street */
  const endToStreet = () => (f.street(X(a, 0), Z(a, 0)) <= f.street(X(-a, 0), Z(-a, 0)) ? 1 : -1);
  const sideToStreet = () => (f.street(X(0, b), Z(0, b)) <= f.street(X(0, -b), Z(0, -b)) ? 1 : -1);
  const rc = rectOf(p);
  const top = base + h, wallHex = f.wall.getHex();
  const ownRoof = (kind: 'hip' | 'gable', col: THREE.Color, o = 0.6, back = 0) => {   // back: the roof stops this far short of the +s / -s end (behind a church front)
    if (rc) out.push(rectRoof(back ? { ...rc, a: rc.a - Math.abs(back) / 2 - o / 2, cx: rc.cx - rc.ux * (back + Math.sign(back) * o) / 2, cz: rc.cz - rc.uz * (back + Math.sign(back) * o) / 2 } : rc, top, kind, col, f.wall, 0, o));
    else { const rise = Math.min(3.5, Math.sqrt(area) * 0.2); const rg = convex(p) && p.length <= 8 ? hipRoof(p, top, rise, col) : skirtRoof(p, top, 7, rise, col); blankUV(rg); out.push(rg); }
    return rc ? Math.min(4.2, (rc.b + o) * 0.55) * rc.b / (rc.b + o) : Math.min(3.5, Math.sqrt(area) * 0.2);   // the gable's height over the wall
  };
  const parapet = (col = WHITE, hh = 1) => { for (let i = 0; i < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue; out.push(solid(new THREE.BoxGeometry(L + 0.3, hh, 0.35).rotateY(-Math.atan2(bz - az, bx - ax)).translate((ax + bx) / 2, top + hh / 2, (az + bz) / 2), col)); } };
  /** white pilasters every `step` m round the walls, a cornice at the top and a band at each floor (simple outlines only) */
  const dress = (step: number, floors: number, band = WHITE) => {
    if (p.length > 16) return;
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length;
    for (let i = 0; i < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az); if (L < 2) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L; let nx = -dz, nz = dx; if (((ax + bx) / 2 - cx) * nx + ((az + bz) / 2 - cz) * nz < 0) { nx = -nx; nz = -nz; }
      const ang = -Math.atan2(dz, dx), n = Math.max(1, Math.round(L / step));
      for (let k = 0; k <= n; k++) { const x = ax + dx * L * k / n + nx * 0.15, z = az + dz * L * k / n + nz * 0.15; out.push(solid(new THREE.BoxGeometry(0.6, h, 0.35).rotateY(ang).translate(x, base + h / 2, z), WHITE)); }
      out.push(solid(new THREE.BoxGeometry(L + 0.4, 0.45, 0.5).rotateY(ang).translate((ax + bx) / 2 + nx * 0.2, top - 0.2, (az + bz) / 2 + nz * 0.2), WHITE));
      for (let fl = 1; fl < floors; fl++) out.push(solid(new THREE.BoxGeometry(L + 0.2, 0.3, 0.3).rotateY(ang).translate((ax + bx) / 2 + nx * 0.12, base + h * fl / floors, (az + bz) / 2 + nz * 0.12), band));
      out.push(solid(new THREE.BoxGeometry(L + 0.2, 0.8, 0.3).rotateY(ang).translate((ax + bx) / 2 + nx * 0.1, base + 0.4, (az + bz) / 2 + nz * 0.1), 0x8c7a68));
    }
  };

  switch (cls) {
    case 'church': case 'chapel': {
      const fr = endToStreet(), small = cls === 'chapel' || area < 220 || b < 4;
      const rise = ownRoof('gable', f.roof, 0.5, fr * 1.2);
      const fs = fr * (a - 0.6), fw = 2 * b + 0.6;                          // the front: a wall across the whole end, standing above the roof
      const fh = h + rise + (small ? 1.2 : 2.5);
      box(fw, fh - h, 1.4, fs, 0, top - 0.2, wallHex);
      box(fw + 0.3, 0.45, 1.8, fs, 0, top - 0.3, BAND);                    // cornice bands across the front
      if (!small) box(fw + 0.3, 0.4, 1.7, fs, 0, base + h * 0.5, BAND);
      const pw = small ? fw * 0.75 : fw * 0.5, ph = Math.max(2, pw * 0.32);
      gable(pw, ph, 1.4, fs, 0, base + fh - 0.1, wallHex);                  // the pediment
      box(Math.min(3, b * 0.5), Math.min(5, h * 0.55), 0.5, fr * (a + 0.05), 0, base, DARK);   // the door
      put(new THREE.CylinderGeometry(Math.min(1.4, b * 0.18), Math.min(1.4, b * 0.18), 0.4, 12).rotateX(Math.PI / 2), fr * (a + 0.05), 0, base + h * 0.75, DARK);   // the round window over it
      if (small) {                                                         // a chapel: a bell-cote on the apex, a cross over it
        const y = base + fh - 0.1 + ph; box(1.8, 2.4, 0.9, fs, 0, y - 0.4, wallHex); box(0.9, 1.2, 1.0, fs, 0, y + 0.3, DARK); gable(2.0, 0.8, 0.9, fs, 0, y + 2.0, wallHex); cross(fs, 0, y + 2.8, 0.6);
      } else {
        cross(fs, 0, base + fh - 0.1 + ph, 1);
        for (const k of [-0.5, 0.5]) box(0.9, fh, 0.6, fr * (a + 0.05), k * b * 0.9, base, BAND);   // pilasters up the front
        const tw = Math.max(3, Math.min(6.5, b * 0.55)), tt = Math.max(fh + tw * 1.3 + 3, f.rec?.[2] || 0) - tw * 0.6;   // twin bell towers at the front corners
        const towers = /bom jesus/i.test(f.name) ? [] : /s[eé] cathedral/i.test(f.name) ? [1] : [-1, 1];
        for (const sd of towers) {
          const ts = fr * (a - tw / 2), tq = sd * (b - tw / 2 + 0.4);
          box(tw, tt, tw, ts, tq, base, wallHex);
          for (const y of [base + h * 0.5, top - 0.2, base + tt - 0.3]) box(tw + 0.35, 0.4, tw + 0.35, ts, tq, y, BAND);
          for (const [os, ot] of [[fr, 0], [0, sd]]) box(ot ? 0.2 : tw * 0.45, 2.4, ot ? tw * 0.45 : 0.2, ts + os * tw / 2, tq + ot * tw / 2, base + tt - 3.2, DARK);   // belfry openings
          cyl(tw * 0.42, tw * 0.42, 1.2, 8, ts, tq, base + tt, wallHex);
          dome(tw * 0.42, ts, tq, base + tt + 1.2, wallHex, 1.2, 8);
          cross(ts, tq, base + tt + 1.2 + tw * 0.5, 0.55);
        }
        if (!towers.length) box(5, h + 9, 5, -fr * (a - 3), b - 2.5, base, wallHex);   // Bom Jesus: its bell tower stands at the back
        for (const sd of [-1, 1]) for (let s = -a + 4; s < a - 6; s += 6) box(0.2, Math.min(4, h * 0.4), 1.4, s, sd * (b + 0.05), base + h * 0.45, DARK);   // tall windows down the nave
      }
      return;
    }
    case 'temple': {
      const fr = endToStreet(), sm = !main || area < 110;
      const rd = Math.max(1.6, Math.min(7, b * 0.62)), ds = sm ? 0 : -fr * a * 0.4;
      const roofTop = top + Math.min(3.2, Math.sqrt(area) * 0.22) * 0.6;
      // the sanctum's dome: an octagonal drum through the roof, a tall eight-sided dome, a lantern and the golden kalash
      const H = f.rec?.[2] || 0, drumH = rd * 0.9, domeH = rd * 1.3;
      const lift = H > roofTop - base + drumH + domeH ? H - (roofTop - base + drumH + domeH + rd * 0.9) : 0;
      cyl(rd, rd, drumH + lift + (roofTop - top) + 0.5, 8, ds, 0, top - 0.5, WHITE);
      cyl(rd * 1.1, rd * 1.1, 0.4, 8, ds, 0, roofTop + drumH + lift - 0.2, 0xd85a2a);
      const dy = roofTop + drumH + lift;
      dome(rd, ds, 0, dy, sm ? 0xf0a040 : pick([0xf6f2e8, 0xf0a040, 0xe8d8a8], idx), 1.3, 8);
      cyl(rd * 0.22, rd * 0.22, rd * 0.45, 8, ds, 0, dy + domeH - 0.2, WHITE);
      dome(rd * 0.26, ds, 0, dy + domeH + rd * 0.25, WHITE, 1, 8);
      put(new THREE.ConeGeometry(0.35 + rd * 0.05, 1.2 + rd * 0.2, 8), ds, 0, dy + domeH + rd * 0.5 + 0.6, GOLD);
      if (sm) return;
      // the deepstambha before the door: an eight-sided tower of lamp ledges, white with saffron rims, on a square plinth
      let s0 = fr * (a + 4.5); if (f.street(X(s0, 0), Z(s0, 0)) < 2.5) s0 = fr * (a + 1.8);
      const gy = g.heightAt(X(s0, 0), Z(s0, 0)), tiers = Math.max(4, Math.min(7, Math.round(Math.sqrt(area) / 4))), th = 1.9;
      box(4.4, 1.0, 4.4, s0, 0, gy - 0.2, 0xd8cfbe);
      for (let k = 0; k < tiers; k++) {
        const rr = 1.55 - k * 0.1, y = gy + 0.8 + k * th;
        cyl(rr, rr, th, 8, s0, 0, y, WHITE);
        cyl(rr + 0.8, rr + 0.65, 0.3, 8, s0, 0, y + th - 0.22, k % 2 ? 0xd85a2a : 0xf0a040);
      }
      const ty = gy + 0.8 + tiers * th; dome(1.0, s0, 0, ty, WHITE, 1.3, 8); put(new THREE.ConeGeometry(0.25, 0.9, 6), s0, 0, ty + 1.3, GOLD);
      return;
    }
    case 'mosque': {
      parapet(0xe8efe8);
      const rd = Math.max(2, Math.min(6, b * 0.55)), fr = endToStreet();
      cyl(rd, rd, rd * 0.5, 12, 0, 0, top, 0xf4f4ee); dome(rd, 0, 0, top + rd * 0.5, 0x3a9a5a, 1.15, 12);
      put(new THREE.ConeGeometry(0.2, 1.4, 6), 0, 0, top + rd * 1.65 + 0.6, GOLD);
      if (!main) return;
      for (const sd of [-1, 1]) {                                          // two minarets at the front corners
        const s = fr * (a - 0.8), t = sd * (b - 0.8), mh = h + Math.max(7, rd * 2.5);
        cyl(0.75, 0.85, mh, 8, s, t, base, 0xf4f4ee); cyl(1.2, 1.2, 0.35, 8, s, t, base + mh * 0.75, 0xe0e6e0);
        dome(0.8, s, t, base + mh, 0x3a9a5a, 1.5, 8);
      }
      return;
    }
    case 'civic': {
      const st = f.look.storeys;
      if (st > 3) {                                                        // a modern government block: white fins, a parapet, a lift room
        parapet(0xdedad0);
        for (let i = 0; i < p.length && p.length <= 16; i++) { const q0 = p[i], q1 = p[(i + 1) % p.length], L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); for (let s2 = 3; s2 < L - 2; s2 += 6) out.push(solid(new THREE.BoxGeometry(0.7, h, 0.7).translate(q0[0] + (q1[0] - q0[0]) * s2 / L, base + h / 2, q0[1] + (q1[1] - q0[1]) * s2 / L), WHITE)); }
        box(5, 3, 4, 0, 0, top, 0xb8b8b4);
      } else {                                                             // Portuguese-era: pilasters, cornice, floor bands
        dress(4.5, st);
        if (f.look.roof === 'flat') parapet();
      }
      if (main) {
        const sd = sideToStreet(), pw = Math.min(14, a * 0.8);
        box(1.0, h + 0.6, pw, 0, sd * (b + 0.4), base, wallHex);           // the projecting centre of the front, under a pediment
        box(1.4, 0.45, pw + 0.4, 0, sd * (b + 0.4), top + 0.2, WHITE);
        put(new THREE.CylinderGeometry(1, 1, 1.0, 3).rotateX(-Math.PI / 2).scale(pw / Math.sqrt(3), Math.max(2, pw * 0.2) / 1.5, 1).translate(0, Math.max(2, pw * 0.2) / 3, 0).rotateY(Math.PI / 2), 0, sd * (b + 0.4), top + 0.6, WHITE);
        box(0.3, 3.6, Math.min(3, pw * 0.3), 0, sd * (b + 0.95), base, DARK);   // the door
        // the tricolour on a white pole
        const fx = 0, ft = sd * (b + 6); if (f.street(X(fx, ft), Z(fx, ft)) > 1.5) {
          const gy = g.heightAt(X(fx, ft), Z(fx, ft)), ph = Math.max(9, h + 3);
          cyl(0.12, 0.15, ph, 6, fx, ft, gy, WHITE);
          [0xff9933, 0xf8f8f4, 0x138808].forEach((c, k) => box(0.06, 0.55, 2.4, fx, ft, gy + ph - 0.6 - k * 0.55, c));
        }
      }
      return;
    }
    case 'market': {
      // a wide, low-pitched metal roof with a raised ridge vent, stall openings along the long sides
      const metal = new THREE.Color(pick([0x7a8a88, 0x8a6a5a, 0x6f8794], idx));
      const rise = ownRoof('gable', metal, 1.4);
      if (rc) box(rc.b * 0.7, 1.4, rc.a * 1.6, 0, 0, top + rise * 0.75, metal.getHex());
      for (const sd of [-1, 1]) for (let s = -a + 2.5; s < a - 2; s += 4.5) box(0.2, Math.min(3.2, h - 1), 2.6, s, sd * (b + 0.05), base, DARK);
      return;
    }
    case 'school': case 'college': {
      const st = f.look.storeys, sd = sideToStreet();
      dress(5, st, 0x8a3a2a);
      if (f.look.roof === 'own') ownRoof('hip', f.roof, rc ? 2.8 : 0.6); else parapet();
      if (!rc || a < 8) return;
      for (let fl = 0; fl < st; fl++) {                                   // a verandah on every floor along the front, on a row of pillars
        const y = base + fl * h / st;
        box(2.4, 0.25, 2 * a, 0, sd * (b + 1.2), y + (fl ? 0 : 0.2), fl ? 0xd8d2c4 : 0xa4573c);
        if (fl) box(0.15, 1.0, 2 * a, 0, sd * (b + 2.3), y + 0.2, WHITE);
      }
      for (let s = -a + 0.4; s <= a - 0.3; s += 3.6) box(0.4, h, 0.4, s, sd * (b + 2.3), base, WHITE);
      if (f.look.roof !== 'own') box(2.6, 0.3, 2 * a + 0.6, 0, sd * (b + 1.2), top - 0.3, 0xd8d2c4);
      return;
    }
    case 'hospital': {
      parapet(); dress(6, f.look.storeys, 0x7fc0b0);
      if (!main) return;
      const sd = sideToStreet();
      box(0.3, 3.0, 1.0, 0, sd * (b + 0.2), top - 4, 0xd8282a); box(0.3, 1.0, 3.0, 0, sd * (b + 0.2), top - 3, 0xd8282a);   // the red cross
      box(4, 0.35, 7, 0, sd * (b + 2), base + 3.4, 0xe8e8e2);                // the porch over the entrance
      for (const k of [-1, 1]) box(0.35, 3.4, 0.35, k * 3.2, sd * (b + 3.7), base, WHITE);
      return;
    }
    case 'station': {
      const bus = /bus|kadamba|terminus/i.test(f.name), sd = sideToStreet();
      if (bus) {
        parapet(0xdedad0);
        box(9, 0.4, 2 * a + 4, 0, sd * (b + 4.5), base + 5, 0xcfd3d6);      // the bus bays' canopy
        for (let s = -a; s <= a; s += 7) box(0.5, 5, 0.5, s, sd * (b + 8.5), base, 0xb8bcc0);
        return;
      }
      dress(5, 1, 0xf0e6c8);
      if (main) {                                                          // the clock gable over the entrance, the platform canopy behind
        box(2, h + 3, 4, 0, sd * (b + 0.6), base, wallHex); put(new THREE.CylinderGeometry(1, 1, 2, 3).rotateX(-Math.PI / 2).scale(4.4 / Math.sqrt(3), 1.8 / 1.5, 1).translate(0, 0.6, 0).rotateY(Math.PI / 2), 0, sd * (b + 0.6), base + h + 3, wallHex);
        put(new THREE.CylinderGeometry(0.9, 0.9, 0.3, 14).rotateX(Math.PI / 2).rotateY(Math.PI / 2), 0, sd * (b + 1.65), base + h + 1.5, WHITE);
        box(1.8, 0.35, 2 * a + 10, 0, -sd * (b + 3.5), base + 4.2, 0x8a3a2a);
        box(1.8, 0.35, 2 * a + 10, 0, -sd * (b + 5.3), base + 4.0, 0x8a3a2a);
        for (let s = -a - 4; s <= a + 4; s += 6) box(0.35, 4.2, 0.35, s, -sd * (b + 4.4), base, 0x4a4a4c);
      }
      return;
    }
  }
}

function blankUV(geo: THREE.BufferGeometry) {
  const n = geo.attributes.position.count, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { uv[i * 2] = 0.01; uv[i * 2 + 1] = 0.6; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** A fort: laterite walls along its outline, stepping with the ground, merlons along the top, round bastions with
 *  white sentry turrets where the wall turns, and a gap wherever a road runs in. Returns the wall pieces (solid). */
export function fortWalls(out: THREE.BufferGeometry[] | null, ring: [number, number][], g: Ground, street: (x: number, z: number) => number, H0: number): [number, number][][] {
  const H = Math.max(5, Math.min(12, H0 || 7)), T2 = 2.6, solidSegs: [number, number][][] = [];
  const n = ring.length, add = (mk: () => THREE.BufferGeometry) => { if (out) out.push(mk()); };   // out null: only the solid pieces
  let per = 0; for (let i = 0; i < n; i++) per += Math.hypot(ring[(i + 1) % n][0] - ring[i][0], ring[(i + 1) % n][1] - ring[i][1]);
  const step = Math.max(5, per / 400);   // at most about 400 pieces for the biggest forts
  for (let i = 0; i < n; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
    const dx = (bx - ax) / L, dz = (bz - az) / L, ang = -Math.atan2(dz, dx), k = Math.max(1, Math.round(L / step)), sl = L / k;
    for (let j = 0; j < k; j++) {
      const mx = ax + dx * sl * (j + 0.5), mz = az + dz * sl * (j + 0.5);
      if (street(mx, mz) < 1) continue;                                   // a gate: the road runs in
      const y = Math.min(g.heightAt(ax + dx * sl * j, az + dz * sl * j), g.heightAt(ax + dx * sl * (j + 1), az + dz * sl * (j + 1)));
      add(() => solid(new THREE.BoxGeometry(sl + 0.4, H + 1.5, T2).rotateY(ang).translate(mx, y - 1.5 + (H + 1.5) / 2, mz), LATERITE));
      add(() => solid(new THREE.BoxGeometry(Math.min(1.6, sl * 0.4), 1.0, T2 * 0.6).rotateY(ang).translate(mx, y + H + 0.5, mz), LATERITE_TOP));
      const nx = -dz * T2 / 2, nz = dx * T2 / 2, e0 = [mx - dx * sl / 2, mz - dz * sl / 2], e1 = [mx + dx * sl / 2, mz + dz * sl / 2];
      solidSegs.push([[e0[0] + nx, e0[1] + nz], [e1[0] + nx, e1[1] + nz], [e1[0] - nx, e1[1] - nz], [e0[0] - nx, e0[1] - nz]]);
    }
  }
  // bastions where the wall turns sharpest (up to 14)
  const turns = ring.map((q, i) => {
    const a = ring[(i + n - 1) % n], c = ring[(i + 1) % n];
    const t = Math.abs(Math.atan2(q[1] - a[1], q[0] - a[0]) - Math.atan2(c[1] - q[1], c[0] - q[0]));
    return { q, t: Math.min(t, Math.PI * 2 - t) };
  }).filter(o => o.t > 0.6 && street(o.q[0], o.q[1]) > 3).sort((u, v) => v.t - u.t).slice(0, 14);
  for (const { q } of turns) {
    const y = g.heightAt(q[0], q[1]), R = 4.2;
    add(() => solid(new THREE.CylinderGeometry(R, R * 1.12, H + 2.5, 12).translate(q[0], y - 1.5 + (H + 2.5) / 2, q[1]), LATERITE));
    add(() => solid(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 0.6, 12).translate(q[0], y + H + 1.3, q[1]), LATERITE_TOP));
    add(() => solid(new THREE.CylinderGeometry(0.9, 0.9, 2.2, 8).translate(q[0], y + H + 2.7, q[1]), 0xeae2cc));          // the guerite
    add(() => solid(new THREE.SphereGeometry(1.05, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.3, 1).translate(q[0], y + H + 3.8, q[1]), 0xeae2cc));
    solidSegs.push([[q[0] - R, q[1] - R], [q[0] + R, q[1] - R], [q[0] + R, q[1] + R], [q[0] - R, q[1] + R]]);
  }
  return solidSegs;
}
