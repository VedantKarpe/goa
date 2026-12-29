// White water, for every waterfall: rounded heads of foam, lace, and drops out of one small picture that repeats, moving with
// the water (first made for Tambdi Surla, world/tambdiFall.ts).
import * as THREE from 'three';

/** The passing water, out of one picture (tools/build_fall_foam.py): `f`: where across the stream, and the second the water gets
 *  here; `w`: how much of it there is. Two throngs of it go down at their own speeds, so that no shape comes down whole. */
export const WHITE = `uniform sampler2D uFoam;
struct White { float boil, fine, lace, drops, lit, soft; };
White white(vec2 f, float t) { vec2 p = vec2(f.x / 9.0, (f.y - t * 1.08) / 1.75), q = vec2(f.x / 6.3 + 0.37, (f.y - t * 0.80) / 1.35), l = vec2(0.012, -0.030);
  vec3 a = texture2D(uFoam, p).rgb, b = texture2D(uFoam, q).rgb, c = texture2D(uFoam, vec2(f.x / 2.9 + 0.11, (f.y - t * 0.95) / 0.62)).rgb, e = texture2D(uFoam, vec2(f.x / 9.0 + 0.6, (f.y - t * 0.95) / 2.1)).rgb, g = texture2D(uFoam, vec2(f.x / 5.2, (f.y - t * 1.10) / 1.5)).rgb;
  float h = a.r * 0.52 + b.r * 0.48, s0 = texture2D(uFoam, p, 2.0).r * 0.75, up = texture2D(uFoam, p + l, 2.0).r * 0.75, slow = texture2D(uFoam, vec2(f.x / 23.0, (f.y - t * 0.9) / 3.1), 2.0).r;
  return White(smoothstep(0.22, 0.80, h), c.r, max(e.g, g.g * 0.9), max(a.b, b.b), clamp(0.52 + (s0 - up) * 2.2 + (h - 0.5) * 0.85 + (c.r - 0.5) * 0.16 + (slow - 0.5) * 1.25, 0.0, 1.0), clamp(0.58 + (s0 - up) * 1.7 + (h - 0.5) * 0.30 + (slow - 0.5) * 1.5, 0.0, 1.0)); }   // (lit: the light from above and a little from the side, on heads and in creases)
`;

let picture: Promise<{ value: THREE.Texture }> | null = null;
/** The picture itself, fetched once however many falls ask. */
export function foamPicture(): Promise<{ value: THREE.Texture }> {
  return picture ??= new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}data/goa/fall-foam.webp`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return { value: t }; }).catch(e => { picture = null; throw e; });
}

/** The same water where it runs two or three times as fast as at Tambdi Surla (its shapes drawn out long and thin by the fall),
 *  and seen from half a mile away: there its shapes are three times as big, or all of it would melt into one flat white. */
export const WHITE_TALL = WHITE + `White whiteTall(vec2 f, float t, float px) { vec2 k = vec2(1.55, 1.15); float far = smoothstep(0.12, 0.55, px);
  float hair = texture2D(uFoam, vec2(f.x / 1.7, (f.y - t * 1.04) / 2.30)).g * 0.6 + texture2D(uFoam, vec2(f.x / 0.8 + 0.3, (f.y - t * 0.97) / 1.40)).g * 0.4;   // up close the white is made of threads
  if (far <= 0.0) { White w = white(f * k, t * k.y); w.lit = clamp(0.36 + 0.40 * w.lit + (hair - 0.36) * 1.15, 0.0, 1.0); w.soft = clamp(0.42 + 0.36 * w.soft + (hair - 0.36) * 1.05, 0.0, 1.0); w.lace = max(w.lace, hair * 0.85); return w; } White b = white(f * k / vec2(2.6, 3.0) + 0.4, t * k.y / 3.0); if (far >= 1.0) return b; White a = white(f * k, t * k.y); a.lit = clamp(0.36 + 0.40 * a.lit + (hair - 0.36) * 1.15, 0.0, 1.0); a.soft = clamp(0.42 + 0.36 * a.soft + (hair - 0.36) * 1.05, 0.0, 1.0); a.lace = max(a.lace, hair * 0.85);
  return White(mix(a.boil, b.boil, far), mix(a.fine, b.fine, far), mix(a.lace, b.lace, far), a.drops * (1.0 - far), mix(a.lit, b.lit, far), mix(a.soft, b.soft, far)); }
`;
