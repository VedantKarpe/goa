import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

/** A browser that asked for a file in the minute an update went out may have been given a web page instead, and told to keep it for a year: the game
 *  then never starts again there. When one of the game's files fails, every one of them is looked at, the wrong ones are fetched afresh, and the page
 *  opens again: once in two minutes at the most. It has to work when nothing else does, so it stands in the page itself. */
const HEAL = `(function(){var busy=0;function heal(){var k='vg-heal',n=Date.now();try{if(n-(+sessionStorage.getItem(k)||0)<12e4)return;sessionStorage.setItem(k,n)}catch(e){return}if(busy)return;busy=1;var bad=function(r){return !r.ok||/text\\/html/.test(r.headers.get('content-type')||'')};Promise.all(FILES.map(function(f){return fetch(f).then(function(r){if(bad(r))return fetch(f,{cache:'reload'}).then(function(q){return q.blob()})}).catch(function(){})})).then(function(){location.reload()})}
addEventListener('error',function(e){var t=e.target,u=t&&(t.src||t.href);if(u&&/\\/assets\\//.test(u)&&/^(SCRIPT|LINK)$/.test(t.tagName))heal()},true);addEventListener('vite:preloadError',heal);addEventListener('unhandledrejection',function(e){if(/dynamically imported module|module script failed/i.test(String(e.reason&&e.reason.message)))heal()})})()`;
const selfHeal: Plugin = {
  name: 'self-heal', apply: 'build',
  transformIndexHtml: { order: 'post', handler(_html, ctx) { const all = Object.keys(ctx.bundle ?? {}).filter(f => /^assets\/.*\.(js|css)$/.test(f)); return [{ tag: 'script', children: HEAL.replace('FILES', () => JSON.stringify(all)), injectTo: 'head-prepend' }]; } },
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

/** The realistic ride is not in the live build (src/systems/realRide.ts), but Cloudflare goes on handing out a page that is gone for up to a week: its
 *  old address leads to the map instead. */
const closedRide: Plugin = {
  name: 'closed-ride', apply: 'build',
  writeBundle(o) { if (!existsSync(join(o.dir!, 'tiswadi.html'))) appendFileSync(join(o.dir!, '_redirects'), '/tiswadi / 302\n/tiswadi.html / 302\n'); },
};

// base './' so the built game runs from any folder (GitHub Pages, a phone app wrapper, a plain file server)
export default defineConfig(({ mode }) => ({
  base: './',
  assetsInclude: ['**/*.glbz', '**/*.binz'],
  plugins: [selfHeal, gameFiles, packModels, packGround, closedRide],
  build: { target: 'es2020', chunkSizeWarningLimit: 1500, rollupOptions: { input: mode === 'trial' ? ['index.html', 'tiswadi.html'] : ['index.html'] } },
  // keep a ||= b as it is (every es2020 browser we target has it): lowering it broke MapLibre's minified code (the map home trial)
  esbuild: { supported: { 'logical-assignment': true } },
}));
