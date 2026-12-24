// The same light and shadows for less work (24 December 2026). In the high view reading the sun's soft shadow, sixteen
// spots of the shadow map for every pixel, was a quarter of the frame, most of it on ground plainly in the sun or plainly in shade.
// ?speed=old draws as before.
import * as THREE from 'three';

if (typeof location === 'undefined' || !location.search.includes('speed=old')) {
  const c = THREE.ShaderChunk as Record<string, string>;
  // a lamp or headlight that is off by day costs nothing (kept in the count, so nothing is compiled anew at dusk)
  const lb = 'lights_fragment_begin', l0 = 'spotLight = spotLights[ i ];';
  if (c[lb].includes(l0)) c[lb] = c[lb].replace(l0, l0 + '\n\t\tif ( spotLight.color.r + spotLight.color.g > 0.0 ) {').replace(/(spotLightMap[\s\S]*?RE_Direct\( directLight[^;]*;\n)/, '$1\t\t}\n');
  // turned away from the sun: no need to ask
  c[lb] = c[lb].replace(/(directionalLightShadow = [\s\S]*?directLight\.visible && receiveShadow)/, '$1 && dot( geometryNormal, directLight.direction ) > 0.0');
  // five spots first, and all sixteen only at a shadow's edge
  const k = 'shadowmap_pars_fragment', at = c[k].indexOf('SHADOWMAP_TYPE_PCF_SOFT'), i = c[k].indexOf('shadow = (', at), end = '* ( 1.0 / 9.0 );', j = c[k].indexOf(end, i);
  if (at > 0 && i > at && j > i) { const e = j + end.length; c[k] = c[k].slice(0, i) + `
      float s5 = texture2DCompare(shadowMap, uv + vec2(-dx, -dy), shadowCoord.z) + texture2DCompare(shadowMap, uv + vec2(2.0 * dx, -dy), shadowCoord.z) + texture2DCompare(shadowMap, uv + vec2(-dx, 2.0 * dy), shadowCoord.z) + texture2DCompare(shadowMap, uv + 2.0 * texelSize, shadowCoord.z) + texture2DCompare(shadowMap, uv, shadowCoord.z);
      if (s5 < 0.5) shadow = 0.0; else if (s5 < 4.5) ` + c[k].slice(i, e) + c[k].slice(e); }
}
