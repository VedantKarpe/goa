// Surface pictures for the 18th June Road trial, all made in code: colour, bumps and roughness for each material, tiling.
import * as THREE from 'three';
import * as P from './paint';
import Hand from './paint.worker?worker';
export { rng, noise, fbm } from './paint'; const { rng } = P;


export interface Skin { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }
let aniso = 8; export const setAniso = (n: number) => { aniso = n; };
function finish(t: THREE.Texture, srgb: boolean) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
/** `at` gives [height 0..1, r, g, b (as seen, 0..1), roughness] for each point; `metres`: how wide the tile is; `deep`: metres from height 0 to 1. */
/** The surfaces worked out on an earlier visit, kept by the browser (this device only): they take many seconds to make. */
const VERSION = 1, kept = new Map<string, Uint8Array[]>(), fresh = new Map<string, Uint8Array[]>();
const shelf = () => new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('june-surfaces', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
export async function fetchSkins() { try { const db = await shelf(), st = db.transaction('s').objectStore('s'), all = <T>(q: IDBRequest<T>) => new Promise<T>((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }), [k, v] = await Promise.all([all(st.getAllKeys()), all(st.getAll())]); k.forEach((n, i) => kept.set(String(n), v[i])); } catch { /* made again, then */ } }
export async function keepSkins() { if (!fresh.size) return; try { const st = (await shelf()).transaction('s', 'readwrite').objectStore('s'); st.clear(); for (const m of [kept, fresh]) for (const [k, v] of m) if (used.has(k)) st.put(v, k); } catch { /* no room: next time again */ } }
const used = new Set<string>(), short = (r: P.Recipe) => r.slice(0, 3).join(' '), ahead = new Map<string, Uint8Array[]>();   // (no two recipes have the same three numbers)
/** Paints what an earlier visit left none of, `hands` at a time beside the page, before anything asks for it. */
export async function paintAhead(names: Surface[], hands: number) {
  if (kept.size >= names.length) return; const left = [...names];
  await Promise.all(Array.from({ length: hands }, () => new Promise<void>(done => { const w = new Hand(), go = () => { const n = left.shift(); if (n) w.postMessage(n); else { w.terminate(); done(); } }; w.onmessage = e => { ahead.set(e.data[0], e.data[1]); go(); }; w.onerror = () => { w.terminate(); done(); };   /* (then the page paints the rest itself) */ go(); })));
}
function skin(r: P.Recipe): Skin { const [N, metres, deep, at] = r;
  const src = at.toString(); let hs = VERSION; for (let i = 0; i < src.length; i++) hs = Math.imul(hs ^ src.charCodeAt(i), 16777619); const key = `${N} ${metres} ${deep} ${hs >>> 0}`, had = kept.get(key) ?? fresh.get(key) ?? ahead.get(short(r)), t = (d: Uint8Array, s: boolean) => { const q = finish(new THREE.DataTexture(d, N, N, THREE.RGBAFormat), s); q.repeat.set(1 / metres, 1 / metres); return q; }; used.add(key);
  if (had && !kept.has(key)) fresh.set(key, had); if (had) return { map: t(had[0], true), normalMap: t(had[1], false), roughnessMap: t(had[2], false) };
  const [C, M, R] = P.paint(r); fresh.set(key, [C, M, R]); return { map: t(C, true), normalMap: t(M, false), roughnessMap: t(R, false) };
}
export type Surface = 'asphalt' | 'plaster' | 'concrete' | 'pavers' | 'slabs' | 'bark' | 'soil' | 'tiles';
export const asphalt = () => skin(P.asphalt());
export const plaster = () => skin(P.plaster());
export const concrete = () => skin(P.concrete());
export const pavers = () => skin(P.pavers());
export const slabs = () => skin(P.slabs());
export const bark = () => skin(P.bark());
export const soil = () => skin(P.soil());
export const tiles = () => skin(P.tiles());

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
export const fromCanvas = (c: HTMLCanvasElement, srgb = true, wrap = false) => { const t = new THREE.CanvasTexture(c); finish(t, srgb); if (!wrap) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };

/** One sprig of a broad-leaved tree: leaves on a twig, cut out. */
export function sprig(kind: 'broad' | 'fine' = 'broad'): THREE.Texture {
  const N = 512, [, x] = canvas(N, N), r = rng(kind === 'broad' ? 5 : 15); x.clearRect(0, 0, N, N);
  const leaf = (px: number, py: number, a: number, L: number, w: number, l: number) => { x.save(); x.translate(px, py); x.rotate(a); const g = x.createLinearGradient(0, -w, 0, w), h = 84 + r() * 22; g.addColorStop(0, `hsl(${h},${38 + r() * 12}%,${l + 7}%)`); g.addColorStop(0.48, `hsl(${h},40%,${l}%)`); g.addColorStop(0.52, `hsl(${h - 6},42%,${l + 12}%)`); g.addColorStop(1, `hsl(${h + 6},40%,${l - 5}%)`); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * 0.25, -w * 1.15, L * 0.7, -w, L, 0); x.bezierCurveTo(L * 0.7, w, L * 0.25, w * 1.15, 0, 0); x.fill(); x.restore(); };
  x.strokeStyle = '#4a4229'; x.lineCap = 'round';
  const twig = (x0: number, y0: number, a: number, L: number, w: number, n: number, sz: number) => { let px = x0, py = y0, t = a; for (let k = 0; k < n; k++) { const qx = px + Math.cos(t) * L / n, qy = py + Math.sin(t) * L / n; x.lineWidth = w * (1 - k / n) + 1.5; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); for (const s of [-1, 1]) leaf(qx, qy, t + s * (0.75 + r() * 0.5), sz * (0.75 + r() * 0.5), sz * (0.2 + r() * 0.07), 27 + r() * 16); px = qx; py = qy; t += (r() - 0.5) * 0.35; } leaf(px, py, t, sz, sz * 0.22, 40); };
  const sz = kind === 'broad' ? 92 : 48, m = kind === 'broad' ? 7 : 11; twig(N / 2, N - 14, -Math.PI / 2, N * 0.76, 9, m, sz); for (const [f, s] of [[0.3, -1], [0.36, 1], [0.56, -1], [0.62, 1]]) twig(N / 2, N - 14 - N * 0.76 * f, -Math.PI / 2 + s * 0.85, N * 0.38, 5, Math.round(m * 0.7), sz * 0.92);
  // the colour under the cut-out edges is leaf green too, so no pale rim shows from afar
  const d = x.getImageData(0, 0, N, N), a = d.data; for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 40) { a[i] = 62; a[i + 1] = 88; a[i + 2] = 38; } const T = new THREE.DataTexture(new Uint8Array(a.buffer), N, N, THREE.RGBAFormat); T.flipY = false; finish(T, true); T.wrapS = T.wrapT = THREE.ClampToEdgeWrapping; return T;
}

export const SIGNS: [string, string, string, string][] = [   // (words, Konkani under them, board, letters): kinds of shop only, no real name
  ['CASHEW & DRY FRUITS', 'काजू आनी सुके फळ', '#a81e1a', '#ffe9b0'], ['GOLD JEWELLERS', 'भांगराचे नग', '#3a0f1c', '#f0c659'], ['XEROX  LAMINATION  PRINT', 'झेरॉक्स', '#0f4c9a', '#ffffff'], ['PHARMACY', 'वखदां', '#f4f6f4', '#0c7a45'],
  ['SAREE CENTRE', 'साडयो', '#7a1857', '#ffd9ec'], ['BOOKS & STATIONERY', 'पुस्तकां', '#f2d63a', '#1c1c1c'], ['TAILORS', 'दर्जी', '#1b1b1d', '#f3f3f3'], ['FOOTWEAR', 'पादत्राणां', '#e4e0d6', '#a3201c'],
  ['BAKERY & CAFE', 'पाव', '#5b3417', '#f7deb1'], ['MOBILE REPAIR', 'मोबायल', '#0d7f8a', '#ffffff'], ['GENERAL STORES', 'किराणा', '#d9531e', '#fff4d8'], ['HARDWARE & PAINTS', 'हार्डवेअर', '#20552c', '#f3eebc'],
  ['BEAUTY PARLOUR', 'ब्युटी पार्लर', '#d6518a', '#ffffff'], ['ELECTRICALS', 'इलेक्ट्रिकल्स', '#f4efe2', '#1a3a86'], ['TRAVELS & TICKETS', 'प्रवास', '#1f6fb8', '#fff27a'], ['OPTICIANS', 'चष्मे', '#eef3f5', '#23306a'],
];
/** All the signboards on one sheet, two across and eight down; a little sun-fade, dust and screw heads. */
export function signSheet(): THREE.Texture {
  const W = 2048, H = 1536, [c, x] = canvas(W, H), r = rng(44), w = W / 2, h = H / 8;
  SIGNS.forEach(([a, b, bg, fg], k) => { const X = (k % 2) * w, Y = Math.floor(k / 2) * h; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); const g = x.createLinearGradient(X, Y, X, Y + h); g.addColorStop(0, bg); g.addColorStop(1, bg); x.fillStyle = g; x.fillRect(X, Y, w, h);
    x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(X, Y, w, h * 0.42); x.strokeStyle = fg; x.globalAlpha = 0.75; x.lineWidth = 5; x.strokeRect(X + 14, Y + 14, w - 28, h - 28); x.globalAlpha = 1;
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; const f = ['Arial Black', 'Georgia', 'Impact', 'Trebuchet MS'][k % 4]; let s = 92; do { x.font = `${f === 'Impact' ? '' : 'bold '}${s}px "${f}", sans-serif`; s -= 3; } while (x.measureText(a).width > w * 0.86); x.fillText(a, X + w / 2, Y + h * 0.42); x.font = '600 38px "Nirmala UI", sans-serif'; x.fillText(b, X + w / 2, Y + h * 0.77);
    for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(70,55,40,${0.02 + r() * 0.05})`; const q = X + r() * w; x.fillRect(q, Y, 2 + r() * 9, h * (0.3 + r() * 0.7)); } x.restore(); });
  return fromCanvas(c);
}
/** Eight shop insides, four across and two down: shelves of goods under a tube light. */
export function shopSheet(): THREE.Texture {
  const W = 2048, H = 1024, [c, x] = canvas(W, H), r = rng(66), w = W / 4, h = H / 2, sets = [['#c98a3a', '#8b4d1c', '#e4c17a', '#a32a1c'], ['#d9b23c', '#f1d98a', '#7a1420', '#b88a20'], ['#f2f2ee', '#3a72b8', '#c43a3a', '#efe27a'], ['#ffffff', '#2f9a62', '#5aa0d8', '#e06a6a'], ['#a81e62', '#e0882a', '#1e8a86', '#7a2aa0'], ['#d0342a', '#2a56a0', '#e8c22e', '#2f8a46'], ['#222428', '#6a6e74', '#c9ccd0', '#8a5a2a'], ['#d8672a', '#e8d24a', '#4a9a3a', '#b82a2a']];
  sets.forEach((cs, k) => { const X = (k % 4) * w, Y = (k >> 2) * h; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = k === 1 ? '#5a2a20' : k === 3 ? '#dfe6e2' : '#b9a98c'; x.fillRect(X, Y, w, h);
    const rows = k === 4 ? 3 : 6; for (let j = 0; j < rows; j++) { const y0 = Y + h * (0.08 + j * 0.86 / rows), sh = h * 0.86 / rows; x.fillStyle = 'rgba(30,18,10,.55)'; x.fillRect(X + 8, y0, w - 16, sh - 8); let q = X + 12; while (q < X + w - 16) { const gw = k === 4 ? 14 + r() * 12 : 9 + r() * 26, gh = (sh - 14) * (0.55 + r() * 0.42), col = cs[Math.floor(r() * 4)]; x.fillStyle = col; const gy = y0 + sh - 8 - gh; x.fillRect(q, gy, gw - 2, gh); x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(q + 1, gy, 2, gh); x.fillStyle = 'rgba(255,255,255,.65)'; if (r() > 0.5 && gw > 14) x.fillRect(q + 3, gy + gh * 0.35, gw - 8, gh * 0.22); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(q + gw - 4, gy, 2, gh); q += gw; } x.fillStyle = '#7d5a38'; x.fillRect(X + 4, y0 + sh - 8, w - 8, 7); }
    const g = x.createRadialGradient(X + w / 2, Y + h * 0.1, 20, X + w / 2, Y + h * 0.3, w * 0.75); g.addColorStop(0, 'rgba(255,244,214,.35)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(12,6,2,.62)'); x.fillStyle = g; x.fillRect(X, Y, w, h); x.restore(); });
  return fromCanvas(c);
}
