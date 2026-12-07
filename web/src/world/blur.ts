// Blurs and spreads over a whole map's tiles, done one direction at a time (along the rows, then down the columns):
// the same result as looking at every neighbour of every tile, in a fraction of the time (a piece of Goa is 600,000
// tiles, and the ground and the water each need a few passes before the game starts).

/** A weighted blur, weights w[k] at offsets k - r (the same each way); at the edges only the tiles inside count. */
export function blurWeighted(f: Float32Array, W: number, H: number, w: number[]): Float32Array {
  if (w.length === 3 && W > 2 && H > 2) return blur3(f, W, H, w[0], w[1]);
  const r = (w.length - 1) / 2, tmp = new Float32Array(W * H), o = new Float32Array(W * H);
  const sx = new Float32Array(W), sy = new Float32Array(H);   // the weight inside the map, per column and per row
  for (let x = 0; x < W; x++) { let s = 0; for (let k = -r; k <= r; k++) if (x + k >= 0 && x + k < W) s += w[k + r]; sx[x] = s; }
  for (let y = 0; y < H; y++) { let s = 0; for (let k = -r; k <= r; k++) if (y + k >= 0 && y + k < H) s += w[k + r]; sy[y] = s; }
  for (let y = 0; y < H; y++) { const row = y * W; for (let x = 0; x < W; x++) {
    let s = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < W) s += f[row + xx] * w[k + r]; }
    tmp[row + x] = s / sx[x];
  } }
  for (let y = 0; y < H; y++) { const row = y * W; for (let x = 0; x < W; x++) {
    let s = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < H) s += tmp[yy * W + x] * w[k + r]; }
    o[row + x] = s / sy[y];
  } }
  return o;
}

/** blurWeighted with weights (a, b, a): the edges as there, the inside without any checks. */
function blur3(f: Float32Array, W: number, H: number, a: number, b: number): Float32Array {
  const tmp = new Float32Array(W * H), o = new Float32Array(W * H), full = 2 * a + b, edge = a + b;
  for (let y = 0; y < H; y++) {
    const r = y * W;
    tmp[r] = (f[r] * b + f[r + 1] * a) / edge;
    for (let i = r + 1, e = r + W - 1; i < e; i++) tmp[i] = (f[i - 1] * a + f[i] * b + f[i + 1] * a) / full;
    tmp[r + W - 1] = (f[r + W - 2] * a + f[r + W - 1] * b) / edge;
  }
  for (let x = 0; x < W; x++) { o[x] = (tmp[x] * b + tmp[x + W] * a) / edge; const l = (H - 1) * W + x; o[l] = (tmp[l - W] * a + tmp[l] * b) / edge; }
  for (let i = W, e = (H - 1) * W; i < e; i++) o[i] = (tmp[i - W] * a + tmp[i] * b + tmp[i + W] * a) / full;
  return o;
}

/** The largest value among the tiles at offsets dxs along the row and dys down the column (a rectangle of them). */
export function spreadMax(f: Float32Array, W: number, H: number, dxs: number[], dys: number[]): Float32Array {
  const tmp = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { const row = y * W; for (let x = 0; x < W; x++) {
    let m = 0; for (const k of dxs) { const xx = x + k; if (xx >= 0 && xx < W) { const v = f[row + xx]; if (v > m) m = v; } }
    tmp[row + x] = m;
  } }
  for (let y = 0; y < H; y++) { const row = y * W; for (let x = 0; x < W; x++) {
    let m = 0; for (const k of dys) { const yy = y + k; if (yy >= 0 && yy < H) { const v = tmp[yy * W + x]; if (v > m) m = v; } }
    o[row + x] = m;
  } }
  return o;
}
