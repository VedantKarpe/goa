// The four scooters standing at the kerb. Kept apart from the ridden ones so that it can be fetched later: import('./scooters/parked').
import type * as THREE from 'three';
import type { Kind } from './index';
import { PARKED } from './parked-data';
import { thinned } from './thinned';

/** A light one for the kerb (under 1,500 triangles), standing upright on y = 0, bars straight: its painted part and the
 *  rest, to be drawn many at a time (`paint` is white: tint it). */
export const parked = (kind: Kind): { paint: THREE.BufferGeometry; rest: THREE.BufferGeometry; lean: number; paints: number[] } => { const [p, r, lean, paints] = PARKED[kind]; return { paint: thinned(p, true), rest: thinned(r, true), lean, paints }; };
