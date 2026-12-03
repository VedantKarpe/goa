// Which of Goa's 12 talukas a spot is in (outlines from OpenStreetMap, tools/fetch_talukas.py), for the photo postcards:
// "Greetings from Mapusa" names the taluka's best-known town, never the exact spot the picture was taken at.
type Taluka = { taluka: string; town: string; rings: number[][] };   // rings: [lat, lon, lat, lon, ...]

let talukas: Taluka[] = [];
export async function loadTalukas() {
  try { const r = await fetch(`${import.meta.env.BASE_URL}data/talukas.json`); if (r.ok) talukas = await r.json(); } catch { /* the postcard says Goa */ }
}

function inside(ring: number[], lat: number, lon: number) {
  let c = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ay = ring[i], ax = ring[i + 1], by = ring[j], bx = ring[j + 1];
    if ((ay > lat) !== (by > lat) && lon < (bx - ax) * (lat - ay) / (by - ay) + ax) c = !c;
  }
  return c;
}

/** The postcard's name for a spot: its taluka's town, or the nearest taluka's when out at sea or on a beach just past the line. */
export function talukaTown(lat: number, lon: number): string {
  let best = '', bd = 1e9;
  for (const t of talukas) {
    for (const r of t.rings) {
      if (inside(r, lat, lon)) return t.town;
      for (let i = 0; i < r.length; i += 2) { const dd = (r[i] - lat) ** 2 + (r[i + 1] - lon) ** 2; if (dd < bd) { bd = dd; best = t.town; } }
    }
  }
  return bd < 0.006 ? best : 'Goa';   // within about 8 km of a taluka's line (out over the sea off its beaches)
}
