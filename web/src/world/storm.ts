// Storms (18 Dec 2026: the user, 'we could add those rain clouds when it rains and show thunder and lightning at
// times'). When it rains the horizon fills with dark monsoon banks, grey shafts of rain hanging under them; now and then,
// in a storm, lightning: a bolt down to the land or the sea, the whole scene lit for a blink, and the thunder after it,
// three seconds for every kilometre, softer and longer the further off. Goa's seasons: storms in the monsoon (June to
// September) and on May evenings, hardly ever in the dry months. Cheap on phones: a few sprites and one thin bolt.
import * as THREE from 'three';
import { audio } from '../systems/sfx';

const rnd = Math.random;

/** A dark cumulonimbus bank: a flat dark base, heaped and towering above (drawn once on a canvas). */
function bankTexture(seed: number): THREE.Texture {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192; const x = cv.getContext('2d')!;
  let r = seed; const R = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 46; i++) {
    const cx = 40 + R() * 176, top = 1 - Math.abs(cx - 128) / 128, cy = 150 - R() * 100 * top, rad = Math.min(16 + R() * 34 * (0.5 + top), cy - 4, cx - 4, 252 - cx, 188 - cy);   // (inside the canvas: no cut edges)
    const g = x.createRadialGradient(cx, cy - rad * 0.35, rad * 0.1, cx, cy, rad);
    const l = Math.round(120 + (150 - cy) * 0.6);   // paler tops, dark bases
    g.addColorStop(0, `rgba(${l},${l + 4},${l + 10},0.95)`); g.addColorStop(0.65, `rgba(${l - 30},${l - 26},${l - 20},0.85)`); g.addColorStop(1, 'rgba(60,64,72,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.fill();
  }
  x.save(); x.translate(128, 152); x.scale(1, 0.12); const bg = x.createRadialGradient(0, 0, 0, 0, 0, 100);   // the flat, dark base
  bg.addColorStop(0, 'rgba(52,56,64,0.9)'); bg.addColorStop(1, 'rgba(52,56,64,0)'); x.fillStyle = bg; x.beginPath(); x.arc(0, 0, 100, 0, Math.PI * 2); x.fill(); x.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** A shaft of rain under a bank: grey streaks, thickest at the top, thinning to the ground. */
function shaftTexture(): THREE.Texture {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const x = cv.getContext('2d')!;
  for (let i = 0; i < 70; i++) {
    const sx = 6 + Math.random() * 52, w = 1 + Math.random() * 3;
    const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(120,128,140,0.35)'); g.addColorStop(0.7, 'rgba(120,128,140,0.18)'); g.addColorStop(1, 'rgba(120,128,140,0)');
    x.fillStyle = g; x.fillRect(sx, 0, w, 128);
  }
  // soft sides and top: a curtain, not a box
  x.globalCompositeOperation = 'destination-in';
  const h = x.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.3, 'rgba(0,0,0,1)'); h.addColorStop(0.7, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = h; x.fillRect(0, 0, 64, 128);
  const v = x.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.15, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,1)');
  x.fillStyle = v; x.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** How likely a rain is to turn stormy, by Goa's seasons (month 1-12; game minute for May's evening storms). */
export function stormChance(month: number, minute: number): number {
  if (month >= 6 && month <= 9) return 0.6;                                   // the monsoon
  if (month === 5) return minute > 900 && minute < 1260 ? 0.7 : 0.15;          // pre-monsoon: evening thunderstorms
  if (month === 10) return 0.3;                                                 // the retreating monsoon
  return 0.04;                                                                  // the dry season: hardly ever
}
/** May, the pre-monsoon: on some game days a thunderstorm builds up in the evening (when there is no live reading). */
export function mayEvening(month: number, minute: number, day: number): boolean {
  if (month !== 5) return false;
  const h = Math.sin(day * 91.7) * 43758.5453, r = h - Math.floor(h);
  return r < 0.35 && minute > 990 && minute < 1170;
}

type BoltMat = THREE.ShaderMaterial & { uniforms: { uA: { value: number } } };
/** The bolt's paint: a plain colour. A ShaderMaterial, as the clouds are: the near scene is cut off a kilometre or two
 *  round you (the far land is drawn beyond), and a shader material is not cut, so a strike far off still shows. */
function boltMat(color: number, blending: THREE.Blending): BoltMat {
  return new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending,
    vertexShader: 'attribute float aS; varying float vS; void main() { vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform float uA; varying float vS; void main() { float e = 1.0 - vS * vS; gl_FragColor = vec4(uC, uA * e * e); }',   // soft across its width
  }) as BoltMat;
}

export class Storm {
  /** For the far scene (the horizon), drawn behind the game: the banks, their rain, the bolts. */
  readonly group = new THREE.Group();
  /** The bolts: drawn with the clouds (among the near scene when flying, so its sky does not cover them). */
  readonly bolts = new THREE.Group();
  /** 0 to 1: the lightning's light this frame (main.ts lights the scene with it). */
  flash = 0;
  /** Is it a thunderstorm (lightning and thunder now and then)? */
  stormy = false;
  private banks: { s: THREE.Sprite; shaft: THREE.Sprite; a: number; R: number; w: number }[] = [];
  private bankMats: THREE.SpriteMaterial[] = [];
  private shaftMats: THREE.SpriteMaterial[] = [];
  private bolt: THREE.Mesh; private boltMat: BoltMat; private glow: THREE.Mesh; private glowMat: BoltMat;
  private next = 6; private flashT = 0; private boltT = 0;

  constructor(phone: boolean) {
    this.group.name = 'storm';
    const n = phone ? 5 : 9, texs = [1, 2, 3].map(k => bankTexture(k * 4241)), sh = shaftTexture();
    for (let i = 0; i < n; i++) {
      const bm = new THREE.SpriteMaterial({ map: texs[i % 3], transparent: true, depthWrite: false, fog: false, opacity: 0 });
      const smat = new THREE.SpriteMaterial({ map: sh, transparent: true, depthWrite: false, fog: false, opacity: 0 });
      const s = new THREE.Sprite(bm), shaft = new THREE.Sprite(smat); s.renderOrder = -1; shaft.renderOrder = -2;
      this.group.add(shaft, s); this.bankMats.push(bm); this.shaftMats.push(smat);
      this.banks.push({ s, shaft, a: i / n * Math.PI * 2 + rnd() * 0.5, R: 9000 + rnd() * 22000, w: 7000 + rnd() * 7000 });
    }
    this.boltMat = boltMat(0xeef3ff, THREE.NormalBlending);
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), this.boltMat); this.bolt.frustumCulled = false; this.bolt.visible = false; this.bolt.renderOrder = 3;
    this.glowMat = boltMat(0x9fb4ff, THREE.AdditiveBlending);
    this.glow = new THREE.Mesh(new THREE.BufferGeometry(), this.glowMat); this.glow.frustumCulled = false; this.glow.visible = false; this.glow.renderOrder = 3;   // its glow in the wet air
    this.bolts.add(this.glow, this.bolt); this.bolts.name = 'lightning';
  }

  /** Each frame. `wet` 0..1 how hard it rains (eased), `cam` the camera, `night` 0..1. */
  update(dt: number, wet: number, cam: THREE.Camera, night: number) {
    const p = cam.position;
    // the banks round the horizon, kept round you (they are far: you never reach them)
    for (const [i, b] of this.banks.entries()) {
      b.a += dt * 0.004;   // they drift
      const x = p.x + Math.cos(b.a) * b.R, z = p.z + Math.sin(b.a) * b.R, base = 1200;
      b.s.position.set(x, base + b.w * 0.36, z); b.s.scale.set(b.w, b.w * 0.75, 1);
      b.shaft.position.set(x, base * 0.5, z); b.shaft.scale.set(b.w * 0.55, base + 200, 1);
      const lit = 0.55 - night * 0.42 + this.flash * (0.9 + (i % 3) * 0.2);   // lit up from inside by the lightning
      this.bankMats[i].color.setRGB(lit, lit * 1.02, lit * 1.08); this.bankMats[i].opacity = Math.min(1, wet * 1.3);
      this.shaftMats[i].color.setScalar(0.8 - night * 0.55 + this.flash * 0.6); this.shaftMats[i].opacity = wet * 0.85;
      b.s.visible = b.shaft.visible = wet > 0.01;
    }
    // lightning: in a storm, every 8 to 30 seconds
    if (this.stormy && wet > 0.6) {
      this.next -= dt;
      if (this.next <= 0) { this.next = 8 + rnd() * 22; this.strike(cam); }
    }
    if (this.flashT > 0) {
      this.flashT -= dt;
      const f = Math.min(1, Math.max(0, this.flashT / 0.45)); this.flash = f * f * (rnd() < 0.35 ? 0.35 : 1);   // it flickers
    } else this.flash = 0;
    if (this.boltT > 0) { this.boltT -= dt; const o = this.boltT > 0 ? (rnd() < 0.3 ? 0.3 : 1) : 0; this.boltMat.uniforms.uA.value = o; this.glowMat.uniforms.uA.value = o * 0.35; this.bolt.visible = this.glow.visible = this.boltT > 0; }
  }

  /** A strike: a bolt somewhere ahead most often (so you see it), the flash, and the thunder after it. */
  strike(cam: THREE.Camera) {
    const f = new THREE.Vector3(); cam.getWorldDirection(f);
    const yaw = Math.atan2(f.z, f.x) + (rnd() < 0.7 ? (rnd() - 0.5) * 0.7 : rnd() * Math.PI * 2);
    const dist = 1200 + rnd() * rnd() * 9000, p = cam.position, gx = p.x + Math.cos(yaw) * dist, gz = p.z + Math.sin(yaw) * dist;
    this.makeBolt(gx, gz, cam);
    this.flashT = 0.45 * (1 - dist / 14000) + 0.15; this.boltT = 0.28;
    const delay = dist / 343;   // the sound comes after: three seconds a kilometre
    const loud = Math.max(0.12, Math.min(1, 1600 / dist));
    setTimeout(() => thunder(loud, dist), delay * 1000);
  }

  /** A jagged bolt from the cloud base down to (x, z), with a branch or two: thin ribbons turned to the camera. */
  private makeBolt(x: number, z: number, cam: THREE.Camera) {
    const top = new THREE.Vector3(x + (rnd() - 0.5) * 300, 1250, z + (rnd() - 0.5) * 300), far = cam.position.distanceTo(new THREE.Vector3(x, 400, z)), pts: THREE.Vector3[][] = [];
    const path = (a: THREE.Vector3, b: THREE.Vector3, rough: number, depth: number): THREE.Vector3[] => {
      if (depth === 0) return [a, b];
      const m = a.clone().lerp(b, 0.5); m.x += (rnd() - 0.5) * rough; m.z += (rnd() - 0.5) * rough; m.y += (rnd() - 0.5) * rough * 0.3;
      return [...path(a, m, rough * 0.55, depth - 1).slice(0, -1), ...path(m, b, rough * 0.55, depth - 1)];
    };
    const main = path(top, new THREE.Vector3(x, 0, z), 420, 6); pts.push(main);
    for (let k = 0; k < 2; k++) {   // branches off the upper half
      const s = main[2 + Math.floor(rnd() * main.length * 0.4)], e = s.clone().add(new THREE.Vector3((rnd() - 0.5) * 500, -250 - rnd() * 350, (rnd() - 0.5) * 500));
      pts.push(path(s, e, 160, 4));
    }
    const ribbon = (wide: number) => { const pos: number[] = [], sv: number[] = [], side = new THREE.Vector3(), to = new THREE.Vector3();
    pts.forEach((line, li) => {
      const w = Math.max(li === 0 ? 4 : 2, far * (li === 0 ? 0.0022 : 0.0011)) * wide;   // (a few pixels wide however far)
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i]; to.subVectors(cam.position, a); side.subVectors(b, a).cross(to).normalize().multiplyScalar(w);
        const a0 = a.clone().sub(side), a1 = a.clone().add(side), b0 = b.clone().sub(side), b1 = b.clone().add(side);
        pos.push(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b0.x, b0.y, b0.z, b0.x, b0.y, b0.z, a1.x, a1.y, a1.z, b1.x, b1.y, b1.z); sv.push(-1, 1, -1, -1, 1, 1);
      }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sv, 1)); return g; };
    this.bolt.geometry.dispose(); this.bolt.geometry = ribbon(1); this.glow.geometry.dispose(); this.glow.geometry = ribbon(4);
  }
}

/** A roll of thunder: a crack when it is close, then the long low rumble (longer and softer the further off). */
export function thunder(loud: number, dist = 3000) {
  const a = audio(); if (!a) return;
  const ctx = a.ctx, secs = 2.5 + Math.min(4, dist / 2500), len = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { last = last * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = last * 6 * (1 + 0.6 * Math.sin(i / ctx.sampleRate * 3.1) * Math.sin(i / ctx.sampleRate * 1.3)); }
  if (dist < 2500) for (let i = 0; i < ctx.sampleRate * 0.12; i++) d[i] += (Math.random() * 2 - 1) * (1 - i / (ctx.sampleRate * 0.12)) * 0.8;   // the crack overhead
  const src = ctx.createBufferSource(); src.buffer = b;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(90, 420 - dist / 25);   // far thunder loses its edge
  const g = ctx.createGain(); const t = ctx.currentTime;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.55 * loud, t + (dist < 2500 ? 0.03 : 0.25)); g.gain.exponentialRampToValueAtTime(0.001, t + secs);
  src.connect(f).connect(g).connect(a.out); src.start();
}
