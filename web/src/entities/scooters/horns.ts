// The scooters' horns, made in code: a steel disc driven by a buzzer, struck once each cycle, so a hard, bright tone with
// many overtones, a quick catch as it starts, and the small unsteadiness of a real one.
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
export class Horn {
  private wave: PeriodicWave; private live: { g: GainNode; stop: (t: number) => void } | null = null;
  /** `out`: the game's own volume, so that its sound switch rules this too. */
  constructor(private c: BaseAudioContext, private out: AudioNode, private v: HornVoice) {
    const n = 40, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) { const a = Math.pow(k, -(1.55 - v.bite)) * (k % 2 ? 1 : 0.82), p = k * k * 0.21; re[k] = a * Math.cos(p); im[k] = a * Math.sin(p); } this.wave = c.createPeriodicWave(re, im);
  }
  private real: { b: AudioBuffer; r: Recording } | null = null;
  /** Fetch this scooter's recording, if it has one. Safe to call always. */
  async load(base: string, r: Recording | undefined) { if (!r) return; try { const f = await fetch(base + r.file); if (f.ok) this.real = { b: await this.c.decodeAudioData(await f.arrayBuffer()), r }; } catch { /* the made-up horn stays */ } }
  private play(at: number, { b, r }: { b: AudioBuffer; r: Recording }) {
    const { c } = this, s = c.createBufferSource(), g = c.createGain(), k = r.loud ?? 0.8; s.buffer = b; s.loop = true; s.loopStart = r.loop[0]; s.loopEnd = r.loop[1]; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(k, at + 0.008); s.connect(g).connect(this.out); s.start(at);
    this.live = { g, stop: t => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(k, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.07); s.stop(t + 0.09); } };
  }
  press(at = this.c.currentTime) {
    if (this.live) return; if (this.real) return this.play(at, this.real); const { c, v } = this, o = c.createOscillator(), g = c.createGain(), sum = c.createGain(); o.setPeriodicWave(this.wave); o.frequency.setValueAtTime(v.hz * 0.93, at); o.frequency.exponentialRampToValueAtTime(v.hz * 1.004, at + v.catch); o.frequency.exponentialRampToValueAtTime(v.hz, at + v.catch * 4);
    const parts: (OscillatorNode | AudioBufferSourceNode)[] = [o], N = Math.floor(c.sampleRate * 1.7), b = c.createBuffer(1, N, c.sampleRate), d = b.getChannelData(0); let q = 0, seed = 7; for (let i = 0; i < N; i++) { seed = (seed * 16807) % 2147483647; q += ((seed / 1073741823.5 - 1) - q) * 0.012; d[i] = q * 9; }
    const shake = c.createBufferSource(); shake.buffer = b; shake.loop = true; const depth = c.createGain(); depth.gain.value = v.hz * v.rattle; shake.connect(depth).connect(o.frequency); parts.push(shake);
    const body = c.createGain(); body.gain.value = 0.16; o.connect(body).connect(sum); for (const [hz, Q, k] of v.ring) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = Q; const w = c.createGain(); w.gain.value = k; o.connect(f).connect(w).connect(sum); }
    let last: AudioNode = sum; if (v.hum) { const am = c.createGain(), l = c.createOscillator(), ld = c.createGain(); am.gain.value = 1 - v.hum[1] / 2; l.type = 'sawtooth'; l.frequency.value = v.hum[0]; ld.gain.value = v.hum[1] / 2; l.connect(ld).connect(am.gain); sum.connect(am); last = am; parts.push(l); }
    const low = c.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 260; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v.loud * 0.95, at + v.catch * 0.5); g.gain.linearRampToValueAtTime(v.loud * 0.8, at + v.catch * 3); last.connect(low).connect(g).connect(this.out); parts.forEach(p => p.start(at));
    this.live = { g, stop: t => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v.loud * 0.8, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.07); parts.forEach(p => p.stop(t + 0.09)); } };
  }
  release(at = this.c.currentTime) { this.live?.stop(Math.max(at, this.c.currentTime)); this.live = null; }
}
