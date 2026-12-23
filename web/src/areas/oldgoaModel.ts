// Puts one of Old Goa's sights in the world: its Blender model (downloaded the first time you come near), standing on
// the ground before its front door.
import * as THREE from 'three';
import type { AreaContext, AreaInstance } from './types';
import type { Cast } from '../entities/cast';
import { loadModel } from '../world/models';
import { oldGoaSites, type SiteId } from './oldgoaSites';

/** Adds the sight's model to the group; if it can't be downloaded, `fallback` draws the simple one. */
export function addSite(ctx: AreaContext, group: THREE.Group, id: SiteId, fallback?: () => void): void {
  const s = oldGoaSites(ctx.d).find(q => q.id === id); if (!s) return;
  loadModel(id).then(m => {
    if (!m) return fallback?.();
    m.position.set(s.x, ctx.g.heightAt(s.front.x, s.front.z), s.z); m.traverse(o => { o.castShadow = o.receiveShadow = true; }); m.name = id; group.add(m);
  }).catch(e => { console.warn(id, 'model', e); fallback?.(); });
}

/** St Cajetan and St Augustine: each an area of its own, with its own people. */
export function build(ctx: AreaContext, id: 'stcajetan' | 'staugustine'): AreaInstance {
  const group = new THREE.Group(); group.name = id;
  const s = oldGoaSites(ctx.d).find(q => q.id === id); if (!s) return { group };
  addSite(ctx, group, id);
  const at = (e: number, n: number) => ({ x: s.x + e, z: s.z - n });   // metres east and north of the model's origin
  const cast: Cast[] = id === 'stcajetan' ? [
    { name: 'Brother Savio', job: 'student priest at St Cajetan', outfit: 'cassock', top: 0xf2efe6, bottom: 0xf2efe6, hair: 'black', skin: 1, prop: 'paper', hint: 'kind', workAt: at(-34, -12),
      lines: ['Italian friars built this one, patrao. They were thinking of St Peter\'s in Rome, only smaller.', 'Look up when you go in. The whole dome is standing on four big pillars.', 'I have an exam tomorrow and I am standing here talking. Aay deva.'] },
    { name: 'Bostiao', job: 'gardener at the Pastoral Institute', outfit: 'shirt', top: 0x5a8a5a, bottom: 0x4a4238, hair: 'grey', skin: 2, prop: 'none', old: true, hint: 'grumpy', workAt: at(-30, -22),
      lines: ['Walk on the path, no? I only cut the grass this morning.', 'Tourists go to the big churches and turn back. Good. Here it is quiet.', 'The white paint goes green every monsoon. Every year we start again.'] },
  ] : [
    { name: 'Prakash', job: 'watchman at the St Augustine ruins', outfit: 'shirt', top: 0x8a7a5a, bottom: 0x4a4238, hair: 'black', skin: 2, prop: 'none', hint: 'precise', workAt: at(16, -8),
      lines: ['No climbing on the walls, patrao. They are older than both of us together.', 'There were two towers like this one. This is what is left.', 'Its bell is not lost. It rings in the big white church in Panjim now.'] },
    { name: 'Ishita', job: 'art student drawing the tower', outfit: 'tee', top: 0xd8a03a, bottom: 0x33363e, hair: 'black', skin: 1, prop: 'paper', hint: 'chatty', workAt: at(26, -16),
      lines: ['Third sketch today. The tower keeps changing colour with the sun!', 'Red stone in the morning, orange in the evening. I am running out of orange.', 'Shhh, listen. No scooters, no music. Only parrots.'] },
  ];
  return { group, cast };
}
