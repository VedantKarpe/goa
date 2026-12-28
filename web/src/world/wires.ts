// Overhead wires you can see from the street (26 December 2026). A plain line is one dot of the screen thick however near it
// is, which on a sharp phone is next to nothing. Here each piece of wire is a thin strip that always faces you: as thick as
// the real wire near by, and never thinner than two dots far off, where it grows fainter instead. Seen from
// above, over the roofs, they fade as before: there a street full of them was a scribble.
import * as THREE from 'three';
import { windowsLit } from './buildings';

const uTall = { value: 900 }, size = new THREE.Vector2();   // how many dots tall the picture being drawn is
const DAY = new THREE.Color(0x1b1a1a), NIGHT = new THREE.Color(0x6a6870);   // (at night they catch the street lamps: black on a night sky was nothing at all)
let mat: THREE.MeshBasicMaterial | null = null;
function wireMaterial() {
  if (mat) return mat;
  mat = new THREE.MeshBasicMaterial({ color: 0x1b1a1a, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTall = uTall;
    sh.vertexShader = 'uniform float uTall; attribute vec3 aEnd; attribute vec2 aWire; varying float vSeen;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
      vec3 along = ( modelViewMatrix * vec4( aEnd, 0.0 ) ).xyz, across = cross( along, mvPosition.xyz );
      float dot1 = 2.0 * max( 0.1, - mvPosition.z ) / ( projectionMatrix[ 1 ][ 1 ] * uTall ), thick = max( aWire.y, dot1 * 2.0 );
      mvPosition.xyz += across / max( 1e-5, length( across ) ) * aWire.x * thick * 0.5;
      float above = cameraPosition.y - ( modelMatrix * vec4( position, 1.0 ) ).y;
      vSeen = clamp( 0.6 + 0.4 * aWire.y / thick, 0.7, 1.0 ) * mix( 1.0, 0.42, smoothstep( 3.0, 16.0, above ) );
      gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'varying float vSeen;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.a *= vSeen;');
  };
  mat.customProgramCacheKey = () => 'overhead wires';
  return mat;
}

/** `w`: seven numbers for each straight piece, from x y z, to x y z, and how thick (metres). */
export function wireMesh(w: number[]): THREE.Mesh {
  const n = w.length / 7, P = new Float32Array(n * 12), E = new Float32Array(n * 12), S = new Float32Array(n * 8), I = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const o = i * 7, d = [w[o + 3] - w[o], w[o + 4] - w[o + 1], w[o + 5] - w[o + 2]];
    for (let v = 0; v < 4; v++) {
      for (let k = 0; k < 3; k++) { P[(i * 4 + v) * 3 + k] = w[o + (v > 1 ? 3 : 0) + k]; E[(i * 4 + v) * 3 + k] = d[k]; }
      S[(i * 4 + v) * 2] = v % 2 ? 1 : -1; S[(i * 4 + v) * 2 + 1] = w[o + 6];
    }
    I.set([0, 1, 2, 2, 1, 3].map(v => i * 4 + v), i * 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(E, 3)); g.setAttribute('aWire', new THREE.BufferAttribute(S, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const m = new THREE.Mesh(g, wireMaterial()); m.name = 'overhead wires'; m.renderOrder = 5;
  m.onBeforeRender = r => { const t = r.getRenderTarget(), h = t ? t.height : r.getDrawingBufferSize(size).y; uTall.value = h; mat!.color.lerpColors(DAY, NIGHT, Math.min(1, windowsLit.value)); };   // (the mirrors' picture is smaller)
  return m;
}
