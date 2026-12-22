// Goa drawn with MapLibre GL JS, for the map homes: on its own (mlhome.ts, ?home=maplibre) and as the close-up half of the
// hybrid (home.ts, ?home=hybrid: our own light WebGL map opens first, this one takes over when you zoom in or pick a place).
//   Game map: our own picture of Goa (map.jpg, or sat.jpg with ?look=real) laid on 3D terrain
//   Street map: OpenStreetMap vector tiles with 3D buildings, on the same terrain: our own copy of Goa's
//   (tools/build_street_tiles.mjs, Protomaps' free build) served with the game; &tiles=ofm compares OpenFreeMap's
// The terrain is our own: Copernicus 30 m heights cut into web-map tiles (tools/build_home_dem.py), served with the game.
// On top, our own WebGL: a beam of light over each of today's events, standing on the terrain (beams()).
import * as maplibregl from 'maplibre-gl';
import type { StyleSpecification, GeoJSONSource, MapGeoJSONFeature, MapLayerMouseEvent, MapMouseEvent, CustomLayerInterface, JumpToOptions } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';   // (its tile worker, a file of its own: the bundle can't find it by itself)
import type { Spot } from './spots';
import { LAYERS } from './spots';
import type { Grid } from './geo';
import { type HomeUI, type MapSide, REAL, PHONE, base, q } from './ui';

maplibregl.setWorkerUrl(workerUrl);

export const GOA: [[number, number], [number, number]] = [[73.67, 14.89], [74.34, 15.80]];   // Goa's land, lon/lat
const DEM_URL = new URL(base, location.href).href + 'data/goa/dem/{z}/{x}/{y}.png';
const TERRAIN = { type: 'raster-dem' as const, tiles: [DEM_URL], encoding: 'terrarium' as const, tileSize: 256, minzoom: 6, maxzoom: 12,
  bounds: [73.568, 14.8679, 74.4517, 15.7943] as [number, number, number, number], attribution: 'Elevation: Copernicus DEM © DLR, Airbus (EU/ESA)' };
const EXAG = 2.4;   // (taller than life, as home.ts draws it: no flattening when the hybrid hands over)
const OFM = q.get('tiles') === 'ofm' ? 'https://tiles.openfreemap.org/styles/liberty' : '';
const STREET = new URL(base, location.href).href + 'data/goa/street/';
const GLYPHS = OFM ? 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf' : STREET + 'fonts/{fontstack}/{range}.pbf';
export const pad = () => PHONE || innerWidth < 820 ? { top: 120, bottom: Math.round(innerHeight * 0.3), left: 20, right: 20 } : { top: 110, bottom: 40, left: 420, right: 40 };

export interface MlMap {
  map: maplibregl.Map;
  side: MapSide;
  /** The style and our layers are in (pins can be drawn, the view can be handed over). */
  ready: Promise<void>;
  street: boolean;
  setStreet(on: boolean): Promise<void>;
  overviewCam(): JumpToOptions;
  /** Where the view is heading (for screenshots: jump there now). */
  settle(): void;
}

export async function createMlMap(o: { container: HTMLElement; root: HTMLElement; ui: HomeUI; grid: Grid; street: boolean; timing: Record<string, number>; start?: JumpToOptions; interactive?: boolean }): Promise<MlMap> {
  const { ui, grid, timing } = o, m = grid.m;
  let street = o.street;
  // the picture's corners (lon, lat): top-left, top-right, bottom-right, bottom-left
  const ll = (tx: number, ty: number) => { const [la, lo] = grid.latlon(tx, ty); return [lo, la] as [number, number]; };
  const X1 = m.x0 + m.w * m.px, Y1 = m.y0 + m.h * m.px;
  const corners: [[number, number], [number, number], [number, number], [number, number]] = [ll(m.x0, m.y0), ll(X1, m.y0), ll(X1, Y1), ll(m.x0, Y1)];
  const pic = REAL ? 'sat' : 'map', picUrl = (lo: boolean) => new URL(`${base}data/goa/${pic}${lo ? '-lo' : ''}.jpg`, location.href).toString();

  const gameStyle = (): StyleSpecification => ({ version: 8, glyphs: GLYPHS, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': REAL ? '#23393c' : '#2b6a8a' } }] });
  const streetStyle = async (): Promise<StyleSpecification> => OFM ? (await fetch(OFM)).json() as Promise<StyleSpecification>
    : JSON.parse((await (await fetch(STREET + 'style.json')).text()).split('{ROOT}').join(STREET)) as StyleSpecification;

  const map = new maplibregl.Map({
    container: o.container, style: street ? await streetStyle() : gameStyle(), attributionControl: { compact: true },
    ...(o.start ?? { bounds: GOA, fitBoundsOptions: { padding: pad() }, pitch: 60, bearing: 20 }),
    maxPitch: 75, dragRotate: !PHONE, touchPitch: false, renderWorldCopies: false, maxBounds: [[72.9, 14.4], [75.0, 16.3]], fadeDuration: 150,
  });
  map.touchZoomRotate.disableRotation();
  map.once('load', () => o.root.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));   // (the credits fold into the ⓘ, not over the map)
  let target: JumpToOptions | null = null;
  const overviewCam = (): JumpToOptions => { const c = map.cameraForBounds(GOA, { padding: pad(), pitch: 38, bearing: 0 }); return { ...c, zoom: (c?.zoom ?? 8) - (PHONE ? 0.3 : 0), pitch: 38, bearing: 0 }; };   // (a little back on a phone: the pitch narrows the far side)

  // the pins as pictures, one per layer (a teardrop with its emoji), drawn once
  const pinImage = (icon: string, colour: string, big = false) => {
    const S = 2, w = (big ? 46 : 36) * S, h = (big ? 56 : 44) * S, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d')!, r = w / 2 - 3 * S;
    x.beginPath(); x.arc(w / 2, r + 3 * S, r, Math.PI * 0.8, Math.PI * 2.2); x.lineTo(w / 2, h - 2 * S); x.closePath();
    x.fillStyle = big ? colour : 'rgba(14,20,36,.92)'; x.fill(); x.lineWidth = 3 * S; x.strokeStyle = colour; x.stroke();
    x.font = `${(big ? 22 : 18) * S}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(icon, w / 2, r + 4 * S);
    return { width: w, height: h, data: new Uint8Array(x.getImageData(0, 0, w, h).data.buffer) };
  };

  // Our picture fades out at its edges into the terrain round it (the land past the border isn't on it), as in home.ts.
  const feather = (im: HTMLImageElement, max: number) => {
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const x = c.getContext('2d')!; x.drawImage(im, 0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-out';
    const e = Math.round(c.width * 0.07), edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
      const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(rx, ry, rw, rh);
    };
    edge(0, 0, 0, e, 0, 0, c.width, e); edge(0, c.height, 0, c.height - e, 0, c.height - e, c.width, e);
    edge(0, 0, e, 0, 0, 0, e, c.height); edge(c.width, 0, c.width - e, 0, c.width - e, 0, e, c.height);
    return c;
  };
  const pictures: (HTMLCanvasElement | null)[] = [null, null];
  const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const showPicture = (c: HTMLCanvasElement) => {
    if (!map.getLayer('bg')) return;
    if (map.getLayer('goa')) map.removeLayer('goa'); if (map.getSource('goa')) map.removeSource('goa');
    map.addSource('goa', { type: 'canvas', canvas: c, coordinates: corners, animate: false });
    map.addLayer({ id: 'goa', type: 'raster', source: 'goa', paint: { 'raster-fade-duration': 0 } }, map.getLayer('shade') ? 'shade' : undefined);
  };
  void loadImg(picUrl(true)).then(i => { pictures[0] = feather(i, 2048); if (!pictures[1] && !street && map.getLayer('bg')) showPicture(pictures[0]); timing.pictureLo ??= Math.round(performance.now()); }).catch(() => {});

  const chipColour = () => LAYERS.find(l => l[0] === ui.layer)?.[3] ?? '#ece4cf';
  const feature = (s: Spot) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] }, properties: { id: s.id, layer: s.layer, name: s.name, rank: s.rank, on: s.on !== false, c: s.colour } });
  const spotsData = () => ({ type: 'FeatureCollection' as const, features: ui.shown().filter(s => s !== ui.picked).map(feature) });
  const selData = () => ({ type: 'FeatureCollection' as const, features: ui.picked ? [feature(ui.picked)] : [] });   // (the picked place on its own: never lost in a cluster)
  const restData = () => ({ type: 'FeatureCollection' as const, features: ui.layer === 'all' ? [] : ui.spots.filter(s => s.layer !== ui.layer).map(feature) });
  const townsData = () => ({ type: 'FeatureCollection' as const, features: ui.towns.filter(t => t[1] <= 2).map(([n, r, la, lo]) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [lo, la] }, properties: { n, r } })) });
  const pinIcon = (): maplibregl.ExpressionSpecification => ['concat', ['case', ['==', ['get', 'id'], ui.picked?.id ?? ''], 'pinsel-', 'pin-'], ['get', 'layer']];
  const pinText = (): maplibregl.ExpressionSpecification => ['step', ['zoom'], ['case', ['any', ['==', ['get', 'layer'], 'now'], ['==', ['get', 'id'], ui.picked?.id ?? '']], ['get', 'name'], ''], 11, ['get', 'name']];

  /** Everything of ours on the map: terrain, sky, the places, the towns, the beams (again after a style switch). */
  const addOurs = () => {
    if (!map.getSource('dem')) map.addSource('dem', TERRAIN);
    if (!map.getSource('dem-shade')) map.addSource('dem-shade', TERRAIN);
    map.setTerrain({ source: 'dem', exaggeration: EXAG });
    map.setSky({ 'sky-color': REAL && !street ? '#6d8794' : '#9fd0e6', 'horizon-color': '#e6f1f2', 'fog-color': '#d8e8ea', 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.3 });
    if (!street) map.addLayer({ id: 'shade', type: 'hillshade', source: 'dem-shade', paint: { 'hillshade-exaggeration': 0.55, 'hillshade-shadow-color': '#1d3324', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#2a4a30' } });
    for (const [id, , icon, col] of LAYERS) { if (!map.hasImage(`pin-${id}`)) map.addImage(`pin-${id}`, pinImage(icon, col), { pixelRatio: 2 }); if (!map.hasImage(`pinsel-${id}`)) map.addImage(`pinsel-${id}`, pinImage(icon, col, true), { pixelRatio: 2 }); }
    map.addSource('towns', { type: 'geojson', data: townsData() });
    map.addSource('rest', { type: 'geojson', data: restData() });
    map.addSource('spots', { type: 'geojson', data: spotsData(), cluster: true, clusterRadius: PHONE ? 46 : 40, clusterMaxZoom: 13 });
    map.addSource('sel', { type: 'geojson', data: selData() });
    map.addLayer(beams(map, ui));
    if (!street) map.addLayer({ id: 'towns', type: 'symbol', source: 'towns', filter: ['<=', ['get', 'r'], ['step', ['zoom'], 0, 9, 1, 11, 2]],
      layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': ['case', ['==', ['get', 'r'], 0], 15, 12.5], 'text-padding': 4 },
      paint: { 'text-color': '#fffbea', 'text-halo-color': 'rgba(0,0,0,.75)', 'text-halo-width': 1.4 } });
    map.addLayer({ id: 'rest', type: 'circle', source: 'rest', paint: { 'circle-radius': 3, 'circle-color': ['get', 'c'], 'circle-opacity': 0.8, 'circle-stroke-width': 1, 'circle-stroke-color': 'rgba(0,0,0,.45)' } });
    map.addLayer({ id: 'clusters', type: 'circle', source: 'spots', filter: ['has', 'point_count'],
      paint: { 'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 40, 25], 'circle-color': 'rgba(14,20,36,.9)', 'circle-stroke-width': 3, 'circle-stroke-color': chipColour() } });
    map.addLayer({ id: 'cluster-n', type: 'symbol', source: 'spots', filter: ['has', 'point_count'],
      layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-allow-overlap': true }, paint: { 'text-color': '#fff4d8' } });
    map.addLayer({ id: 'pins', type: 'symbol', source: 'spots', filter: ['!', ['has', 'point_count']],
      layout: { 'icon-image': pinIcon(), 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'symbol-sort-key': ['-', 0, ['get', 'rank']],
        'text-field': pinText(), 'text-font': ['Noto Sans Bold'], 'text-size': 12.5, 'text-anchor': 'top', 'text-offset': [0, 0.3], 'text-optional': true, 'text-max-width': 12 },
      paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(14,20,36,.95)', 'text-halo-width': 2, 'icon-opacity': ['case', ['all', ['==', ['get', 'layer'], 'now'], ['!', ['get', 'on']]], 0.75, 1] } });
    map.addLayer({ id: 'sel', type: 'symbol', source: 'sel',
      layout: { 'icon-image': ['concat', 'pinsel-', ['get', 'layer']], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'text-allow-overlap': true,
        'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 13.5, 'text-anchor': 'top', 'text-offset': [0, 0.3], 'text-max-width': 12 },
      paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(14,20,36,.95)', 'text-halo-width': 2 } });
  };

  const redraw = () => {
    if (!map.getSource('spots')) return;
    (map.getSource('spots') as GeoJSONSource).setData(spotsData());
    (map.getSource('rest') as GeoJSONSource).setData(restData());
    (map.getSource('towns') as GeoJSONSource).setData(townsData());
    (map.getSource('sel') as GeoJSONSource).setData(selData());
    map.setLayoutProperty('pins', 'icon-image', pinIcon());
    map.setLayoutProperty('pins', 'text-field', pinText());
    map.setPaintProperty('clusters', 'circle-stroke-color', chipColour());
  };
  const side: MapSide = {
    focus(s, deep) {
      target = { center: [s.lon, s.lat], zoom: 12.4, pitch: 58, bearing: 0, padding: pad() };
      if (deep) map.jumpTo({ center: [s.lon, s.lat], zoom: 9.5, pitch: 65, bearing: 25 });
      map.flyTo({ ...target, duration: deep ? 3200 : 1800, essential: true });
    },
    overview() { target = overviewCam(); map.flyTo({ ...target, duration: 1600, essential: true }); },
    redraw,
  };

  // taps: a cluster zooms in until it splits; a pin opens its card; anywhere else closes the card
  map.on('click', 'clusters', async (e: MapLayerMouseEvent) => {
    const f = e.features?.[0] as MapGeoJSONFeature | undefined; if (!f) return;
    const z = await (map.getSource('spots') as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id as number);
    map.easeTo({ center: (f.geometry as unknown as { coordinates: [number, number] }).coordinates, zoom: z + 0.3, pitch: Math.min(60, 38 + z * 1.5) });
  });
  map.on('click', 'sel', () => { if (ui.picked) side.focus(ui.picked, false); });
  map.on('click', 'pins', (e: MapLayerMouseEvent) => { const id = String(e.features?.[0]?.properties.id), s = ui.spots.find(x => x.id === id); if (s) ui.pick(s); });
  map.on('click', (e: MapMouseEvent) => { if (!map.queryRenderedFeatures(e.point, { layers: ['pins', 'clusters', 'sel'] }).length && ui.picked) ui.home(); });
  for (const l of ['pins', 'clusters', 'sel']) { map.on('mouseenter', l, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', l, () => { map.getCanvas().style.cursor = ''; }); }

  let full = false;
  map.on('style.load', () => {
    timing.style ??= Math.round(performance.now());
    addOurs(); redraw();
    if (!street) {   // our picture: the small one at once, then the full one
      if (pictures[1]) showPicture(pictures[1]); else if (pictures[0]) showPicture(pictures[0]);
      if (!full) { full = true; void loadImg(picUrl(false)).then(i => { pictures[1] = feather(i, PHONE ? 2048 : 4096); if (!street) showPicture(pictures[1]); timing.picture ??= Math.round(performance.now()); }).catch(() => {}); }
    }
  });
  map.once('idle', () => { timing.idle ??= Math.round(performance.now()); });
  const ready = map.getSource('spots') ? Promise.resolve() : new Promise<void>(r => map.once('style.load', () => setTimeout(r, 0)));

  const ml: MlMap = {
    map, side, ready, street,
    async setStreet(on) { street = ml.street = on; map.setStyle(on ? await streetStyle() : gameStyle(), { diff: false }); },
    overviewCam,
    settle() { map.stop(); map.jumpTo(target ?? overviewCam()); },
  };
  return ml;
}

/** Our own WebGL on MapLibre's terrain: a soft beam of light standing over each of today's events, gently pulsing, so
 *  what's on today shows from across Goa. (Drawn with MapLibre's camera, at the terrain's own height.) */
function beams(map: maplibregl.Map, ui: HomeUI): CustomLayerInterface {
  let prog: WebGLProgram, buf: WebGLBuffer, n = 0, t0 = performance.now();
  let aPos = 0, aT = 0, uM: WebGLUniformLocation, uC: WebGLUniformLocation, uTime: WebGLUniformLocation;
  return {
    id: 'beams', type: 'custom', renderingMode: '3d',
    onAdd(_m, gl) {
      const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); return o; };
      prog = gl.createProgram()!;
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, `attribute vec3 a_pos; attribute float a_t; uniform mat4 u_m; varying float v_t;
        void main() { v_t = a_t; gl_Position = u_m * vec4(a_pos, 1.0); }`));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `precision mediump float; uniform vec3 u_c; uniform float u_time; varying float v_t;
        void main() { float a = pow(1.0 - v_t, 1.3) * (0.85 + 0.3 * sin(u_time * 2.2 - v_t * 7.0)); gl_FragColor = vec4(u_c * a, a); }`));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) console.warn('beams:', gl.getProgramInfoLog(prog));
      aPos = gl.getAttribLocation(prog, 'a_pos'); aT = gl.getAttribLocation(prog, 'a_t');
      uM = gl.getUniformLocation(prog, 'u_m')!; uC = gl.getUniformLocation(prog, 'u_c')!; uTime = gl.getUniformLocation(prog, 'u_time')!;
      buf = gl.createBuffer()!; t0 = performance.now();
    },
    render(gl, args) {
      // the beams where they stand now (the terrain's height comes in as its tiles do)
      const on = ui.spots.filter(s => s.layer === 'now' && s.on && (ui.layer === 'now' || ui.layer === 'all'));
      if (!on.length) return;
      const v: number[] = [], mpp = 40075016.686 * Math.cos(map.getCenter().lat * Math.PI / 180) / (512 * 2 ** map.getZoom());   // metres a screen pixel
      for (const s of on) {
        const el = map.queryTerrainElevation([s.lon, s.lat]) ?? 0, mc = maplibregl.MercatorCoordinate.fromLngLat([s.lon, s.lat], el), u = mc.meterInMercatorCoordinateUnits();
        const w = Math.max(40, 8 * mpp) * u, top = mc.z + Math.max(1500, 330 * mpp) * u;   // (about 16 px wide and 330 px tall, whatever the zoom)
        for (const [dx, dy] of [[w, 0], [0, w]]) v.push(
          mc.x - dx, mc.y - dy, mc.z, 0, mc.x + dx, mc.y + dy, mc.z, 0, mc.x - dx, mc.y - dy, top, 1,
          mc.x + dx, mc.y + dy, mc.z, 0, mc.x + dx, mc.y + dy, top, 1, mc.x - dx, mc.y - dy, top, 1);
      }
      n = v.length / 4;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(aT); gl.vertexAttribPointer(aT, 1, gl.FLOAT, false, 16, 12);
      gl.uniformMatrix4fv(uM, false, args.defaultProjectionData.mainMatrix as unknown as Float32Array);   // (the matrix for 0-1 web-mercator positions)
      gl.uniform3f(uC, 1.0, 0.42, 0.62); gl.uniform1f(uTime, (performance.now() - t0) / 1000);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      gl.drawArrays(gl.TRIANGLES, 0, n);
      gl.depthMask(true);
      if (!map.getContainer().classList.contains('later')) map.triggerRepaint();   // (the pulse; not while the hybrid keeps this map out of sight)
    },
  };
}
