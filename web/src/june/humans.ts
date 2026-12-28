// People made with MakeHuman's free (CC0) bodies, skins, hair and some clothes, posed and dressed in Blender (tools/people); the kurtis, frock and
// saree are our own, draped as cloth. Their prints are drawn here.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { unzip } from './unzip';

const FILES = import.meta.glob('./models/s*.glbz', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

type Pen = CanvasRenderingContext2D;
function cloth(w: number, h: number, draw: (x: Pen) => void, u: number, v: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true })!; draw(x); const d = x.getImageData(0, 0, w, h); let s = 7;
  for (let i = 0; i < w * h; i++) { s = (s * 16807) % 2147483647; const k = 0.9 + 0.1 * (((i % w) >> 1) + (Math.floor(i / w) >> 1) & 1) + (s / 2147483647 - 0.5) * 0.06; for (let q = 0; q < 3; q++) d.data[i * 4 + q] *= k; } x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(u, v); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
const flower = (x: Pen, X: number, Y: number, r: number, petal: string, heart: string, leaf?: string) => { x.save(); x.translate(X, Y); if (leaf) { x.fillStyle = leaf; for (const s of [1, -1]) { x.beginPath(); x.ellipse(s * r * 0.75, r * 1.15, r * 0.75, r * 0.26, s * -0.6, 0, 7); x.fill(); } } x.fillStyle = petal; for (let q = 0; q < 6; q++) { x.rotate(Math.PI / 3); x.beginPath(); x.ellipse(0, -r * 0.62, r * 0.29, r * 0.5, 0, 0, 7); x.fill(); } x.fillStyle = heart; x.beginPath(); x.arc(0, 0, r * 0.23, 0, 7); x.fill(); x.restore(); };
const sprigs = (ground: string, petal: string, leaf: string, r: number, n: number) => (x: Pen) => { x.fillStyle = ground; x.fillRect(0, 0, 512, 512); const g = 512 / n; for (let j = 0; j < n; j++) for (let i = -1; i <= n; i++) flower(x, (i + (j % 2) / 2 + 0.25) * g, (j + 0.45) * g, r, petal, ground, leaf); };
/** Gold-woven edge: `along` is the way it runs, from a to b across. */
const border = (x: Pen, y0: number, y1: number, w: number) => { x.fillStyle = '#1f5a3c'; x.fillRect(0, y0, w, y1 - y0); x.fillStyle = '#d6ae55'; x.fillRect(0, y0, w, 5); x.fillRect(0, y1 - 5, w, 5); const m = (y0 + y1) / 2, h = (y1 - y0) * 0.26; for (let i = 0; i < w; i += h * 2.4) { x.beginPath(); x.moveTo(i, m); x.lineTo(i + h, m - h); x.lineTo(i + h * 2, m); x.lineTo(i + h, m + h); x.fill(); } };
const PRINT: Record<string, () => THREE.Texture> = {
  p1_kurti: () => cloth(512, 512, sprigs('#8d1f42', '#ecd49a', '#c98a3a', 18, 4), 3.2, 3.2), p6_kurti: () => cloth(512, 512, sprigs('#1f6a70', '#e9e2c8', '#8fc0a8', 13, 6), 3.4, 3.4), p8_frock: () => cloth(512, 512, sprigs('#cf9a35', '#fbf3df', '#8d9a4a', 26, 4), 2.6, 2.6),
  p12_kurti: () => cloth(512, 512, sprigs('#b8487a', '#fbe3c2', '#7d9a5a', 15, 5), 3.3, 3.3), p17_frock: () => cloth(512, 512, sprigs('#3d6b4a', '#f0d9a0', '#7fa06a', 20, 5), 2.8, 2.8),
  p11_saree: () => cloth(256, 1024, x => { x.fillStyle = '#dcd8cc'; x.fillRect(0, 0, 256, 1024); for (let j = 0; j < 14; j++) for (const q of [0, 128, 256]) flower(x, q + (j % 2) * 64, 30 + j * 64, 7, '#35588c', '#dcd8cc'); border(x, 944, 1024, 256); }, 1 / 0.2095, 1),
  p11_pallu: () => cloth(512, 1024, x => { x.fillStyle = '#dcd8cc'; x.fillRect(0, 0, 512, 1024); for (let j = 0; j < 14; j++) for (let i = 1; i < 6; i++) flower(x, i * 85 + (j % 2) * 30 - 15, 150 + j * 64, 9, '#35588c', '#dcd8cc'); border(x, 0, 90, 512); x.save(); x.rotate(Math.PI / 2); border(x, -52, 0, 1024); border(x, -512, -460, 1024); x.restore(); }, 1, 1),
  p2_saree: () => cloth(256, 1024, x => { x.fillStyle = '#b9602a'; x.fillRect(0, 0, 256, 1024); for (let j = 0; j < 14; j++) for (const q of [0, 128, 256]) flower(x, q + (j % 2) * 64, 30 + j * 64, 9, '#e3b765', '#7d2f18'); border(x, 944, 1024, 256); }, 1 / 0.2095, 1),
  p2_pallu: () => cloth(512, 1024, x => { x.fillStyle = '#b9602a'; x.fillRect(0, 0, 512, 1024); for (let j = 0; j < 14; j++) for (let i = 1; i < 6; i++) flower(x, i * 85 + (j % 2) * 30 - 15, 150 + j * 64, 11, '#e3b765', '#7d2f18'); border(x, 0, 90, 512); x.save(); x.rotate(Math.PI / 2); border(x, -52, 0, 1024); border(x, -512, -460, 1024); x.restore(); }, 1, 1),
};
const coming = new Map<number, Promise<ArrayBuffer>>();
/** Starts the download of one, if it isn't under way. */
export const fetchHuman = (i: number) => coming.get(i) ?? coming.set(i, unzip(FILES[`./models/s${i}.glbz`])).get(i)!;
/** Corners kept as whole numbers (tools/people/pack.py), back in metres. */
function open(m: THREE.Mesh) { const g = m.geometry, u = m.userData as { at: number[]; s: number; uv: number }; for (const [k, f, d] of [['position', u.s, u.at], ['normal', 1, [0, 0, 0]], ['uv', u.uv, [0, 0]]] as const) { const a = g.attributes[k]; if (!a) continue; const s = a.itemSize, v = new Float32Array(a.count * s); for (let i = 0; i < a.count; i++) for (let j = 0; j < s; j++) v[i * s + j] = a.getComponent(i, j) * f + d[j]; g.setAttribute(k, new THREE.BufferAttribute(v, s)); } g.computeBoundingBox(); g.computeBoundingSphere(); }
export async function human(i: number): Promise<THREE.Group> {
  const g = (await new GLTFLoader().parseAsync(await fetchHuman(i), '')).scene; coming.delete(i); g.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; open(m); m.castShadow = m.receiveShadow = true; const s = m.material as THREE.MeshStandardMaterial, k = s.name; s.metalness = 0; if (s.map) s.map.anisotropy = 16;
    if (/hair|plait|brow|lash/.test(k)) { s.transparent = false; s.depthWrite = true; s.alphaTest = /brow|lash/.test(k) ? 0.3 : 0.45; s.side = THREE.DoubleSide; m.userData.noAO = true; if (/hair|plait/.test(k)) { s.roughness = 0.62; s.envMapIntensity = 0.6; } if (/lash/.test(k)) m.castShadow = false; }
    if (/^p(11|14)_/.test(k) && /hair|bun|plait|brow/.test(k)) s.color.setScalar(/bun/.test(k) ? 0.12 : 3.4);   // (grey with age)
    if (/skin/.test(k)) { s.color.setRGB(1.12, 1.24, 1.3); s.roughness = 0.55; }
    if (/eyes/.test(k)) { s.transparent = false; s.depthWrite = true; s.alphaTest = 0.5; s.roughness = 0.12; }
    if (/shirt|trousers|kurti|frock|saree|pallu|blouse|leggings/.test(k)) { s.side = THREE.DoubleSide; if (PRINT[k]) { s.color.set(0xffffff); s.map = PRINT[k](); } } });
  g.rotation.y = Math.PI / 2; const h = new THREE.Group(); h.add(g); return h;
}
