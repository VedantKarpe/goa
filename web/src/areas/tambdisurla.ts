// Tambdi Surla: the Mahadev temple (12th-13th century, Kadamba, black basalt), Goa's oldest temple still standing,
// deep in the Bhagwan Mahavir sanctuary. The temple is its own Blender model (assets/structures/tambdi-surla-mahadev,
// loaded only when you come near); here its walled lawn: the white-posted railing, the clipped hedges round the stone
// apron, the three hero stones in their red bed, and the people who are there most days.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AreaContext, AreaInstance } from './types';
import type { Cast } from '../entities/cast';
import { tambdiSurlaAt, inCompound, TS_AXIS, TS_GATE } from './tambdiSurlaSpot';
import { loadModel } from '../world/models';

function painted(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}

export function build(ctx: AreaContext): AreaInstance {
  const group = new THREE.Group(); group.name = 'tambdi surla';
  const at = tambdiSurlaAt(ctx.d); if (!at) return { group };
  const g = ctx.g, ca = Math.cos(TS_AXIS), sa = Math.sin(TS_AXIS);
  // temple frame (metres along the axis, to its north) to world
  const W = (u: number, v: number) => ({ x: at.x + u * ca - v * sa, z: at.z - (u * sa + v * ca) });
  // the temple stands level at the highest corner of its apron (the apron goes down into the ground where it is lower)
  const y0 = Math.max(...[[-9.5, -6], [10.2, -6], [10.2, 6], [-9.5, 6], [0, 0]].map(([u, v]) => { const p = W(u, v); return g.heightAt(p.x, p.z); }));

  loadModel('tambdisurla').then(m => {
    if (!m) return;
    m.position.set(at.x, y0, at.z); m.traverse(o => { o.castShadow = o.receiveShadow = true; }); group.add(m);
  }).catch(e => console.warn('tambdi surla model', e));

  const parts: THREE.BufferGeometry[] = [];
  const put = (geo: THREE.BufferGeometry, hex: number, x: number, z: number, y: number, rot = 0) =>
    parts.push(painted(geo.rotateY(rot).translate(x, y, z), hex));
  // the lawn: the compound's own shape, a clipped green over the ground
  {
    // in 2 m squares following the ground, each corner on it (one big shape cut corners off the ground's own shape)
    const S = 2, pos: number[] = [], xs = at.compound.map(q => q[0]), zs = at.compound.map(q => q[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += S) for (let z = Math.min(...zs); z < Math.max(...zs); z += S) {
      if (!inCompound(at, x + S / 2, z + S / 2)) continue;
      const h = (a: number, b: number) => g.heightAt(a, b) + 0.05;
      pos.push(x, h(x, z), z, x, h(x, z + S), z + S, x + S, h(x + S, z + S), z + S, x, h(x, z), z, x + S, h(x + S, z + S), z + S, x + S, h(x + S, z), z);
    }
    const lawn = new THREE.BufferGeometry(); lawn.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lawn.computeVertexNormals();
    parts.push(painted(lawn, 0x6a9a35));
  }
  // the railing: white posts every 2.6 m, grey-blue rails between, round the compound (the gate left open)
  const pts = at.compound;
  const [gx, gz] = [at.x + TS_GATE[0], at.z - TS_GATE[1]];
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.6)), rot = -Math.atan2(bz - az, bx - ax);
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      if (Math.hypot(x - gx, z - gz) < 2) continue;   // the gate
      const h = g.heightAt(x, z);
      put(new THREE.BoxGeometry(0.28, 1.5, 0.28), 0xe8e6e0, x, z, h + 0.75);
      put(new THREE.BoxGeometry(0.34, 0.1, 0.34), 0xe8e6e0, x, z, h + 1.52);
      if (k < n) {
        const mx = ax + (bx - ax) * (k + 0.5) / n, mz = az + (bz - az) * (k + 0.5) / n, hm = g.heightAt(mx, mz);
        if (Math.hypot(mx - gx, mz - gz) < 2.4) continue;
        put(new THREE.BoxGeometry(L / n - 0.28, 0.35, 0.12), 0xd8d6d0, mx, mz, hm + 0.18, rot);   // a low wall under the rails
        for (const ry of (k % 2 ? [0.55, 1.1] : [0.55, 1.1])) put(new THREE.BoxGeometry(L / n - 0.28, 0.06, 0.06), 0x6c7c88, mx, mz, hm + ry, rot);
        for (let b = 1; b < 6; b++) { const f = b / 6 - 0.5; put(new THREE.BoxGeometry(0.03, 0.75, 0.03), 0x6c7c88, mx + (bx - ax) / n * f, mz + (bz - az) / n * f, hm + 0.8); }
      }
    }
  }
  // the clipped hedges round the stone apron, open at the hall's three entrances
  const hedge = (u0: number, v0: number, u1: number, v1: number) => {
    const a = W(u0, v0), b = W(u1, v1), L = Math.hypot(b.x - a.x, b.z - a.z);
    const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    put(new THREE.BoxGeometry(L, 0.7, 0.75), 0x2f6a24, m.x, m.z, g.heightAt(m.x, m.z) + 0.35, -Math.atan2(b.z - a.z, b.x - a.x));
  };
  const U0 = -10.0, U1 = 10.6, V = 6.5;
  hedge(U0, -V, 2.3, -V); hedge(5.0, -V, U1, -V);   // south side, open at the south steps
  hedge(U0, V, 2.3, V); hedge(5.0, V, U1, V);       // north side
  hedge(U0, -V, U0, V);                             // west
  hedge(U1, -V, U1, -1.4); hedge(U1, 1.4, U1, V);   // east, open at the main steps
  // the three hero stones (memorial stones of the Kadamba time, found nearby) in a round bed of red leaves, on the lawn
  {
    const c = W(5, -13), h = g.heightAt(c.x, c.z);
    put(new THREE.CylinderGeometry(2.6, 2.6, 0.5, 20), 0x7a2a3a, c.x, c.z, h + 0.1);
    put(new THREE.CylinderGeometry(2.8, 2.8, 0.4, 20), 0xd8d0c0, c.x, c.z, h + 0.02);
    for (const [du, s] of [[-0.9, 1.0], [0, 1.25], [0.9, 0.9]] as [number, number][]) {
      const p = W(5 + du, -13 + 0.2); put(new THREE.BoxGeometry(0.55 * s, 1.1 * s, 0.22), 0x4a4840, p.x, p.z, h + 0.55 * s + 0.1, TS_AXIS);
    }
  }
  const merged = mergeGeometries(parts);
  if (merged) { const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true })); mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh); }

  const near = (u: number, v: number) => W(u, v);
  const cast: Cast[] = [
    { name: 'Mr. Velip', job: 'caretaker, Archaeological Survey', outfit: 'shirt', top: 0xd8c89a, bottom: 0x5a5040, hair: 'grey', skin: 2, prop: 'none', old: true, hint: 'precise', workAt: near(12.5, -3),
      lines: ['Kadamba time, patrao, twelfth century. Eight hundred years and still standing. Not one stone of cement.', 'This black stone is basalt, brought from the Deccan side. Our hills here are laterite only.', 'The Portuguese broke every temple near the coast. This one the forest hid. Nobody found it.', 'See the tower? Three steps, and the top was never finished. Or someone took it down. Nobody knows.'] },
    { name: 'Savita', job: 'sells kokum sherbet at the gate', outfit: 'sari', top: 0x7a2a6a, bottom: 0x7a2a6a, hair: 'bun', skin: 2, prop: 'basket', hint: 'kind', workAt: near(20, 9),
      lines: ['Kokum sherbet, patrao! Cold cold. Long drive from Mollem, no?', 'On Mahashivratri the whole forest fills up. Bhajans all night, lamps everywhere.', 'Take your chappals off before the steps. The stone is cool, nice on the feet.'] },
    { name: 'Anant', job: 'guide, Tambdi Surla waterfall trail', outfit: 'tee', top: 0x3a6a3a, bottom: 0x2b2b33, hair: 'cap', skin: 2, prop: 'bag', hint: 'chatty', workAt: near(-14, -10),
      lines: ['The waterfall is two and a half kilometres in, patrao, through the forest. Go early, before the heat.', 'Leeches in the monsoon, aga! Salt in your socks, that is the trick.', 'Walk soft. Sometimes you see a gaur on the trail. Big like a tempo!'] },
    { name: 'Dr. Menezes', job: 'birdwatcher, Bhagwan Mahavir sanctuary', outfit: 'shirt', top: 0x8a9a6a, bottom: 0x5a5a4a, hair: 'bald', skin: 1, prop: 'phone', old: true, hint: 'vague', workAt: near(-4, 13),
      lines: ['Shh, patrao. A Malabar trogon, there, in that tree. Red belly. Don\'t move.', 'Hornbills come here in the mornings. You hear the wings before you see them.', 'Thirty years I come to this temple. The birds, the stone, the quiet. Best place in Goa.'] },
  ];
  return { group, cast };
}
