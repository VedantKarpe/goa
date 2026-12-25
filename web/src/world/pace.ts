// Thirty frames a second at the least, on a computer. What is watched is how many frames come late, not their average: on
// a 60 a second screen a steady thirty is 33.3 ms a frame, and one late frame in fifty already lifts the average over that.
// When they are late the picture is drawn with a few pixels fewer (sharpened), but only if it is the graphics chip that is
// late, which is asked how long it took; if fewer pixels do not help, they are given back at once. No blur for nothing.
import type * as THREE from 'three';

interface Dial { degrade(): boolean; improve(): boolean; state: { share: number } }
export class Pace {
  private n = 0; private late = 0; private t = 0; private cpu = 0; private calm = 0; private wait = 3; private since = 1e9; private skip = 0; private rest = 0;
  private before = 0; private vain = 0; private chip0 = 0; private restAt = 0;
  private gl: WebGL2RenderingContext; private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; private q: WebGLQuery | null = null; private asked = false; private count = 0;
  /** What the graphics chip took for a frame lately, ms (0: it cannot say). */
  gpu = 0;
  constructor(r: THREE.WebGLRenderer, private dial: Dial, private phone = false) { this.gl = r.getContext() as WebGL2RenderingContext; this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); }

  /** Round the making of a frame: one in four is timed on the chip. */
  open() { if (!this.ext || this.q || this.count++ % 4) return; this.q = this.gl.createQuery(); if (this.q) { this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); this.asked = true; } }
  close() { if (this.asked) { this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT); this.asked = false; } }
  private read() {
    if (!this.q || this.asked || !this.gl.getQueryParameter(this.q, this.gl.QUERY_RESULT_AVAILABLE)) return;
    const ms = this.gl.getQueryParameter(this.q, this.gl.QUERY_RESULT) / 1e6; this.gl.deleteQuery(this.q); this.q = null;
    if (!this.gl.getParameter(this.ext!.GPU_DISJOINT_EXT) && ms > 0.5 && ms < 400) this.gpu = this.gpu ? this.gpu * 0.7 + ms * 0.3 : ms;
  }

  /** Another way of getting about (onto the scooter): what was learnt before says nothing about it. */
  fresh() { this.rest = this.vain = this.before = this.calm = this.n = this.late = this.t = this.cpu = this.gpu = 0; this.wait = 3; this.since = 1e9; this.skip = 1; }

  /** After each frame: seconds since the last one, and the ms the game's own work took. */
  tick(dt: number, cpu: number) {
    this.read(); if (dt > 0.25) return;   // (a page that was away)
    this.n++; this.t += dt; this.cpu += cpu; this.since += dt; if (dt > 0.037) this.late++;
    if (this.t < 1) return;
    const ms = this.t / this.n * 1000, late = this.late / this.n, own = this.cpu / this.n; this.n = this.late = this.t = this.cpu = 0;
    if (this.skip > 0) { this.skip--; return; }   // (the second after a change is no measure)
    if (this.rest > 0) { this.rest--; if (this.gpu > 30 && this.gpu > this.restAt * 1.2) this.rest = 0; }   // (another scene, and the chip behind in it: no pause for that)
    if (this.before) {   // did fewer pixels help?
      // (asked of the chip itself where it says: at the screen's own steady beat the frames can come no quicker though the chip is
      // well rid of the load, and riding the scooter everything was given back to a chip 40 ms a frame behind: 25 Dec 2026)
      if (this.chip0 && this.gpu ? this.gpu > this.chip0 * 0.96 : ms > this.before * 0.96) this.vain++; else this.vain = 0;
      this.before = 0; if (this.vain >= 2) { this.dial.improve(); this.dial.improve(); this.vain = 0; this.rest = 20; this.restAt = this.gpu; this.skip = 1; return; }
    }
    if (late > 0.2) {
      this.calm = 0; const chip = this.gpu ? this.gpu > 24 || this.gpu > own + 2 : own < 27; if (!chip || this.rest || (this.gpu && this.gpu < 29 && this.dial.state.share < 0.63)) return;   // (the shading and the glow go only if the chip alone cannot keep up)
      if (this.since < 8) this.wait = Math.min(40, this.wait * 2);   // (given back too soon: longer the next time)
      this.chip0 = this.gpu; if (this.dial.degrade()) { if (late > 0.45) this.dial.degrade(); this.before = ms; this.gpu = 0; this.skip = 1; }   // (half of them late, as on taking off: two steps at once)
    } else if (late < 0.06) {
      const room = this.gpu > 0 ? this.gpu < 23 : this.phone && own < 24;   // (the next step up is a third more pixels at the most)
      if (++this.calm >= (room ? Math.min(4, this.wait) : Math.max(20, this.wait))) { this.calm = 0; if (this.dial.improve()) { this.since = 0; this.skip = 1; } }
    }
  }
}
