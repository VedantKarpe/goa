import type * as THREE from 'three';
/** A shape with a corner of its own for every face: as it is when it is so already (three.js copies it whole and warns). */
export const unshared = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.index ? g.toNonIndexed() : g;
