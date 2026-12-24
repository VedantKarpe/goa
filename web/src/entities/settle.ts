// A vehicle set down on the road it is on: both axles and both sides on the surface, so it leans with a hill or a ramp
// and never hangs over it or sinks into it.
import type * as THREE from 'three';

/** How far the road is drawn above the ground (roads.ts). A bridge's deck is drawn at its own height. */
export const ROAD = 0.2;
const STEEP = 0.35;
/** `h`: the way it faces (0 along +x, turning towards +z); `half`: from its middle to an axle, `side`: to a wheel (0 for
 *  two wheels); `top`: the surface's height at a place, `ahead` metres in front of the vehicle's middle; `turn`: the most it may tilt more or
 *  less than it did (a moving one: where a ramp meets a street it tips over, not snaps over). */
export function settle(obj: THREE.Object3D, x: number, z: number, h: number, half: number, side: number, top: (x: number, z: number, ahead: number) => number, turn = 9) {
  const c = Math.cos(h), s = Math.sin(h), f = top(x + c * half, z + s * half, half), b = top(x - c * half, z - s * half, -half);
  const lean = side ? Math.atan2(top(x - s * side, z + c * side, 0) - top(x + s * side, z - c * side, 0), side * 2) : 0, lim = (v: number) => Math.max(-STEEP, Math.min(STEEP, v));
  const ease = (from: number, to: number) => from + Math.max(-turn, Math.min(turn, to - from));
  obj.position.set(x, (f + b) / 2, z); obj.rotation.set(ease(obj.rotation.x, -lim(lean)), -h, ease(obj.rotation.z, lim(Math.atan2(f - b, half * 2))), 'YXZ');
}
