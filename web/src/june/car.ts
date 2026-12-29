// Cars as one smooth, curved skin each (no make in particular): a hatchback, a tall wagon and an SUV. Windows, lamps, grille and
// door gaps are drawn on that skin by where they are, so their edges stay sharp however near you stand. Metres, facing +x.
import * as THREE from 'three';

export type Shape = 'hatch' | 'mpv' | 'suv';
interface Body { L: number; W: number; H: number; y0: number; top: [number, number][]; belt: [number, number]; base: number; rake: number; tail: number; R: number; ax: [number, number] }   // top: (metres back from the nose, height)
const B: Record<Shape, Body> = {
  hatch: { L: 3.86, W: 1.74, H: 1.5, y0: 0.2, top: [[0, 0.6], [0.05, 0.71], [0.2, 0.8], [0.55, 0.9], [1, 0.985], [1.12, 1.02], [1.85, 1.41], [2.3, 1.49], [2.9, 1.485], [3.35, 1.42], [3.5, 1.35], [3.74, 1.02], [3.82, 0.95], [3.86, 0.86]], belt: [0.86, 0.98], base: 1.06, rake: 1.72, tail: 3.42, R: 0.31, ax: [0.78, 3.22] },
  mpv: { L: 4.5, W: 1.8, H: 1.76, y0: 0.22, top: [[0, 0.66], [0.05, 0.8], [0.2, 0.93], [0.6, 1.04], [0.92, 1.1], [1.02, 1.14], [1.72, 1.62], [2.2, 1.74], [3.4, 1.74], [4, 1.68], [4.16, 1.6], [4.38, 1.12], [4.46, 1.04], [4.5, 0.95]], belt: [0.97, 1.05], base: 0.98, rake: 1.72, tail: 4.1, R: 0.33, ax: [0.84, 3.62] },
  suv: { L: 4.3, W: 1.8, H: 1.66, y0: 0.27, top: [[0, 0.72], [0.04, 0.88], [0.16, 0.99], [0.6, 1.06], [1.08, 1.1], [1.2, 1.13], [1.95, 1.55], [2.35, 1.64], [3.2, 1.62], [3.72, 1.55], [3.86, 1.47], [4.14, 1.1], [4.26, 1.04], [4.3, 0.94]], belt: [0.98, 1.08], base: 1.14, rake: 1.82, tail: 3.78, R: 0.35, ax: [0.84, 3.45] },
};
function mono(P: [number, number][]) { const n = P.length, d: number[] = [], m: number[] = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0])); for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x: number) => { let i = 0; while (i < n - 2 && x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = Math.min(1, Math.max(0, (x - P[i][0]) / h)), a = t * t, b = a * t; return P[i][1] * (2 * b - 3 * a + 1) + h * m[i] * (b - 2 * a + t) + P[i + 1][1] * (3 * a - 2 * b) + h * m[i + 1] * (b - a); }; }

const skins = new Map<Shape, THREE.BufferGeometry>();
function skinOf(k: Shape): THREE.BufferGeometry {
  const old = skins.get(k); if (old) return old; const b = B[k], E = b.L / 2, w = b.W / 2, top = mono(b.top), flank = mono([[0, 0.93], [0.08, 0.965], [0.3, 0.998], [0.55, 0.985], [0.76, 1], [0.86, 0.985], [1, 0.95]]);
  const X: number[] = []; for (let x = 0; x < b.L; x += x < 0.5 || x > b.L - 0.6 ? 0.018 : 0.045) X.push(x); X.push(b.L); const NL = 22, NU = 26, NV = NL + NU, P: number[] = [], A: number[] = [], I: number[] = [];
  const sec = (x: number, v: number): [number, number, number, number, number] => { const f = Math.max(0, 1 - x / 0.62), r = Math.max(0, 1 - (b.L - x) / 0.5), W = w * (1 - 0.2 * Math.pow(f, 2.3) - 0.13 * Math.pow(r, 2.4)), yt = top(x), ys = Math.min(yt - 0.03, b.belt[0] + (b.belt[1] - b.belt[0]) * x / b.L), y0 = b.y0 + 0.05 * f * f + 0.09 * r * r;
    if (v <= NL) { const t = v / NL; return [y0 + (ys - y0) * t, W * flank(t), 0, W, t]; }
    const a = (v - NL) / NU * Math.PI / 2, up = yt - ys, tall = Math.min(1, up / 0.4), e = 0.62 - 0.22 * tall, rel = Math.pow(Math.sin(a), e + 0.12), z = W * 0.95 * Math.pow(Math.max(0, Math.cos(a)), 0.5 - 0.14 * tall) * (1 - 0.2 * tall * rel); return [ys + up * rel, z, rel, W * 0.95 * (1 - 0.2 * tall), 1]; };
  const put = (x: number, y: number, z: number, rel: number, edge: number) => { P.push(E - x, y, z); A.push(rel, top(x), edge); };
  for (const s of [1, -1]) { const at = P.length / 3, rows: number[][] = []; const row = (f: (v: number) => void) => { const r: number[] = []; for (let v = 0; v <= NV; v++) { r.push(P.length / 3); f(v); } rows.push(r); };
    // the nose and tail: the first and last section drawn in to the middle, gently bulging
    for (let q = 0; q < 10; q++) { const g = q / 10, out = 0.055 * (1 - g * g); row(v => { const [y, z] = sec(0, v); put(-out, y, z * g * s, 0, 0); }); }
    for (const x of X) row(v => { const [y, z, rel, edge] = sec(x, v); put(x, y, z * s, rel, edge); });
    for (let q = 9; q >= 0; q--) { const g = q / 10, out = 0.04 * (1 - g * g); row(v => { const [y, z] = sec(b.L, v); put(b.L + out, y, z * g * s, 0, 0); }); }
    void at; for (let i = 0; i < rows.length - 1; i++) for (let v = 0; v < NV; v++) { const a = rows[i][v], c = rows[i + 1][v], d = rows[i + 1][v + 1], e = rows[i][v + 1]; if (s > 0) I.push(a, d, c, a, e, d); else I.push(a, c, d, a, d, e); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aSec', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); g.computeVertexNormals();
  // the two halves meet along the roof's middle: one smooth normal there
  const N = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i)) < 1e-4) { const l = Math.hypot(N.getX(i), N.getY(i)) || 1; N.setXYZ(i, N.getX(i) / l, N.getY(i) / l, 0); }
  skins.set(k, g); return g;
}
const mats = new Map<string, THREE.Material>();
function paintOf(k: Shape, colour: number): THREE.Material {
  const key = k + colour, had = mats.get(key); if (had) return had; const b = B[k], E = (b.L / 2).toFixed(3), w = (b.W / 2).toFixed(3), f = (n: number) => n.toFixed(3);
  const m = new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.42, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSec; varying vec3 vO, vS, vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position; vS = aSec; vM = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO, vS, vM; float gGlass, gBlack, gLamp, gRed, gAmb;
float aa(float d) { float w = max(fwidth(d), 1e-5); return clamp(0.5 - d / w, 0.0, 1.0); }
float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }`)
      .replace('#include <map_fragment>', `float X = ${E} - vO.x, Y = vO.y, Z = abs(vO.z); vec3 on = normalize(vM); float side = smoothstep(0.45, 0.6, abs(on.z)), fore = step(X, 1.0), aft = step(${f(b.L)} - 0.9, X);
        ${b.ax.map(a => `if (length(vec2(X - ${f(a)}, Y - ${f(b.R)})) < ${f(b.R * 1.19)} && Z > ${w} - 0.42) discard;`).join('\n')}
        float belt = mix(${f(b.belt[0])}, ${f(b.belt[1])}, X / ${f(b.L)});
        // side windows, their pillars and black surround
        float slope = (Y - belt) * ${f((b.rake - b.base) / (b.H - b.belt[0]) * 1.25)}, d0 = ${f(b.base + 0.16)} + slope - X, d1 = X - ${f(b.tail + 0.02)} + (Y - belt) * 0.55, dn = belt + 0.035 - Y, dt = Y - (vS.y - 0.115);
        float win = max(max(d0, d1), max(dn, dt)), pil = min(abs(X - ${f((b.base + b.tail) / 2 + 0.16)}) - 0.045, abs(X - ${f(b.tail - 0.42)}) - 0.03); float sw = aa(win) * side * step(0.001, vS.x);
        gGlass = sw * (1.0 - aa(pil)); gBlack = max(aa(win - 0.028) * side * step(0.001, vS.x) - gGlass, 0.0);
        // windscreen and back window
        float scr = max(max(${f(b.base + 0.07)} - X, X - ${f(b.rake + 0.02)}), Z - vS.z * (0.97 - 0.02 * vS.x) + 0.1), bck = max(max(${f(b.tail + 0.06)} - X, X - ${f(b.top[b.top.length - 3][0] - 0.03)}), Z - vS.z + 0.12); float up = 1.0 - smoothstep(0.5, 0.62, abs(on.z));
        float sg = max(aa(scr), aa(bck)) * up * step(0.05, vS.z), se = max(aa(scr - 0.035), aa(bck - 0.035)) * up * step(0.05, vS.z); gBlack = max(gBlack, se - sg); gGlass = max(gGlass, sg);
        // lamps
        float hl = rbox(vec2((Z - ${w} * 0.79) + (X - 0.1) * 0.25, Y - ${f(b.top[1][1] - 0.02)} - X * 0.16 - (Z - ${w} * 0.7) * 0.12), vec2(0.2, 0.075), 0.05); gLamp = aa(max(hl, X - 0.5)) * fore; float inner = aa(length(vec2(Z - ${w} * 0.75, Y - ${f(b.top[1][1] - 0.02)} - X * 0.16)) - 0.055) * gLamp;
        float tl = max(rbox(vec2(Z - ${w} * 0.88, Y - ${f(b.belt[1] - 0.02)}), vec2(0.2, 0.13), 0.05), ${f(b.L - 0.32)} - X); gRed = aa(tl) * aft * step(0.0, -gGlass + 0.5); gAmb = gRed * aa(Y - ${f(b.belt[1] - 0.07)}) + gLamp * aa(${w} * 0.86 - Z);   // (the part that blinks)
        // grille, bumpers' black, plates, door gaps
        float fr = fore * smoothstep(0.5, 0.65, on.x), rr = aft * smoothstep(0.5, 0.65, -on.x); float gr = min(rbox(vec2(Z, Y - ${f(b.top[0][1] - 0.02)}), vec2(${w} * 0.46, 0.055), 0.03), rbox(vec2(Z, Y - ${f(b.y0 + 0.16)}), vec2(${w} * 0.6 + (Y - 0.3) * 0.4, 0.075), 0.04)); gBlack = max(gBlack, aa(gr) * fr);
        gBlack = max(gBlack, aa(Y - ${f(b.y0 + (k === 'suv' ? 0.13 : 0.055))} - 0.08 * aft * smoothstep(${f(b.L - 0.4)}, ${f(b.L)}, X))); ${k === 'suv' ? b.ax.map(a => `gBlack = max(gBlack, aa(length(vec2(X - ${f(a)}, Y - ${f(b.R)})) - ${f(b.R * 1.19 + 0.06)}) * side);`).join(' ') : ''}
        float doorA = X - ${f(b.base + 0.2)} - max(0.0, 0.62 - Y) * 0.25, doorB = X - ${f((b.base + b.tail) / 2 + 0.16)}, doorC = X - ${f(b.tail - 0.3)} + max(0.0, 0.75 - Y) * 0.9, gap = min(min(abs(doorA), abs(doorB)), abs(doorC)), fw = max(fwidth(X), 0.004); float inD = step(${f(b.y0 + 0.1)}, Y) * step(Y, belt + 0.03) * side; float gp = (1.0 - smoothstep(0.003, 0.003 + fw, gap)) * inD;
        gp = max(gp, (1.0 - smoothstep(0.003, 0.003 + fw, abs(X - ${f(b.base - 0.12)} + Z * 0.0))) * step(Z, ${w} * 0.9) * step(0.02, vS.x) * (1.0 - side) * 0.7); gp = max(gp, (1.0 - smoothstep(0.004, 0.004 + fwidth(Y), abs(Y - ${f(b.y0 + 0.33)}))) * rr * 0.8); gp = max(gp, (1.0 - smoothstep(0.004, 0.004 + fwidth(Y), abs(Y - ${f(b.belt[1] - 0.2)}))) * rr * step(Z, ${w} * 0.62) * 0.5);
        float hd = aa(min(rbox(vec2(X - ${f((b.base + b.tail) / 2 + 0.02)}, Y - belt + 0.1), vec2(0.075, 0.013), 0.012), rbox(vec2(X - ${f(b.tail - 0.42)}, Y - belt + 0.1), vec2(0.075, 0.013), 0.012))) * side;
        float pl = aa(rbox(vec2(Z, Y - ${f(b.belt[1] - 0.29)}), vec2(0.23, 0.055), 0.01)) * rr + aa(rbox(vec2(Z, Y - ${f(b.y0 + 0.19)}), vec2(0.23, 0.055), 0.01)) * fr; float lt = step(0.45, fract(vO.z * 21.0 + 0.2)) * step(abs(Y - ${f(b.belt[1] - 0.29)}) * rr + abs(Y - ${f(b.y0 + 0.19)}) * fr, 0.032) * step(Z, 0.2);
        diffuseColor.rgb *= 1.0 - gp * 0.93; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.72, hd);
        float dirt = smoothstep(0.62, 0.2, Y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.15, 0.11), dirt * 0.3); 
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), gBlack); float seat = smoothstep(0.05, 0.0, rbox(vec2(fract((X - ${f(b.base)}) / 0.85) * 0.85 - 0.62, Y - belt - 0.12), vec2(0.13, 0.16), 0.08)) * 0.02; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.008, 0.011, 0.012) + seat * side, gGlass);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.55, 0.58, 0.6), vec3(0.95), inner), gLamp); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.008, 0.012) * (0.7 + 0.6 * step(0.5, fract(Y * 22.0))), gRed); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62) * (1.0 - lt * 0.93), clamp(pl, 0.0, 1.0));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.62, gBlack); roughnessFactor = mix(roughnessFactor, 0.04, gGlass); roughnessFactor = mix(roughnessFactor, 0.14, max(gLamp, gRed));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1.0 - max(gBlack, max(gGlass, gRed))); metalnessFactor = mix(metalnessFactor, 0.85, gLamp);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - gBlack * 0.9;');
  };
  m.customProgramCacheKey = () => 'june-car-' + k; mats.set(key, m); return m;
}
let wheelG: THREE.Group | null = null;
function wheel(): THREE.Group {
  if (wheelG) return wheelG; const g = wheelG = new THREE.Group(), V = (a: number, b: number) => new THREE.Vector2(a, b), tyre = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.92 }), alloy = new THREE.MeshStandardMaterial({ color: 0xaeb1b5, roughness: 0.3, metalness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.8 });
  const add = (G: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(G, m); o.castShadow = o.receiveShadow = true; g.add(o); };   // radius 1, outside at +z
  add(new THREE.LatheGeometry([V(0.66, -0.1), V(0.9, -0.105), V(0.97, -0.09), V(1, -0.06), V(1, 0.06), V(0.97, 0.09), V(0.9, 0.105), V(0.72, 0.1), V(0.67, 0.08)].map(p => V(p.x, p.y / 0.31)), 48).rotateX(Math.PI / 2), tyre); add(new THREE.LatheGeometry([V(0.69, 0.3), V(0.7, 0.27), V(0.65, 0.24), V(0.62, 0.05), V(0.62, -0.2)], 48).rotateX(Math.PI / 2), alloy); add(new THREE.CylinderGeometry(0.64, 0.64, 0.1, 32).rotateX(Math.PI / 2).translate(0, 0, -0.02), dark); add(new THREE.CylinderGeometry(0.45, 0.45, 0.02, 32).rotateX(Math.PI / 2).translate(0, 0, 0.06), alloy);
  for (let k = 0; k < 5; k++) for (const q of [-0.12, 0.12]) { const s = new THREE.Shape([V(-0.055, 0.08), V(0.055, 0.08), V(0.04 + q, 0.67), V(-0.04 + q, 0.67)]); add(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.02, bevelSegments: 2 }).translate(0, 0, 0.17).rotateZ(k * Math.PI * 0.4), alloy); }
  add(new THREE.SphereGeometry(0.11, 16, 8).scale(1, 1, 0.5).translate(0, 0, 0.22), alloy); return g;
}
export function car(k: Shape, colour: number, steer = 0): THREE.Group {
  const b = B[k], g = new THREE.Group(), E = b.L / 2, w = b.W / 2, paint = paintOf(k, colour), body = new THREE.Mesh(skinOf(k), paint); body.castShadow = body.receiveShadow = true; g.add(body);
  const black = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.9 }), floor = new THREE.Mesh(new THREE.BoxGeometry(b.L - 0.5, 0.36, b.W - 0.86), black); floor.position.y = b.y0 + 0.2; g.add(floor); const belly = new THREE.Mesh(new THREE.BoxGeometry(b.L - 0.35, 0.05, b.W - 0.25), black); belly.position.y = b.y0 + 0.05; belly.castShadow = true; g.add(belly);
  b.ax.forEach((a, i) => { for (const s of [1, -1]) { const h = new THREE.Group(), o = wheel().clone(); o.scale.setScalar(b.R); h.userData.axle = b.R; if (s < 0) o.rotation.y = Math.PI; o.rotation.z = a * 2 + s; h.add(o); h.position.set(E - a, b.R, s * (w - 0.135)); if (!i) h.rotation.y = steer; g.add(h);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(b.R * 1.19, b.R * 1.19, 0.4, 32, 1, true, -Math.PI * 0.62, Math.PI * 1.24).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 1, side: THREE.DoubleSide })); lip.position.set(E - a, b.R, s * (w - 0.235)); lip.rotation.z = 0; g.add(lip); } });
  const plain = new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.42, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03 }), glass = new THREE.MeshStandardMaterial({ color: 0x9fa8ad, roughness: 0.05, metalness: 1 });
  for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).scale(0.075, 0.075, 0.115), plain); m.position.set(E - b.base - 0.42, b.belt[0] + 0.13, s * (w + 0.08)); const gl = new THREE.Mesh(new THREE.CircleGeometry(1, 20).scale(0.09, 0.06, 1).rotateY(-Math.PI / 2), glass); gl.position.set(-0.07, 0, 0); m.add(gl); m.castShadow = true; g.add(m); const wi = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.5), black); wi.position.set(E - b.base - 0.1, b.top[5][1] + 0.05, s * 0.32 - 0.05); wi.rotation.x = 0.06; g.add(wi); }
  return g;
}

/** An autorickshaw, yellow over black: a rounded canopy, open sides, a tapering nose on one wheel. */
export function auto(): THREE.Group {
  const g = new THREE.Group(), std = (c: number, r: number, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, side: THREE.DoubleSide, ...o }), yellow = std(0xe0a412, 0.5, { clearcoat: 0.4, clearcoatRoughness: 0.25 }), black = std(0x101012, 0.45, { clearcoat: 0.8, clearcoatRoughness: 0.12 }), rub = std(0x0b0b0c, 0.9), hood = std(0xd29a10, 0.82), glass = std(0x0a0e10, 0.05, { clearcoat: 1, envMapIntensity: 1.5 }), seat = std(0x3a1512, 0.7), chrome = std(0xb8bbbe, 0.2, { metalness: 1 });
  const add = (G: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(G, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  /** Rounded sections along x: (x, half width, foot, head); `open`: the arch only, no floor. */
  const loft = (S: number[][], e: number, open = false) => { const n = 40, P: number[] = [], I: number[] = [], c = S.map((_, i) => i), R = (S.length - 1) * 5, at = (u: number, k: number) => { const i = Math.min(S.length - 2, Math.floor(u)), f = u - i, a = S[Math.max(0, i - 1)][k], b = S[i][k], d = S[i + 1][k], h = S[Math.min(S.length - 1, i + 2)][k]; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - h + f * (3 * (b - d) + h - a))); }; void c;
    for (let i = 0; i <= R; i++) { const u = Math.min(S.length - 1.0001, i / 5), x = at(u, 0), w = at(u, 1), y0 = at(u, 2), y1 = at(u, 3); for (let j = 0; j <= n; j++) { const a = open ? j / n * Math.PI : j / n * Math.PI * 2, co = Math.cos(a), si = Math.sin(a), q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e); P.push(x, open ? y0 + (y1 - y0) * q(si) : (y0 + y1) / 2 + (y1 - y0) / 2 * q(si), w * q(co)); } } for (let i = 0; i < R; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(I); G.computeVertexNormals(); return G; };
  add(loft([[-1.32, 0.5, 0.42, 0.86], [-1.3, 0.6, 0.34, 0.92], [-1.1, 0.64, 0.3, 0.94], [-0.6, 0.65, 0.29, 0.92], [-0.4, 0.65, 0.29, 0.62], [0, 0.64, 0.29, 0.5], [0.25, 0.63, 0.29, 0.5]], 0.32), black);
  add(loft([[0.2, 0.63, 0.29, 0.95], [0.45, 0.6, 0.29, 1.02], [0.75, 0.5, 0.33, 1.02], [1, 0.34, 0.4, 0.94], [1.14, 0.2, 0.48, 0.8], [1.18, 0.05, 0.56, 0.7]], 0.55), black); add(new THREE.BoxGeometry(0.02, 0.05, 1.27).translate(-1.325, 0.93, 0), yellow);
  const band = loft([[-1.33, 0.505, 0.7, 0.8], [-1.3, 0.615, 0.7, 0.8], [-1.1, 0.655, 0.7, 0.8], [-0.62, 0.662, 0.7, 0.8]], 0.32); add(band, yellow);
  add(loft([[-1.34, 0.5, 0.9, 1.58], [-1.31, 0.6, 0.9, 1.66], [-1.15, 0.635, 0.9, 1.72], [-0.66, 0.645, 0.9, 1.76]], 0.34, true), hood); add(loft([[-0.68, 0.645, 1.5, 1.76], [-0.2, 0.65, 1.5, 1.79], [0.3, 0.64, 1.5, 1.77], [0.7, 0.6, 1.5, 1.7], [0.82, 0.56, 1.5, 1.62]], 0.34, true), hood);
  const back = new THREE.Shape(); back.moveTo(-0.5, 0.9); back.lineTo(0.5, 0.9); back.lineTo(0.5, 1.48); back.quadraticCurveTo(0.5, 1.6, 0.38, 1.6); back.lineTo(-0.38, 1.6); back.quadraticCurveTo(-0.5, 1.6, -0.5, 1.48); add(new THREE.ShapeGeometry(back).rotateY(-Math.PI / 2).translate(-1.338, 0, 0), hood);
  const pane = (w: number, h: number, r: number) => { const s = new THREE.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return new THREE.ShapeGeometry(s, 8).rotateY(-Math.PI / 2); };
  add(pane(0.66, 0.26, 0.08).translate(-1.346, 1.32, 0), glass); add(pane(0.4, 0.13, 0.02).translate(-1.34, 0.55, 0), std(0xd9a91a, 0.6)); for (let k = 0; k < 7; k++) add(new THREE.BoxGeometry(0.004, 0.055, 0.022).translate(-1.345, 0.55, -0.14 + k * 0.046), rub);
  for (const s of [1, -1]) { add(new THREE.BoxGeometry(0.03, 0.15, 0.09).translate(-1.325, 0.79, s * 0.5), std(0x8c0f10, 0.2)); add(new THREE.BoxGeometry(0.03, 0.05, 0.09).translate(-1.327, 0.68, s * 0.5), std(0xd87a10, 0.2)); for (const [x0, y0, x1, y1] of [[0.62, 0.98, 0.8, 1.58], [-0.66, 0.9, -0.66, 1.6]]) add(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(x0, y0, s * (x0 > 0 ? 0.55 : 0.63)), new THREE.Vector3(x1, y1, s * (x0 > 0 ? 0.55 : 0.63))), 1, 0.018, 8), rub); add(new THREE.SphereGeometry(1, 14, 10).scale(0.03, 0.06, 0.08).translate(0.78, 1.18, s * 0.74), rub); add(new THREE.SphereGeometry(0.035, 10, 8).translate(1.02, 0.86, s * 0.27), std(0xd87a10, 0.2)); }
  const ws = add(pane(1.04, 0.58, 0.06), new THREE.MeshPhysicalMaterial({ color: 0x9fb2b8, roughness: 0.03, transparent: true, opacity: 0.28, clearcoat: 1, side: THREE.DoubleSide })); ws.rotation.z = -0.29; ws.position.set(0.71, 1.28, 0); ws.castShadow = false;
  add(new THREE.BoxGeometry(0.5, 0.14, 1.1).translate(-0.72, 0.68, 0), seat); add(new THREE.BoxGeometry(0.12, 0.48, 1.1).rotateZ(0.15).translate(-1.05, 0.96, 0), seat); add(new THREE.BoxGeometry(0.34, 0.12, 0.6).translate(0.05, 0.72, 0), seat); add(new THREE.CylinderGeometry(0.085, 0.07, 0.08, 20).rotateZ(-Math.PI / 2).translate(1.17, 0.78, 0), chrome); add(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 20).rotateZ(-Math.PI / 2).translate(1.215, 0.78, 0), std(0xdfe4e6, 0.08, { clearcoat: 1 })); add(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0.55, 1.05, -0.32), new THREE.Vector3(0.55, 1.05, 0.32)), 1, 0.014, 8), rub);
  add(loft([[0.62, 0.075, 0.3, 0.46], [0.8, 0.09, 0.4, 0.5], [0.95, 0.09, 0.4, 0.5], [1.14, 0.075, 0.28, 0.44]], 0.6), yellow); for (const [x, z] of [[0.88, 0], [-0.98, 0.5], [-0.98, -0.5]]) { const h = new THREE.Group(), o = wheel().clone(); o.scale.set(0.215, 0.215, 0.24); h.userData.axle = 0.215; if (z < 0) h.rotation.y = Math.PI; h.add(o); h.position.set(x, 0.215, z); g.add(h); } add(new THREE.BoxGeometry(2, 0.08, 1).translate(-0.3, 0.3, 0), rub);
  return g;
}
