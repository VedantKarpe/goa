// The moon (18 Dec 2026: the user, 'we are missing moon and moonlight at night'). Its phase is the real one, from the
// device's date; it crosses the game's sky on the sun's path, as many hours behind the sun as its phase says (full:
// opposite the sun, up all night; new: with the sun, so a dark night). The sky dome draws it (look.ts), the night's
// directional light comes from it and is as strong as it is full (clock.ts, main.ts), and the far land dims to match.
import * as THREE from 'three';

const SYNODIC = 29.530588853, NEW_2000 = Date.UTC(2000, 0, 6, 18, 14) / 86400000;   // days; a known new moon

/** The moon's phase angle now: 0 new, PI full (waxing before PI, waning after). */
export function moonPhase(now = Date.now()): number {
  const days = now / 86400000 - NEW_2000, f = ((days / SYNODIC) % 1 + 1) % 1;
  return f * Math.PI * 2;
}

/** Towards a body on the game's sky path at angle a (the sun's: 0 east at 6 am, PI/2 overhead at noon, PI west). */
export function skyDir(a: number, out = new THREE.Vector3()): THREE.Vector3 { return out.set(Math.cos(a), Math.sin(a) * 0.9, 0.3).normalize(); }

export type MoonState = { dir: THREE.Vector3; sun: THREE.Vector3; lit: number; up: number; phase: number; light: number };

/** Where the moon is at game minute `min`, how much of it is lit (0..1), how far over the horizon (0..1), and the
 *  night light it gives, to set in place of the old fixed 0.45 (new moon about 0.12, full about 0.7 overhead). */
export function moonAt(min: number, phase = moonPhase(), out?: MoonState): MoonState {
  const sa = (min - 360) / 720 * Math.PI, ma = sa - phase;   // the moon trails the sun by its phase
  const s = out ?? { dir: new THREE.Vector3(), sun: new THREE.Vector3(), lit: 0, up: 0, phase: 0, light: 0 };
  skyDir(ma, s.dir); skyDir(sa, s.sun);
  s.phase = phase; s.lit = (1 - Math.cos(phase)) / 2;
  s.up = Math.min(1, Math.max(0, s.dir.y / 0.25));
  s.light = 0.12 + 0.58 * s.lit * s.up;
  return s;
}

/** For testing the look: ?moon=full|new|half|0..1 (the fraction of the cycle) overrides the real date. */
export function moonOverride(): number | null {
  const v = new URLSearchParams(location.search).get('moon'); if (v === null) return null;
  if (v === 'full') return Math.PI; if (v === 'new') return 0; if (v === 'half') return Math.PI / 2;
  const f = parseFloat(v); return isFinite(f) ? (((f % 1) + 1) % 1) * Math.PI * 2 : null;
}

/** The moon's path on the water: shared by the near water (terrain.ts) and the open sea (horizon.ts). uMoon: towards
 *  the moon (xyz) and how strong its path is (w: 0 by day, under the horizon, in the monsoon); uMoonT: time, for the
 *  glitter. Added after the lighting, so it stays bright on a dark sea. */
export const moonUniforms = { uMoon: { value: new THREE.Vector4(0, -1, 0, 0) }, uMoonT: { value: 0 } };
export const MOON_GLINT = `uniform vec4 uMoon; uniform float uMoonT;
float mHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float mNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x), mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 moonGlint(vec3 wp) {
  if (uMoon.w < 0.001) return vec3(0.0);
  vec3 V = normalize(cameraPosition - wp), R = vec3(-V.x, V.y, -V.z);   // the view, mirrored in flat water
  vec2 a = normalize(R.xz + 1e-5), b = normalize(uMoon.xz + 1e-5);
  float az = acos(clamp(dot(a, b), -1.0, 1.0)), el = R.y - uMoon.y;
  float band = exp(-az * az / 0.0035) * exp(-el * el / 0.09);             // waves spread it into a long, narrow path towards us
  // the glitter: wavelets lying across the moon's path, catching it and letting it go; far off, finer than a pixel, their mean
  vec2 q = vec2(dot(wp.xz, vec2(-b.y, b.x)) * 0.3, dot(wp.xz, b)); float px = max(fwidth(q.x), fwidth(q.y) * 1.1);
  float w1 = mNoise(vec2(q.x + uMoonT * 0.12, q.y * 1.1 + uMoonT * 0.9)), w2 = mNoise(vec2(q.x * 2.3 - uMoonT * 0.2, q.y * 2.4 - uMoonT * 1.3 + 5.0));
  float spark = 0.22 + 0.95 * mix(smoothstep(0.42, 0.78, w1 * 0.62 + w2 * 0.38), 0.36, smoothstep(0.35, 0.95, px));
  return vec3(0.62, 0.68, 0.8) * band * spark * uMoon.w;
}
`;
