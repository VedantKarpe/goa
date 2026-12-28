// Monsoon mist hanging on the hills round the Mahadev temple of Tambdi Surla (the user's picture from above, 26 Dec 2026):
// long soft banks lying along the slopes, a kilometre and more away, drifting slowly, dark with the sky at night. They
// belong to the far land's own scene (world/horizon.ts): the game's camera sees no further than a kilometre.
import * as THREE from 'three';
import type { Ground } from '../world/data';
import { mistTexture } from '../world/dudhsagarFalls';
import { LIGHT } from '../world/look';

const hsh = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };

export function hillMist(g: Ground, x0: number, z0: number): { group: THREE.Group; update(time: number, px: number, pz: number, lit: number): void } {
  const group = new THREE.Group(), tex = mistTexture(), h0 = g.heightAt(x0, z0), want = LIGHT ? 14 : 30, W = g.d.W * 20, H = g.d.H * 20; group.name = 'mist on the hills';
  const banks: { s: THREE.Sprite; x: number; y: number; z: number; r: number; k: number; a: number }[] = [];
  for (let i = 0; i < 900 && banks.length < want; i++) {
    const a = hsh(i * 1.31 + 4) * 6.283, d = 750 + 2100 * Math.sqrt(hsh(i * 2.17 + 9)), x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d; if (x < 60 || z < 60 || x > W - 60 || z > H - 60) continue;
    const h = g.heightAt(x, z), up = (h - h0) / d; if (up < 0.075 || banks.some(b => Math.hypot(b.x - x, b.z - z) < 210)) continue;   // (only on slopes that stand up behind the trees)
    const k = hsh(i * 3.3), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0, rotation: (hsh(i * 5.7) - 0.5) * 0.5 }));
    s.renderOrder = 4; s.name = 'mist'; banks.push({ s, x, y: h + 34 + 40 * k, z, r: 90 + d * (0.045 + 0.05 * k), k, a: 0.42 + 0.3 * hsh(i * 7.1) }); group.add(s);
  }
  // and the cloud lying along the ridge of the Ghats beyond them, to the east and south
  for (let i = 0, n = LIGHT ? 9 : 16; i < n; i++) {
    const a = (-1.9 + 3.1 * (i + 0.5 * hsh(i * 3.9)) / n), d = 3300 + 1500 * hsh(i * 2.3 + 1), k = hsh(i * 4.7 + 2), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0, rotation: (k - 0.5) * 0.3 }));
    s.renderOrder = 3; s.name = 'mist'; banks.push({ s, x: x0 + Math.cos(a) * d, y: h0 + d * (0.085 + 0.075 * k), z: z0 - Math.sin(a) * d, r: 420 + 260 * k, k, a: 0.6 + 0.3 * hsh(i * 7.7) }); group.add(s);
  }
  return { group, update(t, px, pz, lit) {
    group.visible = Math.hypot(px - x0, pz - z0) < 700; if (!group.visible) return;
    for (const b of banks) {
      const w = Math.sin(t * 0.02 + b.k * 40), v = 0.75 + 0.25 * Math.sin(t * 0.05 + b.k * 90);
      b.s.position.set(b.x + w * 45, b.y + 8 * Math.sin(t * 0.03 + b.k * 17), b.z + w * 22); b.s.scale.set(b.r * 2.7, b.r * 0.85, 1);
      const m = b.s.material as THREE.SpriteMaterial; m.color.setRGB(0.74 * lit, 0.77 * lit, 0.80 * lit); m.opacity = b.a * v;
    }
  } };
}
