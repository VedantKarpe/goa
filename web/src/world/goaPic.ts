// The picture of all of Goa (tools/build_goa_map.py) and the list of pieces, asked for the moment the page opens, while the
// world is still building: the minimap and the far horizon both wait on these. (Asked for after the build they came
// seconds late on a phone, since the build keeps the page busy.)
const base = `${import.meta.env.BASE_URL}data/goa/`;
const away = typeof location !== 'undefined' && !!new URLSearchParams(location.search).get('map');   // a day trip is not on the Goa grid

export interface GoaMapInfo { x0: number; y0: number; px: number; w: number; h: number }
export interface GoaPieceInfo { key: string; r: number; c: number; name: string; W: number; H: number }

// the picture (750 kB) is asked for once this map's own data is in (releaseGoaPic), so it doesn't slow that download on a
// first visit; still well before the build ends. (Or after 20 s, whatever happens.)
let release = () => {};
const picWanted = new Promise<void>(r => { release = r; setTimeout(r, 20000); });
/** Ask for the picture of all of Goa now. */
export function releaseGoaPic() { release(); }
const json = <T>(f: string) => fetch(base + f).then(r => { if (!r.ok) throw new Error(f); return r.json() as Promise<T>; });
/** map.json, index.json and map.jpg (null on a day trip, or if any of them cannot load). */
export const goaMap: Promise<{ m: GoaMapInfo; idx: GoaPieceInfo[]; img: HTMLImageElement } | null> = away ? Promise.resolve(null) : Promise.all([
  json<GoaMapInfo>('map.json'), json<GoaPieceInfo[]>('index.json'),
  picWanted.then(() => new Promise<HTMLImageElement>((ok, no) => { const img = new Image(); img.onload = () => ok(img); img.onerror = no; img.src = base + 'map.jpg'; })),   // (not img.decode(): it never finished while the tab was in the background)
]).then(([m, idx, img]) => ({ m, idx, img })).catch(() => null);

/** All of Goa from space on the same grid as map.jpg (tools/goa_sat.py): the far land's colours from the plane. Asked
 *  for after map.jpg, so it never slows the start. Null on a day trip or if it cannot load. */
export const goaSat: Promise<HTMLImageElement | null> = away ? Promise.resolve(null) : goaMap.then(g => !g ? null : new Promise<HTMLImageElement | null>(ok => {
  const img = new Image(); img.onload = () => ok(img); img.onerror = () => ok(null); img.src = base + 'sat.jpg';
}));
