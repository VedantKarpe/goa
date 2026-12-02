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
  trip?: { x: number; z: number; n: string }[];   // my Goa trip (ui/itinerary.ts): the stops, metres on the all-Goa grid
}

const KEY = 'vg_save_v1';

export function loadSave(): SaveData | null {
  try { const s = localStorage.getItem(KEY); if (!s) return null; const d = JSON.parse(s); return d && d.v === 1 ? d as SaveData : null; } catch { return null; }
}

export function writeSave(d: SaveData): number {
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
