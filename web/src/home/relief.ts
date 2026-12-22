// The map home's ground: all of Goa as one gently 3D sheet. The picture (map.jpg, or sat.jpg with ?look=real) laid on
// the real heights (relief.png and the light on the hills, shade.jpg: Copernicus 30 m, tools/build_home_dem.py), the hills and the Ghats lifted a
// little, the sea and rivers low. Plain WebGL, no three.js: the home opens before the game's code is even asked for.
export type Mat = Float32Array;

const EXAG = 3.2;        // heights drawn this many times their real size (a 1000 m Ghat ridge stands 3.2 km on a 100 km map)

export function perspective(fovy: number, aspect: number, near: number, far: number): Mat {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far), o = new Float32Array(16);
  o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf; return o;
}
export function lookAt(e: number[], t: number[], up: number[]): Mat {
  let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx, o = new Float32Array(16);
  o[0] = xx; o[1] = yx; o[2] = zx; o[4] = xy; o[5] = yy; o[6] = zy; o[8] = xz; o[9] = yz; o[10] = zz;
  o[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); o[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); o[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); o[15] = 1; return o;
}
export function mul(a: Mat, b: Mat): Mat {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

/** The land past Goa's border, Maharashtra and Karnataka, dark (tools/build_beyond.py; mlmap.ts lays the same picture): where it lies (km on
 *  the picture of Goa: west, east, north, south), and its plain colour, which goes on past it. */
export const BEYOND = { box: [-40, 150, -70, 170], plain: '#1e2b38' };
const fx = (n: number) => n.toFixed(4), [BW, BE, BN, BS] = BEYOND.box;
const PAST = `uniform sampler2D beyond; uniform float useBeyond;
vec4 unseen(vec2 k) {
  if (useBeyond < 0.5) { float coast = k.y < 0.0 ? 9.0 + 0.44 * k.y : k.y > 102.0 ? 57.0 + 0.51 * (k.y - 102.0) : 94.0; return vec4(0.118, 0.169, 0.22, 1.0) * smoothstep(-1.0, 1.0, k.x - coast); }   // (until it is in)
  vec2 q = clamp((k - vec2(${fx(BW)}, ${fx(BN)})) / vec2(${fx(BE - BW)}, ${fx(BS - BN)}), 0.001, 0.999); q.y += 0.00520 * q.y * (1.0 - q.y); return texture2D(beyond, q); }`;   // (its rows are spaced as a web map's)

const VS = `attribute vec3 p; attribute vec3 n; attribute vec2 uv; uniform mat4 vp; uniform vec3 eye;
varying vec2 vUv; varying float vLit; varying float vFar; varying vec2 vKm;
void main() { vUv = uv; vKm = p.xz; vLit = 0.62 + 0.55 * max(dot(n, normalize(vec3(-0.45, 0.8, -0.35))), 0.0); vFar = distance(p, eye); gl_Position = vp * vec4(p, 1.0); }`;
const FS = `precision highp float; uniform sampler2D tex; uniform vec3 haze; uniform float fogFrom; uniform float fogTo;
uniform sampler2D shade; uniform float useShade;
uniform float past; uniform float open; varying vec2 vUv; varying float vLit; varying float vFar; varying vec2 vKm;
${PAST}
void main() {
  vec4 b = open > 0.5 ? unseen(vKm) : vec4(0.0); vec3 sea = vec3(0.169, 0.416, 0.545); float far = smoothstep(fogFrom, fogTo, vFar) * 0.85;
  if (past > 0.5) { gl_FragColor = vec4(mix(sea * (1.0 - b.a) + b.rgb, haze, far), 1.0); return; }   // (the ground past the picture)
  float lit = mix(vLit, 0.3 + 1.4 * texture2D(shade, vUv).r, useShade);   // the 80 m hillshade once it is in, else the mesh's own light
  vec3 c = texture2D(tex, vUv).rgb * lit;
  float edge = smoothstep(0.0, 0.07, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));   // the sheet's edges fade into the haze
  if (open > 0.5) c = c * (1.0 - b.a) + b.rgb; else c = mix(c, haze, 1.0 - edge);
  gl_FragColor = vec4(mix(c, haze, far), 1.0); }`;

export class Relief {
  readonly gl: WebGLRenderingContext;
  /** Size of the sheet in km (x east, z south) and the heights grid. */
  wKm = 0; hKm = 0;
  /** km a relief pixel. */
  private cell = 1;
  private rw = 0; private rh = 0; private hs: Float32Array = new Float32Array(0);
  private prog: WebGLProgram; private count = 0; private idx32 = false;
  private loc: { vp: WebGLUniformLocation; eye: WebGLUniformLocation; haze: WebGLUniformLocation; fogFrom: WebGLUniformLocation; fogTo: WebGLUniformLocation; tex: WebGLUniformLocation; shade: WebGLUniformLocation; useShade: WebGLUniformLocation };
  ready = false;
  /** The sea and the land past the border run on past the picture (else its edges fade into the haze). */
  open = false; private quad: WebGLBuffer | null = null; private pos: WebGLBuffer | null = null; private ib: WebGLBuffer | null = null;
  private tex: WebGLTexture | null = null;
  private shadeTex: WebGLTexture | null = null; private beyondTex: WebGLTexture | null = null;

  constructor(readonly cv: HTMLCanvasElement) {
    const gl = (cv.getContext('webgl', { antialias: true, alpha: true, powerPreference: 'low-power' }) ?? cv.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) throw new Error('no WebGL');
    this.gl = gl; this.idx32 = !!gl.getExtension('OES_element_index_uint');
    const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    this.prog = p;
    this.loc = { vp: gl.getUniformLocation(p, 'vp')!, eye: gl.getUniformLocation(p, 'eye')!, haze: gl.getUniformLocation(p, 'haze')!, fogFrom: gl.getUniformLocation(p, 'fogFrom')!, fogTo: gl.getUniformLocation(p, 'fogTo')!, tex: gl.getUniformLocation(p, 'tex')!, shade: gl.getUniformLocation(p, 'shade')!, useShade: gl.getUniformLocation(p, 'useShade')! };
  }

  /** Build the sheet: the heights picture (tools/build_home_dem.py, a value every reliefPx picture pixels: relief.png 4,
   *  decimetres in red and green; relief-lo.png 8 for phones, grey 0-255 = 0-1040 m, the hillshade carries the detail),
   *  the picture's size in its own pixels and km a picture pixel. */
  setRelief(img: HTMLImageElement, picW: number, picH: number, kmPx: number, reliefPx: number, grey = false) {
    const RELIEF_PX = reliefPx;
    const gl = this.gl, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d')!; x.drawImage(img, 0, 0); const px = x.getImageData(0, 0, c.width, c.height).data;
    // a coarser mesh where 32-bit indices are missing (old phones): every other relief pixel
    const step = this.idx32 ? 1 : 2, rw = Math.floor((img.width - 1) / step) + 1, rh = Math.floor((img.height - 1) / step) + 1;
    this.rw = img.width; this.rh = img.height; this.hs = new Float32Array(img.width * img.height);
    for (let k = 0; k < this.hs.length; k++) this.hs[k] = (grey ? px[k * 4] / 255 * 1040 : (px[k * 4] * 256 + px[k * 4 + 1]) / 10) * EXAG / 1000;   // km, drawn
    const cell = RELIEF_PX * kmPx; this.cell = cell; this.wKm = picW * kmPx; this.hKm = picH * kmPx;
    const n = rw * rh, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const H = (i: number, j: number) => this.hs[Math.min(this.rh - 1, Math.max(0, j)) * this.rw + Math.min(this.rw - 1, Math.max(0, i))];
    for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) {
      const I = i * step, J = j * step, k = j * rw + i;
      pos[k * 3] = I * cell; pos[k * 3 + 1] = H(I, J); pos[k * 3 + 2] = J * cell;
      const dx = H(I + 1, J) - H(I - 1, J), dz = H(I, J + 1) - H(I, J - 1), l = Math.hypot(dx, 2 * cell, dz);
      nor[k * 3] = -dx / l; nor[k * 3 + 1] = 2 * cell / l; nor[k * 3 + 2] = -dz / l;
      uv[k * 2] = Math.min(1, I * RELIEF_PX / picW); uv[k * 2 + 1] = Math.min(1, J * RELIEF_PX / picH);
    }
    const ids = this.idx32 ? new Uint32Array((rw - 1) * (rh - 1) * 6) : new Uint16Array((rw - 1) * (rh - 1) * 6);
    let o = 0; for (let j = 0; j + 1 < rh; j++) for (let i = 0; i + 1 < rw; i++) { const a = j * rw + i, b = a + 1, cc = a + rw, d = cc + 1; ids[o++] = a; ids[o++] = cc; ids[o++] = b; ids[o++] = b; ids[o++] = cc; ids[o++] = d; }
    this.count = o;
    gl.useProgram(this.prog);
    const buf = (name: string, data: Float32Array, size: number) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const l = gl.getAttribLocation(this.prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); };
    this.pos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pos); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW); this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const far = 1500, Q: number[] = []; for (let j = -5; j < 5; j++) for (let i = -5; i < 5; i++) { const f = (v: number) => Math.sign(v) * (v / 5) ** 2 * far + 50, [a, b, c2, d] = [f(i), f(i + 1), f(j), f(j + 1)]; Q.push(a, -0.03, c2, a, -0.03, d, b, -0.03, c2, b, -0.03, c2, a, -0.03, d, b, -0.03, d); }
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(Q), gl.STATIC_DRAW);
    buf('p', pos, 3); buf('n', nor, 3); buf('uv', uv, 2);
    const ib = this.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ids, gl.STATIC_DRAW);
  }

  /** The picture of Goa (laid on as it arrives; a plain colour until then). */
  setPicture(img: HTMLImageElement | null) {
    const gl = this.gl; if (this.tex) gl.deleteTexture(this.tex); const t = this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([60, 100, 70]));
    this.ready = true;
  }

  /** The light on the hills (shade.jpg), laid on as it arrives. */
  setShade(img: HTMLImageElement) {
    const gl = this.gl; const t = this.shadeTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, img);
  }

  /** The land past the border (beyond.webp), laid on as it arrives. */
  setBeyond(img: HTMLImageElement) {
    const gl = this.gl, t = this.beyondTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  /** Drawn height (km) at a spot on the sheet. */
  heightAt(x: number, z: number): number {
    if (!this.rw) return 0;
    const cell = this.cell, fi = x / cell, fj = z / cell, i = Math.floor(fi), j = Math.floor(fj);
    if (i < 0 || j < 0 || i >= this.rw - 1 || j >= this.rh - 1) return 0;
    const a = fi - i, b = fj - j, H = (ii: number, jj: number) => this.hs[jj * this.rw + ii];
    return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b;
  }

  draw(vp: Mat, eye: number[], haze: number[], fog: [number, number]) {
    const gl = this.gl; gl.viewport(0, 0, this.cv.width, this.cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!this.ready || !this.count) return;
    gl.enable(gl.DEPTH_TEST); gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.loc.vp, false, vp); gl.uniform3fv(this.loc.eye, eye); gl.uniform3fv(this.loc.haze, haze);
    gl.uniform1f(this.loc.fogFrom, fog[0]); gl.uniform1f(this.loc.fogTo, fog[1]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.loc.tex, 0);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.beyondTex); gl.uniform1i(gl.getUniformLocation(this.prog, 'beyond'), 2); gl.uniform1f(gl.getUniformLocation(this.prog, 'useBeyond'), this.beyondTex ? 1 : 0); gl.activeTexture(gl.TEXTURE0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shadeTex ?? this.tex); gl.uniform1i(this.loc.shade, 1); gl.uniform1f(this.loc.useShade, this.shadeTex ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    const lp = gl.getAttribLocation(this.prog, 'p'), past = gl.getUniformLocation(this.prog, 'past'); gl.uniform1f(gl.getUniformLocation(this.prog, 'open'), this.open ? 1 : 0);
    if (this.open) {   // the ground past the picture first, then the sheet over it
      const ln = gl.getAttribLocation(this.prog, 'n'), lu = gl.getAttribLocation(this.prog, 'uv'); gl.disableVertexAttribArray(ln); gl.disableVertexAttribArray(lu);
      gl.uniform1f(past, 1); gl.depthMask(false); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.vertexAttribPointer(lp, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 600);
      gl.depthMask(true); gl.enableVertexAttribArray(ln); gl.enableVertexAttribArray(lu); gl.bindBuffer(gl.ARRAY_BUFFER, this.pos); gl.vertexAttribPointer(lp, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
    }
    gl.uniform1f(past, 0);
    gl.drawElements(gl.TRIANGLES, this.count, this.idx32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
  }
}
