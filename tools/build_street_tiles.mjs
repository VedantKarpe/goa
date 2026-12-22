// The map home's street map, served from our own site: Goa's OpenStreetMap vector tiles cut out of
// Protomaps' free daily build, plus the style, fonts and icons it needs. Nothing on the street map
// then calls another server.
//
//   node tools/build_street_tiles.mjs [YYYYMMDD] [--assets]   (from the repo root; default: the latest build;
//                                                              --assets: the style, fonts and icons only)
//
// Writes web/public/data/goa/street/: {z}/{x}/{y}.pbf (zoom 0-14, MapLibre zooms z14 further itself),
// style.json (Protomaps "light", English labels, 3D buildings), fonts/, sprites/.
// Data © OpenStreetMap contributors (ODbL); tiles by Protomaps (protomaps.com); Noto fonts (OFL).
import { PMTiles } from '../web/node_modules/pmtiles/dist/esm/index.js';
import { layers, namedFlavor } from '../web/node_modules/@protomaps/basemaps/dist/esm/index.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const OUT = 'web/public/data/goa/street';
const BOX = [73.568, 14.8679, 74.4517, 15.7943];   // the home's map of Goa (GOA in web/src/home/mlmap.ts)
const MAXZ = 14;
const ASSETS = 'https://protomaps.github.io/basemaps-assets';
const FONTS = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'];   // the style's own
const BOLD = 'https://tiles.openfreemap.org/fonts/Noto Sans Bold';   // our pins and town names (Protomaps has no bold)
// Latin, Latin-1/extended, combining marks, Devanagari (Konkani/Marathi names), punctuation, symbols
const RANGES = [0, 256, 512, 768, 2304, 7680, 8192, 8448];

const save = async (p, data) => { await mkdir(dirname(p), { recursive: true }); await writeFile(p, data); };
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return Buffer.from(await r.arrayBuffer()); };

const ONLY_ASSETS = process.argv.includes('--assets');
let date = process.argv.slice(2).find(a => /^\d{8}$/.test(a));
if (!date) { const b = await (await fetch('https://build-metadata.protomaps.dev/builds.json')).json(); date = b.at(-1).key.replace('.pmtiles', ''); }
const src = new PMTiles(`https://build.protomaps.com/${date}.pmtiles`);
const head = await src.getHeader();
console.log(`Protomaps build ${date}, tiles to z${MAXZ}`);

const tx = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z);
const ty = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
const jobs = [];
for (let z = 0; z <= MAXZ; z++) for (let x = tx(BOX[0], z); x <= tx(BOX[2], z); x++) for (let y = ty(BOX[3], z); y <= ty(BOX[1], z); y++) jobs.push([z, x, y]);

let n = 0, bytes = 0, empty = 0;
const work = async () => {
  for (let j; (j = jobs.shift());) {
    const [z, x, y] = j;
    const t = await src.getZxy(z, x, y);
    if (!t?.data) { empty++; continue; }
    const d = Buffer.from(t.data);
    await save(`${OUT}/${z}/${x}/${y}.pbf`, d); n++; bytes += d.length;
  }
};
if (!ONLY_ASSETS) await Promise.all(Array.from({ length: 12 }, work));
if (!ONLY_ASSETS) console.log(`${n} tiles (${empty} empty, all sea), ${(bytes / 1e6).toFixed(1)} MB`);

for (const f of FONTS) for (const r of RANGES) {
  const range = `${r}-${r + 255}`;
  await save(`${OUT}/fonts/${f}/${range}.pbf`, await get(`${ASSETS}/fonts/${encodeURIComponent(f)}/${range}.pbf`));
}
for (const r of RANGES) { const range = `${r}-${r + 255}`; await save(`${OUT}/fonts/Noto Sans Bold/${range}.pbf`, await get(`${BOLD}/${range}.pbf`)); }
for (const s of ['light.json', 'light.png', 'light@2x.json', 'light@2x.png']) await save(`${OUT}/sprites/${s}`, await get(`${ASSETS}/sprites/v4/${s}`));

// Style with {ROOT} where the page puts this folder's address (a style needs full URLs)
const ls = layers('protomaps', namedFlavor('light'), { lang: 'en' });
const style = {
  version: 8,
  glyphs: '{ROOT}fonts/{fontstack}/{range}.pbf',
  sprite: '{ROOT}sprites/light',
  sources: { protomaps: {
    type: 'vector', tiles: ['{ROOT}{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: MAXZ,
    bounds: BOX, attribution: '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
  } },
  layers: ls.flatMap(l => l.id !== 'buildings' ? [l] : [{
    id: 'buildings-3d', type: 'fill-extrusion', source: 'protomaps', 'source-layer': 'buildings', minzoom: 14,
    paint: {
      'fill-extrusion-color': '#e4ded3',
      'fill-extrusion-height': ['coalesce', ['get', 'height'], 6],
      'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
      'fill-extrusion-opacity': 0.9,
    },
  }]),
};
await save(`${OUT}/style.json`, JSON.stringify(style));
console.log(`style: ${style.layers.length} layers; build ${date}, header maxzoom ${head.maxZoom}`);
