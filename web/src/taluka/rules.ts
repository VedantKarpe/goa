// The rules of the road, as told to the rider: how fast, which way, which side. Nothing is counted for or against you and nothing is
// to be paid: a word in passing, and for a thing done again a slip that says what a real policeman would have written.
// Limits come from OpenStreetMap where somebody has mapped one (tools/taluka/street.py); elsewhere they are the usual ones for that
// kind of road, which is OUR guess, not a sign that stands there.
import type { Way } from './life';
import type { World } from './world';

/** Kilometres an hour by the map's kind of road: trunk, its slip road, primary, slip, secondary, slip, tertiary, slip, unclassified, residential, living street, service. */
const USUAL = [50, 40, 50, 40, 50, 40, 40, 40, 40, 30, 20, 20];
export type Wrong = 'fast' | 'way' | 'side' | 'red';
const SAY: Record<Wrong, string[]> = {
  fast: ['Slowly, patrao. It is {n} here.', 'Arre, {n} is the limit on this road, patrao.', 'Easy, patrao. {n} here, there are people walking.'],
  way: ['One way, patrao. You are going against it.', 'Wrong way, patrao! Turn round when it is clear.'],
  side: ['Keep left, patrao.', 'Other side, patrao. We drive on the left.'],
  red: ['Arre patrao, that was red!', 'Red light, patrao. Wait for the green next time.', 'Signal was red, patrao! Slowly, slowly.', 'Red means stop, patrao. Even here in Goa.'],
};
const FOR: Record<Wrong, string> = { fast: 'Riding over {n} km/h', way: 'Riding against a one-way road', side: 'Riding on the wrong side', red: 'Crossing on a red signal' };

export class Rules {
  private sign = document.createElement('div'); private slip = document.createElement('div'); private held: Record<string, number> = { fast: 0, way: 0, side: 0 }; private quiet: Record<string, number> = { fast: 0, way: 0, side: 0, red: 0 }; private times: Record<string, number> = {}; private turn = 0; private shown = 0; private tick = 0; private left = 0; private ways: Way[] = [];
  /** The limit where you are; 0 off the road. */ limit = 0; /** What was said last, for the tests. */ readonly log: Wrong[] = [];
  constructor(private W: World, private mapped: [number, number, number, number][], private tell: (s: string) => void) {
    this.sign.id = 'rideSign'; this.slip.id = 'rideSlip'; this.sign.style.cssText = 'position:fixed;left:18px;bottom:58px;width:46px;height:46px;box-sizing:border-box;border:6px solid #c8202a;border-radius:50%;background:#fff;color:#16181b;font:700 18px/34px system-ui;text-align:center;pointer-events:none;box-shadow:0 1px 5px #0008;opacity:0;transition:opacity .4s,transform .25s'; this.sign.setAttribute('aria-label', 'Speed limit');
    this.slip.style.cssText = 'position:fixed;left:18px;bottom:120px;width:250px;box-sizing:border-box;padding:12px 14px;background:#fbf6e6;color:#26241d;font:500 14px/1.45 system-ui;border-top:5px solid #2c4a7c;border-radius:3px;box-shadow:0 4px 18px #0007;pointer-events:none;opacity:0;transform:translateY(14px);transition:opacity .4s,transform .4s'; document.body.append(this.sign, this.slip);
  }
  /** The limit on a road, from the map where it has one. */
  of(w: Way): number { if (w.kmh) return w.kmh; const i = (w.p.length >> 2) << 1, x = w.p[i], z = w.p[i + 1]; const m = this.mapped.find(q => q[3] === w.c && Math.hypot(q[0] - x, q[1] - z) < 13); return w.kmh = m ? m[2] : USUAL[w.c] ?? 30; }
  /** Roads you are on at (x, z), at height `y`: how each runs there, and how far right of its middle you are if you go along it. */
  private on(x: number, z: number, y: number) {
    const out: { w: Way; h: number; off: number; d: number }[] = [], up = y - this.W.land.h(x, z) > 0.9; for (const w of this.ways) { if (w.foot || !!w.y !== up && !w.y) continue; let b: { w: Way; h: number; off: number; d: number } | null = null; for (let i = 0; i + 3 < w.p.length; i += 2) { const ax = w.p[i], az = w.p[i + 1]; if (Math.abs(ax - x) + Math.abs(az - z) > 260) continue; const vx = w.p[i + 2] - ax, vz = w.p[i + 3] - az, L = Math.hypot(vx, vz) || 1, t = ((x - ax) * vx + (z - az) * vz) / L; if (t < -0.5 || t > L + 0.5) continue; const off = ((z - az) * vx - (x - ax) * vz) / L, d = Math.abs(off); if (d > w.w / 2 + 0.4 || (b && d >= b.d)) continue; if (w.y && Math.abs(w.y[i / 2] + (w.y[i / 2 + 1] - w.y[i / 2]) * Math.max(0, Math.min(1, t / L)) - y) > 1.3) continue; b = { w, h: Math.atan2(vz, vx), off, d }; } if (b) out.push(b); } return out;
  }
  update(dt: number, x: number, z: number, y: number, h: number, v: number, road: string) {
    for (const k in this.quiet) this.quiet[k] = Math.max(0, this.quiet[k] - dt); if (this.shown > 0 && (this.shown -= dt) <= 0) { this.slip.style.opacity = '0'; this.slip.style.transform = 'translateY(14px)'; }
    this.left += dt; if (this.tick++ % 6) return; const t = Math.min(0.5, this.left); this.left = 0; if (this.tick % 30 === 1) { this.ways = [...this.W.life.roads.by.get('bridges') ?? []].filter(w => w.p.some((_, i) => i % 2 === 0 && Math.abs(w.p[i] - x) < 260 && Math.abs(w.p[i + 1] - z) < 260)); for (const [k, q] of this.W.life.roads.by) if (k !== 'bridges') { const [i, j] = k.split('_').map(Number); if (Math.abs(3280 + i * 160 - x) < 200 && Math.abs(-1200 + j * 160 - z) < 200) this.ways.push(...q); } }
    const R = this.on(x, z, y), kmh = Math.abs(v) * 3.6, along = R.filter(r => Math.abs(Math.cos(r.h - h)) > 0.75), best = (along.length ? along : R).sort((a, b) => a.w.c - b.w.c || a.d - b.d)[0], n = best ? this.of(best.w) : 0; if (n !== this.limit) { this.limit = n; if (n) this.sign.textContent = String(n); this.sign.style.opacity = n ? '1' : '0'; this.held.fast = 0; }
    this.sign.style.transform = n && kmh > n + 5 ? 'scale(1.18)' : ''; const hold = (k: Wrong, is: boolean, secs: number) => { this.held[k] = is ? this.held[k] + t : Math.max(0, this.held[k] - t * 2); if (this.held[k] > secs && !this.quiet[k]) { this.held[k] = 0; this.broke(k, road); } };
    hold('fast', !!n && kmh > n + 5, 2); hold('way', v > 2.2 && R.length > 0 && R.every(r => r.w.one && Math.cos(r.h - h) < -0.75), 2.5);
    const o = R.length === 1 ? R[0] : null; hold('side', v > 3 && !!o && !o.w.one && o.w.c <= 9 && o.w.w >= 5.5 && Math.abs(Math.cos(o.h - h)) > 0.92 && o.off * Math.sign(Math.cos(o.h - h)) > 0.9, 4);
  }
  /** A word; and a slip when it is the same thing again. */
  broke(k: Wrong, road: string) { const n = String(this.limit || 30), q = SAY[k]; this.log.push(k); this.quiet[k] = k === 'red' ? 0 : 14; const c = this.times[k] = (this.times[k] ?? 0) + 1, small = matchMedia('(pointer: coarse)').matches; if (c % 2 || !small) this.tell(q[this.turn++ % q.length].replace('{n}', n)); if (c % 2) return; this.shown = small ? 4 : 7; this.slip.replaceChildren(); const row = (s: string, css = '') => { const e = document.createElement('div'); e.textContent = s; e.style.cssText = css; this.slip.append(e); }; if (small) { row('Challan, patrao', 'font-weight:700'); row(FOR[k].replace('{n}', n)); this.slip.style.opacity = '1'; this.slip.style.transform = ''; return; }   // (a phone has no room for the whole slip: two short lines beside the map, sticks.ts)
    row('Traffic police · Challan', 'font-weight:700;margin-bottom:6px'); row('For: ' + FOR[k].replace('{n}', n)); if (road) row('Where: ' + road); row('Only a reminder, patrao. On the real road this one costs money.', 'margin-top:8px;font-size:13px;color:#5b5545'); this.slip.style.opacity = '1'; this.slip.style.transform = ''; }
  /** A new start: nothing is remembered. */
  fresh() { this.times = {}; for (const k in this.held) this.held[k] = 0; this.quiet = { fast: 0, way: 6, side: 4, red: 0 }; this.shown = 0; this.slip.style.opacity = '0'; }
}
