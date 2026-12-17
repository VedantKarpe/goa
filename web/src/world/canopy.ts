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

/** Puts the canopy on a material: `after` is the fragment chunk the colour is final after; `texel` the map picture's pixel. */
export function withCanopy(sh: { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> }, after = '#include <map_fragment>', texel = 'texture2D(map, vMapUv).rgb') {
  sh.uniforms.uCanopy = canopyAmount;
  sh.vertexShader = V_DECL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + V_CALC);
  sh.fragmentShader = F_FUNCS + sh.fragmentShader.replace(after, after + `\n diffuseColor.rgb = canopy(diffuseColor.rgb, ${texel}, vCanWp);`);
}
