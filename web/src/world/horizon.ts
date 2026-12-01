// The horizon: the real land and sea for a hundred kilometres round the map (Goa, the Arabian Sea, the Western Ghats),
// from the Copernicus heights on a 600 m grid (tools/build_horizon.py). It is drawn first, in a scene of its own with
// the sky, and the game is drawn over it: wherever the game has nothing (past the haze, past the map's edge) the
// far hills and the sea show through, in the same haze.
import * as THREE from 'three';
import { T, type PanjimData } from './data';

interface Far { s: number; w: number; n: number; e: number; nx: number; ny: number; h: number[] }

const SEA = new THREE.Color(0x2b7891), SHORE = new THREE.Color(0xa7a06a), LOW = new THREE.Color(0x6f9450), MID = new THREE.Color(0x527d43), HIGH = new THREE.Color(0x4d6e55);

export async function buildHorizon(d: PanjimData): Promise<THREE.Group | null> {
  let f: Far;
  try { const r = await fetch(`${import.meta.env.BASE_URL}data/horizon.json`); if (!r.ok) return null; f = await r.json(); } catch { return null; }
  const [clat, clon] = d.centre, kx = 111320 * Math.cos(clat * Math.PI / 180), ky = 110540;
  const X = (lo: number) => (lo - clon) * kx + d.W * T / 2, Z = (la: number) => (clat - la) * ky + d.H * T / 2;
  const { nx, ny } = f, dlo = (f.e - f.w) / (nx - 1), dla = (f.n - f.s) / (ny - 1);
  const H = (i: number, j: number) => f.h[Math.max(0, Math.min(ny - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  const pos = new Float32Array(nx * ny * 3), col = new Float32Array(nx * ny * 3), sun = new THREE.Vector3(-0.4, 0.75, 0.5).normalize(), c = new THREE.Color();
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, h = f.h[k], x = X(f.w + i * dlo), z = Z(f.s + j * dla);
    pos[k * 3] = x; pos[k * 3 + 1] = h > 0 ? h : -1; pos[k * 3 + 2] = z;
    // the colour by height, lit by a fixed sun from the slope (the haze does the rest)
    if (h <= 0) c.copy(SEA); else if (h < 8) c.copy(SHORE).lerp(LOW, h / 8); else if (h < 120) c.copy(LOW).lerp(MID, (h - 8) / 112); else c.copy(MID).lerp(HIGH, Math.min(1, (h - 120) / 500));
    if (h > 0) {
      const sx = (H(i + 1, j) - H(i - 1, j)) / (2 * dlo * kx), sz = -(H(i, j + 1) - H(i, j - 1)) / (2 * dla * ky);
      const nrm = new THREE.Vector3(-sx, 1, -sz).normalize(); c.multiplyScalar(0.55 + 0.6 * Math.max(0, nrm.dot(sun)));
    }
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  const idx: number[] = [];
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i, b = a + 1, cc = a + nx, dd = cc + 1; idx.push(a, cc, b, b, cc, dd); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const group = new THREE.Group(); group.name = 'horizon';
  const land = new THREE.Mesh(geo, mat); land.frustumCulled = false; group.add(land);
  // the open sea beyond: one wide sheet, a little under the coast
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600000, 600000).rotateX(-Math.PI / 2).translate(d.W * T / 2, -1.5, d.H * T / 2), new THREE.MeshBasicMaterial({ color: SEA }));
  sea.frustumCulled = false; group.add(sea);
  group.userData.mats = [mat, sea.material];
  // clouds: soft cumulus piled up round the horizon, as over Goa most afternoons (a few painted puffs, drawn once)
  const puff = (seed: number) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d')!;
    let r = seed; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 26; i++) {
      const cx = 40 + rnd() * 176, cy = 70 + rnd() * 30 - Math.abs(cx - 128) * 0.15, rad = 18 + rnd() * 30 * (1 - Math.abs(cx - 128) / 160);
      const gr = x.createRadialGradient(cx, cy - rad * 0.3, rad * 0.1, cx, cy, rad);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(244,240,232,0.8)'); gr.addColorStop(1, 'rgba(230,226,220,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.fill();
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const tex = [1, 2, 3, 4].map(k => puff(k * 7919));
  const cmats: THREE.SpriteMaterial[] = [];
  const cxm = d.W * T / 2, czm = d.H * T / 2;
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2 + Math.sin(i * 12.9) * 0.08, R = 38000 + ((i * 7) % 11) * 3500, w = 9000 + ((i * 13) % 7) * 1800;
    const m = new THREE.SpriteMaterial({ map: tex[i % 4], transparent: true, depthWrite: false, fog: false, opacity: 0.85 }); cmats.push(m);
    const sp = new THREE.Sprite(m); sp.scale.set(w, w * 0.5, 1);
    sp.position.set(cxm + Math.cos(a) * R, 1800 + ((i * 5) % 4) * 500, czm + Math.sin(a) * R); sp.renderOrder = -1; group.add(sp);
  }
  group.userData.clouds = cmats;
  return group;
}

/** Day and night: the far land darkens with the light. */
export function lightHorizon(g: THREE.Group, dark: number) {
  for (const m of g.userData.mats as THREE.MeshBasicMaterial[]) m.color.setScalar(1 - dark * 0.8);
  for (const m of g.userData.clouds as THREE.SpriteMaterial[]) { m.color.setScalar(1 - dark * 0.85); m.opacity = 0.85 - dark * 0.5; }
}
