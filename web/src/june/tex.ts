// Surface pictures for the 18th June Road trial, all made in code: colour, bumps and roughness for each material, tiling.
import * as THREE from 'three';

export function rng(seed: number) { let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
type F = (x: number, y: number) => number;   // x, y: 0..1, tiling
export function noise(c: number, seed: number, cy = c): F {
  const g = new Float32Array(c * cy), r = rng(seed * 977 + 5); for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => { const u = x * c, v = y * cy, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    const i0 = ((i % c) + c) % c, i1 = (i0 + 1) % c, j0 = ((j % cy) + cy) % cy, j1 = (j0 + 1) % cy;
    return (g[j0 * c + i0] * (1 - a) + g[j0 * c + i1] * a) * (1 - b) + (g[j1 * c + i0] * (1 - a) + g[j1 * c + i1] * a) * b; };
}
export function fbm(c: number, seed: number, oct = 5): F { const n = Array.from({ length: oct }, (_, k) => noise(c << k, seed + k * 13)); return (x, y) => { let s = 0, a = 0.5, t = 0; for (const f of n) { s += f(x, y) * a; t += a; a *= 0.55; } return s / t; }; }
const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), sm = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export interface Skin { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }
let aniso = 8; export const setAniso = (n: number) => { aniso = n; };
function finish(t: THREE.Texture, srgb: boolean) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
/** `at` gives [height 0..1, r, g, b (as seen, 0..1), roughness] for each point; `metres`: how wide the tile is; `deep`: metres from height 0 to 1. */
/** The surfaces worked out on an earlier visit, kept by the browser (this device only): they take many seconds to make. */
const VERSION = 1, kept = new Map<string, Uint8Array[]>(), fresh = new Map<string, Uint8Array[]>();
const shelf = () => new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('june-surfaces', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
export async function fetchSkins() { try { const db = await shelf(), st = db.transaction('s').objectStore('s'), all = <T>(q: IDBRequest<T>) => new Promise<T>((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }), [k, v] = await Promise.all([all(st.getAllKeys()), all(st.getAll())]); k.forEach((n, i) => kept.set(String(n), v[i])); } catch { /* made again, then */ } }
export async function keepSkins() { if (!fresh.size) return; try { const st = (await shelf()).transaction('s', 'readwrite').objectStore('s'); st.clear(); for (const m of [kept, fresh]) for (const [k, v] of m) if (used.has(k)) st.put(v, k); } catch { /* no room: next time again */ } }
const used = new Set<string>();
export function skin(N: number, metres: number, deep: number, at: (x: number, y: number, o: Float32Array) => void): Skin {
  const src = at.toString(); let hs = VERSION; for (let i = 0; i < src.length; i++) hs = Math.imul(hs ^ src.charCodeAt(i), 16777619); const key = `${N} ${metres} ${deep} ${hs >>> 0}`, had = kept.get(key), t = (d: Uint8Array, s: boolean) => { const q = finish(new THREE.DataTexture(d, N, N, THREE.RGBAFormat), s); q.repeat.set(1 / metres, 1 / metres); return q; }; used.add(key);
  if (had) return { map: t(had[0], true), normalMap: t(had[1], false), roughnessMap: t(had[2], false) };
  const H = new Float32Array(N * N), C = new Uint8Array(N * N * 4), R = new Uint8Array(N * N * 4), M = new Uint8Array(N * N * 4), o = new Float32Array(5);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { at((x + 0.5) / N, (y + 0.5) / N, o); H[i] = o[0]; C[i * 4] = cl(o[1]) * 255; C[i * 4 + 1] = cl(o[2]) * 255; C[i * 4 + 2] = cl(o[3]) * 255; C[i * 4 + 3] = 255; R[i * 4] = 255; R[i * 4 + 1] = cl(o[4]) * 255; R[i * 4 + 2] = 0; R[i * 4 + 3] = 255; }
  const k = deep * N / metres / 2;
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const X = (H[y * N + (x + N - 1) % N] - H[y * N + (x + 1) % N]) * k, Y = (H[((y + N - 1) % N) * N + x] - H[((y + 1) % N) * N + x]) * k, l = 1 / Math.hypot(X, Y, 1); M[i * 4] = (X * l * 0.5 + 0.5) * 255; M[i * 4 + 1] = (Y * l * 0.5 + 0.5) * 255; M[i * 4 + 2] = (l * 0.5 + 0.5) * 255; M[i * 4 + 3] = 255; }
  fresh.set(key, [C, M, R]); return { map: t(C, true), normalMap: t(M, false), roughnessMap: t(R, false) };
}
/** Tiling scattered stones: nearest-stone height and a number for each. */
function stones(cells: number, seed: number) { const r = rng(seed), P = Array.from({ length: cells * cells }, () => [r(), r(), r(), 0.55 + r() * 0.6]);
  return (x: number, y: number, o: number[]) => { const u = x * cells, v = y * cells, i = Math.floor(u), j = Math.floor(v); let b = 9, id = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q + cells) % cells) * cells + (i + p + cells) % cells, S = P[k], d = Math.hypot(i + p + S[0] - u, j + q + S[1] - v) / S[3]; if (d < b) { b = d; id = S[2]; } } o[0] = b; o[1] = id; }; }

export function asphalt(): Skin { const s1 = stones(150, 3), s2 = stones(64, 9), f = fbm(4, 21, 6), g = noise(256, 4), q = [0, 0], w = [0, 0];
  return skin(1024, 2.6, 0.006, (x, y, o) => { s1(x, y, q); s2(x, y, w); const a = cl(1 - q[0] * 1.3), b = cl(1 - w[0] * 1.6), h = Math.max(a * 0.8, b), n = f(x, y), v = 0.27 + (q[1] - 0.5) * 0.11 * a + (w[1] - 0.45) * 0.13 * b + (n - 0.5) * 0.12 + (g(x, y) - 0.5) * 0.03; o[0] = Math.sqrt(h); o[1] = v * 0.985; o[2] = v; o[3] = v * 1.02; o[4] = 0.93 - h * 0.1 + (n - 0.5) * 0.1; }); }
export function plaster(): Skin { const f = fbm(3, 31, 6), n = fbm(8, 41, 5), g = noise(300, 6), c = fbm(5, 77, 5);
  return skin(1024, 3.2, 0.012, (x, y, o) => { const a = f(x, y), b = n(x, y), cr = 1 - sm(0, 0.006, Math.abs(c(x, y) - 0.5)), crk = cr * sm(0.52, 0.6, a), pat = sm(0.62, 0.7, b) * 0.06; const v = 0.9 + (a - 0.5) * 0.22 + (g(x, y) - 0.5) * 0.035 - crk * 0.2 - pat; o[0] = a * 0.6 + g(x, y) * 0.12 - crk * 0.35; o[1] = v; o[2] = v * 0.992; o[3] = v * 0.975; o[4] = 0.88 + (b - 0.5) * 0.14; }); }
export function concrete(): Skin { const f = fbm(4, 51, 6), n = fbm(16, 61, 4), g = noise(256, 8), p = stones(40, 17), q = [0, 0];
  return skin(512, 2, 0.006, (x, y, o) => { p(x, y, q); const pit = q[1] > 0.8 ? 1 - sm(0.08, 0.2, q[0]) : 0, a = f(x, y), b = n(x, y), v = 0.62 + (a - 0.5) * 0.34 + (b - 0.5) * 0.12 + (g(x, y) - 0.5) * 0.05 - pit * 0.12; o[0] = b * 0.4 + g(x, y) * 0.15 - pit * 0.7; o[1] = v; o[2] = v * 0.985; o[3] = v * 0.95; o[4] = 0.9; }); }
/** Interlocking concrete pavers, as on Goa's pavements: worn, a few sunk, dirt and moss in the joints. */
export function pavers(): Skin { const nx = 10, ny = 20, r = rng(8), id = Array.from({ length: nx * ny * 2 }, () => [r(), r(), r()]), f = fbm(3, 71, 6), g = noise(256, 2), d = fbm(8, 91, 4);
  return skin(1024, 2.2, 0.012, (x, y, o) => { let v = y * ny, j = Math.floor(v), u = x * nx + (j % 2) * 0.5, wob = Math.sin(v * Math.PI * 2) * 0.05; u += wob; const i = Math.floor(u), S = id[((j % ny) * nx + ((i % nx) + nx) % nx)], fx = u - i, fy = v - j, e = Math.min(fx, 1 - fx) * 0.22 * 10, ey = Math.min(fy, 1 - fy) * 0.11 * 10, m = sm(0.03, 0.13, Math.min(e, ey)), a = f(x, y), t = 0.52 + (S[0] - 0.5) * 0.15 + (a - 0.5) * 0.24 + (g(x, y) - 0.5) * 0.07, red = S[1] > 0.0 ? 1 : 0, dirt = sm(0.5, 0.75, d(x, y)) * 0.25;
    o[0] = m * (0.75 + (S[2] - 0.5) * 0.25) + g(x, y) * 0.06; const k = (0.42 + 0.58 * m) * (1 - dirt * 0.5); o[1] = t * k * (0.94 + red * 0.1); o[2] = t * k * 0.9; o[3] = t * k * 0.82; o[4] = 0.88 - m * 0.05; }); }
/** Big square paving slabs, 60 cm, buff and grey, some replaced, some chipped or sunk; grime in the joints. */
export function slabs(): Skin { const n = 6, r = rng(38), id = Array.from({ length: n * n }, () => [r(), r(), r(), r()]), f = fbm(4, 171, 6), g = noise(256, 12), d = fbm(10, 191, 4), s = stones(120, 41), q = [0, 0];
  return skin(1024, 3.6, 0.006, (x, y, o) => { const u = x * n, v = y * n, i = Math.floor(u), j = Math.floor(v), S = id[j * n + i], fx = u - i, fy = v - j, e = Math.min(fx, 1 - fx, fy, 1 - fy) * 0.6, m = sm(0.003, 0.011, e + (d(x, y) - 0.5) * 0.008), a = f(x, y), st = sm(0.55, 0.75, d(x, y)); s(x, y, q); const t = 0.6 + (S[0] - 0.5) * 0.14 + (a - 0.5) * 0.24 + (g(x, y) - 0.5) * 0.06 + (q[1] - 0.5) * 0.07 * cl(1 - q[0]) - st * 0.1, k = (0.45 + 0.55 * m) * (0.9 + 0.1 * sm(0.01, 0.09, e)), w = S[1] * 0.07;
    o[0] = m * (0.8 + (S[2] - 0.5) * 0.2 + ((fx - 0.5) * (S[3] - 0.5)) * 0.25) + g(x, y) * 0.05; o[1] = t * k * (1.03 + w); o[2] = t * k * 0.94; o[3] = t * k * (0.82 - w); o[4] = 0.84 - st * 0.1; }); }
export function bark(): Skin { const f = fbm(6, 101, 5), n = noise(22, 5, 5), g = fbm(16, 111, 4);
  return skin(512, 1.2, 0.05, (x, y, o) => { const w = f(x, y) * 0.35, a = Math.abs(n(x + w * 0.12, y) - 0.5) * 2, h = Math.sqrt(a) * 0.7 + g(x, y) * 0.3, v = 0.2 + h * 0.3; o[0] = h; o[1] = v * 1.06; o[2] = v * 0.94; o[3] = v * 0.8; o[4] = 0.95; }); }
export function soil(): Skin { const f = fbm(4, 121, 6), s = stones(70, 23), q = [0, 0]; return skin(512, 1.8, 0.02, (x, y, o) => { s(x, y, q); const a = f(x, y), p = q[1] > 0.7 ? cl(1 - q[0] * 1.6) : 0, v = 0.36 + (a - 0.5) * 0.3 + p * 0.1; o[0] = a * 0.6 + p * 0.4; o[1] = v * 1.12; o[2] = v * 0.86; o[3] = v * 0.62; o[4] = 0.97; }); }
/** Mangalore tiles seen from over the eave: rows up the slope. */
export function tiles(): Skin { const nx = 8, ny = 6, r = rng(12), id = Array.from({ length: nx * ny }, () => [r(), r()]), f = fbm(4, 131, 5), g = noise(200, 3);
  return skin(1024, 2, 0.05, (x, y, o) => { const v = y * ny, j = Math.floor(v), u = x * nx, i = Math.floor(u), S = id[(j % ny) * nx + i % nx], fx = u - i, fy = v - j, roll = Math.pow(Math.abs(Math.sin(fx * Math.PI)), 0.6), lap = 1 - fy, a = f(x, y), v0 = 0.62 + (S[0] - 0.5) * 0.24 + (a - 0.5) * 0.35, black = sm(0.52, 0.72, a) * 0.55, edge = sm(0, 0.06, fy) * (0.6 + 0.4 * sm(0, 0.12, Math.min(fx, 1 - fx)));
    o[0] = roll * 0.55 + lap * 0.45 + g(x, y) * 0.02; const k = v0 * edge * (1 - black); o[1] = k * 1.05; o[2] = k * 0.52; o[3] = k * 0.36; o[4] = 0.88; }); }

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
