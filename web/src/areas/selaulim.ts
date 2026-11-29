// Salaulim Dam, Sanguem (a day trip): the earth dam is in the ground itself (its real outline from OpenStreetMap and
// the elevation data, with its road on top); this adds the spillway at its north end with white water spilling down its steps, picnic
// mats and a bhaji stall by the lake, and the dam's own people: the watchman, a picnicking family, a fisherman, the
// stall aunty, a birdwatcher and a schoolboy on his cycle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { damOutline, damAt } from './selaulimSpot';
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
  const ang = Math.atan2(b0[1] - a0[1], b0[0] - a0[0]);
  // (the bank itself is already in the ground: the elevation data shows the earth dam, with its road on top)
  // the spillway at the north end: stepped concrete with water spilling down
  const north = a0[1] < b0[1] ? a0 : b0, sx = north[0], sz = north[1] - 12, crest = ctx.g.heightAt(north[0], north[1]) + 1, fx = Math.cos(ang + Math.PI / 2), fz = Math.sin(ang + Math.PI / 2);
  const steps = 8;
  for (let k = 0; k < steps; k++) parts.push(tint(new THREE.BoxGeometry(40, 1.4, 4).rotateY(-ang).translate(sx - fx * k * 4, crest - k * 1.4, sz - fz * k * 4 - k * 2), 0xc8c4b8));
  const tex = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const g = cv.getContext('2d')!; g.fillStyle = '#e8f4ff'; g.fillRect(0, 0, 64, 256); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(150,190,220,${Math.random() * 0.6})`; g.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 4, 12 + Math.random() * 30); } const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); return t; })();
  const fallMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(38, Math.hypot(steps * 4, steps * 1.4 + steps * 2)), fallMat);
  fall.position.set(sx - fx * steps * 2, crest - steps * 0.7, sz - fz * steps * 2 - steps); fall.rotation.set(-Math.atan2(steps * 1.4, steps * 4) - Math.PI / 2 + 0.3, -ang, 0, 'YXZ'); group.add(fall);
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
      lines: ['This dam gives water to half of South Goa, baba. Margao, Vasco, all drink from here.', 'In the monsoon the spillway roars like the sea. People come from Panjim just to see it.', 'No swimming, no climbing on the steps. I have to blow my whistle ten times a day.'] },
    { name: 'Mr. Naik', job: 'father on a family picnic', outfit: 'tee', top: 0x2f7fc0, bottom: 0xd8c8a0, hair: 'black', skin: 1, prop: 'phone', hint: 'chatty', workAt: at(px + 2, pz + 2),
      lines: ['Sunday picnic, every year same place! My wife makes the best chicken xacuti, ask anyone.', 'Kids, don\'t go near the water! ...They never listen. Like me at their age.', 'From Margao we came. One hour drive, but see this view, worth it, no?'] },
    { name: 'Babuso', job: 'fisherman on the lake', outfit: 'tee', top: 0xa05a3a, bottom: 0x3a4a5a, hair: 'grey', skin: 2, prop: 'none', old: true, hint: 'kind', workAt: at(south[0] - 25, south[1] + 25),
      lines: ['Rohu and catla in this lake, big big ones. Patience is the bait, baba.', 'Before the dam, this was all fields and my grandfather\'s village. Now it\'s under the water.', 'Early morning the mist sits on the water like a blanket. Come one day at six.'] },
    { name: 'Sunanda', job: 'bhaji and chai stall', outfit: 'sari', top: 0xe07a30, bottom: 0xe07a30, hair: 'bun', skin: 2, prop: 'none', hint: 'chatty', workAt: at(px + 12, pz - 2),
      lines: ['Mirchi bhaji, hot hot! Chai ten rupees. After the walk on the dam, you need it.', 'Monsoon is my best season. Everybody comes for the spillway and everybody gets wet and hungry!', 'Take one bhaji for your mother also. Pay later, I trust Sanguem children.'] },
    { name: 'Dr. Priya', job: 'birdwatcher', outfit: 'shirt', top: 0x5a7a4a, bottom: 0x6a5a4a, hair: 'black', skin: 1, prop: 'bag', hint: 'precise', workAt: at(south[0] + 10, south[1] + 40),
      lines: ['Shh! A kingfisher, there on the branch. Blue like a gemstone.', 'Hornbills come down from the ghats in the morning. You hear their wings before you see them.', 'Write down every bird you see today. Science starts with a notebook.'] },
    { name: 'Rohan', job: 'schoolboy on a cycle', outfit: 'tee', top: 0xf6f2e8, bottom: 0x2b3a6a, hair: 'black', skin: 2, prop: 'none', kid: true, hint: 'chatty', workAt: at(a0[0] + (b0[0] - a0[0]) * 0.3, a0[1] + (b0[1] - a0[1]) * 0.3),
      lines: ['Race you to the end of the dam! ...Okay, okay, you walk, I cycle.', 'My papa says in monsoon the water comes over the spillway like milk.', 'You are from Panjim? Big city! Here we have more cows than cars.'] },
  ];
  return { group, cast, update: (dt) => { tex.offset.y -= dt * 0.8; } };
}
