// Leafy sprigs, four kinds on one sheet: long mango-like leaves in whorls, the fine feathers of rain trees and gulmohars, broad ovals
// (jackfruit, banyan), and small leaves for bushes. Each leaf shades the ones under it.
import * as THREE from 'three';
import { rng } from './paint';

export const LONG = 0, FEATHER = 1, OVAL = 2, SMALL = 3;
const N = 512, CUT = 0.42;
type Pen = CanvasRenderingContext2D;

function leaf(x: Pen, r: () => number, px: number, py: number, a: number, L: number, w: number, top: number, hue: number) {
  // the shade it throws on what lies under it
  x.save(); x.globalCompositeOperation = 'source-atop'; x.translate(px + 3, py + 5); x.rotate(a); x.fillStyle = 'rgba(8,16,4,0.42)'; x.beginPath(); x.ellipse(L * 0.5, 0, L * 0.52, w * 1.05, 0, 0, 7); x.fill(); x.restore();
  const h = hue + (r() - 0.5) * 16, s = 34 + r() * 16, l = 17 + top * 17 + r() * 9; x.save(); x.translate(px, py); x.rotate(a);
  const path = () => { x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * 0.22, -w * 1.2, L * 0.68, -w * 1.05, L, 0); x.bezierCurveTo(L * 0.68, w * 1.05, L * 0.22, w * 1.2, 0, 0); };
  const g = x.createLinearGradient(0, -w, 0, w); g.addColorStop(0, `hsl(${h},${s}%,${l + 6}%)`); g.addColorStop(0.49, `hsl(${h},${s}%,${l}%)`); g.addColorStop(0.51, `hsl(${h - 5},${s}%,${l + 9}%)`); g.addColorStop(1, `hsl(${h + 3},${s}%,${l + 1}%)`); x.fillStyle = g; path(); x.fill();
  if (L > 24) { x.strokeStyle = `hsla(${h - 14},38%,${l + 20}%,0.75)`; x.lineWidth = Math.max(0.8, w * 0.09); x.beginPath(); x.moveTo(0, 0); x.lineTo(L * 0.94, 0); x.stroke(); x.lineWidth *= 0.45; for (let i = 1; i < 6; i++) for (const q of [-1, 1]) { x.beginPath(); x.moveTo(L * i / 7, 0); x.lineTo(L * (i / 7 + 0.13), q * w * 0.62); x.stroke(); } }
  x.restore();
}
function paint(x: Pen, kind: number) {
  const r = rng(kind * 77 + 5), hue = [82, 78, 86, 80][kind], M = 8; const inside = (px: number, py: number, L: number) => px > M && px < N - M && py > M && py < N - M && L > 0;
  const put = (px: number, py: number, a: number, L: number, w: number, top: number) => { if (inside(px, py, L) && inside(px + Math.cos(a) * L, py + Math.sin(a) * L, L)) leaf(x, r, px, py, a, L, w, top, hue); };
  const twigs: [number, number, number, number][] = []; x.strokeStyle = '#4b4029'; x.lineCap = 'round';
  const twig = (px: number, py: number, a: number, L: number, w: number, deep: number) => { const n = 6; let t = a; for (let k = 0; k < n; k++) { const qx = px + Math.cos(t) * L / n, qy = py + Math.sin(t) * L / n; x.lineWidth = w * (1 - k / n * 0.7); x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); twigs.push([qx, qy, t, (k + 1) / n]); if (deep && k < 5) for (const s of [-1, 1]) twig(qx, qy, t + s * (0.95 - k * 0.08 + r() * 0.25), L * (0.5 - k * 0.045) * (0.8 + r() * 0.35), w * 0.5, 0); px = qx; py = qy; t = t * 0.9 - Math.PI / 20 + (r() - 0.5) * 0.3; } };
  twig(N / 2, N - 6, -Math.PI / 2, N * 0.8, 6, 1);
  if (kind === FEATHER) for (const lay of [0, 0.5, 1]) for (const [px, py, t, f] of twigs) { if (r() < 0.62) continue; const a = t + (r() - 0.5) * 2.4, L = 62 + r() * 46, bend = (r() - 0.5) * 0.7; let qx = px, qy = py, b = a; for (let i = 0; i < 13; i++) { const s = L / 13; qx += Math.cos(b) * s; qy += Math.sin(b) * s; b += bend / 13; const l = 17 * Math.sin(Math.PI * (0.18 + 0.72 * i / 13)) + 3; for (const q of [-1, 1]) put(qx, qy, b + q * 1.15, l, 3.6, lay * 0.8 + f * 0.2); } }
  else { const [n, L0, w0] = kind === LONG ? [5, 84, 0.135] : kind === OVAL ? [3, 62, 0.27] : [4, 36, 0.24]; for (const lay of [0, 0.35, 0.7, 1]) for (const [px, py, t, f] of twigs) for (let i = 0; i < n; i++) { if (r() < (kind === SMALL ? 0.7 : 0.8)) continue; const L = L0 * (0.65 + r() * 0.5) * (1 - lay * 0.12); put(px + (r() - 0.5) * 16, py + (r() - 0.5) * 16, t + (i / (n - 1) - 0.5) * 3 + (r() - 0.5) * 0.7, L, L * w0 * (0.85 + r() * 0.3), lay * 0.75 + f * 0.25); } }
}
/** Smaller and smaller copies in which as much stays leaf as in the first, so that crowns neither thin out nor clot with distance. */
function copies(a: Uint8ClampedArray, S: number) {
  const T = S / 2, share = (d: Uint8ClampedArray | Uint8Array, n: number, k: number) => { const c = [0, 0, 0, 0], h = n / 2; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[(y * n + x) * 4 + 3] * k > CUT * 255) c[(y >= h ? 2 : 0) + (x >= h ? 1 : 0)]++; return c.map(q => q / (h * h)); };
  const want = share(a, S, 1), out: { data: Uint8Array; width: number; height: number }[] = [{ data: new Uint8Array(a.buffer), width: S, height: S }]; let was = new Uint8Array(a.buffer) as Uint8Array;
  for (let n = T; n >= 1; n >>= 1) {
    const d = new Uint8Array(n * n * 4), m = n * 2; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, p = [(y * 2 * m + x * 2) * 4, (y * 2 * m + x * 2 + 1) * 4, ((y * 2 + 1) * m + x * 2) * 4, ((y * 2 + 1) * m + x * 2 + 1) * 4]; let A = 0; for (const q of p) A += was[q + 3]; for (let c = 0; c < 3; c++) { let v = 0; for (const q of p) v += was[q + c] * (was[q + 3] + 1); d[o + c] = v / (A + 4); } d[o + 3] = A / 4; }
    was = d; const e = d.slice(); if (n >= 4) { const h = n / 2; for (let q = 0; q < 4; q++) { let lo = 0.5, hi = 6; for (let i = 0; i < 9; i++) { const k = (lo + hi) / 2; if (share(d, n, k)[q] < want[q]) lo = k; else hi = k; } const X = q % 2 * h, Y = (q >> 1) * h; for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { const o = ((Y + y) * n + X + x) * 4 + 3; e[o] = Math.min(255, d[o] * hi); } } }
    out.push({ data: e, width: n, height: n });
  }
  return out;
}
let sheet: THREE.DataTexture | null = null;
export function leafSheet(aniso = 8): THREE.DataTexture {
  if (sheet) return sheet; const S = N * 2, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true })!; const one = document.createElement('canvas'); one.width = one.height = N; const p = one.getContext('2d')!;
  for (let k = 0; k < 4; k++) { p.clearRect(0, 0, N, N); paint(p, k); x.drawImage(one, k % 2 * N, (k >> 1) * N); }
  const a = x.getImageData(0, 0, S, S).data; for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 8) { a[i] = 58; a[i + 1] = 76; a[i + 2] = 32; }   // (under the cut-out edges too, so that no pale rim shows)
  const L = copies(a, S), t = sheet = new THREE.DataTexture(L[0].data, S, S, THREE.RGBAFormat); t.mipmaps = L as any; t.generateMipmaps = false; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
