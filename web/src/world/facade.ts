// The look of a Goan house front, painted once into a small texture: one bay of one storey (a tall window with a white
// surround and louvred shutters, a white band at the floor line, a darker plinth). Walls repeat it; where it is
// transparent the wall's own colour shows, so one texture serves every colour of house. Windows glow at night.
import { nightGlow } from './nightGlow';
import * as THREE from 'three';
import { CLEAR } from './look';
import { STEP } from './aaa';

/** (the realistic pilot) Windows with depth, worked out for each pixel: the opening cut into the wall, its reveals, the frame and
 *  glass set back in it, and the wall's own shadow falling across them as the sun moves. No extra shapes to draw. */
const DEEP = STEP >= 2;
const DEEP_PARS = `
struct AWin { vec3 col; float glass; };
float aHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
// p: metres on the wall; b: the opening (left, foot, right, head); D: how deep; ray and sun in the wall's own directions (z: into the wall, out of it)
// kind 0: a modern steel or timber window; 1: a Goan door-window, shuttered
AWin aWindow(vec2 p, vec4 b, float D, vec3 ray, vec3 sun, float h, float kind, vec3 wood) {
  AWin o; o.glass = 0.0; vec2 q = p + ray.xy * D / max(ray.z, 0.1);
  if (q.x < b.x || q.x > b.z) { o.col = vec3(0.66, 0.64, 0.6) * (0.6 + 0.25 * smoothstep(b.w, b.y, p.y)); return o; }
  if (q.y > b.w) { o.col = vec3(0.3, 0.29, 0.28); return o; }
  if (q.y < b.y) { o.col = vec3(0.86, 0.84, 0.79); return o; }
  vec2 e = q + sun.xy * D / max(sun.z, 0.08), sz = b.zw - b.xy, u = q - b.xy; float lit = sun.z > 0.0 && e.x > b.x && e.x < b.z && e.y < b.w ? 1.0 : 0.3;
  lit *= 0.8 + 0.2 * smoothstep(0.0, 0.35, b.w - q.y);
  float aw = fwidth(p.x) + 0.004;
  if (kind > 0.5) {
    float fan = sz.y - 0.62, mx = abs(u.x - sz.x * 0.5), leaf = sz.x * 0.5;
    bool open = h > 0.62 ? true : (h > 0.3 && u.x > leaf);
    if (u.y > fan) { // the fanlight: small panes in a white frame
      float bar = min(min(abs(u.x - sz.x * 0.33), abs(u.x - sz.x * 0.67)), min(min(u.x, sz.x - u.x), min(u.y - fan, sz.y - u.y)));
      if (bar < 0.035) o.col = vec3(0.86, 0.84, 0.78) * lit; else { o.col = vec3(0.07, 0.08, 0.09); o.glass = 1.0; } return o; }
    if (!open || u.y < 0.0) { // louvred shutters in their stiles and rails
      float lx = leaf - mx, ex = min(mx, lx), ry = min(min(u.y, fan - u.y), abs(u.y - fan * 0.42)); vec3 c = wood;
      if (mx < 0.008) c *= 0.25; else if (ex < 0.07 || ry < 0.07) c *= 1.05 - 0.35 * step(0.062, min(ex, 1.0)) * step(ex, 0.07);
      else { float f = fract(u.y / 0.062), far = smoothstep(0.02, 0.05, aw); c *= mix(0.42 + 0.75 * f * step(0.14, f), 0.74, far); }
      o.col = c * lit; return o; }
    float cx = u.x < leaf ? u.x : u.x - leaf, bar = min(min(cx, leaf - cx), min(abs(u.y - fan * 0.42), abs(u.y - fan * 0.71)));
    if (u.y < fan * 0.42 - 0.04) { float pn = min(min(cx, leaf - cx) - 0.09, min(u.y, fan * 0.42 - u.y) - 0.09); o.col = wood * (abs(pn) < 0.014 ? 0.45 : 1.0) * lit; return o; }
    if (bar < 0.045) { o.col = wood * 1.05 * lit; return o; }
    o.col = mix(vec3(0.07, 0.07, 0.075), vec3(0.5, 0.45, 0.36), step(0.8, h) * step(0.55, fract(u.x * 7.0) * 0.5 + 0.35)); o.glass = 1.0; return o;
  }
  float n = sz.x > 1.4 ? 3.0 : 2.0, cx = mod(u.x, sz.x / n), bar = min(min(cx, sz.x / n - cx) - 0.004, min(u.y, sz.y - u.y)), tr = abs(u.y - sz.y * 0.72);
  if (min(bar, tr) < 0.032) { o.col = (h < 0.55 ? vec3(0.8, 0.79, 0.76) : vec3(0.2, 0.15, 0.11)) * lit; return o; }
  vec3 room = mix(vec3(0.05, 0.055, 0.06), vec3(0.13, 0.13, 0.12), smoothstep(0.0, sz.y, u.y));
  if (h > 0.72) room = mix(room, vec3(0.62, 0.57, 0.47) * (0.75 + 0.25 * sin(u.x * 38.0)), step(abs(u.x - sz.x * 0.5), sz.x * 0.5) * step(sz.x * (0.25 + 0.3 * fract(h * 7.0)), abs(u.x - sz.x * 0.5)));   // curtains drawn to the sides
  else if (h < 0.16) room = vec3(0.55, 0.53, 0.48) * (0.8 + 0.2 * step(0.3, fract(u.y / 0.05)));   // a blind let down
  o.col = room; o.glass = 1.0; return o;
}
`;

export const BAY = 4.2;      // metres across one bay, and one storey high

export function facadeTexture(): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, S, S);
  g.scale(S / 128, S / 128); const S0 = S; { const S = 128; void S0;
  // a little weathering: faint darker streaks on the plaster (alpha only, so it tints any colour)
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,40,20,${0.03 + Math.random() * 0.04})`; g.fillRect(Math.random() * S, 0, 1 + Math.random() * 3, S * (0.3 + Math.random() * 0.7)); }
  g.clearRect(0, 0, 5, S);   // a clean strip for roofs to sample
  // as in Fontainhas: a white cornice band at the top, white pilasters at the bay edges, and a tall door-window in a
  // thick white frame with a slightly arched head, its dark wooden shutters (some open, showing the dim room)
  g.fillStyle = '#f7f4ec'; g.fillRect(0, 0, S, 8); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, 8, S, 2);
  g.fillStyle = '#f7f4ec'; g.fillRect(S - 9, 0, 9, S); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(S - 10, 0, 1.5, S);
  const wx = 40, ww = 40, wy = 24, wh = 92;
  g.fillStyle = '#f7f4ec'; g.fillRect(wx - 8, wy - 8, ww + 16, wh + 8);
  g.beginPath(); g.ellipse(wx + ww / 2, wy - 6, ww / 2 + 8, 8, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#1c1a1a'; g.fillRect(wx, wy, ww, wh);                                   // the dark opening (glass at night)
  g.fillStyle = '#5a2a1e'; g.fillRect(wx, wy, ww / 2 - 1, wh);                            // one closed wooden shutter
  g.fillStyle = 'rgba(0,0,0,.3)'; for (let y = wy + 4; y < wy + wh; y += 6) g.fillRect(wx + 2, y, ww / 2 - 5, 1.5);
  g.fillStyle = '#6e3a28'; g.fillRect(wx + ww / 2 + 1, wy + wh * 0.55, ww / 2 - 1, wh * 0.45);   // a half door below
  g.fillStyle = '#f7f4ec'; g.fillRect(wx - 10, wy + wh - 2, ww + 20, 4);                  // threshold / sill
  // a darker plinth at the foot of the wall
  g.fillStyle = 'rgba(60,50,40,.16)'; g.fillRect(0, S - 6, S, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** A Lambert material whose texture is painted over the vertex colour by its alpha, with windows lit at night. */
export function facadeMaterial(map: THREE.Texture, night: { value: number }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map });
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = night;
    sh.vertexShader = 'varying vec3 vWp2; varying vec3 vWn2;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp2 = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn2 = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = 'uniform float uNight; varying vec3 vWp2; varying vec3 vWn2;\n' + (DEEP ? DEEP_PARS : '') + (CLEAR ? clearSurfaces(sh.fragmentShader) : sh.fragmentShader)
      .replace('#include <map_fragment>', `
        vec4 fac; float glass; vec2 cell;
        ${DEEP ? `vec3 aRay = vec3(0.0, 0.0, 1.0), aSun = vec3(0.0, 0.0, -1.0);
        if (abs(vWn2.y) < 0.5) { vec3 tU = normalize(vec3(-vWn2.z, 0.0, vWn2.x)), v = normalize(vWp2 - cameraPosition); float t = dot(vWp2, tU), sg = dFdx(t) * dFdx(vMapUv.x) + dFdy(t) * dFdy(vMapUv.x) < 0.0 ? -1.0 : 1.0;
          aRay = vec3(dot(v, tU) * sg, v.y, max(0.02, -dot(v, vWn2)));
          #if NUM_DIR_LIGHTS > 0
          vec3 sW = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz; aSun = vec3(dot(sW, tU) * sg, sW.y, dot(sW, vWn2));
          #endif
        }` : ''}
        if (vMapUv.x > 2048.0) {
          // a modern block: windows in rows (a column every 1.9 m, a storey every 3.4 m), white frames, a pale floor slab
          // band at every floor, and a taller shopfront on the ground floor; the glass picks up the sky towards its top
          vec2 m = vec2(vMapUv.x - 4096.0, vMapUv.y) * 4.2;
          float fl = floor(m.y / 3.4), fy = m.y - fl * 3.4, col = floor(m.x / 1.9), fx = m.x - col * 1.9;
          float g0 = fl < 0.5 ? 0.25 : 0.95, g1 = fl < 0.5 ? 2.9 : 2.55, x0 = fl < 0.5 ? 0.12 : 0.4, x1 = fl < 0.5 ? 1.78 : 1.5;
          float win = step(x0, fx) * step(fx, x1) * step(g0, fy) * step(fy, g1);
          float pane = step(x0 + 0.08, fx) * step(fx, x1 - 0.08) * step(g0 + 0.08, fy) * step(fy, g1 - 0.08);
          float slab = step(fy, 0.3) * step(0.5, fl);
          float h = fract(sin(dot(vec2(col, fl), vec2(12.9898, 78.233))) * 43758.5453);
          vec3 gl = mix(vec3(0.10, 0.13, 0.17), vec3(0.36, 0.46, 0.56), smoothstep(g0, g1, fy) * (0.35 + 0.5 * h));   // dark glass, sky at the top
          gl = mix(gl, vec3(0.55, 0.5, 0.42), step(0.82, h) * 0.6);   // some with the curtains drawn
          fac = vec4(pane > 0.5 ? gl : (win > 0.5 ? vec3(0.93, 0.92, 0.89) : vec3(0.9, 0.89, 0.86)), max(win, slab * 0.75));
          glass = pane; cell = vec2(col, fl);
          ${DEEP ? `if (win > 0.5 && abs(vWn2.y) < 0.5) { float D = 0.2 * (1.0 - smoothstep(0.1, 0.3, fwidth(m.x))); AWin a = aWindow(vec2(fx, fy), vec4(x0, g0, x1, g1), D, aRay, aSun, h, 0.0, vec3(0.2)); fac = vec4(a.col, 1.0); glass = a.glass; }
          else if (slab > 0.5) fac.rgb *= 1.0 - 0.45 * smoothstep(0.05, 0.0, fy);` : ''}
        } else {
          fac = texture2D(map, vMapUv);
          ${DEEP ? `vec2 dp = fract(vMapUv) * 4.2; vec4 db = vec4(1.3125, 0.394, 2.625, 3.41); bool deep = abs(vWn2.y) < 0.5 && vMapUv.y > 0.001 && dp.x > db.x && dp.x < db.z && dp.y > db.y && dp.y < db.w;` : ''}
          glass = fac.a * ${CLEAR ? '(1.0 - smoothstep(0.10, 0.34, fac.r))' : 'step(fac.r, 0.2)'} * step(0.001, vMapUv.y); cell = floor(vMapUv);
          ${DEEP ? `if (deep) { float hw = aHash(floor(diffuseColor.rg * 40.0 + 0.5)), D = 0.24 * (1.0 - smoothstep(0.1, 0.3, fwidth(vMapUv.x) * 4.2));
            vec3 wood = hw < 0.4 ? vec3(0.17, 0.065, 0.035) : hw < 0.65 ? vec3(0.04, 0.12, 0.075) : hw < 0.8 ? vec3(0.045, 0.1, 0.19) : vec3(0.1, 0.055, 0.035);
            AWin a = aWindow(dp, db, D, aRay, aSun, aHash(cell + 3.7), 1.0, wood); fac = vec4(a.col, 1.0); glass = a.glass; }` : ''}
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, fac.rgb, fac.a);
        // a window (dark glass) in about half the bays lights up warm at night
        float lit = step(0.45, fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453));
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // terracotta roof slopes: rows of Mangalore tiles (courses at even heights, joints staggered row by row)
        if (${CLEAR ? 'false' : 'true'} && vWn2.y > 0.25 && vWn2.y < 0.97 && diffuseColor.r > diffuseColor.g * 1.5) {
          float row = floor(vWp2.y * 2.6), fy = fract(vWp2.y * 2.6), fj = fract((vWp2.x + vWp2.z) * 1.4 + row * 0.5);
          diffuseColor.rgb *= (fy < 0.2 ? 0.78 : 1.0 - 0.06 * fy) * (fj < 0.07 ? 0.88 : 1.0);
          // every tile a little different, and old roofs patchy with monsoon black and a touch of moss
          vec2 tcell = vec2(floor((vWp2.x + vWp2.z) * 1.4 + row * 0.5), row);
          float th = fract(sin(dot(tcell, vec2(41.3, 289.1))) * 43758.5453);
          diffuseColor.rgb *= 0.8 + 0.34 * th;
          float patchy = fract(sin(dot(floor(vWp2.xz * 0.35), vec2(12.7, 78.2))) * 43758.5453);
          float soot = smoothstep(0.35, 0.9, fract(sin(dot(floor(vWp2.xz * 0.6), vec2(7.1, 31.7))) * 9341.7) * patchy);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.46, 0.42), soot * 0.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.34, 0.20), smoothstep(0.86, 1.0, th * patchy) * 0.45);
        }
        // flat concrete roofs: patchy monsoon staining and a fine speckle, so a big roof is not one flat colour
        if (${CLEAR ? 'false' : 'true'} && vWn2.y > 0.97 && diffuseColor.r < diffuseColor.g * 1.3) {
          vec2 q = vWp2.xz;
          float n1 = fract(sin(dot(floor(q * 0.25), vec2(12.7, 78.2))) * 43758.5453), n2 = fract(sin(dot(floor(q * 0.7 + 3.1), vec2(39.3, 11.9))) * 9341.7);
          float sp = fract(sin(dot(floor(q * 6.0), vec2(5.1, 93.7))) * 3721.3);
          diffuseColor.rgb *= 0.86 + 0.1 * n1 + 0.05 * n2 + 0.04 * sp;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.72, 0.7), smoothstep(0.7, 1.0, n1 * n2 + 0.2) * 0.5);
        }
        // walls: monsoon grime rising from the ground, strongest in the first metre
        if (abs(vWn2.y) < 0.5) {
          float up = vMapUv.y * 4.2;   // metres above the plot
          float grime = (1.0 - smoothstep(0.0, 1.4, up)) * (0.75 + 0.25 * fract(sin(floor(vWp2.x * 0.7 + vWp2.z * 0.7) * 17.3) * 431.7));
          diffuseColor.rgb *= 1.0 - grime * 0.38;
        }
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${CLEAR ? `{   // each lit room its own lamp: most warm, some a tubelight's white, a few the blue of a television; brighter low in the window
          float ro = fract(sin(dot(cell, vec2(39.35, 11.13))) * 24634.63), fv = fract(vMapUv.x > 2048.0 ? vMapUv.y * 4.2 / 3.4 : vMapUv.y);
          vec3 lampc = ro < 0.68 ? vec3(1.0, 0.56, 0.22) : ro < 0.9 ? vec3(0.95, 0.80, 0.58) : vec3(0.36, 0.52, 0.95);
          totalEmissiveRadiance += lampc * glass * step(0.52, fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453)) * uNight * (0.6 + 0.6 * fract(ro * 7.3)) * (1.25 - 0.55 * fv); }` : 'totalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * glass * lit * uNight * 1.6;'}`);
  };
  return m;
}

/** The clear look's roofs, up close and from above: clay tiles in their courses, each a shade of its own, their round
 *  backs catching the sun; concrete slabs weathered by the rain. All of it fades out before it is finer than a pixel. */
/** (the clear look) A landmark's own material, its roofs in the town's real weathered tiles in place of flat orange. */
export function clearModel(m: THREE.MeshLambertMaterial, flood = 0, brick = true): THREE.MeshLambertMaterial {   // (flood: how strongly floodlights wash its walls at night; brick: its brown walls are laterite, not shutters or doors)
  if (!CLEAR) return m;
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vWp2; varying vec3 vWn2;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp2 = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn2 = normalize(mat3(modelMatrix) * objectNormal);');
    sh.uniforms.uNightOn = nightGlow.on; sh.uniforms.uFlood = { value: flood }; sh.uniforms.uBrick = { value: brick ? 1 : 0 };
    sh.fragmentShader = 'uniform float uNightOn; uniform float uFlood; uniform float uBrick; varying vec3 vWp2; varying vec3 vWn2;\n' + clearSurfaces(sh.fragmentShader).replace('#include <color_fragment>', `#include <color_fragment>
        if (vWn2.y > 0.25 && vWn2.y < 0.985 && diffuseColor.r > diffuseColor.g * 1.8) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.135, 0.082), 0.8);
        if (uBrick > 0.5 && diffuseColor.r > diffuseColor.g * 1.5 && diffuseColor.r < diffuseColor.g * 2.7 && (vWn2.y > 0.99 || abs(vWn2.y) < 0.05)) {   // brown stone: setts underfoot, courses of laterite in a wall
          vec2 q = vWn2.y > 0.5 ? vWp2.xz / vec2(0.42, 0.34) : vec2(dot(vWp2.xz, vec2(-vWn2.z, vWn2.x)) / 0.55, vWp2.y / 0.24); q.x += 0.5 * mod(floor(q.y), 2.0) + 0.25 * cH(vec2(floor(q.y), 3.0));
          vec2 w = fwidth(q), t = fract(q); float one = cH(floor(q) + 0.5), near = 1.0 - smoothstep(0.35, 0.9, max(w.x, w.y)), big = cN(vWp2.xz * 0.3 + vWp2.y * 0.4), mid = cN(vWp2.xz * 1.3 + 9.0);
          diffuseColor.rgb *= (0.84 + 0.32 * big) * (1.0 + (one - 0.5) * 0.5 * near);
          diffuseColor.rgb *= 1.0 - 0.45 * near * (1.0 - smoothstep(0.05, 0.05 + 1.5 * max(w.x, w.y) + 0.05, min(min(t.x, 1.0 - t.x), min(t.y, 1.0 - t.y))));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.52, 0.5), smoothstep(0.55, 0.9, mid) * 0.5); }
        if (abs(vWn2.y) < 0.3 && diffuseColor.g > 0.7 && diffuseColor.b > 0.6) {   // whitewash: the rain's soft grey streaks
          float s = cN(vec2(dot(vWp2.xz, vec2(-vWn2.z, vWn2.x)) * 2.2, vWp2.y * 0.22)), b = cN(vec2(vWp2.x + vWp2.z, vWp2.y) * 0.35);
          diffuseColor.rgb *= 1.0 - vec3(0.13, 0.135, 0.15) * smoothstep(0.55, 0.95, s * 0.65 + b * 0.45); }
        if (vWn2.y > 0.9 && vWn2.y < 0.9925 && diffuseColor.r < diffuseColor.g * 1.35) {   // a pale ramp is a flight of stairs (the church's): a dark riser every 17 cm up, worn treads
          float sy = vWp2.y / 0.17, w = fwidth(sy), far = 1.0 - smoothstep(0.3, 0.8, w), t = fract(sy);
          diffuseColor.rgb *= 0.9 - 0.42 * far * (1.0 - smoothstep(0.16, 0.16 + w * 1.5, t)) + 0.05 * step(0.5, fract(sin(floor(sy) * 91.7) * 437.5)); }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.66, 0.36) * uFlood * uNightOn * (abs(vWn2.y) < 0.6 ? 1.0 : 0.4) * (0.75 + 0.25 * sin(vWp2.z * 0.55) * sin(vWp2.y * 0.4 + 1.0));`);
  };
  m.customProgramCacheKey = () => 'clear-model'; return m;
}
function clearSurfaces(f: string): string {
  return `float cH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float cN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cH(i), cH(i + vec2(1, 0)), f.x), mix(cH(i + vec2(0, 1)), cH(i + vec2(1, 1)), f.x), f.y); }
vec2 cTile; float cFade = 0.0;
` + f.replace('#include <color_fragment>', `#include <color_fragment>
        if (vWn2.y > 0.25 && vWn2.y < 0.985 && diffuseColor.r > diffuseColor.g * 1.35) {   // tiles: 0.27 m across, 0.36 m a course down the slope
          vec2 dn = normalize(vWn2.xz); float slope = sqrt(1.0 - vWn2.y * vWn2.y);
          cTile = vec2(dot(vWp2.xz, vec2(-dn.y, dn.x)) / 0.27, vWp2.y / slope / 0.36);
          vec2 w = fwidth(cTile), id = floor(cTile), t = fract(cTile);
          cFade = 1.0 - smoothstep(0.35, 0.9, w.x); float cr = 1.0 - smoothstep(0.35, 0.9, w.y);
          float one = cH(id), big = cN(vWp2.xz * 0.22 + vWp2.y * 0.3), mid = cN(vWp2.xz * 0.9 + 7.0);
          diffuseColor.rgb *= 1.0 + (one - 0.5) * 0.34 * min(cFade, cr);
          diffuseColor.rgb *= 1.0 - 0.4 * cr * (1.0 - smoothstep(0.0, 0.16 + w.y, t.y));              // the shade under each course's lip
          diffuseColor.rgb *= 1.0 - 0.32 * cFade * (1.0 - smoothstep(0.0, 0.14 + w.x, min(t.x, 1.0 - t.x)));   // and between the tiles
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.52, 0.5, 0.48), smoothstep(0.45, 0.85, big * 0.65 + mid * 0.35) * 0.75);   // the monsoon's black, in soft patches
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.18, 0.12), step(0.97, one) * cFade * 0.4);      // a new tile here and there
        } else if (vWn2.y > 0.97 && diffuseColor.r < diffuseColor.g * 1.35) {   // concrete: rain stains, a fine grain, the slab's joints
          float a = cN(vWp2.xz * 0.16), b = cN(vWp2.xz * 0.7 + 5.0), c = cN(vWp2.xz * 5.0), px = fwidth(vWp2.x) + fwidth(vWp2.z);
          diffuseColor.rgb *= 0.82 + 0.2 * a + 0.1 * b + 0.1 * (c - 0.5) * (1.0 - smoothstep(0.1, 0.4, px));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.61, 0.58), smoothstep(0.45, 0.95, a * 0.5 + b * 0.35 + c * 0.15) * 0.6);
        }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (cFade > 0.0) {   // the tiles' round backs
          vec2 dn = normalize(vWn2.xz); vec3 ac = vec3(-dn.y, 0.0, dn.x);
          normal = normalize(normal + mat3(viewMatrix) * ac * -cos(fract(cTile.x) * 3.14159) * 0.55 * cFade);
        }`);
}
