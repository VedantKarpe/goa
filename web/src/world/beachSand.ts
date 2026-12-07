// The sand of Goa's sea beaches, as wide as it really is. The map's coast is coarse: along Betalbatim, Colva and
// Majorda its sand is one to four tiles (20-80 m) wide, and in places the grass runs down to the water. The real
// beaches are about 100 m of open sand from the water to the dune and the casuarinas (the user asked for the trees
// well back from the sea, Dec 2026).
// Call before the ground is made (the ground slopes a beach gently, 1 in 30).
import { T, type PanjimData } from './data';

/** Metres of open sand from the sea to the land behind it. */
export const BEACH_WIDTH = 110;

const sea = (c: string | undefined) => c === 'W';
const sandy = (c: string | undefined) => c === 'S' || c === 'B';

/** Which water tiles are open sea (a window round them mostly water), not a river or a creek behind the beach. Worked
 *  out once per map (call widenBeaches first: it uses the map as it came). */
const seaMasks = new WeakMap<PanjimData, Uint8Array>();
function seaMask(d: PanjimData): Uint8Array {
  let m = seaMasks.get(d); if (m) return m;
  m = new Uint8Array(d.W * d.H);
  // a running count of water in each row's window, then the columns' (a box sum: fast on the whole map)
  const W = d.W, H = d.H, R = 6, rowSum = new Uint16Array(W * H);
  for (let y = 0; y < H; y++) { const row = d.rows[y]; let acc = 0; for (let x = -R; x < W; x++) { if (x + R < W && sea(row[x + R])) acc++; if (x - R - 1 >= 0 && sea(row[x - R - 1])) acc--; if (x >= 0) rowSum[y * W + x] = acc; } }
  for (let x = 0; x < W; x++) { let acc = 0; for (let y = -R; y < H; y++) { if (y + R < H) acc += rowSum[(y + R) * W + x]; if (y - R - 1 >= 0) acc -= rowSum[(y - R - 1) * W + x]; if (y >= 0 && sea(d.rows[y][x]) && acc > (2 * R + 1) ** 2 * 0.35) m[y * W + x] = 1; } }
  seaMasks.set(d, m); return m;
}

/** How far the open sea is from a tile, in tiles (max + 1 if none within `max`). */
export function seaDistance(d: PanjimData, x: number, y: number, max: number): number {
  let best = max + 1; const m = seaMask(d);
  for (let j = -max; j <= max; j++) {
    const yy = y + j; if (yy < 0 || yy >= d.H) continue;
    for (let i = -max; i <= max; i++) {
      const xx = x + i; if (xx < 0 || xx >= d.W || !m[yy * d.W + xx]) continue;
      const r = Math.hypot(i, j); if (r < best) best = r;
    }
  }
  return best;
}

/** Widen the sand of the sea beaches to BEACH_WIDTH: open land within that of the sea, on a coast that already has
 *  sand close by, becomes sand. Rivers, creeks, cliffs and towns on the water are left alone. */
export function widenBeaches(d: PanjimData) {
  const R = Math.round(BEACH_WIDTH / T), rows = d.rows.slice();
  seaMask(d);   // (from the map as it came)
  for (let y = 1; y < d.H - 1; y++) {
    let out = '', row = d.rows[y];
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (c !== 'G' && c !== 'F' && c !== 'L') { out += c; continue; }
      let sand = false;
      for (let j = -3; j <= 3 && !sand; j++) { const r2 = d.rows[y + j]; if (r2) for (let i = -3; i <= 3; i++) if (sandy(r2[x + i]) && Math.hypot(i, j) <= 3) { sand = true; break; } }
      if (sand && seaDistance(d, x, y, R) <= R) out += 'S';
      else out += c;
    }
    rows[y] = out;
  }
  d.rows = rows;
}
