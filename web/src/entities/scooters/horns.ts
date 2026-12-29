// The scooters' horns, made in code: the AC horn of the old scooters, with no battery behind it. The magnets on the engine's
// flywheel make the current, and the current shakes a steel disc: six strokes to every turn of the engine, no two quite
// alike: a rough, warbling buzz. It keeps the note it has with the engine idling, on every scooter (the user's choice by
// ear, 29 Dec 2026: the higher, revved one was not liked).
// TEMPORARY: all four are guesses until the real horns are recorded. To put a recording in, give that scooter one line in
// RECORDED; nothing else changes. The made-up horn still sounds until the file has loaded, or if it cannot be loaded.
/** `loop`: a steady stretch of the recording, seconds from and to, repeated for as long as the horn is held. */
export interface Recording { file: string; loop: [number, number]; loud?: number }
export const RECORDED: Partial<Record<string, Recording>> = {
  // activa: { file: 'sounds/horn-activa.m4a', loop: [0.2, 0.9] },
};
export interface HornVoice { /** Main note, Hz. */ hz: number; /** Where the disc rings loudest, Hz, and how sharply. */ ring: [number, number, number][]; /** Hardness of the strike, 0..1. */ bite: number; /** Unsteadiness. */ rattle: number; /** Buzz of a weak supply, Hz and depth. */ hum?: [number, number]; /** Seconds to speak. */ catch: number; loud: number }
export const HORNS: Record<string, HornVoice> = {
  activa: { hz: 415, ring: [[1650, 5, 1], [2480, 6, 1.1], [3700, 5, 0.6]], bite: 0.72, rattle: 0.012, catch: 0.03, loud: 0.9 },
  dio: { hz: 440, ring: [[1760, 5, 0.9], [2640, 6, 1.2], [3950, 5, 0.75]], bite: 0.78, rattle: 0.01, catch: 0.025, loud: 0.9 },
  fascino: { hz: 480, ring: [[1920, 6, 1], [2880, 6, 0.9], [4300, 5, 0.5]], bite: 0.62, rattle: 0.008, catch: 0.025, loud: 0.85 },
  chetak: { hz: 335, ring: [[1000, 4, 0.9], [2010, 5, 1], [2900, 4, 0.5]], bite: 0.9, rattle: 0.035, hum: [67, 0.42], catch: 0.055, loud: 0.85 },
};
/** Strokes of the disc to one turn of the engine (six poles). */ const POLES = 6;
/** How much higher than the steady horn the beeps are; how long each lasts, from one to the next, and from pair to pair, in seconds. */
const PIK = 1.9, SHORT = 0.075, GAP = 0.135, AGAIN = 0.5;
export class Horn {
  private wave: PeriodicWave; private live: { g: GainNode; stop: (t: number) => void } | null = null;
  /** `out`: the game's own volume, so that its sound switch rules this too. */
  constructor(private c: BaseAudioContext, private out: AudioNode, private v: HornVoice) {
    this.wave = this.strike(v.bite);
  }
  private real: { b: AudioBuffer; r: Recording } | null = null;
  /** Fetch this scooter's recording, if it has one. Safe to call always. */
  async load(base: string, r: Recording | undefined) { if (!r) return; try { const f = await fetch(base + r.file); if (f.ok) this.real = { b: await this.c.decodeAudioData(await f.arrayBuffer()), r }; } catch { /* the made-up horn stays */ } }
  private play(at: number, { b, r }: { b: AudioBuffer; r: Recording }) {
    const { c } = this, s = c.createBufferSource(), g = c.createGain(), k = r.loud ?? 0.8; s.buffer = b; s.loop = true; s.loopStart = r.loop[0]; s.loopEnd = r.loop[1]; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(k, at + 0.008); s.connect(g).connect(this.out); s.start(at);
    this.live = { g, stop: t => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(k, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.07); s.stop(t + 0.09); } };
  }
  /** Pik pik: two short, high beeps, and again for as long as it is held. A tap always gives both. */
  press(at = this.c.currentTime) {
    if (this.live) return; if (this.real) return this.play(at, this.real); const { c, v } = this, hz = v.hz * PIK, g = c.createGain(), sum = c.createGain(), low = c.createBiquadFilter(); at = Math.max(at, c.currentTime) + 0.005; low.type = 'highpass'; low.frequency.value = 420;
    const o = c.createOscillator(), o2 = c.createOscillator(), body = c.createGain(), edge = c.createGain(); o.setPeriodicWave(this.wave); o2.type = 'square'; body.gain.value = 0.2; edge.gain.value = 0.05; o.connect(body).connect(sum); o2.connect(edge).connect(sum); for (const [f0, Q, k] of v.ring) { const f = c.createBiquadFilter(), w = c.createGain(); f.type = 'bandpass'; f.frequency.value = f0 * 1.25; f.Q.value = Q; w.gain.value = k; o.connect(f).connect(w).connect(sum); }
    g.gain.value = 0; const beep = (t: number) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v.loud * 0.9, t + 0.004); g.gain.setValueAtTime(v.loud * 0.82, t + SHORT - 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + SHORT + 0.018); for (const q of [o, o2]) { q.frequency.setValueAtTime(hz * 0.94, t); q.frequency.exponentialRampToValueAtTime(hz, t + 0.012); } };
    for (let k = 0; k < 24; k++) for (const e of [0, GAP]) beep(at + k * AGAIN + e); sum.connect(low).connect(g).connect(this.out); for (const q of [o, o2]) { q.start(at); q.stop(at + 24 * AGAIN); }
    const live = { g, stop: (t: number) => { const end = at + (Math.floor(Math.max(0, t - at) / AGAIN) + 1) * AGAIN - 0.05; g.gain.cancelScheduledValues(end); for (const q of [o, o2]) q.stop(end); } }; this.live = live; o.onended = () => { if (this.live === live) this.live = null; };
  }
  /** The long blast it used to give, kept to compare. */
  long(at = this.c.currentTime) {
    if (this.live) return; if (this.real) return this.play(at, this.real); const { c, v } = this, o = c.createOscillator(), g = c.createGain(), sum = c.createGain(); o.setPeriodicWave(this.wave); o.frequency.setValueAtTime(v.hz * 0.93, at); o.frequency.exponentialRampToValueAtTime(v.hz * 1.004, at + v.catch); o.frequency.exponentialRampToValueAtTime(v.hz, at + v.catch * 4);
    const parts: (OscillatorNode | AudioBufferSourceNode)[] = [o], N = Math.floor(c.sampleRate * 1.7), b = c.createBuffer(1, N, c.sampleRate), d = b.getChannelData(0); let q = 0, seed = 7; for (let i = 0; i < N; i++) { seed = (seed * 16807) % 2147483647; q += ((seed / 1073741823.5 - 1) - q) * 0.012; d[i] = q * 9; }
    const shake = c.createBufferSource(); shake.buffer = b; shake.loop = true; const depth = c.createGain(); depth.gain.value = v.hz * v.rattle; shake.connect(depth).connect(o.frequency); parts.push(shake);
    const body = c.createGain(); body.gain.value = 0.16; o.connect(body).connect(sum); for (const [hz, Q, k] of v.ring) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = Q; const w = c.createGain(); w.gain.value = k; o.connect(f).connect(w).connect(sum); }
    let last: AudioNode = sum; if (v.hum) { const am = c.createGain(), l = c.createOscillator(), ld = c.createGain(); am.gain.value = 1 - v.hum[1] / 2; l.type = 'sawtooth'; l.frequency.value = v.hum[0]; ld.gain.value = v.hum[1] / 2; l.connect(ld).connect(am.gain); sum.connect(am); last = am; parts.push(l); }
    const low = c.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 260; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v.loud * 0.95, at + v.catch * 0.5); g.gain.linearRampToValueAtTime(v.loud * 0.8, at + v.catch * 3); last.connect(low).connect(g).connect(this.out); parts.forEach(p => p.start(at));
    this.live = { g, stop: t => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v.loud * 0.8, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.07); parts.forEach(p => p.stop(t + 0.09)); } };
  }
  /** The disc's own mix of overtones, for how hard it is struck. */
  private strike(bite: number) {
    const n = 40, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) { const a = Math.pow(k, -(1.55 - bite)) * (k % 2 ? 1 : 0.82), p = k * k * 0.21; re[k] = a * Math.cos(p); im[k] = a * Math.sin(p); } return this.c.createPeriodicWave(re, im);
  }
  private tail: { g: GainNode; e: number } | null = null;
  /** The magneto horn, for as long as it is held; a tap gives half a second. */
  magneto(at = this.c.currentTime) {
    if (this.live) return; if (this.real) return this.play(at, this.real); const { c } = this; if (this.tail && this.tail.e > c.currentTime) { this.tail.g.gain.cancelScheduledValues(0); this.tail.g.gain.setTargetAtTime(0, c.currentTime, 0.008); } this.tail = null;   // (tapped again: the last one is cut short)
    const v = HORNS.activa, same = this.strike(v.bite), REV = 22, k = 0.065, sum = c.createGain(), g = c.createGain(), soft = c.createWaveShaper(), low = c.createBiquadFilter(); at = Math.max(at, c.currentTime) + 0.004;
    const osc = (type: OscillatorType | null) => { const o = c.createOscillator(); type ? o.type = type : o.setPeriodicWave(same); return o; }, tone = osc(null), half = osc('square'), beat = osc('sawtooth'), fire = osc('sine'), all: (OscillatorNode | AudioBufferSourceNode)[] = [tone, half, beat, fire];
    // each turn's strokes differ (the beat), and an engine runs in jerks, one to every second turn: at idle one hears both
    const uneven = c.createGain(), ub = c.createGain(), jerk = c.createGain(); uneven.gain.value = 0.7; beat.connect(ub).connect(uneven.gain); fire.connect(jerk); for (const o of [tone, half]) jerk.connect(o.detune); jerk.gain.value = 60;
    const body = c.createGain(), hb = c.createGain(); body.gain.value = 0.3; hb.gain.value = 0.1; tone.connect(uneven); half.connect(hb).connect(uneven); uneven.connect(body).connect(sum); for (const [hz, Q, k] of v.ring) { const f = c.createBiquadFilter(), w = c.createGain(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = Q * 0.8; w.gain.value = k * 1.5; uneven.connect(f).connect(w).connect(sum); }
    // the disc's own rattle against its rim
    const N = Math.floor(c.sampleRate * 0.9), b = c.createBuffer(1, N, c.sampleRate), d = b.getChannelData(0); let seed = 11; for (let i = 0; i < N; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823.5 - 1; } const fizz = c.createBufferSource(), ff = c.createBiquadFilter(), fg = c.createGain(), chop = c.createGain(); fizz.buffer = b; fizz.loop = true; ff.type = 'bandpass'; ff.frequency.value = 3400; ff.Q.value = 0.9; fg.gain.value = 0.16; chop.gain.value = 0; const cw = c.createGain(); cw.gain.value = 0.6; tone.connect(cw).connect(chop.gain); fizz.connect(ff).connect(fg).connect(chop).connect(sum); all.push(fizz);
    const X = new Float32Array(513); for (let i = 0; i < 513; i++) X[i] = Math.tanh((i / 256 - 1) * 2.2); soft.curve = X; low.type = 'highpass'; low.frequency.value = 230; sum.connect(soft).connect(low).connect(g).connect(this.out); g.gain.setValueAtTime(0, at);
    tone.frequency.value = REV * POLES; half.frequency.value = REV * POLES / 2; beat.frequency.value = REV; fire.frequency.value = REV / 2; ub.gain.value = 0.42 - 0.26 * k; jerk.gain.value = 75 - 60 * k; g.gain.setTargetAtTime(v.loud, at, 0.018); for (const o of all) o.start(at);
    // (a tap still speaks: never shorter than half a second)
    const live = { g, stop: (t: number) => { const e = Math.max(t, at + 0.5); this.tail = { g, e }; g.gain.setTargetAtTime(0, e, 0.022); for (const o of all) o.stop(e + 0.15); } }; this.live = live;
  }
  release(at = this.c.currentTime) { this.live?.stop(Math.max(at, this.c.currentTime)); this.live = null; }
}
