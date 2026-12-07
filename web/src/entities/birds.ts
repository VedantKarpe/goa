// Birds you can see (their calls are systems/ambience.ts): black kites wheeling on the warm air over the towns, white
// egrets flying low in loose lines over the paddy fields and rivers, and gulls gliding along the coast. Each kind is
// one instanced mesh of simple flapping birds (the wings beat in the shader), kept round the child where that kind lives.
import * as THREE from 'three';
import type { PanjimData, Ground } from '../world/data';
import { T } from '../world/data';

type Kind = 'kite' | 'egret' | 'gull';
interface Bird { kind: Kind; x: number; y: number; z: number; h: number; cx: number; cz: number; r: number; w: number; t: number; v: number; flock: number }
const SPEC: Record<Kind, { n: number; span: number; col: number; tip: number; beat: number }> = {
  kite: { n: 18, span: 3.2, col: 0x4a3626, tip: 0x2a1e16, beat: 1.4 },    // (drawn a little larger than life, as the game's people are)
  egret: { n: 24, span: 2.2, col: 0xf6f6f2, tip: 0xe8e4d8, beat: 3.2 },
  gull: { n: 16, span: 2.4, col: 0xf2f4f6, tip: 0x5a6068, beat: 2.4 },
};

function birdGeometry(span: number, col: number, tip: number): THREE.BufferGeometry {
  // a body and two wings in two parts each (inner and outer), the outer ones darker at the tips
  const P: number[] = [], C: number[] = [], A: number[] = [];   // A: how much a vertex flaps (0 body, 1 wingtip)
  const c1 = new THREE.Color(col), c2 = new THREE.Color(tip);
  const tri = (a: number[], b: number[], c: number[], ca: THREE.Color, fa: number[]) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(ca.r, ca.g, ca.b); A.push(...fa); };
  const s = span / 2;
  for (const side of [-1, 1]) {
    tri([0, 0, 0.35], [side * s * 0.45, 0, 0.05], [0, 0, -0.25], c1, [0, 0.4, 0]);
    tri([side * s * 0.45, 0, 0.05], [side * s, 0, -0.2], [0, 0, -0.25], c2, [0.4, 1, 0]);
  }
  tri([0, 0.05, 0.6], [0.12, 0, -0.5], [-0.12, 0, -0.5], c1, [0, 0, 0]);   // the body
  tri([0, 0, -0.45], [0.25, 0, -0.75], [-0.25, 0, -0.75], c2, [0, 0, 0]);  // the tail
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('flap', new THREE.Float32BufferAttribute(A, 1));
  g.computeVertexNormals(); return g;
}

export class Birds {
  readonly group = new THREE.Group();
  private list: Bird[] = [];
  private meshes = new Map<Kind, THREE.InstancedMesh>();
  private time = { value: 0 };
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);
  private placeT = 0;

  constructor(private d: PanjimData, private g: Ground) {
    this.group.name = 'birds';
    for (const kind of Object.keys(SPEC) as Kind[]) {
      const s = SPEC[kind], geo = birdGeometry(s.span, s.col, s.tip);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      const beat = s.beat;
      mat.onBeforeCompile = sh => {
        sh.uniforms.uTime = this.time;
        sh.vertexShader = 'attribute float flap; uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = uTime * ${beat.toFixed(2)} * 6.283 + float(gl_InstanceID) * 1.7;
          float glide = step(0.0, sin(uTime * 0.35 + float(gl_InstanceID) * 2.1));   // now and then a glide, wings held out
          transformed.y += sin(ph) * flap * ${(s.span * 0.28).toFixed(2)} * (1.0 - glide * 0.85);`);
      };
      mat.customProgramCacheKey = () => 'bird-' + kind;
      const mesh = new THREE.InstancedMesh(geo, mat, s.n); mesh.frustumCulled = false; mesh.count = 0;
      this.meshes.set(kind, mesh); this.group.add(mesh);
      for (let i = 0; i < s.n; i++) this.list.push({ kind, x: 0, y: -999, z: 0, h: 0, cx: 0, cz: 0, r: 0, w: 0, t: Math.random() * 100, v: 0, flock: Math.floor(i / 6) });
    }
  }

  private tile(x: number, z: number) { const i = Math.floor(x / T), j = Math.floor(z / T); return this.d.rows[j]?.[i] ?? ''; }
  /** A spot within `R` of (x, z) where this kind lives (towns for kites, paddy and rivers for egrets, the shore for gulls). */
  private habitat(kind: Kind, x: number, z: number, R: number): [number, number] | null {
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * 6.283, r = 150 + Math.random() * R, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r;
      if (X < 0 || Z < 0 || X > this.d.W * T || Z > this.d.H * T) continue;
      const c = this.tile(X, Z), wet = this.g.isWet(X, Z);
      if (kind === 'egret' && (c === 'P' || c === 'M' || (wet && this.g.landAt(X, Z) > 0.2))) return [X, Z];
      if (kind === 'gull' && (c === 'S' || c === 'B' || (wet && this.g.landAt(X, Z) > 0.05 && this.g.landAt(X, Z) < 0.5))) return [X, Z];
      if (kind === 'kite' && (c === 'R' || c === 'L' || c === 'G') && !wet) return [X, Z];
    }
    return null;
  }

  update(dt: number, px: number, pz: number, night: boolean) {
    this.time.value += dt;
    this.group.visible = !night;   // they roost at night
    if (night) return;
    // now and then, birds that have drifted far (or not yet placed) find a new spot near you
    this.placeT -= dt;
    if (this.placeT <= 0) {
      this.placeT = 1;
      const anchors = new Map<string, [number, number] | null>();
      for (const b of this.list) {
        if (b.y > -900 && Math.hypot(b.cx - px, b.cz - pz) < 1600) continue;
        const key = b.kind + b.flock;
        if (!anchors.has(key)) anchors.set(key, this.habitat(b.kind, px, pz, 1200));
        const a = anchors.get(key); if (!a) continue;
        b.cx = a[0] + (Math.random() - 0.5) * 60; b.cz = a[1] + (Math.random() - 0.5) * 60;
        const gy = this.g.groundAt(b.cx, b.cz);
        b.r = b.kind === 'kite' ? 30 + Math.random() * 50 : b.kind === 'gull' ? 40 + Math.random() * 60 : 120 + Math.random() * 120;
        b.w = (b.kind === 'kite' ? 0.18 : b.kind === 'gull' ? 0.22 : 0.09) * (Math.random() < 0.5 ? 1 : -1);
        b.y = gy + (b.kind === 'kite' ? 60 + Math.random() * 120 : b.kind === 'gull' ? 12 + Math.random() * 25 : 8 + Math.random() * 14);
        b.t = b.flock * 0.4 + Math.random() * 0.15;   // a flock flies together, spaced out along its path
      }
    }
    const counts = new Map<Kind, number>();
    for (const b of this.list) {
      if (b.y < -900) continue;
      b.t += b.w * dt;
      // kites wheel in tight circles on a thermal; gulls loop wider over the shore; egrets fly long ovals low over the fields
      const ox = Math.cos(b.t) * b.r, oz = Math.sin(b.t) * b.r * (b.kind === 'egret' ? 0.45 : 1);
      const nx = b.cx + ox, nz = b.cz + oz, ny = b.y + (b.kind === 'kite' ? Math.sin(b.t * 0.7) * 6 : Math.sin(b.t * 2.3) * 1.2);
      const h = Math.atan2(nz - b.z, nx - b.x); b.x = nx; b.z = nz;
      const mesh = this.meshes.get(b.kind)!, i = counts.get(b.kind) ?? 0; counts.set(b.kind, i + 1);
      this.e.set(0, -h + Math.PI / 2, (b.kind === 'kite' ? 0.35 : 0.15) * Math.sign(b.w) * -1, 'YXZ');   // banked into the turn
      this.q.setFromEuler(this.e); this.p.set(nx, ny, nz);
      this.m.compose(this.p, this.q, this.one); mesh.setMatrixAt(i, this.m);
    }
    for (const [kind, mesh] of this.meshes) { mesh.count = counts.get(kind) ?? 0; mesh.instanceMatrix.needsUpdate = true; }
  }
}
