// Step 1 of the taluka bake: the game's own ground (bare earth, roads levelled) for each map piece, written out as plain
// numbers for step 2 (bake.py).   node tools/taluka/ground.mjs <out folder> [goa: every piece, not only Tiswadi's]
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { pathToFileURL } from 'node:url';
const out = process.argv[2], tmp = path.join(os.tmpdir(), 'vg-ground-' + process.pid + '.mjs');
await build({ entryPoints: ['src/world/data.ts'], bundle: true, format: 'esm', platform: 'node', outfile: tmp, define: { 'import.meta.env.BASE_URL': '"/"' }, loader: { '.jpg': 'empty', '.png': 'empty', '.webp': 'empty' }, logLevel: 'error' });
const { Ground, bareEarth, bridgeProfiles } = await import(pathToFileURL(tmp).href); fs.rmSync(tmp);
for (const k of process.argv[3] === 'goa' ? JSON.parse(fs.readFileSync('public/data/goa/index.json', 'utf8')).map(q => q.key) : ['r0c0', 'r0c1', 'r-1c0', 'r-1c1', 'r1c0', 'r1c1']) {
  const d = JSON.parse(fs.readFileSync(k === 'r0c0' ? 'public/data/panjim.json' : `public/data/goa/${k}.json`, 'utf8')); bareEarth(d); const g = new Ground(d);
  fs.writeFileSync(path.join(out, k + '.corner'), Buffer.from(g.corner.buffer, g.corner.byteOffset, g.corner.byteLength)); fs.writeFileSync(path.join(out, k + '.wet'), Buffer.from(g.wet));
  // bridges, as the game draws them: a point every few metres with the deck's height there
  const P = bridgeProfiles(d, g), B = []; for (const r of d.r) if (r[2] & 1) { const f = P.get(r[0]); if (!f) continue; const q = []; let s = 0; for (let i = 0; i < r[0].length; i += 2) { const x = r[0][i] * 20, z = r[0][i + 1] * 20; if (i) { const a = q[q.length - 1], L = Math.hypot(x - a[0], z - a[1]), n = Math.max(1, Math.ceil(L / 8)), [ax, az] = a; for (let k = 1; k <= n; k++) q.push([ax + (x - ax) * k / n, az + (z - az) * k / n, f(s + L * k / n)]); s += L; } else q.push([x, z, f(0)]); } B.push({ q, w: r[1], fl: r[2], c: r[3] }); }
  fs.writeFileSync(path.join(out, k + '.bridges.json'), JSON.stringify(B)); console.log('  bridges', B.length, 'highest', Math.max(0, ...B.flatMap(b => b.q.map(q => q[2]))).toFixed(1));
  let lo = 1e9, hi = -1e9; for (const v of g.corner) { lo = Math.min(lo, v); hi = Math.max(hi, v); } console.log(k, g.W, g.H, 'height', lo.toFixed(1), hi.toFixed(1));
}
