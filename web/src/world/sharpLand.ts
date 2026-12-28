// From high up, the pieces of Goa round the one being played, as sharp as its own overview: each piece's map picture
// (data/goa/map/rRcC.jpg, 10 m a pixel: fields, water, houses, every road) laid over the far land's hills on a 200 m grid.
// Only the pieces within about 8 km are kept, so a few pictures at a time; further out the far land's own picture of all
// of Goa (40 m a pixel) shows.
import * as THREE from 'three';
import { withCanopy, seaTone, satLand, withHillWood } from './canopy';
import { satTexture } from './terrain';
import { T, type PanjimData } from './data';

interface Piece { key: string; r: number; c: number; W: number; H: number }

export class SharpLand {
  group = new THREE.Group();
  private pieces: Piece[] = [];
  private live = new Map<string, THREE.Mesh>();
  private loading = new Set<string>();

  /** `mats`: the far land's materials, darkened at night (lightHorizon); the pictures' join them while they are shown. */
  constructor(private d: PanjimData, private heightAt: (x: number, z: number) => number, private mats: THREE.Material[] = []) {
    this.group.name = 'sharp land';
    if (new URLSearchParams(location.search).get('map')) return;   // a day trip is not on the Goa grid
    fetch(`${import.meta.env.BASE_URL}data/goa/index.json`).then(r => (r.ok ? r.json() : [])).then(p => { this.pieces = p; }).catch(() => {});
  }

  /** A few times a second: the pieces within `reach` metres while `on` (flying high), the rest dropped. */
  update(px: number, pz: number, on: boolean, reach = 8000) {
    const here = this.d.piece ?? { r: 0, c: 0 }, PW = this.d.W * T, PH = this.d.H * T;
    for (const p of this.pieces) {
      if (p.r === here.r && p.c === here.c) continue;   // this piece has its own overview
      const ox = (p.c - here.c) * PW, oz = (here.r - p.r) * PH;
      const dd = Math.hypot(Math.max(ox - px, 0, px - ox - PW), Math.max(oz - pz, 0, pz - oz - PH));
      const m = this.live.get(p.key);
      if (on && dd < reach && !m && !this.loading.has(p.key)) this.load(p, ox, oz);
      else if (m && (!on || dd > reach + 3000)) { const mi = this.mats.indexOf(m.material as THREE.Material); if (mi >= 0) this.mats.splice(mi, 1); this.group.remove(m); m.geometry.dispose(); (m.material as THREE.MeshBasicMaterial).map?.dispose(); (m.material as THREE.Material).dispose(); this.live.delete(p.key); }
    }
    this.group.visible = on;
  }

  private load(p: Piece, ox: number, oz: number) {
    this.loading.add(p.key);
    const img = new Image();
    img.onload = () => {
      this.loading.delete(p.key);
      const S = 10, nx = Math.floor(p.W / S) + 1, ny = Math.floor(p.H / S) + 1, pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), idx: number[] = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const lx = Math.min(p.W, i * S) * T, lz = Math.min(p.H, j * S) * T, k = j * nx + i;
        pos[k * 3] = ox + lx; pos[k * 3 + 1] = this.heightAt(ox + lx, oz + lz) + 3; pos[k * 3 + 2] = oz + lz;
        uv[k * 2] = lx / (p.W * T); uv[k * 2 + 1] = 1 - lz / (p.H * T);
      }
      for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
      const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16; tex.needsUpdate = true;
      const mt = new THREE.MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false });
      const st = satTexture(p.key);   // the piece's satellite colours, as its own overview has them
      mt.onBeforeCompile = sh => { satLand(sh, st.tex, st.on); withCanopy(sh); seaTone(sh); withHillWood(sh); }; mt.customProgramCacheKey = () => 'sharp-sat';   // the woods with their crowns
      const m = new THREE.Mesh(geo, mt);
      m.frustumCulled = false; m.renderOrder = 2; m.name = 'sharp ' + p.key;   // over the coarse far land (its coarser hills poked through)
      this.live.set(p.key, m); this.group.add(m); this.mats.push(m.material as THREE.Material);
    };
    img.onerror = () => this.loading.delete(p.key);
    img.src = `${import.meta.env.BASE_URL}data/goa/map/${p.key}.jpg`;
  }
}
