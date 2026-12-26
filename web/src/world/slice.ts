import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// A clock for the stepped builders (the next piece of Goa is made a few milliseconds a frame while you play): `due()`
// is true once `ms` have gone since the builder last started again, and the builder then yields. A single long step
// was a held frame on the way into a big town (18 Dec 2026: Corlim's streets, 40-60 ms a step).
/** The street you stand in is still being dressed (its builder says so as it works): the next pieces of Goa and the far trees
 *  hold back meanwhile. On a warm laptop they took all but a fiftieth of the time, and a town stood bare for a minute (25 Dec 2026). */
export const nearFirst = () => performance.now() - room.near < 250;
export const room = { ms: Infinity, used: 0, credit: 0, at: 0, near: -1e9, more: 0 };   // (more: ms a frame the street you stand in may take on a slow computer, in several steps: one small step a frame, at a few frames a second, left it without poles and wires for minutes; 0 otherwise)   // (at: when this frame started: a builder that rests of its own accord was charged for the whole frames between)   // (credit: what is saved up; a single step can overrun its frame, and the next frames then build nothing until it is paid back)
// (ms: what this frame has left for building, shared by all the builders (each with 3 ms of its own, five at work at once made 15); main.ts sets it as each frame starts)
export function slicer(ms = 3): () => boolean {
  let t = performance.now(), resumed = false;
  return () => {
    const now = performance.now();
    if (resumed) { resumed = false; t = now; return false; }   // (the first look after a yield: the clock starts again)
    if (room.at > t) t = room.at;
    if (now - t < Math.min(ms, room.ms)) return false;
    room.used += now - t; room.ms = Math.max(0.6, room.ms - (now - t));
    resumed = true; return true;
  };
}

/** mergeGeometries a few milliseconds at a time: one square of houses is thousands of small pieces, and joining them in
 *  one go held a frame 40 ms on the way into Corlim. The same result; anything out of the ordinary (pieces that differ
 *  in what they carry, shared buffers, morphs) is left to mergeGeometries in one go, as before. */
export function* mergeStepped(geos: THREE.BufferGeometry[], ms = 3): Generator<void, THREE.BufferGeometry | null> {
  if (!geos.length) return null;
  const g0 = geos[0], names = Object.keys(g0.attributes), indexed = g0.index !== null;
  const plain = (a: unknown): a is THREE.BufferAttribute => !!a && !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute;
  const same = geos.every(g => (g.index !== null) === indexed && !Object.keys(g.morphAttributes).length && Object.keys(g.attributes).length === names.length &&
    names.every(n => { const a = g.attributes[n], b = g0.attributes[n]; return plain(a) && plain(b) && a.itemSize === b.itemSize && a.normalized === b.normalized && a.array.constructor === b.array.constructor && a.array.length === a.count * a.itemSize; }));
  if (!same || Object.keys(g0.morphAttributes).length) return mergeGeometries(geos, false);
  const due = slicer(ms);
  let verts = 0, nIdx = 0; for (const g of geos) { verts += g.attributes.position.count; if (indexed) nIdx += g.index!.count; }
  type TA = Float32Array | Uint8Array | Uint16Array | Uint32Array | Int8Array | Int16Array | Int32Array;
  const outs = names.map(n => { const a = g0.attributes[n] as THREE.BufferAttribute; return { n, a, A: new (a.array.constructor as new (k: number) => TA)(verts * a.itemSize) }; });
  const I = indexed ? (verts > 65535 ? new Uint32Array(nIdx) : new Uint16Array(nIdx)) : null;
  let v = 0, ii = 0;
  for (const g of geos) {
    for (const o of outs) o.A.set((g.attributes[o.n] as THREE.BufferAttribute).array as TA, v * o.a.itemSize);
    if (I) { const src = g.index!.array; for (let k = 0; k < g.index!.count; k++) I[ii + k] = src[k] + v; ii += g.index!.count; }
    v += g.attributes.position.count;
    if (due()) yield;
  }
  const out = new THREE.BufferGeometry();
  for (const o of outs) out.setAttribute(o.n, new THREE.BufferAttribute(o.A, o.a.itemSize, o.a.normalized));
  if (I) out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}
