// Moving the child through the city: streets and paths are always open, water and buildings are not, and a wall
// at an angle is slid along instead of stopping you dead.
import { Ground, T } from '../world/data';
import type { BuildingIndex } from '../world/buildings';
import type { StreetIndex } from '../world/roads';
import type { Obstacles } from './obstacles';

export const BODY = 0.9;   // metres (against buildings)
export const R_CHILD = 0.45;   // the child's body against trees, posts, cars and cows

export class Movement {
  /** Land beyond the map (an area such as Dona Paula): walkable, at its own height. */
  extra: { free(x: number, z: number): boolean; y(x: number, z: number): number }[] = [];
  private extraAt(X: number, Z: number) {
    for (const e of this.extra) if (e.free(X, Z)) return e; return null; }

  /** Trees, posts, cars, cows (set once the scenery is built). */
  obs: Obstacles | null = null;
  /** Which kept obstacles still count (a kerb car driven away no longer does). */
  alive: (c: { tag?: unknown }) => boolean = () => true;

  /** The rest of Goa past this piece's edge (world/neighbours.ts): walked on as this piece is, once it is built. */
  beyond: { freeAt(x: number, z: number, body: number): boolean; standAt(x: number, z: number): number | null; streetAt(x: number, z: number): boolean } | null = null;
  /** Off this piece's map? */
  off(X: number, Z: number) { return X < 0 || Z < 0 || X >= this.g.W * T || Z >= this.g.H * T; }

  constructor(private g: Ground, private bi: BuildingIndex, private si: StreetIndex) {}

  /** Open for a body of radius r: the ground (free) and nothing in the way. */
  clear(X: number, Z: number, r = R_CHILD, skip?: unknown): boolean { return this.free(X, Z) && !this.obs?.hit(X, Z, r, skip, this.alive); }

  free(X: number, Z: number): boolean {
    if (this.extraAt(X, Z) && !this.si.at(X, Z)) return true;
    if (this.beyond && this.off(X, Z)) return this.beyond.freeAt(X, Z, BODY);   // the next piece of Goa
    if (!this.beyond && (X < T || Z < T || X > (this.g.W - 1) * T || Z > (this.g.H - 1) * T)) return false;   // the map's edge (with the rest of Goa round it, there is none)
    if (this.si.at(X, Z)) return true;                                                      // a street or path, even across water
    if (this.g.isWet(X, Z)) return false;
    return !this.bi.solid(X, Z, BODY);
  }

  /** Move (x, z) by (dx, dz), sliding along walls; returns the new position. */
  step(x: number, z: number, dx: number, dz: number): [number, number] {
    // already outside the walkable area (carried past the map's edge on a vehicle, or dropped on water)? then any
    // step that brings you back in, or that stays on a street, is allowed, so you can never be stuck there
    if (!this.free(x, z)) {
      if (this.beyond && this.off(x, z)) { const nx = x + dx, nz = z + dz; if (!this.off(nx, nz) || this.beyond.streetAt(nx, nz) || this.free(nx, nz)) return [nx, nz]; }   // (stuck out there: any way back in or along a street)
      const out = (X: number, Z: number) => Math.max(0, T - X, T - Z, X - (this.g.W - 1) * T, Z - (this.g.H - 1) * T);
      const nx = x + dx, nz = z + dz;
      if (out(nx, nz) < out(x, z) || this.si.at(nx, nz) || this.free(nx, nz)) return [nx, nz];
    }
    // already touching something (a tree you were dropped beside)? then only the ground counts, so you can walk away
    const ok = this.obs?.hit(x, z, R_CHILD, undefined, this.alive) ? (X: number, Z: number) => this.free(X, Z) : (X: number, Z: number) => this.clear(X, Z);
    if (ok(x + dx, z + dz)) return [x + dx, z + dz];
    for (const a of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4]) {
      const c = Math.cos(a), s = Math.sin(a), mx = (dx * c - dz * s) * c, mz = (dx * s + dz * c) * c;
      if (ok(x + mx, z + mz)) return [x + mx, z + mz];
    }
    return [x, z];
  }

  /** The height to stand at: a bridge's deck, or the ground. */
  standY(X: number, Z: number): number {
    if (this.beyond && this.off(X, Z)) { const y = this.beyond.standAt(X, Z); if (y !== null) return y; }   // the next piece of Goa
    const s = this.si.at(X, Z);
    const e = s ? null : this.extraAt(X, Z); if (e) return e.y(X, Z);
    return s && s.deck !== null ? (s.deckAt ? s.deckAt(X, Z) : s.deck) : Math.max(0.2, this.g.heightAt(X, Z));
  }
}
