// Where a lat/lon lies on the grid of Goa's pieces (data/goa/index.json): which piece, and where in its own metres, so
// the map home can start the game there (?piece=rRcC&at=x,z). Also km on the map home's picture (data/goa/map.json).
export interface PieceInfo { key: string; r: number; c: number; name: string; centre: [number, number]; W: number; H: number }
export interface MapInfo { x0: number; y0: number; px: number; w: number; h: number }

export const T = 20;   // metres a tile

export class Grid {
  private lat0: number; private lon0: number; private dlat: number; private dlon: number;
  readonly W: number; readonly H: number;
  constructor(readonly idx: PieceInfo[], readonly m: MapInfo) {
    const home = idx.find(p => p.key === 'r0c0')!, east = idx.find(p => p.r === 0 && p.c === 1)!, south = idx.find(p => p.r === -1 && p.c === 0)!;
    this.W = home.W; this.H = home.H; [this.lat0, this.lon0] = home.centre;
    this.dlon = (east.centre[1] - this.lon0) / this.W; this.dlat = (this.lat0 - south.centre[0]) / this.H;
  }
  /** Home tiles (x east, y south; r0c0's corner is 0, 0). */
  tiles(lat: number, lon: number): [number, number] { return [this.W / 2 + (lon - this.lon0) / this.dlon, this.H / 2 + (this.lat0 - lat) / this.dlat]; }
  latlon(tx: number, ty: number): [number, number] { return [this.lat0 - (ty - this.H / 2) * this.dlat, this.lon0 + (tx - this.W / 2) * this.dlon]; }
  /** km on the map picture from its top-left corner (x east, z south). */
  km(lat: number, lon: number): [number, number] { const [tx, ty] = this.tiles(lat, lon); return [(tx - this.m.x0) * T / 1000, (ty - this.m.y0) * T / 1000]; }
  fromKm(x: number, z: number): [number, number] { return this.latlon(x * 1000 / T + this.m.x0, z * 1000 / T + this.m.y0); }
  /** The piece a place is on, and the place in that piece's metres (null: off the built pieces, e.g. out at sea). */
  piece(lat: number, lon: number): { p: PieceInfo; x: number; z: number } | null {
    const [tx, ty] = this.tiles(lat, lon), c = Math.floor(tx / this.W), r = -Math.floor(ty / this.H);
    const p = this.idx.find(q => q.r === r && q.c === c); if (!p) return null;
    return { p, x: (tx - c * this.W) * T, z: (ty + r * this.H) * T };
  }
  /** The nearest built piece's spot to a place (a place just off a piece's edge, a beach rock out at sea). */
  nearestPiece(lat: number, lon: number): { p: PieceInfo; x: number; z: number } | null {
    const got = this.piece(lat, lon); if (got) return got;
    const [tx, ty] = this.tiles(lat, lon); let best: { p: PieceInfo; x: number; z: number } | null = null, bd = 1e9;
    for (const p of this.idx) {
      const ox = p.c * this.W, oy = -p.r * this.H, cx = Math.max(ox + 8, Math.min(ox + this.W - 8, tx)), cy = Math.max(oy + 8, Math.min(oy + this.H - 8, ty)), d = Math.hypot(cx - tx, cy - ty);
      if (d < bd) { bd = d; best = { p, x: (cx - ox) * T, z: (cy - oy) * T }; }
    }
    return bd < 150 ? best : null;   // (within 3 km)
  }
}
