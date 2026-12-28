// Small synthesised sounds (no files to load): a horn, a crash, a pickup chime, the banish whoosh and the spirit's
// chord. The audio starts on the first key or tap, as browsers require.
let ctx: AudioContext | null = null, master: GainNode | null = null, fx: GainNode | null = null;
let soundOn = (() => { try { return localStorage.getItem('vg_sound') !== 'off'; } catch { return true; } })();
/** Made under the loader and left asleep: making it on the first key held the game a third of a second, just as the
 *  scooter set off (25 Dec 2026). Nothing sounds, and `audio()` gives nothing, before the player's first key or tap. */
let made: AudioContext | null = null;
export function prepareAudio() { if (!ctx && !made) try { made = new AudioContext(); } catch { /* no audio */ } }
export function unlockAudio() {
  if (!ctx) try { ctx = made ?? new AudioContext(); if (ctx.state !== 'running') void ctx.resume().catch(() => { /* the next tap tries again */ }); master = ctx.createGain(); master.gain.value = soundOn ? 1 : 0; master.connect(ctx.destination); fx = ctx.createGain(); fx.connect(master); } catch { /* no audio */ }
  else if (ctx.state !== 'running' && !hushed) void ctx.resume().catch(() => { /* the next tap tries again */ });   // (suspended, or on an iPhone 'interrupted' by a call or another app)
}
/** The shared audio context and the master output (for the ambience and the music), once the player has tapped. */
export function audio(): { ctx: AudioContext; out: GainNode } | null { return ctx && master ? { ctx, out: master } : null; }
/** Quiet while something else has the screen (systems/realRide.ts), and back again. */
let hushed = false;
export function hushSound(on: boolean) { hushed = on; if (ctx) void (on ? ctx.suspend() : ctx.resume()).catch(() => { /* the next tap tries again */ }); }
/** All sound on or off (remembered on this device). */
export function setSound(on: boolean) { soundOn = on; try { localStorage.setItem('vg_sound', on ? 'on' : 'off'); } catch { /* private */ } if (master && ctx) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.1); }
export function isSoundOn() { return soundOn; }

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(fx ?? ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur: number, vol: number) {
  if (!ctx) return;
  const n = ctx.sampleRate * dur, b = ctx.createBuffer(1, n, ctx.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g).connect(fx ?? ctx.destination); s.start();
}

export const sfx = {
  honk: () => { tone(420, 0.22, 'square', 0.04); tone(530, 0.22, 'square', 0.03); },
  crash: () => { noise(0.5, 0.25); tone(120, 0.4, 'sawtooth', 0.08, -80); },
  pick: () => { tone(880, 0.12, 'sine', 0.08); tone(1320, 0.18, 'sine', 0.06, 0, 0.08); },
  done: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, 0, i * 0.1)); },
  banish: () => { tone(300, 0.5, 'sine', 0.1, 900); },
  spirit: () => { [220, 277, 330, 440].forEach(f => tone(f, 2.2, 'sine', 0.05)); },
  step: () => { tone(140 + Math.random() * 40, 0.05, 'triangle', 0.018); },
  wave: () => { noise(1.8, 0.025); },
  bark: () => { tone(460, 0.09, 'square', 0.04, -180); tone(440, 0.1, 'square', 0.04, -170, 0.16); },
  /** A bump: a car into a wall or another car, louder the harder (0 to 1). */
  thud: (k: number) => { noise(0.14, 0.06 * k); tone(85, 0.2, 'sine', 0.12 * k, -35); },
  hurt: () => { tone(160, 0.25, 'sawtooth', 0.05, -60); },
};
