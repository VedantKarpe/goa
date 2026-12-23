// What holds the bridges up: a concrete girder under every deck with a parapet along its edges, and piers down to the
// ground or the river bed. And Atal Setu as it is built: two 8.5 m carriageways on a concrete box girder, a cable-stayed
// main bridge over the Mandovi with four pylons in the river (spans of 75, 150, 150, 150 and 75 m, with three 85 m
// spans on the Panjim side), one white mast in the median at each pylon with a single plane of stay cables fanning out
// both ways along the bridge. At night its cables, masts and the edge of its deck are lit in colours that run from teal
// through blue and violet to red, and shine on the river (from photographs).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T, WATER_Y, pts, bridgeProfiles, atalMain, pointOn, ATAL_DECK, type PanjimData, type Ground } from './data';
import { bridgeMirror, glowMaterial, hueLight } from './nightGlow';

const CONCRETE = 0xd4cfc4, UNDER = 0xa9a49a, OCHRE = 0xc49a4c,   // (the old river bridges' parapets are painted ochre, as at Borim)
  MAST = 0xf2f0ea, CABLE = 0xece0b0, POLE = 0x8a8f96;

function tint(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g;
}

/** A box along a stretch of deck from (ax, ay, az) to (bx, by, bz), sloping with it: `y0..y1` below/above the deck line,
 *  `z0..z1` across it (left negative). */
function along(ax: number, ay: number, az: number, bx: number, by: number, bz: number, y0: number, y1: number, z0: number, z1: number, col: number) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 0.05) return null;
  const geo = new THREE.BoxGeometry(L + 0.12, y1 - y0, z1 - z0).translate(0, (y0 + y1) / 2, (z0 + z1) / 2);
  geo.applyMatrix4(new THREE.Matrix4().makeShear((by - ay) / L, 0, 0, 0, 0, 0));   // the deck's slope: y follows x
  geo.rotateY(-Math.atan2(bz - az, bx - ax)).translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  return tint(geo, col);
}

/** How far along `line` the point nearest (x, z) is. */
function nearestS(line: [number, number][], x: number, z: number): { s: number; d: number } {
  let acc = 0, best = { s: 0, d: Infinity };
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, l = Math.sqrt(l2);
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0, dd = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (dd < best.d) best = { s: acc + t * l, d: dd };
    acc += l;
  }
  return best;
}

export function buildBridges(d: PanjimData, g: Ground): THREE.Group {
  const group = new THREE.Group(); group.name = 'bridges';
  const profiles = bridgeProfiles(d, g), parts: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry | null) => { if (geo) parts.push(geo); };
  // what glows at night (world/nightGlow.ts), each piece with its own colour
  const lit: THREE.BufferGeometry[] = [];
  const shine = (geo: THREE.BufferGeometry | null, c: [number, number, number]) => { if (!geo) return; const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); geo.setAttribute('aNight', new THREE.BufferAttribute(a, 3)); lit.push(geo); };
  const runHue = (x: number, z: number) => 0.46 + 0.5 * Math.max(0, Math.min(1, ((x - S[0]) * ux + (z - S[1]) * uz) / mainL));
  const [S, N] = atalMain(d), mainL = Math.hypot(N[0] - S[0], N[1] - S[1]), ux = (N[0] - S[0]) / mainL, uz = (N[1] - S[1]) / mainL;
  const onMain = (x: number, z: number, pad = 0) => { const t = (x - S[0]) * ux + (z - S[1]) * uz, off = Math.abs(-(x - S[0]) * uz + (z - S[1]) * ux); return t > -pad && t < mainL + pad && off < 30; };
  const atalLines: { line: [number, number][]; prof: (s: number) => number }[] = [];
  const bed = (x: number, z: number) => g.isWet(x, z) ? -3 : g.groundAt(x, z) - 1;

  d.r.forEach((r, ri) => {
    const [f, , flags] = r; if (!(flags & 1)) return;
    const prof = profiles.get(f); if (!prof) return;
    const line = pts(f).map(([x, y]) => [x * T, y * T] as [number, number]);
    let L = 0; for (let i = 1; i < line.length; i++) L += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (L < 8) return;
    const atal = (flags & 8) !== 0, W = ((d.r[ri][6] as number | undefined) ?? r[1] * 1.15) + 1.6, hw = W / 2;
    if (atal) atalLines.push({ line, prof });
    // the girder and the parapets, in 6 m pieces following the deck's rise and fall
    const n = Math.max(1, Math.ceil(L / 6));
    for (let q = 0; q < n; q++) {
      const s0 = L * q / n, s1 = L * (q + 1) / n, [ax, az] = pointOn(line, s0), [bx, bz] = pointOn(line, s1), ay = prof(s0), by = prof(s1);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, clear = (ay + by) / 2 - g.groundAt(mx, mz);
      if (clear < 0.6) continue;   // on the ground here (a ramp's foot): nothing to hold up
      const depth = Math.min(atal ? (onMain(mx, mz) ? 3.5 : 2.6) : 1.5, clear - 0.2);
      add(along(ax, ay, az, bx, by, bz, -depth, -0.06, -hw * 0.82, hw * 0.82, UNDER));   // the box under the deck, narrower than it
      add(along(ax, ay, az, bx, by, bz, -0.9, -0.06, -hw, hw, CONCRETE));                // the deck slab's edges
      for (const sd of [-1, 1]) add(along(ax, ay, az, bx, by, bz, -0.06, 0.95, sd > 0 ? hw - 0.35 : -hw, sd > 0 ? hw : -hw + 0.35, atal ? CONCRETE : OCHRE));   // parapet (Atal Setu's in its white concrete)
      if (atal && onMain(mx, mz, 40)) for (const sd of [-1, 1]) shine(along(ax, ay, az, bx, by, bz, 0.1, 0.62, sd > 0 ? hw : -hw - 0.12, sd > 0 ? hw + 0.12 : -hw, MAST), hueLight(runHue(mx, mz), 1.5));   // the line of light along its edge
    }
    // piers: every span's length, wherever the deck is high enough over the ground to need one (none under the main
    // bridge's cables, which hang from the pylons)
    const span = atal ? 42 : 30, m = Math.max(1, Math.round(L / span));
    for (let q = 1; q < m || (q === 1 && L > 20 && m === 1); q++) {
      const s = m === 1 ? L / 2 : L * q / m, [x, z] = pointOn(line, s), top = prof(s) - (atal ? 2.6 : 1.5), foot = bed(x, z);
      if (top - g.groundAt(x, z) < 2) continue;
      if (atal && onMain(x, z, -60)) continue;
      const [x2, z2] = pointOn(line, Math.min(L, s + 1)), yaw = -Math.atan2(z2 - z, x2 - x);
      const pw = atal ? 2.2 : 1.4, across = atal ? 5 : Math.max(2, W * 0.45);
      add(tint(new THREE.BoxGeometry(pw, top - foot, across).translate(0, (top + foot) / 2, 0).rotateY(yaw).translate(x, 0, z), CONCRETE));
      add(tint(new THREE.BoxGeometry(pw + 0.6, 1.1, W * 0.86).translate(0, top - 0.55, 0).rotateY(yaw).translate(x, 0, z), CONCRETE));   // the pier cap
    }
  });

  // Atal Setu's pylons, cables and lamps
  const masts: number[] = [];   // how far along the main bridge each mast stands
  if (atalLines.length) {
    const deckAt = (x: number, z: number) => { let h = 0, k = 0; for (const a of atalLines) { const ns = nearestS(a.line, x, z); if (ns.d < 40) { h += a.prof(ns.s); k++; } } return k ? h / k : 26; };
    // the spans from the Panjim end: three of 85 m, then 75, 150, 150, 150 and 75 (scaled to the mapped length)
    const plan = [85, 85, 85, 75, 150, 150, 150, 75], tot = plan.reduce((a, b) => a + b, 0), k = mainL / tot;
    const at: number[] = []; let acc = 0; for (let i = 0; i < plan.length - 1; i++) { acc += plan[i]; if (i >= 3) at.push(acc * k); }
    const yawU = -Math.atan2(uz, ux), vx = -uz, vz = ux;   // across the bridge
    masts.push(...at);
    for (const t of at) {
      // in the median: halfway between the two carriageways (the outline's axis in OpenStreetMap runs off to one side)
      const ax0 = S[0] + ux * t, az0 = S[1] + uz * t;
      const mids = atalLines.map(a => pointOn(a.line, nearestS(a.line, ax0, az0).s));
      const cx = mids.reduce((q, m) => q + m[0], 0) / mids.length, cz = mids.reduce((q, m) => q + m[1], 0) / mids.length;
      const dy = atalLines.reduce((q, a) => q + a.prof(nearestS(a.line, cx, cz).s), 0) / atalLines.length;
      // in the river: a pile cap at the water, one column up to a crossbeam under both carriageways
      add(tint(new THREE.BoxGeometry(12, 2.4, 28).translate(0, 0.4, 0).rotateY(yawU).translate(cx, 0, cz), UNDER));
      add(tint(new THREE.BoxGeometry(4.5, dy - 3.5 - 1.6, 5).translate(0, (dy - 3.5 + 1.6) / 2, 0).rotateY(yawU).translate(cx, 0, cz), CONCRETE));
      add(tint(new THREE.BoxGeometry(5, 2.4, 26).translate(0, dy - 4.7, 0).rotateY(yawU).translate(cx, 0, cz), CONCRETE));
      // the mast: 44 m over the deck, tapering, square, in the median
      const H = 44;
      const y0 = dy - 3.5, Hm = H + 3.5;
      shine(tint(new THREE.CylinderGeometry(1.25, 2.4, Hm, 4, 1).rotateY(Math.PI / 4).translate(cx, y0 + Hm / 2, cz), MAST), hueLight(0.54, 0.35));
      add(tint(new THREE.ConeGeometry(1.4, 3, 4).rotateY(Math.PI / 4).translate(cx, dy + H + 1.5, cz), MAST));
      for (const sd of [-1, 1]) {
        shine(tint(new THREE.BoxGeometry(0.4, H - 6, 0.4).translate(vx * sd * 1.55, dy + 3 + (H - 6) / 2, vz * sd * 1.55).translate(cx, 0, cz), MAST), hueLight(0.52, 2.4));
      }
      // the stay cables: a single fan in the median, eleven each way, from the upper mast to the deck
      for (const dir of [-1, 1]) for (let c = 0; c < 11; c++) {
        const ty = dy + 22 + c * 2, reach = 10 + c * 6.2, px = cx + ux * dir * reach, pz = cz + uz * dir * reach, py = deckAt(px, pz) + 0.6;
        const a = new THREE.Vector3(cx, ty, cz), b = new THREE.Vector3(px, py, pz), len = a.distanceTo(b);
        const cyl = new THREE.CylinderGeometry(0.17, 0.17, len, 5).translate(0, len / 2, 0);
        cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate(a.x, a.y, a.z);
        shine(tint(cyl, CABLE), hueLight(dir < 0 ? 0.64 - 0.017 * c : 0.78 + 0.02 * c, 1.9));   // (teal to blue on one side of a mast, violet to red on the other)
      }
    }
    // lamps along both carriageways, on the outer parapet, arms over the road
    for (const { line, prof } of atalLines) {
      let L = 0; for (let i = 1; i < line.length; i++) L += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      for (let s = 18; s < L - 10; s += 36) {
        const [x, z] = pointOn(line, s), [x2, z2] = pointOn(line, s + 1), y = prof(s); if (y - g.groundAt(x, z) < 3) continue;
        const l = Math.hypot(x2 - x, z2 - z) || 1, nx = -(z2 - z) / l, nz = (x2 - x) / l;
        // the outer side: away from the other carriageway
        const other = atalLines.find(a => a.line !== line)!, ns = nearestS(other.line, x, z), [ox, oz] = pointOn(other.line, ns.s);
        const sd = ((ox - x) * nx + (oz - z) * nz) > 0 ? -1 : 1, bx = x + nx * sd * 4.9, bz = z + nz * sd * 4.9;
        add(tint(new THREE.CylinderGeometry(0.12, 0.16, 10, 6).translate(bx, y + 5, bz), POLE));
        add(along(bx, y + 10, bz, bx - nx * sd * 2.6, y + 10.3, bz - nz * sd * 2.6, -0.08, 0.08, -0.08, 0.08, POLE));
        heads.push(new THREE.BoxGeometry(0.9, 0.22, 0.45).translate(bx - nx * sd * 2.6, y + 10.15, bz - nz * sd * 2.6));
      }
    }
  }
  if (lit.length) {
    const m = new THREE.Mesh(mergeGeometries(lit)!, glowMaterial()); m.castShadow = true; m.name = 'atalLights'; group.add(m);
    // the river mirrors it, along the stretch that stands in water
    const wet: number[] = []; for (let t = 0; t <= mainL; t += 4) if (g.isWet(S[0] + ux * t, S[1] + uz * t)) wet.push(t);
    if (wet.length && masts.length) { const w = bridgeMirror({ a: S, u: [ux, uz], len: mainL, deck: ATAL_DECK, masts, lamp: 36, from: wet[0], to: wet[wet.length - 1] }); w.position.y = WATER_Y + 0.1; group.add(w); }
  }
  if (parts.length) {
    const mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'bridgeStructure'; group.add(mesh);
  }
  if (heads.length) { const h = new THREE.Mesh(mergeGeometries(heads)!, new THREE.MeshBasicMaterial({ color: 0xfff1c8 })); h.name = 'atalLamps'; group.add(h); }
  return group;
}
