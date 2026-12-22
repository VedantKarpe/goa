// Your progress, kept on this phone or computer only (localStorage, never sent anywhere): passport stamps, the
// Discover finds, your planned trip, the places visited and the parts of each map seen, points, the day, and where you were, so the next
// visit carries on. A few kilobytes. "Start fresh" (in the passport) wipes it.
export interface SaveData {
  v: 1;
  stamps: string[];                       // passport stamp ids earned
  finds: string[];                        // Discover places found (theme place ids)
  seen: Record<string, string[]>;         // per piece ('' home): names of places visited
  fog: Record<string, string>;            // per piece: the map seen, run-length coded
  points: number;
  day: number;                            // days played
  min: number;                            // the time of day (minutes)
  at?: { piece: string; x: number; z: number; h: number };
  helped?: { day: number; by: Record<string, string[]> };   // who was helped on that day, per piece (systems/quests.ts)
  trip?: { x: number; z: number; n: string }[];   // my Goa trip (ui/itinerary.ts): the stops, metres on the all-Goa grid
}

const KEY = 'vg_save_v1';

/** The game in the map home's frame (home/town.ts) is at an address of its own, with a storage of its own: there the
 *  save comes in as the frame's name and goes back to the map by message, and the map keeps it in the one usual place.
 *  This is the map's address, or null when the game is not in that frame (or is in anybody else's page). */
const HOME = (() => {
  if (typeof parent === 'undefined' || parent === window || !/[?&]over=1(&|$)/.test(location.search)) return null;
  try { const u = new URL(document.referrer || 'about:blank'); return location.hostname === 'town.' + u.hostname || location.hostname === 'town-' + u.hostname ? u.origin : null; } catch { return null; }
})();
export const inFrame = HOME !== null;
export type SaveMessage = { vg: 'save'; d: SaveData } | { vg: 'fresh' } | { vg: 'load'; n: number };
const toHome = (m: SaveMessage) => parent.postMessage(m, HOME!);
/** "Start fresh" from the frame: the map asks, wipes the save and starts over. */
export const askFresh = () => toHome({ vg: 'fresh' });
/** How far the game has loaded, 0 to 100, for the map's loading screen. */
export const tellLoad = (n: number) => { if (inFrame) toHome({ vg: 'load', n }); };

/** Is this a save (it may have come by message)? */
export const isSave = (d: unknown): d is SaveData => {
  const s = d as SaveData; return !!s && s.v === 1 && Array.isArray(s.stamps) && Array.isArray(s.finds) && typeof s.seen === 'object' && typeof s.fog === 'object' && Number.isFinite(s.points) && Number.isFinite(s.day);
};

export function loadSave(): SaveData | null {
  if (inFrame) { try { const d = JSON.parse(window.name); return isSave(d) ? d : null; } catch { return null; } }
  try { const s = localStorage.getItem(KEY); if (!s) return null; const d = JSON.parse(s); return d && d.v === 1 ? d as SaveData : null; } catch { return null; }
}

export function writeSave(d: SaveData): number {
  if (inFrame) { const s = JSON.stringify(d); window.name = s; toHome({ vg: 'save', d }); return s.length; }
  try { const s = JSON.stringify(d); localStorage.setItem(KEY, s); return s.length; } catch { return 0; }
}

export function clearSave() { try { localStorage.removeItem(KEY); } catch { /* private mode */ } }

/** A map of seen / not seen squares as runs ("lengths, alternating, starting with not seen"), base 36. */
export function packFog(f: Uint8Array): string {
  const out: string[] = []; let cur = 0, n = 0;
  for (let i = 0; i < f.length; i++) { const v = f[i] ? 1 : 0; if (v === cur) n++; else { out.push(n.toString(36)); cur = v; n = 1; } }
  out.push(n.toString(36));
  return out.join('.');
}

export function unpackFog(s: string, f: Uint8Array) {
  let i = 0, cur = 0;
  for (const part of s.split('.')) { const n = parseInt(part, 36) || 0; if (cur) f.fill(1, i, Math.min(f.length, i + n)); i += n; cur ^= 1; }
}
