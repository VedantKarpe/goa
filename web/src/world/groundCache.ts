// The ground of a map (which tiles are water, the height at every tile corner) kept in the browser after the first
// visit, so the next visit to the same piece of Goa skips working it out (a quarter of a second on a desktop, about a
// second on a phone). Kept for the last few maps only (about 3 MB each), on this device only.
//
// The key is a fingerprint of everything the ground is made from (the tiles, the heights, the mapped water and the
// houses that may stand in a pond) and of the ground's own code: a new map or a change to the sums makes a new key,
// so an old ground is never used. ?nocache leaves the store alone.
import { Ground, type PanjimData } from './data';

const DB = 'goa-ground', STORE = 'g', KEEP = 4;
const OFF = typeof location !== 'undefined' && location.search.includes('nocache');

/** A short fingerprint (FNV-1a) of the map's ground inputs and of the Ground code. */
function key(d: PanjimData): string {
  let h = 0x811c9dc5;
  const str = (s: string) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } };
  const num = (v: number) => { h ^= (v * 1000) | 0; h = Math.imul(h, 0x01000193); };
  const D = d as unknown as { elev?: number[]; ew?: number; eh?: number; wl?: number; water?: number[][]; b?: [number[]][] };
  str(Ground.toString()); str(`${d.W}x${d.H}|${D.ew}|${D.eh}|${D.wl}|${location.search.includes('ponds=off')}`);
  for (const r of d.rows) str(r);
  for (const v of D.elev ?? []) num(v);
  for (const f of D.water ?? []) for (const v of f) num(v);
  for (const [f] of D.b ?? []) { num(f.length); num(f[0] ?? 0); num(f[1] ?? 0); }
  return (h >>> 0).toString(36) + '-' + d.W + 'x' + d.H;
}

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

/** For checking: window.groundCache says whether the last ground came from the store. */
const note = (how: string) => { (globalThis as unknown as { groundCache: string }).groundCache = how; };

interface Kept { wet: Uint8Array; corner: Float32Array }
const AGES = 'ages';   // the small record of when each kept ground was last used: { key: time }

/** Note that ground `k` was used now (and keep it, if given), dropping all but the last few. Not waited on. */
async function remember(db: IDBDatabase, k: string, keep?: Kept) {
  const st = db.transaction(STORE, 'readwrite').objectStore(STORE);
  const ages = ((await req(st.get(AGES))) ?? {}) as Record<string, number>;
  ages[k] = Date.now(); if (keep) st.put(keep, k);
  for (const [kk] of Object.entries(ages).sort((a, b) => b[1] - a[1]).slice(KEEP)) { st.delete(kk); delete ages[kk]; }
  st.put(ages, AGES);
}

/** The map's ground: from the store if this map was seen before, else worked out (and kept for next time). */
export async function groundFor(d: PanjimData): Promise<Ground> {
  if (OFF || typeof indexedDB === 'undefined') return new Ground(d);
  let db: IDBDatabase | null = null, k = '';
  try {
    k = key(d); db = await open();
    const got = await req(db.transaction(STORE).objectStore(STORE).get(k)) as Kept | undefined;
    if (got && got.wet?.length === d.W * d.H && got.corner?.length === (d.W + 1) * (d.H + 1)) {
      remember(db, k).catch(() => {}); note('kept');
      return Ground.from(d, got.wet, got.corner);
    }
  } catch (e) { console.warn('ground cache', e); }
  const g = new Ground(d); note(db ? 'worked out' : 'no store');
  if (db) { const dbb = db; setTimeout(() => remember(dbb, k, { wet: g.wet, corner: g.corner }).catch(e => console.warn('ground cache', e)), 3000); }   // (kept once the game is going)
  return g;
}
