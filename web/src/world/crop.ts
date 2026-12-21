import type { PanjimData } from './data';

type Flat = number[];
/** Just the part of a piece within tiles [x0, x1) x [y0, y1) (x0, y0 on its height grid), moved to start at 0, 0: the
 *  builders' work grows with the map, and only the blocks near the child are ever in sight. Every feature touching the
 *  block is kept (the ground needs the roads it levels and the water it holds). */
export function crop(d: PanjimData, x0: number, y0: number, x1: number, y1: number): PanjimData {
  const W = x1 - x0, H = y1 - y0, eg = d.eg;
  const mv = (f: Flat): Flat => { const o = new Array<number>(f.length); for (let i = 0; i < f.length; i += 2) { o[i] = f[i] - x0; o[i + 1] = f[i + 1] - y0; } return o; };
  const near = (f: Flat) => { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (let i = 0; i < f.length; i += 2) { a = Math.min(a, f[i]); c = Math.max(c, f[i]); b = Math.min(b, f[i + 1]); e = Math.max(e, f[i + 1]); } return c >= x0 - 2 && a <= x1 + 2 && e >= y0 - 2 && b <= y1 + 2; };
  const feats = <A extends [Flat, ...unknown[]]>(l: A[]) => l.filter(q => near(q[0])).map(q => [mv(q[0]), ...q.slice(1)] as unknown as A);
  const at = <A extends [string, ...unknown[]]>(l: A[] | undefined, ix: number) => l?.filter(q => (q[ix] as number) >= x0 && (q[ix] as number) < x1 && (q[ix + 1] as number) >= y0 && (q[ix + 1] as number) < y1).map(q => { const o = [...q] as A; (o as unknown[])[ix] = (q[ix] as number) - x0; (o as unknown[])[ix + 1] = (q[ix + 1] as number) - y0; return o; });
  const gx0 = x0 / eg, gy0 = y0 / eg, ew = Math.min(d.ew - gx0, Math.ceil(W / eg) + 1), eh = Math.min(d.eh - gy0, Math.ceil(H / eg) + 1), elev: number[] = [];
  for (let j = 0; j < eh; j++) for (let i = 0; i < ew; i++) elev.push(d.elev[(gy0 + j) * d.ew + gx0 + i]);
  return { ...d, W, H, rows: d.rows.slice(y0, y1).map(r => r.slice(x0, x1)), ew, eh, elev,
    b: feats(d.b), r: feats(d.r), p: feats(d.p), water: d.water.filter(near).map(mv), mang: d.mang.filter(near).map(mv), marsh: d.marsh.filter(near).map(mv),
    streams: d.streams ? feats(d.streams) : undefined, cliff: d.cliff?.filter(near).map(mv), salt: d.salt?.filter(near).map(mv), plaza: d.plaza?.filter(near).map(mv), farm: d.farm ? feats(d.farm) : undefined, brook: d.brook?.filter(near).map(mv), crest: d.crest && near(d.crest.poly) ? { ...d.crest, p: mv(d.crest.p), poly: mv(d.crest.poly) } : undefined,
    places: at(d.places, 1) ?? [], named: at(d.named, 2), shops: at(d.shops, 2), casinos: at(d.casinos, 1), lm: [] };
}


/** Only the features that belong to this block (their first point lies in it): a road or house crossing into the next
 *  block is drawn once, by the block it starts in. `d` is a crop starting at the block's corner. */
export function owned(d: PanjimData, W: number, H: number): PanjimData {
  const mine = (f: Flat) => f.length > 1 && f[0] >= 0 && f[0] < W && f[1] >= 0 && f[1] < H;
  const feats = <A extends [Flat, ...unknown[]]>(l: A[]) => l.filter(q => mine(q[0]));
  return { ...d, b: feats(d.b), r: feats(d.r), p: feats(d.p), plaza: d.plaza?.filter(mine), streams: d.streams ? feats(d.streams) : undefined };
}

