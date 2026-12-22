// The little plane's shape: a high-winged four-seater like the ones the flying clubs use. A lofted body, wings and tail with
// a real aerofoil's curve, a glazed cabin with its pillars, struts, spats over the wheels, and its paint (stripes, panel
// lines, doors, GOA on the wing) drawn once on two small pictures. Metres, nose along +x, wings along z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type V = [number, number, number];
const TEAL = '#14807c', TEAL2 = '#0f5f60', GOLD = '#e8a92e', WHITE = '#f1efe8', LINE = 'rgba(60,66,72,.42)';

/** A skin over rings of points (each ring the same count, going round once; the ends closed on request). */
function skin(rings: V[][], uv: (p: V) => [number, number], close = true): THREE.BufferGeometry {
  const n = rings[0].length, P: number[] = [], U: number[] = [], I: number[] = [];
  for (const r of rings) for (const p of r) { P.push(...p); U.push(...uv(p)); }
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + (k + 1) % n, c = a + n, d = b + n; I.push(a, b, c, b, d, c); }
  if (close) for (const e of [0, rings.length - 1]) for (let k = 1; k + 1 < n; k++) e ? I.push(e * n, e * n + k, e * n + k + 1) : I.push(0, k + 1, k);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  return outward(g);
}
/** Turn a closed skin the right way out (by its signed volume). */
function outward(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position, I = g.index!.array as Uint16Array; let v = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(p, I[i]); b.fromBufferAttribute(p, I[i + 1]); c.fromBufferAttribute(p, I[i + 2]); v += a.dot(b.cross(c)); }
  if (v < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.computeVertexNormals(); }
  return g;
}

/** The body's paint: both sides on one picture (the right side in the upper half, the left mirrored in the lower). */
const bodyUV = (p: V): [number, number] => { const u = (p[0] + 5) / 9, v = (p[1] + 0.9) / 2.2; return p[2] >= 0 ? [u, 0.5 + v / 2] : [u, v / 2]; };
function bodyPaint(): THREE.CanvasTexture {
  const W = 1024, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H * 2; const c = cv.getContext('2d')!;
  for (const side of [0, 1]) {
    c.save(); c.translate(0, side * H); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    const X = (x: number) => (x + 5) / 9 * W, Y = (y: number) => H - (y + 0.9) / 2.2 * H;
    c.fillStyle = WHITE; c.fillRect(0, 0, W, H);
    // a teal belly, and a stripe that sweeps from the nose up to the tail, with a gold line over it
    const sweep = (up: number, th: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(X(4), Y(up - 0.05)); c.bezierCurveTo(X(2), Y(up - 0.12), X(-1.5), Y(up - 0.12), X(-5), Y(up + 0.42)); c.lineTo(X(-5), Y(up + 0.42 - th * 0.6)); c.bezierCurveTo(X(-1.5), Y(up - 0.12 - th), X(2), Y(up - 0.12 - th), X(4), Y(up - 0.05 - th)); c.fill(); };
    sweep(-0.2, 1.2, TEAL2); sweep(0.06, 0.24, TEAL); sweep(0.13, 0.05, GOLD);
    // the cowling's joint, its louvres, the door and its handle, panel lines along the tail
    c.strokeStyle = LINE; c.lineWidth = 2; const ln = (x0: number, y0: number, x1: number, y1: number) => { c.beginPath(); c.moveTo(X(x0), Y(y0)); c.lineTo(X(x1), Y(y1)); c.stroke(); };
    ln(2.05, 1, 2.05, -0.8); ln(2.05, 0.2, 3.5, 0.16); c.strokeRect(X(0.25), Y(0.62), X(1.35) - X(0.25), Y(-0.45) - Y(0.62)); for (const x of [-1.4, -2.3, -3.2, -4]) ln(x, 0.8, x, -0.6);
    c.fillStyle = '#565b60'; c.fillRect(X(0.36), Y(0.36), 16, 4); for (let i = 0; i < 4; i++) c.fillRect(X(2.35) + i * 11, Y(-0.02), 6, 20);
    c.fillStyle = TEAL2; c.font = 'bold 44px Arial, sans-serif'; c.textAlign = 'center'; c.save(); c.translate(X(-2.3), Y(0.36)); if (side) c.scale(-1, 1); c.rotate(side ? -0.03 : 0.03); c.fillText('GOA', 0, 0); c.restore();
    c.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** The wings' and the tail's paint, seen from above. */
function wingPaint(): THREE.CanvasTexture {
  const W = 1024, H = 192, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d')!;   // across: the span (left tip to right), down: nose to tail edge
  c.fillStyle = WHITE; c.fillRect(0, 0, W, H);
  for (const s of [0, 1]) { c.save(); if (s) { c.translate(W, 0); c.scale(-1, 1); }
    c.fillStyle = TEAL; c.beginPath(); c.moveTo(0, 0); c.lineTo(128, 0); c.lineTo(88, H); c.lineTo(0, H); c.fill(); c.fillStyle = GOLD; c.beginPath(); c.moveTo(138, 0); c.lineTo(154, 0); c.lineTo(114, H); c.lineTo(98, H); c.fill();
    c.strokeStyle = LINE; c.lineWidth = 2; for (const x of [200, 270, 340, 410, 470]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H * 0.72); c.stroke(); }
    c.lineWidth = 4; c.strokeStyle = 'rgba(45,50,56,.6)'; c.beginPath(); c.moveTo(40, H * 0.74); c.lineTo(475, H * 0.74); c.moveTo(258, H * 0.74); c.lineTo(258, H); c.moveTo(475, H * 0.74); c.lineTo(475, H); c.stroke();   // the aileron and the flap
    c.strokeStyle = LINE; c.lineWidth = 2; c.beginPath(); c.moveTo(0, H * 0.24); c.lineTo(480, H * 0.24); c.stroke(); c.restore(); }
  c.fillStyle = TEAL2; c.font = 'bold 92px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GOA', 305, H * 0.49);   // the right way up from behind
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** An aerofoil's outline: x from the front edge (0) back to 1, and its height. */
const FOIL: [number, number][] = [[1, 0.004], [0.8, 0.045], [0.55, 0.085], [0.3, 0.1], [0.12, 0.078], [0.03, 0.042], [0, 0], [0.03, -0.022], [0.15, -0.036], [0.45, -0.03], [0.8, -0.012]];
/** A wing: ribs from tip to tip, each [span position, front edge x, chord, height, thickness]. `up`: a fin, standing. */
const wing = (ribs: [number, number, number, number, number][], uv: (p: V) => [number, number], up = false) =>
  skin(ribs.map(([s, x, ch, y, th]) => FOIL.map(([f, h]): V => up ? [x - f * ch, s, (h - (h > 0 ? 0.3 * h : -0.3 * h)) * ch * th] : [x - f * ch, y + h * ch * th, s])), uv);

const paint = (map: THREE.Texture | null, color = 0xffffff, shine = 70) => new THREE.MeshPhongMaterial({ map, color, shininess: shine, specular: 0x4a4a48 });

/** The whole plane without its lights; its propeller is the child named 'prop' (the blades, and the blur of them turning). */
export function planeBody(): THREE.Group {
  const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, m: THREE.Material, on: THREE.Object3D = g) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; on.add(o); return o; };
  const body = paint(bodyPaint()), wings = paint(wingPaint()), plain = paint(null, 0xf1efe8), teal = paint(null, 0x14807c), glass = new THREE.MeshPhongMaterial({ color: 0x16242e, shininess: 160, specular: 0xb8c8d4 }), dark = new THREE.MeshLambertMaterial({ color: 0x1d1e20 }), metal = paint(null, 0x9aa0a6, 110);
  // the body: x, half width, top, bottom, how square its corners are
  const S: [number, number, number, number, number][] = [[3.62, 0.3, 0.2, -0.36, 2.2], [3.5, 0.46, 0.33, -0.5, 2.4], [3.1, 0.54, 0.42, -0.6, 2.7], [2.4, 0.57, 0.5, -0.66, 3], [1.9, 0.58, 0.54, -0.68, 3.2], [1, 0.59, 0.56, -0.68, 3.4], [-0.4, 0.58, 0.56, -0.64, 3.4], [-1.3, 0.5, 0.56, -0.52, 3], [-2.3, 0.36, 0.53, -0.3, 2.6], [-3.4, 0.22, 0.5, -0.04, 2.3], [-4.4, 0.1, 0.48, 0.18, 2], [-4.75, 0.04, 0.46, 0.27, 2]];
  const ring = (x: number, w: number, t: number, b: number, q: number, n = 24): V[] => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / q); return [x, (t + b) / 2 + r(s) * (t - b) / 2, r(c) * w]; });
  add(skin(S.map(s => ring(...s)), bodyUV), body);
  // the cabin: glass all round, tapering to the wing's roof, and running down to the tail behind
  const C: [number, number, number][] = [[2.02, 0.5, 0.5], [1.62, 0.51, 0.76], [1.2, 0.52, 1.0], [0.2, 0.52, 1.03], [-0.5, 0.5, 1.0], [-1.1, 0.42, 0.82], [-1.75, 0.34, 0.54]];
  add(skin(C.map(([x, w, t]) => ring(x, w, t, 0.2, 4, 20)), () => [0, 0]), glass);
  const bars: THREE.BufferGeometry[] = [], bar = (a: V, b: V, th: number, wide = th) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); bars.push(new THREE.BoxGeometry(th, l, wide).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)); };
  for (const s of [-1, 1]) { bar([1.98, 0.46, s * 0.47], [1.2, 1.02, s * 0.5], 0.075); bar([0.28, 0.5, s * 0.525], [0.28, 1.03, s * 0.52], 0.09, 0.05); bar([-0.5, 0.5, s * 0.5], [-0.6, 1.0, s * 0.485], 0.13, 0.05); bar([-0.6, 1.0, s * 0.42], [-1.8, 0.52, s * 0.31], 0.07); }
  bar([2.0, 0.5, 0], [1.22, 1.02, 0], 0.04); bar([1.22, 1.02, -0.5], [1.22, 1.02, 0.5], 0.08);
  // the wing on the roof, a little up towards the tips and narrower beyond the struts, its corners rounded off
  const wuv = (p: V): [number, number] => [(p[2] + 5.6) / 11.2, 1 - (1.42 - p[0]) / 1.62];
  const half: [number, number, number, number, number][] = [[0, 1.4, 1.6, 1.02, 1.1], [2.6, 1.4, 1.6, 1.07, 1.1], [4.7, 1.32, 1.28, 1.13, 1], [5.35, 1.24, 1.08, 1.155, 0.9], [5.55, 1.08, 0.78, 1.165, 0.6], [5.6, 0.92, 0.48, 1.17, 0.3]];
  add(wing([...half.slice(1).reverse().map(([s, ...r]): [number, number, number, number, number] => [-s, ...r]), ...half], wuv), wings);
  // the tail: the plane's tailplane, the swept fin and its rudder
  const tuv = (p: V): [number, number] => [(p[2] + 1.75) / 3.5, 1 - (-3.5 - p[0]) / 1.25], th: [number, number, number, number, number][] = [[0, -3.55, 1.15, 0.36, 0.8], [1.35, -3.78, 0.86, 0.36, 0.7], [1.65, -3.92, 0.62, 0.36, 0.5], [1.7, -4.05, 0.4, 0.36, 0.2]];
  const tail = wing([...th.slice(1).reverse().map(([s, ...r]): [number, number, number, number, number] => [-s, ...r]), ...th], p => { const [u, v] = tuv(p); return [1 - Math.min(u, 1 - u) * 0.36, v]; }); add(tail, wings);
  add(wing([[0.4, -2.7, 2.0, 0, 0.5], [0.62, -3.3, 1.45, 0, 0.7], [1.6, -4.02, 0.98, 0, 0.8], [1.82, -4.2, 0.78, 0, 0.5], [1.88, -4.36, 0.55, 0, 0.2]], () => [0, 0], true), teal);
  const gold = [new THREE.BoxGeometry(0.98, 0.09, 0.12).translate(-4.42, 1.12, 0)];
  // wing struts, the undercarriage's sprung legs, spats, tyres, the step, aerials, the exhaust
  const rod = (a: V, b: V, r: number, flat = 1) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); return new THREE.CylinderGeometry(r, r, l, 8).scale(1, 1, flat).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
  const tyres: THREE.BufferGeometry[] = [], spats: THREE.BufferGeometry[] = [], met: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    bars.push(rod([0.75, -0.5, s * 0.56], [0.8, 1.06, s * 2.6], 0.06)); bars.push(rod([0.35, -0.55, s * 0.5], [0.2, -1.12, s * 1.15], 0.055));
    spats.push(new THREE.SphereGeometry(0.5, 16, 10).scale(0.95, 0.46, 0.3).translate(0.1, -1.14, s * 1.2)); tyres.push(new THREE.CylinderGeometry(0.2, 0.2, 0.15, 16).rotateX(Math.PI / 2).translate(0.2, -1.28, s * 1.2));
    met.push(rod([3.0, -0.6, s * 0.22], [2.7, -0.76, s * 0.24], 0.045)); tyres.push(new THREE.BoxGeometry(0.05, 0.16, 0.26).translate(3.56, 0.04, s * 0.22));   // exhausts; the cowling's two air intakes
  }
  bars.push(rod([2.75, -0.6, 0], [2.85, -1.1, 0], 0.05)); spats.push(new THREE.SphereGeometry(0.45, 16, 10).scale(0.9, 0.44, 0.28).translate(2.8, -1.14, 0)); tyres.push(new THREE.CylinderGeometry(0.18, 0.18, 0.13, 16).rotateX(Math.PI / 2).translate(2.88, -1.27, 0));
  tyres.push(rod([-0.9, 0.95, 0.12], [-1.15, 1.45, 0.12], 0.012), rod([-0.2, 1.1, -0.2], [-0.35, 1.5, -0.2], 0.012));
  const all = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map(q => { const n = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; }))!;
  add(all(bars), plain); add(all(spats), teal); add(all(tyres), dark); add(all(met), metal); add(all(gold), paint(null, 0xe8a92e));
  // the propeller: a shining spinner, two twisted blades with gold tips, and the disc they blur into when it is fast
  const prop = new THREE.Group(); prop.name = 'prop'; prop.position.set(3.66, -0.08, 0); g.add(prop);
  add(new THREE.SphereGeometry(0.2, 16, 10).scale(1.7, 1, 1), teal, prop);
  for (const s of [-1, 1]) { const b = new THREE.BoxGeometry(0.035, 0.92, 0.17, 1, 6, 1), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.46, a = 0.85 - y * 0.6, x = p.getX(i), z = p.getZ(i) * (0.75 + 0.6 * Math.sin(Math.min(1, y * 1.1) * Math.PI) * 0.6); p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), s * (y + 0.12), s * (x * Math.sin(a) + z * Math.cos(a))); } b.computeVertexNormals(); add(b, dark, prop); add(new THREE.BoxGeometry(0.05, 0.1, 0.13).rotateY(-0.3).translate(0, s * 1.0, 0), paint(null, 0xe8a92e), prop); }
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d')!, gr = c.createRadialGradient(64, 64, 6, 64, 64, 64);
  gr.addColorStop(0, 'rgba(40,42,46,.42)'); gr.addColorStop(0.86, 'rgba(60,64,70,.2)'); gr.addColorStop(0.9, 'rgba(232,170,46,.5)'); gr.addColorStop(0.98, 'rgba(232,170,46,.35)'); gr.addColorStop(1, 'rgba(232,170,46,0)'); c.fillStyle = gr; c.beginPath(); c.arc(64, 64, 64, 0, 7); c.fill();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.06, 40).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, side: THREE.DoubleSide })); disc.name = 'blur'; prop.add(disc);
  return g;
}
