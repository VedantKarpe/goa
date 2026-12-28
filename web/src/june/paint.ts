// The recipes of the surfaces (tex.ts), and the painting of one: sums only, so that helpers beside the page (paint.worker.ts) can do them.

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

/** How many points across; metres across; metres from height 0 to 1; [height 0..1, r, g, b (as seen, 0..1), roughness] at each point. */
export type Recipe = [number, number, number, (x: number, y: number, o: Float32Array) => void];
const R = (...r: Recipe): Recipe => r;
/** Colour, bumps and roughness, four bytes a point. */
export function paint([N, metres, deep, at]: Recipe): Uint8Array[] {
  const H = new Float32Array(N * N), C = new Uint8Array(N * N * 4), Q = new Uint8Array(N * N * 4), M = new Uint8Array(N * N * 4), o = new Float32Array(5);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { at((x + 0.5) / N, (y + 0.5) / N, o); H[i] = o[0]; C[i * 4] = cl(o[1]) * 255; C[i * 4 + 1] = cl(o[2]) * 255; C[i * 4 + 2] = cl(o[3]) * 255; C[i * 4 + 3] = 255; Q[i * 4] = 255; Q[i * 4 + 1] = cl(o[4]) * 255; Q[i * 4 + 2] = 0; Q[i * 4 + 3] = 255; }
  const k = deep * N / metres / 2;
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const X = (H[y * N + (x + N - 1) % N] - H[y * N + (x + 1) % N]) * k, Y = (H[((y + N - 1) % N) * N + x] - H[((y + 1) % N) * N + x]) * k, l = 1 / Math.hypot(X, Y, 1); M[i * 4] = (X * l * 0.5 + 0.5) * 255; M[i * 4 + 1] = (Y * l * 0.5 + 0.5) * 255; M[i * 4 + 2] = (l * 0.5 + 0.5) * 255; M[i * 4 + 3] = 255; }
  return [C, M, Q];
}
/** Tiling scattered stones: nearest-stone height and a number for each. */
function stones(cells: number, seed: number) { const r = rng(seed), P = Array.from({ length: cells * cells }, () => [r(), r(), r(), 0.55 + r() * 0.6]);
  return (x: number, y: number, o: number[]) => { const u = x * cells, v = y * cells, i = Math.floor(u), j = Math.floor(v); let b = 9, id = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q + cells) % cells) * cells + (i + p + cells) % cells, S = P[k], d = Math.hypot(i + p + S[0] - u, j + q + S[1] - v) / S[3]; if (d < b) { b = d; id = S[2]; } } o[0] = b; o[1] = id; }; }

/** Crushed stones packed side by side: how far a point is from the nearest gap, and two numbers for its stone. */
function gravel(cells: number, seed: number) { const r = rng(seed), P = Array.from({ length: cells * cells }, () => [0.1 + r() * 0.8, 0.1 + r() * 0.8, r(), r()]);
  return (x: number, y: number, o: number[]) => { const u = x * cells, v = y * cells, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, S = P[0]; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = P[((j + q + cells) % cells) * cells + (i + p + cells) % cells], dx = Math.abs(i + p + k[0] - u), dy = Math.abs(j + q + k[1] - v), d = Math.max(dx, dy) * 0.55 + Math.hypot(dx, dy) * 0.5; if (d < a) { b = a; a = d; S = k; } else if (d < b) b = d; } o[0] = b - a; o[1] = S[2]; o[2] = S[3]; }; }
/** Rolled asphalt after some years: the tar worn off the tops of the stones, pale and dark ones, tar and dust between them. */
export function asphalt(): Recipe { const s1 = gravel(172, 3), s2 = gravel(330, 9), f = fbm(4, 21, 6), w = fbm(14, 33, 4), g = noise(512, 4), q = [0, 0, 0], p = [0, 0, 0];
  return R(1024, 1.9, 0.005, (x, y, o) => { s1(x, y, q); s2(x, y, p); const bare = sm(0.3, 0.75, w(x, y) * 0.45 + q[2] * 0.55), a = sm(0.05, 0.24, q[0]) * bare, b = sm(0.06, 0.3, p[0]) * (1 - a), n = f(x, y), t = q[1], pale = t > 0.95 ? 0.13 : t < 0.25 ? -0.06 : (t - 0.5) * 0.1, tar = 0.215 + (p[1] - 0.5) * 0.09 * b + b * 0.035, v = tar * (1 - a) + (0.315 + pale) * a + (n - 0.5) * 0.06 + (g(x, y) - 0.5) * 0.055, warm = a * (q[2] - 0.45) * 0.09; o[0] = a * 0.75 + b * 0.35 + g(x, y) * 0.08; o[1] = v * (1 + warm); o[2] = v; o[3] = v * (1.01 - warm); o[4] = 0.95 - a * 0.13 + (n - 0.5) * 0.08; }); }
export function plaster(): Recipe { const f = fbm(3, 31, 6), n = fbm(8, 41, 5), g = noise(300, 6), c = fbm(5, 77, 5);
  return R(1024, 3.2, 0.012, (x, y, o) => { const a = f(x, y), b = n(x, y), cr = 1 - sm(0, 0.006, Math.abs(c(x, y) - 0.5)), crk = cr * sm(0.52, 0.6, a), pat = sm(0.62, 0.7, b) * 0.06; const v = 0.9 + (a - 0.5) * 0.22 + (g(x, y) - 0.5) * 0.035 - crk * 0.2 - pat; o[0] = a * 0.6 + g(x, y) * 0.12 - crk * 0.35; o[1] = v; o[2] = v * 0.992; o[3] = v * 0.975; o[4] = 0.88 + (b - 0.5) * 0.14; }); }
export function concrete(): Recipe { const f = fbm(4, 51, 6), n = fbm(16, 61, 4), g = noise(256, 8), p = stones(40, 17), q = [0, 0];
  return R(512, 2, 0.006, (x, y, o) => { p(x, y, q); const pit = q[1] > 0.8 ? 1 - sm(0.08, 0.2, q[0]) : 0, a = f(x, y), b = n(x, y), v = 0.62 + (a - 0.5) * 0.34 + (b - 0.5) * 0.12 + (g(x, y) - 0.5) * 0.05 - pit * 0.12; o[0] = b * 0.4 + g(x, y) * 0.15 - pit * 0.7; o[1] = v; o[2] = v * 0.985; o[3] = v * 0.95; o[4] = 0.9; }); }
/** Interlocking concrete pavers, as on Goa's pavements: worn, a few sunk, dirt and moss in the joints. */
export function pavers(): Recipe { const nx = 10, ny = 20, r = rng(8), id = Array.from({ length: nx * ny * 2 }, () => [r(), r(), r()]), f = fbm(3, 71, 6), g = noise(256, 2), d = fbm(8, 91, 4);
  return R(1024, 2.2, 0.012, (x, y, o) => { let v = y * ny, j = Math.floor(v), u = x * nx + (j % 2) * 0.5, wob = Math.sin(v * Math.PI * 2) * 0.05; u += wob; const i = Math.floor(u), S = id[((j % ny) * nx + ((i % nx) + nx) % nx)], fx = u - i, fy = v - j, e = Math.min(fx, 1 - fx) * 0.22 * 10, ey = Math.min(fy, 1 - fy) * 0.11 * 10, m = sm(0.03, 0.13, Math.min(e, ey)), a = f(x, y), t = 0.52 + (S[0] - 0.5) * 0.15 + (a - 0.5) * 0.24 + (g(x, y) - 0.5) * 0.07, red = S[1] > 0.0 ? 1 : 0, dirt = sm(0.5, 0.75, d(x, y)) * 0.25;
    o[0] = m * (0.75 + (S[2] - 0.5) * 0.25) + g(x, y) * 0.06; const k = (0.42 + 0.58 * m) * (1 - dirt * 0.5); o[1] = t * k * (0.94 + red * 0.1); o[2] = t * k * 0.9; o[3] = t * k * 0.82; o[4] = 0.88 - m * 0.05; }); }
/** Big square paving slabs, 60 cm, buff and grey, some replaced, some chipped or sunk; grime in the joints. */
export function slabs(): Recipe { const n = 6, r = rng(38), id = Array.from({ length: n * n }, () => [r(), r(), r(), r()]), f = fbm(4, 171, 6), g = noise(256, 12), d = fbm(10, 191, 4), s = stones(120, 41), q = [0, 0];
  return R(1024, 3.6, 0.006, (x, y, o) => { const u = x * n, v = y * n, i = Math.floor(u), j = Math.floor(v), S = id[j * n + i], fx = u - i, fy = v - j, e = Math.min(fx, 1 - fx, fy, 1 - fy) * 0.6, m = sm(0.003, 0.011, e + (d(x, y) - 0.5) * 0.008), a = f(x, y), st = sm(0.55, 0.75, d(x, y)); s(x, y, q); const t = 0.6 + (S[0] - 0.5) * 0.14 + (a - 0.5) * 0.24 + (g(x, y) - 0.5) * 0.06 + (q[1] - 0.5) * 0.07 * cl(1 - q[0]) - st * 0.1, k = (0.45 + 0.55 * m) * (0.9 + 0.1 * sm(0.01, 0.09, e)), w = S[1] * 0.07;
    o[0] = m * (0.8 + (S[2] - 0.5) * 0.2 + ((fx - 0.5) * (S[3] - 0.5)) * 0.25) + g(x, y) * 0.05; o[1] = t * k * (1.03 + w); o[2] = t * k * 0.94; o[3] = t * k * (0.82 - w); o[4] = 0.84 - st * 0.1; }); }
export function bark(): Recipe { const f = fbm(6, 101, 5), n = noise(22, 5, 5), g = fbm(16, 111, 4);
  return R(512, 1.2, 0.05, (x, y, o) => { const w = f(x, y) * 0.35, a = Math.abs(n(x + w * 0.12, y) - 0.5) * 2, h = Math.sqrt(a) * 0.7 + g(x, y) * 0.3, v = 0.2 + h * 0.3; o[0] = h; o[1] = v * 1.06; o[2] = v * 0.94; o[3] = v * 0.8; o[4] = 0.95; }); }
export function soil(): Recipe { const f = fbm(4, 121, 6), s = stones(70, 23), q = [0, 0]; return R(512, 1.8, 0.02, (x, y, o) => { s(x, y, q); const a = f(x, y), p = q[1] > 0.7 ? cl(1 - q[0] * 1.6) : 0, v = 0.36 + (a - 0.5) * 0.3 + p * 0.1; o[0] = a * 0.6 + p * 0.4; o[1] = v * 1.12; o[2] = v * 0.86; o[3] = v * 0.62; o[4] = 0.97; }); }
/** Mangalore tiles seen from over the eave: rows up the slope. */
export function tiles(): Recipe { const nx = 8, ny = 6, r = rng(12), id = Array.from({ length: nx * ny }, () => [r(), r()]), f = fbm(4, 131, 5), g = noise(200, 3);
  return R(1024, 2, 0.05, (x, y, o) => { const v = y * ny, j = Math.floor(v), u = x * nx, i = Math.floor(u), S = id[(j % ny) * nx + i % nx], fx = u - i, fy = v - j, roll = Math.pow(Math.abs(Math.sin(fx * Math.PI)), 0.6), lap = 1 - fy, a = f(x, y), v0 = 0.62 + (S[0] - 0.5) * 0.24 + (a - 0.5) * 0.35, black = sm(0.52, 0.72, a) * 0.55, edge = sm(0, 0.06, fy) * (0.6 + 0.4 * sm(0, 0.12, Math.min(fx, 1 - fx)));
    o[0] = roll * 0.55 + lap * 0.45 + g(x, y) * 0.02; const k = v0 * edge * (1 - black); o[1] = k * 1.05; o[2] = k * 0.52; o[3] = k * 0.36; o[4] = 0.88; }); }
