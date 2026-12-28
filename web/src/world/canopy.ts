// The woods on the flat map pictures (the far land, and the pieces round you from high up): a canopy drawn on them. The
// pictures paint a wood as one flat bluish green; past the 3D land it met the trees there in a hard line, darker and smooth.
// Here a wood's green becomes the full trees' olive with crowns in it (light tops, dark gaps, at their real size), and
// open green land gets a scatter of tree spots; the pattern melts into an even tone further off, so it never shimmers.

const V_DECL = 'varying vec3 vCanWp;\n';
const V_CALC = '\n vCanWp = (modelMatrix * vec4(transformed, 1.0)).xyz;';
/** How much of the canopy to draw (main.ts: all of it near the 3D woods, none in the map-like overview high up). */
export const canopyAmount = { value: 1 };

import { PAINTED } from './look';

// (the painted look keeps the crowns crisp twice as far out: melted, they read as a blur from the plane)
const F_FUNCS = `varying vec3 vCanWp; uniform float uCanopy;
float canH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float canN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(canH(i), canH(i + vec2(1.0, 0.0)), f.x), mix(canH(i + vec2(0.0, 1.0)), canH(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 canopy(vec3 c, vec3 t, vec3 wp) {
  // which land it is, from the map picture's own paint (t: its pixel, before any shading or tint), by the colour's balance
  // (the pictures paint a wood about 61,107,56 and grass 92,122,64: red under 0.62 of the green is a wood)
  float rg = t.r / max(t.g, 1e-4), green = step(1.35, t.g / max(t.b, 1e-4));
  float wood = green * (1.0 - smoothstep(0.62, 0.7, rg));
  float open = green * smoothstep(0.62, 0.7, rg) * (1.0 - smoothstep(0.86, 0.96, rg));   // fields and grass
  wood *= uCanopy; open *= uCanopy;
  if (wood + open < 0.01) return c;
  float fw = length(fwidth(wp.xz)), amp = 1.0 - smoothstep(${PAINTED ? '8.0, 30.0' : '4.0, 14.0'}, fw);   // metres a pixel: far off, the crowns melt into their average
  vec2 q = wp.xz / 9.0;
  float crowns = canN(q) * 0.62 + canN(q * 2.3 + 7.1) * 0.38;
  float shade = mix(0.93, 0.7 + 0.55 * crowns, amp);
  vec3 olive = vec3(0.34, 1.0, 0.25) * c.g * 0.7;                            // deep forest green, as Goa's woods are from the air (was a lime olive)
  vec3 w = mix(c, olive, 0.75) * shade;
  float spots = step(0.8, canN(wp.xz / 6.0)) * amp;                          // single trees over the fields
  vec3 o = mix(c, olive * 0.75, spots * 0.75);
  return mix(c, w, wood) + (o - c) * open;
}
`;

/** The map pictures' water (a flat blue) in the sea's slate blue, as from space: after the picture is read. */
export function seaTone(sh: { fragmentShader: string }) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.011, 0.058, 0.117), step(diffuseColor.g + 0.05, diffuseColor.b) * step(0.06, diffuseColor.b));');
}

/** The satellite picture's colour as the game shows it: a touch brighter (the dark woods lifted a little), and a
 *  touch less red than the raw picture, which the painted grade would push to orange. */
export const SAT_GRADE = `vec3 satGrade(vec3 sp) {
  vec3 pc = pow(sp, vec3(0.9)) * 2.2;
  float l = dot(pc, vec3(0.3, 0.55, 0.15));
  return mix(vec3(l), pc, 0.85) * vec3(0.97, 1.0, 1.0);
}
`;

/** The land in its satellite colours (Sentinel-2, 10 m) on a map picture whose uv is the piece's own, as the satellite
 *  picture's is: the Ghats' dark forest, red laterite, the pale pits of the Bicholim mines, olive fields, much as Goa looks
 *  from space (17 Dec 2026, the user's satellite references). The map picture's own paint stays for the water, and its
 *  roads and towns show through faintly. Call it before withCanopy and seaTone, so the colour here is the last word. */
export function satLand(sh: { fragmentShader: string; uniforms: Record<string, { value: unknown }> }, tex: unknown, on: { value: number }) {
  sh.uniforms.uSat = { value: tex }; sh.uniforms.uSatOn = on;
  sh.fragmentShader = 'uniform sampler2D uSat; uniform float uSatOn;\n' + SAT_GRADE + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (uSatOn > 0.5) {
    vec3 t = texture2D(map, vMapUv).rgb;
    float water = step(t.g * 1.05 + 0.01, t.b);                                  // the map's water (blue) keeps its paint
    float pale = smoothstep(0.35, 0.6, dot(t, vec3(0.33)));                      // roads and towns: shown faintly over the land
    vec3 sp = texture2D(uSat, vMapUv).rgb;
    vec3 pc = satGrade(sp) * diffuse;                                            // (diffuse: the material's colour, which lightHorizon darkens at night)
    diffuseColor.rgb = mix(diffuseColor.rgb, pc, (1.0 - water) * (1.0 - 0.45 * pale));
  }`);
}

/** The forest on the hills round the Tambdi Surla temple, painted where no tree stands: (x, z) of the temple, how much, and how far. */
export const hillWood = { value: [0, 0, 0, 0] as number[] };
/** `hillForest(p, size)`: crowns `size` metres across in the wet greens of the monsoon, with the shade between them. */
export const HILL_FOREST = `
float hfH(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 27183.31); }
float hfN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hfH(i), hfH(i + vec2(1, 0)), f.x), mix(hfH(i + vec2(0, 1)), hfH(i + vec2(1, 1)), f.x), f.y); }
vec3 hillForest(vec3 p, float size) {
  vec2 q = p.xz / size; q += (vec2(hfN(q * 1.7 + 3.0), hfN(q * 1.7 + 31.0)) - 0.5) * 0.9;   // (bent out of line: crowns of every shape, no cobbles)
  float w = length(fwidth(p.xz)) / size, best = 9.0, id = 0.0; vec2 c = floor(q), to = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 k = c + vec2(i, j), o = k + 0.12 + 0.76 * vec2(hfH(k), hfH(k + 9.1)) - q; float s = 0.75 + 0.6 * hfH(k + 5.3), d = dot(o, o) / (s * s); if (d < best) { best = d; id = hfH(k + 3.7); to = o; } }
  float see = 1.0 - smoothstep(0.4, 1.5, w), fine = 1.0 - smoothstep(0.08, 0.35, w), leaf = hfN(p.xz * 0.9) * 0.6 + hfN(p.xz * 2.3 + 7.0) * 0.4;
  float lump = (1.0 - 0.75 * smoothstep(0.02, 0.75, best)) * (1.0 + 0.45 * to.y - 0.3 * to.x) * (1.0 + (leaf - 0.5) * 0.9 * fine);   // each crown round, leafy and lit from its sunny side
  float big = hfN(p.xz / 170.0) * 0.6 + hfN(p.xz / 61.0 + 5.0) * 0.4;
  vec3 g = mix(vec3(0.030, 0.062, 0.018), vec3(0.092, 0.150, 0.034), clamp(big * 0.6 + 0.45 * mix(0.45, id, see), 0.0, 1.0));
  g = mix(g, vec3(0.115, 0.135, 0.030), step(0.86, id) * see * 0.6);   // here and there one in new leaf
  return g * mix(0.92, 0.5 + 0.75 * lump, see);
}
`;

/** The same on a layer of the far land (call it after `withCanopy`); `lit` is that layer's own light on the slope. */
export function withHillWood(sh: { fragmentShader: string; uniforms: Record<string, { value: unknown }> }, lit = '1.0') {
  sh.uniforms.uHillWood = hillWood;
  sh.fragmentShader = 'uniform vec4 uHillWood;\n' + HILL_FOREST + sh.fragmentShader.replace('#include <opaque_fragment>', `{ float hw = uHillWood.z * (1.0 - smoothstep(uHillWood.w * 0.8, uHillWood.w, distance(vCanWp.xz, uHillWood.xy))); if (hw > 0.0) outgoingLight = mix(outgoingLight, hillForest(vCanWp, 18.0) * ${lit} * diffuse, hw); }\n#include <opaque_fragment>`);
}

/** Puts the canopy on a material: `after` is the fragment chunk the colour is final after; `texel` the map picture's pixel. */
export function withCanopy(sh: { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> }, after = '#include <map_fragment>', texel = 'texture2D(map, vMapUv).rgb') {
  sh.uniforms.uCanopy = canopyAmount;
  sh.vertexShader = V_DECL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + V_CALC);
  sh.fragmentShader = F_FUNCS + sh.fragmentShader.replace(after, after + `\n diffuseColor.rgb = canopy(diffuseColor.rgb, ${texel}, vCanWp);`);
}
