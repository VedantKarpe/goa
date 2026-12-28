import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';

/** The game's own files by their built names, put in the page for the map home to fetch ahead (src/home/ahead.ts). */
const gameFiles: Plugin = {
  name: 'game-files', apply: 'build',
  transformIndexHtml: { order: 'post', handler(_html, ctx) {
    const all = ctx.bundle ?? {}, out = new Set<string>();
    const add = (f: string) => { const c = all[f]; if (!c || c.type !== 'chunk' || out.has(f)) return; out.add(f); c.viteMetadata?.importedCss.forEach(x => out.add(x)); c.imports.forEach(add); };
    for (const c of Object.values(all)) if (c.type === 'chunk' && c.moduleIds.some(id => id.endsWith('/src/main.ts'))) add(c.fileName);
    return [{ tag: 'script', children: `window.VG_CODE=${JSON.stringify([...out])}`, injectTo: 'head' }];
  } },
};

/** A gzipped copy of every 3D model beside the plain one (src/world/modelFile.ts unpacks it): Cloudflare sends .glb files uncompressed. */
const packModels: Plugin = {
  name: 'pack-models', apply: 'build',
  writeBundle(o) { const dir = join(o.dir!, 'models'); for (const f of readdirSync(dir)) if (f.endsWith('.glb')) writeFileSync(join(dir, f + 'z'), gzipSync(readFileSync(join(dir, f)), { level: 9 })); },
};

/** The ride's ground and walking tables, gzipped where they lie (src/june/unzip.ts takes them either way): Cloudflare sends .bin files uncompressed. */
const packGround: Plugin = {
  name: 'pack-ground', apply: 'build',
  writeBundle(o) { const d = o.dir!, ride = join(d, 'data/ride'), all = [join(d, 'data/tiswadi/ground.bin'), ...(existsSync(ride) ? readdirSync(ride).map(p => join(ride, p, 'ground.bin')) : []), ...readdirSync(join(d, 'assets')).filter(f => /^limbs-.*\.bin$/.test(f)).map(f => join(d, 'assets', f))]; for (const f of all) if (existsSync(f)) { const b = readFileSync(f); if (b[0] !== 0x1f || b[1] !== 0x8b) writeFileSync(f, gzipSync(b, { level: 9 })); } },
};

// base './' so the built game runs from any folder (GitHub Pages, a phone app wrapper, a plain file server)
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glbz', '**/*.binz'],
  plugins: [gameFiles, packModels, packGround],
  build: { target: 'es2020', chunkSizeWarningLimit: 1500, rollupOptions: { input: ['index.html', 'tiswadi.html'] } },
  // keep a ||= b as it is (every es2020 browser we target has it): lowering it broke MapLibre's minified code (the map home trial)
  esbuild: { supported: { 'logical-assignment': true } },
});
