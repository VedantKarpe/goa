// Salaulim Dam, Sanguem (a day trip): the earth dam is in the ground itself (its real outline from OpenStreetMap and
// the elevation data, with its road on top); this adds the spillway at its north end with white water spilling down its steps, picnic
// mats and a bhaji stall by the lake, and the dam's own people: the watchman, a picnicking family, a fisherman, the
// stall aunty, a birdwatcher and a schoolboy on his cycle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { damOutline, damAt } from './selaulimSpot';
import { T, WATER_Y } from '../world/data';
import type { AreaContext, AreaInstance } from './types';
import type { Cast } from '../entities/cast';

function tint(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g;
}

export function build(ctx: AreaContext): AreaInstance {
  const group = new THREE.Group(); group.name = 'selaulim';
  const out = damOutline(ctx.d), c = damAt(ctx.d); if (!out || !c) return { group };
  const parts: THREE.BufferGeometry[] = [];
  // the embankment: a long earth bank along the dam's length (the outline OSM gives is the whole dam area), its
  // crest level with the hills it joins at both ends
  const [a0, b0] = (() => { let best = 0, pa = out[0], pb = out[1]; for (const p of out) for (const q of out) { const dd = Math.hypot(p[0] - q[0], p[1] - q[1]); if (dd > best) { best = dd; pa = p; pb = q; } } return [pa, pb]; })();
  // (the bank itself is already in the ground: the elevation data shows the earth dam, with its road on top)
  const north = a0[1] < b0[1] ? a0 : b0;
  // the round ("duckbill") spillway, where it really is (measured on satellite imagery: OSM does not have it): a
  // horseshoe-shaped concrete rim standing in the lake, joined to the dam by a bridge. The lake pours over the round rim
  // into the middle all the way round, and runs out through a chute under the dam.
  const [clat, clon] = ctx.d.centre, kx = 111320 * Math.cos((ctx.d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
  const w = (la: number, lo: number): [number, number] => [(lo - clon) * kx + ctx.d.W * T / 2, (clat - la) * ky + ctx.d.H * T / 2];
  const [jx, jz] = w(15.212669, 74.178743), [ex, ez] = w(15.212576, 74.179119);   // the dam joint, the round end
  const ax = Math.atan2(ez - jz, ex - jx), ux = Math.cos(ax), uz = Math.sin(ax), vx = -uz, vz = ux;
  const len = Math.hypot(ex - jx, ez - jz), R = 15, cx0 = ex - ux * R, cz0 = ez - uz * R;   // the round end's middle
  const rim = WATER_Y + 2.6, floor = WATER_Y - 4, inside = WATER_Y + 0.15,   // the lake is one flat sheet at WATER_Y, so the inside sits just above it
  deck = Math.max(rim + 3, ctx.g.heightAt(jx, jz));
  const P = (along: number, side: number): [number, number] => [jx + ux * along + vx * side, jz + uz * along + vz * side];
  // the rim's path: down one side, round the end, back up the other (a horseshoe open towards the dam)
  const path: [number, number][] = [];
  for (let t = 0; t <= len - R; t += 2) path.push(P(t, -R));
  for (let k = 0; k <= 24; k++) { const a = -Math.PI / 2 + Math.PI * k / 24; path.push([cx0 + Math.cos(ax + a) * R, cz0 + Math.sin(ax + a) * R]); }
  for (let t = len - R; t >= 0; t -= 2) path.push(P(t, R));
  const wall = (x: number, z: number, x2: number, z2: number, y0: number, y1: number, th: number, col: number) => { const L = Math.hypot(x2 - x, z2 - z); if (L < 0.01) return; parts.push(tint(new THREE.BoxGeometry(L + th * 0.6, y1 - y0, th).rotateY(-Math.atan2(z2 - z, x2 - x)).translate((x + x2) / 2, (y0 + y1) / 2, (z + z2) / 2), col)); };
  for (let i = 1; i < path.length; i++) wall(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], floor, rim, 1.4, 0xcfcac0);
  // the inside: a floor deep below the lake, sloping down to the chute under the dam
  const inner = new THREE.Shape(path.map(([x, z]) => new THREE.Vector2(x, -z)));
  parts.push(tint(new THREE.ShapeGeometry(inner).rotateX(-Math.PI / 2).translate(0, inside - 0.05, 0), 0x8a8a84));
  // the bridge across the open end, level with the dam road, with railings
  const [b1x, b1z] = P(1, -R - 3), [b2x, b2z] = P(1, R + 3);
  wall(b1x, b1z, b2x, b2z, deck - 0.8, deck, 6, 0x9a968c);
  for (const s2 of [-2.7, 2.7]) { const [r1x, r1z] = P(1 + s2, -R - 3), [r2x, r2z] = P(1 + s2, R + 3); wall(r1x, r1z, r2x, r2z, deck, deck + 1.1, 0.3, 0xf2f0e8); }
  for (const sd of [-R, R]) { const [px1, pz1] = P(1, sd); parts.push(tint(new THREE.BoxGeometry(2, deck - floor, 2).translate(px1, (deck + floor) / 2, pz1), 0xb8b4aa)); }
  // the water: a white curtain pouring over the rim all the way round, and foam in the middle
  const tex = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const g = cv.getContext('2d')!; g.fillStyle = '#eef8ff'; g.fillRect(0, 0, 64, 256); for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(140,185,215,${Math.random() * 0.6})`; g.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 4, 12 + Math.random() * 30); } const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 1); return t; })();
  const fallMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
  const cpos: number[] = [], cuv: number[] = [], cidx: number[] = [];
  let run = 0;
  for (let i = 0; i < path.length; i++) {
    if (i) run += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    const [x, z] = path[i], mx = (cx0 + jx + ux * (len - R) / 2) / 2, mz = (cz0 + jz + uz * (len - R) / 2) / 2;
    const dx = mx - x, dz = mz - z, dl = Math.hypot(dx, dz) || 1, inX = x + dx / dl * 2.5, inZ = z + dz / dl * 2.5;   // falls a little inwards
    cpos.push(x, rim + 0.05, z, inX, inside + 0.1, inZ); cuv.push(run / 12, 0, run / 12, 1);
    if (i) { const k = i * 2; cidx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const curtain = new THREE.BufferGeometry(); curtain.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3)); curtain.setAttribute('uv', new THREE.Float32BufferAttribute(cuv, 2)); curtain.setIndex(cidx);
  group.add(new THREE.Mesh(curtain, fallMat));
  const churn = tex.clone(); churn.repeat.set(3, 3); churn.needsUpdate = true;
  const churnMat = new THREE.MeshBasicMaterial({ map: churn, color: 0xbfe2ee, transparent: true, opacity: 0.95 });
  const foam = new THREE.Mesh(new THREE.ShapeGeometry(inner).rotateX(-Math.PI / 2).translate(0, inside + 0.05, 0), churnMat);
  group.add(foam);
  // picnic mats and a bhaji stall on the grass by the lake end of the dam
  const south = north === a0 ? b0 : a0, px = south[0] + 30, pz = south[1] + 10, py = ctx.g.heightAt(px, pz);
  for (const [dx, dz, col] of [[0, 0, 0xd8443a], [6, 4, 0x2f7fc0], [-5, 6, 0xf2c230]] as [number, number, number][]) parts.push(tint(new THREE.BoxGeometry(3, 0.06, 2).translate(px + dx, py + 0.05, pz + dz), col));
  parts.push(tint(new THREE.BoxGeometry(3, 1.1, 1.4).translate(px + 12, py + 0.55, pz - 4), 0x8a5a3a), tint(new THREE.BoxGeometry(3.6, 0.12, 2.2).translate(px + 12, py + 2.4, pz - 4), 0xe07a30));
  for (const s of [-1, 1]) parts.push(tint(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5).translate(px + 12 + 1.6 * s, py + 1.2, pz - 3), 0x6a4e2a));
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true })); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);

  const at = (x: number, z: number) => ({ x, z });
  const mid = { x: (a0[0] + b0[0]) / 2, z: (a0[1] + b0[1]) / 2 };
  const cast: Cast[] = [
    { name: 'Govind', job: 'dam watchman', outfit: 'shirt', top: 0x8a9a6a, bottom: 0x4a4a3a, hair: 'cap', skin: 2, prop: 'none', hint: 'precise', workAt: at(mid.x, mid.z),
      lines: ['This dam gives water to half of South Goa, patrao. Margao, Vasco, all drink from here.', 'In the monsoon the spillway roars like the sea. People come from Panjim just to see it.', 'No swimming, no climbing on the steps. I have to blow my whistle ten times a day.'] },
    { name: 'Mr. Naik', job: 'father on a family picnic', outfit: 'tee', top: 0x2f7fc0, bottom: 0xd8c8a0, hair: 'black', skin: 1, prop: 'phone', hint: 'chatty', workAt: at(px + 2, pz + 2),
      lines: ['Sunday picnic, every year same place! My wife makes the best chicken xacuti, ask anyone.', 'Kids, don\'t go near the water! ...They never listen. Like me at their age.', 'From Margao we came. One hour drive, but see this view, worth it, no?'] },
    { name: 'Babuso', job: 'fisherman on the lake', outfit: 'tee', top: 0xa05a3a, bottom: 0x3a4a5a, hair: 'grey', skin: 2, prop: 'none', old: true, hint: 'kind', workAt: at(south[0] - 25, south[1] + 25),
      lines: ['Rohu and catla in this lake, big big ones. Patience is the bait, patrao.', 'Before the dam, this was all fields and my grandfather\'s village. Now it\'s under the water.', 'Early morning the mist sits on the water like a blanket. Come one day at six.'] },
    { name: 'Sunanda', job: 'bhaji and chai stall', outfit: 'sari', top: 0xe07a30, bottom: 0xe07a30, hair: 'bun', skin: 2, prop: 'none', hint: 'chatty', workAt: at(px + 12, pz - 2),
      lines: ['Mirchi bhaji, hot hot! Chai ten rupees. After the walk on the dam, you need it.', 'Monsoon is my best season. Everybody comes for the spillway and everybody gets wet and hungry!', 'Take one bhaji for your mother also. Pay later, I trust Sanguem children.'] },
    { name: 'Dr. Priya', job: 'birdwatcher', outfit: 'shirt', top: 0x5a7a4a, bottom: 0x6a5a4a, hair: 'black', skin: 1, prop: 'bag', hint: 'precise', workAt: at(south[0] + 10, south[1] + 40),
      lines: ['Shh! A kingfisher, there on the branch. Blue like a gemstone.', 'Hornbills come down from the ghats in the morning. You hear their wings before you see them.', 'Write down every bird you see today. Science starts with a notebook.'] },
    { name: 'Rohan', job: 'schoolboy on a cycle', outfit: 'tee', top: 0xf6f2e8, bottom: 0x2b3a6a, hair: 'black', skin: 2, prop: 'none', kid: true, hint: 'chatty', workAt: at(a0[0] + (b0[0] - a0[0]) * 0.3, a0[1] + (b0[1] - a0[1]) * 0.3),
      lines: ['Race you to the end of the dam! ...Okay, okay, you walk, I cycle.', 'My papa says in monsoon the water comes over the spillway like milk.', 'You are from Panjim? Big city! Here we have more cows than cars.'] },
  ];
  return { group, cast, update: (dt, time) => { tex.offset.y -= dt * 1.2; churn.offset.set(Math.sin(time * 0.7) * 0.2, -time * 0.25); } };
}
