// The sea moving on the map while much of Goa is on the screen: small waves catching the sun, deeper blue the further
// out, a line of surf. On our own map it is a small canvas laid over the map and under the names, so the map is not drawn
// again for it: it draws with each move, and some 20 times a second at rest. On MapLibre it is one more layer, under the names.
// Where the sea is, and the waves: tools/build_sea_mask.py (sea.webp, waves.webp).
import { PHONE, base } from './ui';
import type { CustomLayerInterface, Map as MlgMap } from 'maplibre-gl';
import type { Eye } from './skies';

const BOX = [-40, 96, -70, 170];               // what sea.webp covers: km on the picture, west, east, north, south (tools/build_sea_mask.py)
const SPOTS: [number, number][] = []; for (let z = -10; z <= 115; z += 12.5) for (const x of [-45, -30, -18, -8, 0, 8, 16, 24, 32]) if (x < 0.47 * z + 3) SPOTS.push([x, z]);   // at sea: flat, so they tell how the map lies

/** How the sea looks (the user's pick of three, Dec 2026). `tile`: the size of the waves (page pixels the patch of them takes); `amp`: how much they show; `glint`: sparkle where the sun
 *  is mirrored; `near`, `mid`, `deep`: the water by the shore, off it, far out; `shelf`: km of shallows; `surf`: how wide the white is; `sheen`: broad light and dark. */
const LOOK = { tile: 64, amp: 0.42, glint: 1, near: '.32, .56, .60', mid: '.165, .425, .560', deep: '.095, .315, .460', shelf: 2.4, surf: 2, sheen: 0.16 }, fl = (n: number) => n.toFixed(4);

const FRAG = `precision highp float;
uniform mat3 inv; uniform sampler2D sea, waves; uniform float t, px, on; uniform vec2 size;
// the water's slope: the patch of waves laid over itself, turned and at another size, each drifting its own way, so it never looks repeated or slid along
vec2 slope(vec2 q){
  vec2 a = texture2D(waves, q + vec2(-t * .0052, t * .0011)).rg - .5, b = texture2D(waves, vec2(q.x * .86 - q.y * .5, q.x * .5 + q.y * .86) * 1.37 + vec2(-t * .0046, -t * .0058)).rg - .5;
  return a + vec2(b.x * .86 + b.y * .5, b.y * .86 - b.x * .5) * .9;
}
void main(){
  vec3 h = inv * vec3(gl_FragCoord.x, size.y - gl_FragCoord.y, 1.); if (h.z <= 0.) discard; vec2 p = h.xy / h.z;
  vec4 m = texture2D(sea, clamp((p - vec2(${BOX[0]}., ${BOX[2]}.)) / vec2(${BOX[1] - BOX[0]}., ${BOX[3] - BOX[2]}.), .001, .999)); if (m.g < .05) discard;
  float d = m.r * m.r * 16., one = px / h.z, l = log2(one * ${fl(LOOK.tile)}), f = fract(l), a = exp2(floor(l));   // km out from the shore; km to a page pixel here; the waves keep their size on the screen as you zoom: two sizes, one giving way to the other
  vec2 n = mix(slope(p / a), slope(p / (a * 2.) ), f) / sqrt(f * f + (1. - f) * (1. - f));
  float wind = texture2D(waves, p / (one * 2600.) + vec2(-t * .0006, .3)).b * .6 + texture2D(waves, p.yx / (one * 1500.) + vec2(.2, t * .0008)).b * .4;   // smoother and rougher stretches of water
  float sheen = smoothstep(.25, .75, wind) - .5, rough = .7 + .6 * smoothstep(.3, .7, wind), lit = dot(n, vec2(-.72, -.69)) * rough;   // the sun high in the north-west, as on the land
  vec3 water = mix(vec3(${LOOK.near}), vec3(${LOOK.mid}), smoothstep(0., ${fl(LOOK.shelf)}, d)); water = mix(water, vec3(${LOOK.deep}), smoothstep(${fl(LOOK.shelf * 0.7)}, 15., d));
  water *= 1. + ${fl(LOOK.sheen)} * sheen + ${fl(LOOK.amp)} * lit * 1.5;
  // where the sun is mirrored: a lane of light to the left of the middle, breaking into sparkles
  vec2 uv = gl_FragCoord.xy / size - vec2(.17, .5); float lane = exp(-dot(uv * vec2(4.2, 1.7), uv * vec2(4.2, 1.7)));
  water += ${fl(LOOK.glint)} * lane * (vec3(.16, .17, .15) + vec3(1., .96, .84) * smoothstep(.16, .5, lit + .1 * sheen) * .75);
  // surf: soft white at the shore, a line of it closing in and dying there, broken along its length
  float edge = one * ${fl(LOOK.surf)}, along = texture2D(waves, p / (one * 420.)).b, gaps = smoothstep(.34, .6, texture2D(waves, p / (one * 110.) + vec2(t * .003, 0.)).b);
  float beat = fract(t * .11 + along * 2.5), line = one * 1.2 + edge * 2.6 * (1. - beat), foam = (1. - smoothstep(edge * .4, edge * 1.3, d)) * .55 * (.55 + .45 * gaps) + exp(-pow((d - line) / (one * .9), 2.)) * gaps * sin(beat * 3.1416) * .5;
  water = mix(water, vec3(.94, .97, .96), clamp(foam, 0., .85));
  float g = smoothstep(.3, .75, m.g) * on * .94; gl_FragColor = vec4(clamp(water, 0., 1.) * g, g);
}`;

type V3 = [number, number, number];
/** The 3 x 3 that takes a spot on the screen to km on the picture, from four spots known on both. (Column by column, for WebGL.) */
function lie(km: [number, number][], at: [number, number][]) {
  const basis = (p: [number, number][]) => {   // the four corners of a unit frame to these four
    const [a, b, c, d] = p, x = (u: V3, v: V3): V3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dot = (u: V3, v: V3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const A: V3 = [a[0], a[1], 1], B: V3 = [b[0], b[1], 1], C: V3 = [c[0], c[1], 1], D: V3 = [d[0], d[1], 1], r = [x(B, C), x(C, A), x(A, B)], w = r.map(q => dot(q, D));
    return { m: [A, B, C].map((v, i) => v.map(n => n * w[i])), i: r, w };
  };
  const K = basis(km), S = basis(at), o = new Float32Array(9);               // km <- frame <- screen
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) { let s = 0; for (let i = 0; i < 3; i++) s += K.m[i][r] * S.i[i][c] / S.w[i]; o[c * 3 + r] = s; }
  return o;
}

type Km = (x: number, z: number) => [number, number];
/** The water on any WebGL: call what it returns to draw it, for a view `W` by `H` page pixels on a surface of `w` by `h`. `here`: when its pictures are in. */
function water(gl: WebGLRenderingContext | WebGL2RenderingContext, km: Km, toKm: Km, here: () => void) {
  const pr = gl.createProgram()!; for (const [k, s] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]] as const) { const h = gl.createShader(k)!; gl.shaderSource(h, s); gl.compileShader(h); if (import.meta.env.DEV && !gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(pr, h); }
  gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  const buf = gl.createBuffer(), u = Object.fromEntries(['inv', 't', 'px', 'on', 'size', 'sea', 'waves'].map(n => [n, gl.getUniformLocation(pr, n)]));
  const pics = ['sea', 'waves'].map(n => { const i = new Image(); i.onload = here; i.src = `${base}data/goa/${n}.webp`; return i; }); let tex: (WebGLTexture | null)[] | null = null;
  return (e: Eye, on: number, W: number, H: number, w: number, h: number): boolean => {
    if (on <= 0 || gl.isContextLost() || pics.some(i => !i.complete || !i.naturalWidth)) return false;
    // four spots at sea in front of the eye, well apart, tell how the sea lies on the screen
    const c = toKm(e.lat, e.lon), kmPx = 512 * 2 ** e.z / (40075 * Math.cos(e.lat * Math.PI / 180)), b = e.bearing * Math.PI / 180, far = 1.5 * H / kmPx, sp = Math.sin(e.pitch * Math.PI / 180);
    const ok = SPOTS.filter(([x, z]) => far + sp * ((x - c[0]) * Math.sin(b) - (z - c[1]) * Math.cos(b)) > far * 0.35).sort((p, q) => Math.hypot(p[0] - c[0], p[1] - c[1]) - Math.hypot(q[0] - c[0], q[1] - c[1])).slice(0, 24);
    if (ok.length < 4) return false;
    const area = (p: number[], q: number[], r: number[]) => Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])), best = (f: (p: [number, number]) => number) => ok.reduce((m, p) => f(p) > f(m) ? p : m);
    const p1 = ok[0], p2 = best(p => Math.hypot(p[0] - p1[0], p[1] - p1[1])), p3 = best(p => area(p1, p2, p)), p4 = best(p => Math.min(area(p1, p2, p), area(p1, p3, p), area(p2, p3, p)));
    const four = [p1, p2, p3, p4], at = four.map(p => e.at(...km(...p), true)); if (at.some(q => !q) || Math.min(area(p1, p2, p3), area(p1, p2, p4), area(p1, p3, p4), area(p2, p3, p4)) < 1) return false;
    const m = lie(four, at.map(q => [q![0] * w / W, q![1] * h / H] as [number, number])), mid = m[2] * w / 2 + m[5] * h / 2 + m[8]; for (let i = 0; i < 9; i++) m[i] /= mid;   // (1 in the middle of the screen, less towards the far end)
    if (![...m].every(Number.isFinite)) return false;
    if (!tex) tex = pics.map((img, unit) => {
      const t = gl.createTexture(), wrap = unit ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); if (unit) gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, unit ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    });
    if ('bindVertexArray' in gl) gl.bindVertexArray(null);
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, TRI, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.uniform1i(u.sea, 0); gl.uniform1i(u.waves, 1);
    gl.uniformMatrix3fv(u.inv, false, m); gl.uniform1f(u.px, 1 / kmPx); gl.uniform1f(u.on, on); gl.uniform2f(u.size, w, h); gl.uniform1f(u.t, STILL ? 20 : performance.now() / 1000 % 3600);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
  };
}
const TRI = new Float32Array([-1, -1, 3, -1, -1, 3]), STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const solid = (z: number) => Math.max(0, Math.min(1, (12.6 - z) / 1.2));         // gone close up, where the shore needs to be sharper than our picture of it

/** On our own map: a canvas just over it, under the names and pins. Call what it returns when the view moves (null: not wanted). */
export function seaOver(map: HTMLCanvasElement, km: Km, toKm: Km): (e: Eye | null) => void {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' }), SHARP = PHONE ? 1.4 : 1; let eye: Eye | null = null, raf = 0, last = 0;
  const go = gl && water(gl, km, toKm, () => draw()); if (!gl || !go) return () => {};
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; map.after(cv);
  function draw() {
    if (!eye) return; last = performance.now(); const W = map.clientWidth, H = map.clientHeight, w = Math.round(W * SHARP), h = Math.round(H * SHARP); if (!W || !H) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl!.viewport(0, 0, w, h); gl!.clearColor(0, 0, 0, 0); gl!.clear(gl!.COLOR_BUFFER_BIT); go!(eye, solid(eye.z), W, H, w, h);
  }
  const tick = () => { raf = eye && !STILL ? requestAnimationFrame(tick) : 0; if (performance.now() - last > 45) draw(); };
  return e => { eye = e; if (!e) { cv.remove(); return; } draw(); if (!raf && !STILL) raf = requestAnimationFrame(tick); };
}

/** On MapLibre: a layer of its own, for under the names. */
export function seaLayer(map: MlgMap, km: Km, toKm: Km): CustomLayerInterface {
  let go: ReturnType<typeof water> = null, timer = 0;
  return {
    id: 'sea', type: 'custom', renderingMode: '2d', onAdd(_m, gl) { go = water(gl, km, toKm, () => map.triggerRepaint()); },
    render(gl) {
      const el = map.getContainer(), on = solid(map.getZoom()); if (!go || on <= 0 || el.classList.contains('later')) return;
      const c = map.getCenter(), seen = go({ z: map.getZoom(), lat: c.lat, lon: c.lng, bearing: map.getBearing(), pitch: map.getPitch(), at: (la, lo) => { const q = map.project([lo, la]); return [q.x, q.y]; } }, on, el.clientWidth, el.clientHeight, gl.drawingBufferWidth, gl.drawingBufferHeight);
      if (seen && !STILL && !timer) timer = window.setTimeout(() => { timer = 0; map.triggerRepaint(); }, 50);
    },
  };
}
