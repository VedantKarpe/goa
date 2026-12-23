// Fort Aguada: the fort on the hill (the court with its cistern and the old lighthouse) and the lower fort in the surf at
// Sinquerim, two Blender models from the user's photographs (tools/blender_aguada{upper,lower}.py), and the people there.
// Where they stand, what is under your feet and the walls are in aguadaGround.ts.
import * as THREE from 'three';
import type { AreaContext, AreaInstance } from './types';
import type { Cast } from '../entities/cast';
import { loadModel } from '../world/models';
import { clearModel } from '../world/facade';
import { fortOf } from './aguadaGround';

/** The strip of trodden red earth behind the sea walls: it closes the ground up to the wall. */
function apron(ctx: AreaContext): THREE.Mesh {
  const line = fortOf(ctx.d)!.landEdge(), pos: number[] = [], col: number[] = [], idx: number[] = [], S = [-0.5, 1.6, 3.6, 5.4, 7.6];
  const pts: [number, number, number][] = [];
  for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let k = i === 1 ? 0 : 1; k <= n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n]); }
  const earth = new THREE.Color(0x7a4a34), dark = new THREE.Color(0x5a4030), grass = new THREE.Color(0x3a4a22), c = new THREE.Color();
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    S.forEach((s, k) => {
      const X = p[0] - nx * s, Z = p[1] - nz * s, w = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453, r = w - Math.floor(w), h = ctx.g.heightAt(X, Z);
      pos.push(X, k === 0 ? p[2] - 0.3 : k === S.length - 1 ? h - 0.25 : h + 0.05, Z);
      c.copy(k < 3 ? earth : k === 3 ? dark : grass).multiplyScalar(0.85 + r * 0.3); col.push(c.r, c.g, c.b);
      if (i && k) { const n = S.length, q = i * n + k; idx.push(q - n - 1, q - 1, q - n, q - n, q - 1, q); }
    });
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const nrm = g.attributes.normal; for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) < 0) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
  const m = new THREE.Mesh(g, clearModel(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0)); m.receiveShadow = true; return m;
}

export function build(ctx: AreaContext, which: 'upper' | 'lower'): AreaInstance {
  const f = fortOf(ctx.d)!, group = new THREE.Group(), up = which === 'upper', x = up ? f.ux : f.lx, z = up ? f.uz : f.lz;
  loadModel(up ? 'aguadaupper' : 'aguadalower').then(m => { if (!m) return; m.position.set(x, 0, z); m.traverse(o => { o.castShadow = o.receiveShadow = true; }); m.name = 'aguada ' + which; group.add(m); }).catch(e => console.warn('fort aguada', e));
  if (!up) group.add(apron(ctx));
  const at = (e: number, n: number) => ({ x: x + e, z: z - n });
  const cast: Cast[] = up ? [
    { name: 'Mr. Pednekar', job: 'watchman at Fort Aguada', outfit: 'shirt', top: 0x8a7a5a, bottom: 0x3a3a40, hair: 'cap', skin: 2, prop: 'none', old: true, hint: 'precise', workAt: at(-3, -11),
      lines: ['Agua means water, patrao. Ships stopped here to fill up before the long road home.', 'Under that red roof is one big tank, cut into the hill.', 'The old lighthouse is closed for climbing. Look from here, the view is free.'] },
    { name: 'Tanvi', job: 'college student from Mapusa', outfit: 'tee', top: 0x3a7a9a, bottom: 0x33363e, hair: 'black', skin: 1, prop: 'phone', hint: 'chatty', workAt: at(-52, 12),
      lines: ['Our whole class came on bikes. Half of them are still looking for parking!', 'No shade anywhere in this fort. Bring a cap next time, no?', 'You can see the ships waiting for Mormugao from the wall.'] },
    { name: 'Sebastiao', job: 'sells kokum soda at the fort gate', outfit: 'shirt', top: 0xa85a3a, bottom: 0x4a4238, hair: 'grey', skin: 2, prop: 'none', hint: 'kind', workAt: at(52, -4),
      lines: ['Cold kokum, patrao! After the fort everybody comes to me.', 'That ditch was always dry. No water in it, no crocodiles, nothing.', 'Come before four. After that the buses arrive.'] },
  ] : [
    { name: 'Agnelo', job: 'fisherman at Sinquerim', outfit: 'tee', top: 0x4a7a6a, bottom: 0x5a4a3a, hair: 'grey', skin: 2, prop: 'none', old: true, hint: 'grumpy', workAt: at(-1, 7.6),
      lines: ['Stand back when the big ones come. The sea jumps this wall in the monsoon.', 'Good fish near these stones. But the line gets stuck, every time.', 'My grandfather sat on this same wall. Same fish also, I think.'] },
    { name: 'Priya', job: 'visitor from Pune', outfit: 'frock', top: 0xc85a7a, bottom: 0xc85a7a, hair: 'black', skin: 1, prop: 'phone', hint: 'chatty', workAt: at(22, -34),
      lines: ['One photo, please? With the waves behind. Wait, wait... now!', 'I walked all the way from Candolim on the sand.', 'Sunset from this round place is the best in Goa. I am telling you.'] },
  ];
  return { group, cast };
}
