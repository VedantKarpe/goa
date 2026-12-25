// The soft light of the scooter ride's street, worked out once: node tools/bake_ride_light.mjs [port]
// With a local copy of the game running on that port, it takes the dressed street's shape from the page, sends 128 rays
// from every corner into the half-sphere it faces, and stores one byte a corner: open sky counts most, the road and the
// walls across the way throw a little back, and something close by (an awning, a balcony, a reveal) almost nothing.
// Run it again after any change to areas/rideStreet.ts: a file that no longer fits is left unused (a warning says so).
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const PORT = process.argv[2] ?? 5179, OUT = new URL('../web/src/areas/rideLight.bin', import.meta.url), RAYS = 128, nap = ms => new Promise(r => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgbake-')), dbg = 9900 + (process.pid % 90);
const b = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--remote-debugging-port=' + dbg, '--user-data-dir=' + dir, '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
let t; for (let i = 0; i < 50 && !t; i++) { await nap(200); try { t = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find(x => x.type === 'page'); } catch { /* not up yet */ } }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0; const w = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); w.get(m.id)?.(m.result); w.delete(m.id); };
const cdp = (method, params = {}) => new Promise(r => { w.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }), ev = async x => { const r = await cdp('Runtime.evaluate', { expression: x, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await cdp('Page.navigate', { url: `http://localhost:${PORT}/?play=1&ride=1` });
for (let i = 0; i < 600 && !await ev("!!(window.rk&&rk.scene.getObjectByName('ride street'))"); i++) await nap(100);
const got = JSON.parse(await ev(`(() => { const f = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  return JSON.stringify(rk.scene.getObjectByName('ride street').children.filter(m => /^ride (solid|cut)/.test(m.name)).map(m => ({ cut: m.name === 'ride cut', p: f(m.geometry.attributes.position.array), n: f(m.geometry.attributes.normal.array), u: f(m.geometry.attributes.uv.array), i: f(new Uint32Array(m.geometry.index.array)) }))); })()`));
ws.close(); b.kill(); await nap(400); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* still closing */ }
const F = s => { const q = Buffer.from(s, 'base64'); return new Float32Array(q.buffer.slice(q.byteOffset, q.byteOffset + q.length)); }, U = s => { const q = Buffer.from(s, 'base64'); return new Uint32Array(q.buffer.slice(q.byteOffset, q.byteOffset + q.length)); };
const parts = got.map(g => ({ cut: g.cut, p: F(g.p), n: F(g.n), u: F(g.u), i: U(g.i) })), T0 = Date.now(), ox = parts[0].p[0], oz = parts[0].p[2];
// what stops light: every solid face, and of the cut-out ones the awnings and the goods (not railings or bunting)
const tri = []; for (const q of parts) for (let k = 0; k < q.i.length; k += 3) { const [a, c, e] = [q.i[k], q.i[k + 1], q.i[k + 2]]; if (q.cut && (1 - q.u[a * 2 + 1]) * 4096 < 3326) continue; for (const v of [a, c, e]) tri.push(q.p[v * 3] - ox, q.p[v * 3 + 1], q.p[v * 3 + 2] - oz); }
const X = new Float64Array(tri), N = X.length / 9, ids = Uint32Array.from({ length: N }, (_, i) => i), cen = new Float64Array(N * 3); for (let i = 0; i < N; i++) for (let a = 0; a < 3; a++) cen[i * 3 + a] = (X[i * 9 + a] + X[i * 9 + 3 + a] + X[i * 9 + 6 + a]) / 3;
const box = [], kid = []; const make = (lo, hi) => { const me = kid.length, B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; kid.push(null); box.push(B); for (let k = lo; k < hi; k++) for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) { const q = X[ids[k] * 9 + v * 3 + a]; if (q < B[a]) B[a] = q; if (q > B[a + 3]) B[a + 3] = q; }
  if (hi - lo <= 4) { kid[me] = [-1, lo, hi]; return me; } let ax = 0; for (let a = 1; a < 3; a++) if (B[a + 3] - B[a] > B[ax + 3] - B[ax]) ax = a; ids.subarray(lo, hi).sort((p, q) => cen[p * 3 + ax] - cen[q * 3 + ax]); const mid = (lo + hi) >> 1, l = make(lo, mid), r = make(mid, hi); kid[me] = [l, r, 0]; return me; }; make(0, N);
const st = new Int32Array(128);
function cast(px, py, pz, dx, dy, dz) { let best = 1e9, n = 0; st[n++] = 0; const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
  while (n) { const k = st[--n], B = box[k]; const x0 = (B[0] - px) * ix, x1 = (B[3] - px) * ix, y0 = (B[1] - py) * iy, y1 = (B[4] - py) * iy, z0 = (B[2] - pz) * iz, z1 = (B[5] - pz) * iz, a = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0), c = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best); if (a > c) continue;
    const K = kid[k]; if (K[0] >= 0) { st[n++] = K[0]; st[n++] = K[1]; continue; }
    for (let q = K[1]; q < K[2]; q++) { const o = ids[q] * 9, ax = X[o + 3] - X[o], ay = X[o + 4] - X[o + 1], az = X[o + 5] - X[o + 2], bx = X[o + 6] - X[o], by = X[o + 7] - X[o + 1], bz = X[o + 8] - X[o + 2], hx = dy * bz - dz * by, hy = dz * bx - dx * bz, hz = dx * by - dy * bx, D = ax * hx + ay * hy + az * hz; if (Math.abs(D) < 1e-10) continue; const f = 1 / D, sx = px - X[o], sy = py - X[o + 1], sz = pz - X[o + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = f * (dx * qx + dy * qy + dz * qz); if (v < 0 || u + v > 1) continue; const d = f * (bx * qx + by * qy + bz * qz); if (d > 1e-3 && d < best) best = d; } }
  return best; }
const dirs = Array.from({ length: RAYS }, (_, i) => { const r = Math.sqrt((i + 0.5) / RAYS), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; }), out = [];
for (const q of parts) { const nv = q.p.length / 3, o = new Uint8Array(nv), mid = new Float64Array(nv * 3), cnt = new Uint8Array(nv);
  for (let k = 0; k < q.i.length; k += 3) { const t3 = [q.i[k], q.i[k + 1], q.i[k + 2]]; for (const v of t3) { cnt[v]++; for (let a = 0; a < 3; a++) mid[v * 3 + a] += (q.p[t3[0] * 3 + a] + q.p[t3[1] * 3 + a] + q.p[t3[2] * 3 + a]) / 3; } }
  for (let v = 0; v < nv; v++) { const nx = q.n[v * 3], ny = q.n[v * 3 + 1], nz = q.n[v * 3 + 2], tx = Math.abs(ny) < 0.9 ? -nz : 1, ty = 0, tz = Math.abs(ny) < 0.9 ? nx : 0, tl = Math.hypot(tx, tz), ux = tx / tl, uz = tz / tl, wx = ny * uz - nz * ty, wy = nz * ux - nx * uz, wz = nx * ty - ny * ux;
    // (from a hair inside the face, so a corner touching the next wall is not buried in it)
    const P = [0, 1, 2].map(a => { const m = mid[v * 3 + a] / cnt[v], c = q.p[v * 3 + a]; return c + (m - c) * 0.12 - (a === 0 ? ox : a === 2 ? oz : 0) + [nx, ny, nz][a] * 0.03; }); let s = 0;
    for (const [a, c, e] of dirs) { const dx = ux * a + wx * c + nx * e, dy = wy * c + ny * e, dz = uz * a + wz * c + nz * e, d = cast(P[0], P[1], P[2], dx, dy, dz); s += d > 1e8 ? (dy > 0 ? 1 : 0.7) : 0.62 * Math.min(1, d / 6); }
    o[v] = Math.round(Math.max(0, Math.min(1, s / RAYS / 0.84)) * 63) * 4 + 3; } out.push(o); }
fs.writeFileSync(OUT, Buffer.concat(out)); const all = Buffer.concat(out); console.log('faces', N, 'corners', all.length, 'mean', (all.reduce((a, c) => a + c, 0) / all.length | 0), 'took', ((Date.now() - T0) / 1000).toFixed(1), 's'); process.exit(0);
