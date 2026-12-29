// Rakhondar in three.js: Panjim from the map data, the child, the turning view, and the game: traffic and lifts,
// townspeople, the day and its street lights, tasks from people, the minimap with fog of war.
import { CAR_K } from './world/lifeSize';
import { SPECS } from './entities/cars';
import './systems/hypot';
import * as THREE from 'three';
import { AAA, aaaTick, aaaPlain } from './world/aaa'; import { RIDE, eye, onLine } from './entities/rideFlag'; import type { Scooter } from './entities/scooter'; import type { RideRain } from './areas/rideRain';
import './world/shadowDepth';   // (first: each kind of mesh its own shadow material, before anything is made)
import { coverAt } from './world/forestTree'; import { CLEAR, FAST, STREET_DETAIL, detailView, viewUp, QUALITY, saveQuality } from './world/look'; import { skylineHouses } from './world/skyline'; import { cullView, drawNear, drawShown, shadePass } from './world/cull'; import { placeShown } from './world/place'; import { nearFirst, room } from './world/slice'; import { Pace } from './world/pace';
import { loadPanjim, T, pieceKey } from './world/data';
import { showLoader, loaderStep, loaderBar, hideLoader } from './ui/loader';
import { buildTerrain, groundShade, buildWater, buildStreams, waterTime, ringFade, satHooks } from './world/terrain';
import { StreetIndex, lazyRoads } from './world/roads';
import { Plots, clearTrees } from './world/plots'; import { laneArrows } from './world/roadMarks'; import { LampLight, patchLampShader, ready as lampMapReady } from './world/lampLight';
import { buildBridges } from './world/bridges';
import { buildHorizon, lightHorizon, buildOverview } from './world/horizon';
import { buildBuildings, BuildingIndex, windowsLit, cullChunks, lodBuildings } from './world/buildings';
import type { LazyChunks } from './world/lazy';
import { treeSteps, farTrees } from './world/trees'; import { slicer } from './world/slice';
import { canopyAmount, hillWood } from './world/canopy';
import { Player } from './entities/player'; import type { Horn } from './entities/scooters/horns';
import { Input } from './systems/input';
import { CameraRig } from './systems/cameraRig'; import { openView } from './systems/openView';
import { RealRide, OPEN as REAL } from './systems/realRide';
import { Movement } from './systems/movement';
import { Hud } from './ui/hud';
import { Minimap } from './ui/minimap';
import { loadEvents, EventCard, type GoaEvent } from './ui/events';
import { buildPlaques } from './world/plaques';
import { setupShare } from './ui/share';
import { Drive } from './entities/drive';
import { Bubbles, type Thing } from './ui/bubbles';
import { Guide } from './ui/guide';
import { Passport } from './ui/passport';
import { Discover } from './ui/discover';
import { Plane } from './entities/plane';
import { BannerPlanes } from './entities/bannerPlanes';
import { PhotoMode } from './ui/photo';
import { Itinerary } from './ui/itinerary';
import { FromAbove } from './systems/fromAbove';
import { loadSave, writeSave, clearSave, type SaveData } from './systems/save';
import { townProfile, townProfileSteps } from './systems/town';
import { Jeeps } from './world/jeeps';
import { FOODS, foodOf, sounds, festivalsOn, christmasStars, Rain, monsoon, Ferries } from './systems/goanlife';
import { Obstacles, carCircles } from './systems/obstacles';
import { titosAt } from './areas/titosSpot';
import { Ambience } from './systems/ambience';
import { Music } from './systems/music';
import { areas as areaList } from './areas/registry';
import { sfx, audio, prepareAudio, unlockAudio, setSound, isSoundOn } from './systems/sfx';
import { loadModels, loadLandmarks, rawModel } from './world/models';
import { groundFor } from './world/groundCache';
import { tambdiSurlaAt, templeModel, clearCompound, walkOnly, forestAround } from './areas/tambdiSurlaSpot';
import { widenBeaches } from './world/beachSand';
import { churchSteps } from './world/churchSteps';
import { Boats } from './entities/boats';
import { toonify as toonifyOld } from './world/toon';
import { Look, NEW_LOOK, LIGHT, HORIZON } from './world/look';
import { moonAt, moonPhase, moonOverride, moonUniforms, type MoonState } from './world/moon';
import { Storm, stormChance, mayEvening } from './world/storm';
// the cartoon look (cel bands, ink outlines) only in the old look
const toonify: typeof toonifyOld = (...a) => { if (!NEW_LOOK) toonifyOld(...a); };
import { infill } from './world/infill';
import { Places } from './ui/places';
import { buildPromenade } from './world/promenade';
import { Neighbours, nbStats } from './world/neighbours';
import { SharpLand } from './world/sharpLand';
import { Crops } from './world/crops';
import { KulaGhars, kulaReady } from './world/kula';   // [kula hook]
import { Rowboat } from './entities/rowboat';
import { donaPaulaLand, shiftDP } from './areas/donapaulaLand';
import { kingfisherAt, KF_R } from './areas/kingfisherSpot';
import { oldGoaAt } from './areas/oldgoaSpot';
import { oldGoaSites, underSite } from './areas/oldgoaSites'; import { fallsArrival, hasOwnModel, inJungle } from './world/patch'; import { buttresses, fortSolids, missing, museumSolids } from './areas/siteSolids';
import { museumsOn, underMuseum } from './areas/museumsSpot';
import { beachesOn } from './areas/beachSpot';
import { buildLoveSign } from './world/shops';
import { beachSand } from './areas/registry';
import { loadTalukas, talukaTown } from './ui/taluka';
import { closeTop, backCloses } from './ui/closers';
import { SkyRings } from './ui/skyRings';
import { FallSpray } from './world/falls';
import { Railways } from './world/railways';
import { freeze } from './world/freeze';
import { releaseGoaPic } from './world/goaPic';
import { Weather, goaMinutes } from './systems/weather';
import { Clouds } from './world/clouds';
import { Birds } from './entities/birds';
import { Trawlers } from './entities/trawlers';
import { Happenings, rainbow } from './systems/happenings';
import { Reporter } from './ui/report';
import { VisitLine } from './ui/visitLine';
import { warm, warmMaterials, rehearse, shadersReady, patient } from './world/warm';
import { PieceWorld, pieceBase, fetchPiece, townFirst, lifeStage } from './world/pieceWorld';
import type { PieceInfo as GoaPiece } from './world/neighbours';

/** The sun over Goa at this minute of today (east, up, south); kept 22 degrees up, so an evening's shadows do not cover the town. */
function goaSun(min: number): THREE.Vector3 {
  const D = Math.PI / 180, now = new Date(), n = (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 864e5;
  const dec = -23.44 * D * Math.cos(2 * Math.PI / 365 * (n + 10)), la = 15.49 * D, h = (min - 754) / 4 * D;   // (solar noon in Panjim: 12:34)
  const v = new THREE.Vector3(-Math.cos(dec) * Math.sin(h), Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h), Math.sin(la) * Math.cos(dec) * Math.cos(h) - Math.cos(la) * Math.sin(dec));
  const lo = Math.sin(22 * D); if (v.y < lo) { const k = Math.cos(22 * D) / (Math.hypot(v.x, v.z) || 1); v.set(v.x * k, lo, v.z * k); }
  return v;
}

async function start() {
  showLoader();
  const shared = loadModels();   // (the people, the bus and the plants: downloaded while the map comes)
  const d = await loadPanjim(f => loaderBar(f * 55));
  releaseGoaPic();   // (the picture of all of Goa: asked for now, so it doesn't share the line with the map)
  const lmReady = loadLandmarks(d.lm.map(l => l.name));   // only the landmarks this map has: each put in place when it comes, not waited for
  await shared;
  await loaderStep(58, 'Laying the roads…');
  if (d.piece) { const t0 = performance.now(); widenBeaches(d); console.info('beaches widened', Math.round(performance.now() - t0), 'ms'); }   // the sea beaches as wide as they really are (the map's sand is too thin)
  const g = await groundFor(d);   // (kept in the browser after the first visit: world/groundCache.ts)

  const app = document.getElementById('app')!;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  // draw at least 1.5x the screen's pixels (2x on phones) so edges come out smooth
  const basePR = FAST ? Math.min(2, Math.max(1.25, devicePixelRatio)) : LIGHT ? Math.min(1.5, devicePixelRatio) : Math.min(2, Math.max(1.5, devicePixelRatio));   // phones: a quarter of the pixels of 2x (they were getting hot)
  renderer.setPixelRatio(basePR);
  let pixelMode = location.search.includes('pixel');   // ?pixel only: the button and the saved choice are gone (17 Dec 2026)
  const pixelPR = () => Math.min(1, 360 / Math.max(1, app.clientHeight));   // about 360 pixels from top to bottom, whatever the screen
  renderer.toneMapping = THREE.NoToneMapping;   // flat, bold cartoon colour (no film grading)
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = LIGHT ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  // phones (full quality, but paced: they got hot drawing every frame they could): 30 frames a second, 15 when nothing
  // moves, the shadows redrawn a few times a second (the sun moves slowly). The look itself is the same as a computer's.
  const PACE = LIGHT || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  if (PACE) renderer.shadowMap.autoUpdate = false;
  app.appendChild(renderer.domElement);

  satHooks.loaded = t => renderer.initTexture(t);   // (each piece's satellite picture to the card as it arrives)
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc3d8);
  const hemi = new THREE.HemisphereLight(0xcfe3f5, 0x6a5a38, 1.1);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(LIGHT ? 1024 : 2048, LIGHT ? 1024 : 2048);   // phones: a smaller shadow map (heat)
  // (the pilot, on a desktop: a shadow map twice as fine each way, so the high view's shadows stay crisp out to 220 m)
  const SHADOW_FAR = STREET_DETAIL && !LIGHT && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 220 : 160;
  if (SHADOW_FAR > 160) sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 1, far: 900 });
  sun.shadow.bias = -0.0015; sun.shadow.normalBias = 1.4;   // no striping on the ground when the sun is low
  scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.Fog(0xdcdcd4, 300, 1500);   // the humid haze that greys the far shore and Altinho

  { const ts0 = tambdiSurlaAt(d); if (ts0) { walkOnly(d, ts0); forestAround(d, ts0, 800); } }   // Tambdi Surla: deep in the forest, and no road to the temple: the last stretch is on foot
  if (d.casinos) d.b = d.b.filter(([f]) => { let x = 0, y = 0; for (let i = 0; i < f.length; i += 2) { x += f[i] * 2 / f.length; y += f[i + 1] * 2 / f.length; } return !g.isWet(x * T, y * T) || !d.casinos!.some(c => Math.hypot(c[1] - x, c[2] - y) * T < c[4] * 0.6); });   // (the map has the casino ships as buildings too, each on its own patch of land)
  const church = churchSteps(d, g);   // the Immaculate Conception's stairway, to climb (world/churchSteps.ts)
  const roads = lazyRoads(d, g, part => toonify(part, [], () => true)); scene.add(roads.group);   // (the layout now; the surfaces a square at a time, nearest first)
  await loaderStep(68, 'Building the houses…');
  const si = new StreetIndex(roads.segs); if (church) si.places.push(church.at);
  // the landmarks: their Blender models stand on their map points, in place of the plain blocks there
  const lmBox = d.lm.flatMap(l => l.at.map(([x, y]) => [x + l.cov[0], x + l.cov[1], y + l.cov[2], y + l.cov[3]]));
  const kf = kingfisherAt(d, roads.segs);   // the villa's grounds: its own model, not the map's plain boxes
  if (kf) d.places.push(['Kingfisher Villa', kf.x / T, kf.z / T]);
  const og = oldGoaAt(d);   // Old Goa's churches: their own models, not the map's plain boxes
  const ogSpots = og ? [og.bomJesus, og.se, og.assisi, og.arch] : [], ogSites = oldGoaSites(d);
  if (og && !d.places.some(p => p[0] === 'Old Goa')) d.places.push(['Old Goa', og.centre.x / T, og.centre.z / T]);
  const tsm = tambdiSurlaAt(d);   // the Mahadev temple, Tambdi Surla: its own model (areas/tambdisurla.ts), not the map's plain block
  if (tsm && !d.places.some(p => p[0] === 'Tambdi Surla')) d.places.push(['Tambdi Surla', tsm.x / T, tsm.z / T]);
  const tl = titosAt(d); if (tl && !d.places.some(p => p[0] === "Tito's Lane")) d.places.push(["Tito's Lane", tl.x / T, tl.z / T]);
  const mus = museumsOn(d);   // the private museums: their own buildings, not the map's plain blocks
  const plain = { ...d, b: d.b.filter(([f, , , area]) => {
    let cx = 0, cy = 0; for (let i = 0; i < f.length; i += 2) { cx += f[i]; cy += f[i + 1]; } cx /= f.length / 2; cy /= f.length / 2;
    if (kf && Math.hypot(cx * T - kf.x, cy * T - kf.z) < KF_R + 5) return false;
    if (ogSpots.some(o => Math.hypot(cx * T - o.x, cy * T - o.z) < o.r)) return false;
    if (underSite(ogSites, f) || hasOwnModel(d, f)) return false;
    if (tsm && Math.hypot(cx * T - tsm.x, cy * T - tsm.z) < 16) return false;
    if (mus.length && underMuseum(mus, cx * T, cy * T, area)) return false;   // a private museum: its own building (areas/museums.ts)
    { const ch = d.rows[Math.floor(cy)]?.[Math.floor(cx)]; if (ch === 'S' || ch === 'B') return false; }   // nothing built on the beach sand (the shacks are their own)
    return !lmBox.some(([x0, x1, y0, y1]) => cx > x0 && cx < x1 && cy > y0 && cy < y1);
  }) };
  const extra = (d.ovt ? [] : infill(d, g, si)).filter(([f]) => { const ch = d.rows[Math.floor(f[1])]?.[Math.floor(f[0])]; return ch !== 'S' && ch !== 'B'; }); plain.b = plain.b.concat(extra);
  const blds = buildBuildings(plain, g, roads.segs); scene.add(blds.group);
  if (FAST && !/[?&]skyline=off/.test(location.search)) skylineHouses(blds.list);   // (before the landmarks' outlines join the list)
  await loaderStep(80, 'Planting coconut palms…');
  // the landmarks' own outlines stay solid, though their plain blocks are not drawn
  const kept = new Set(plain.b.map(b => b[0]));
  for (const [f] of d.b) {
    if (kept.has(f) || (g.fort && hasOwnModel(d, f))) continue;
    const p: [number, number][] = []; for (let i = 0; i < f.length; i += 2) p.push([f[i] * T, f[i + 1] * T]);
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    const b0 = Math.min(...p.map(([x, z]) => g.heightAt(x, z)));   // (from the ground it stands on: on Altinho the Maruti temple's outline was 0 to 30 m, inside the hill)
    blds.list.push({ p, bb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], base: b0, top: b0 + 30 });
  }
  // (the Basilica of Bom Jesus is missing from the map's buildings: its outline, so nobody walks through it)
  for (const s of ogSites) if (s.id === 'bomjesus') { const p = s.rings[0], xs = p.map(q => q[0]), zs = p.map(q => q[1]), b0 = g.heightAt(s.front.x, s.front.z); blds.list.push({ p, bb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], base: b0, top: b0 + 30 }); }
  const sites = [...fortSolids(d), ...buttresses(d, g), ...missing(d, g), ...museumSolids(d, g)], bi = new BuildingIndex([...blds.list, ...sites]);   // (Fort Aguada's walls stop you too, but are nobody's house)
  // the ground: built up wherever a street or a building stands, so nothing stands in the water; the promenade follows
  // the same drawn shoreline
  const solidGround = (X: number, Z: number) => { const s = si.at(X, Z); return (!!s && s.deck === null) || bi.solid(X, Z, 9); };   // a bank 9 m round every building, so none stands in the water
  const drawnLand = (X: number, Z: number) => (solidGround(X, Z) ? 1 : g.landAt(X, Z));
  // soft contact shadows: the ground darkens close to every wall, most in the first metres (baked into the ground's colours)
  groundShade.at = (X, Z) => bi.solid(X, Z, 3) ? 0.35 : bi.solid(X, Z, 6) ? 0.6 : bi.solid(X, Z, 10) ? 0.84 : 1;
  const terrain = buildTerrain(d, g, solidGround, (X, Z) => si.surface(X, Z, g), (d as { away?: string }).away ? null : { key: d.piece ? `r${d.piece.r}c${d.piece.c}` : 'r0c0', ox: 0, oz: 0, w: d.W * T, h: d.H * T }); scene.add(terrain, buildWater(d, g)); if (d.streams) scene.add(buildStreams(d, g));
  scene.add(buildBridges(d, g));   // girders, piers and parapets under every bridge; Atal Setu's pylons and cables
  const placeLandmarks = () => { for (const l of d.lm) for (const [x, y] of l.at) {
    if (l.name === 'atalsetu') continue;   // built from its plan in world/bridges.ts
    const m = rawModel(l.name); if (!m) continue;
    const X = x * T, Z = y * T, sg = si.at(X, Z), deck = l.name === 'church' ? church?.base : sg?.deckAt ? sg.deckAt(X, Z) : sg?.deck;
    // (the Immaculate Conception stands up on its terrace, its stairway coming down to the road)
    m.position.set(X, deck ?? g.heightAt(X, Z), Z); m.traverse(o => { o.receiveShadow = true; }); scene.add(m);
  } };
  // (the landmarks download alongside the build: placed the moment they are all here, usually before the game starts)
  void lmReady.then(() => { placeLandmarks(); renderer.shadowMap.needsUpdate = true; });
  const crops = new Crops(d, g, LIGHT); scene.add(crops.mesh);
  const rowboat = new Rowboat(); scene.add(rowboat.obj);   // walk into the river or the sea: a canoe   // rice and grass on the khazan fields round the player
  await kulaReady;   // [kula hook] the kula ghars' outlines (a small file, fetched since the game began): the trees keep out of them
  const kula = (d as { away?: string }).away ? null : new KulaGhars(d.piece ? [d.piece.c * d.W * T, -d.piece.r * d.H * T] : [0, 0], LIGHT); if (kula) scene.add(kula.group);   // [kula hook]
  // the trees: those round you under the loader (`plantNear`, once it is known where you start), the rest of the map's a few
  // milliseconds a frame once the town has been drawn (all of them first was four seconds of waiting: 25 Dec 2026)
  const treeGroup = new THREE.Group(); treeGroup.name = 'trees'; const farGroup = new THREE.Group(); farGroup.name = 'far trees'; treeGroup.add(farGroup); treeGroup.userData.far = farGroup; scene.add(treeGroup);
  const treeAt: [number, number] = d.piece ? [d.piece.c * d.W * T, -d.piece.r * d.H * T] : [0, 0];   // (where this piece lies in Goa: its trees match the neighbours' view of them)
  const treeHave = new Set<number>(), treeKeep = new Map<string, unknown>(), treeTrims: ((o: THREE.Object3D) => void)[] = []; let treeSalt = false, onTrees: ((o: THREE.Object3D) => void) | null = null;
  const plant = function* (x: number, z: number, r: number): Generator<void, void> {   // every square within r metres of (x, z) that has none yet
    const [ox, oz] = treeAt, C = 240, now = new Set<number>(), k = (i: number, j: number) => (i + 2048) * 4096 + j + 2048;
    for (let i = Math.floor((Math.max(-C, x - r) + ox) / C); i * C - ox <= Math.min(d.W * T + C, x + r); i++) for (let j = Math.floor((Math.max(-C, z - r) + oz) / C); j * C - oz <= Math.min(d.H * T + C, z + r); j++)
      if (!treeHave.has(k(i, j)) && Math.hypot((i + 0.5) * C - ox - x, (j + 0.5) * C - oz - z) < r) now.add(k(i, j));
    if (!now.size) return;
    const salt = !treeSalt && (r === Infinity || !!(d as { salt?: number[][] }).salt?.some(f => Math.hypot(f[0] * T - x, f[1] * T - z) < 900)); if (salt) treeSalt = true;
    const it = treeSteps(d, g, bi, si, blds.list, treeAt, { want: (i, j) => now.has(k(i, j)), keep: treeKeep, salt }); let got = it.next(); while (!got.done) { yield; got = it.next(); }
    for (const t of treeTrims) t(got.value);
    const far = got.value.userData.far as THREE.Group; got.value.remove(far); for (const m of [...far.children]) farGroup.add(m);
    const due = slicer(2); for (const m of [...got.value.children]) { if (due()) yield; treeGroup.add(m); onTrees?.(m); }
    for (const c of now) treeHave.add(c); plantedTo[0] = x; plantedTo[1] = z; plantedTo[2] = r;
  };
  const plantedTo: [number, number, number] = [0, 0, 0];   // (every tree is in within this many metres of that place)
  const plantNear = (x: number, z: number, r = 760) => { const it = plant(x, z, r); while (!it.next().done); };
  if (tsm) treeTrims.push(o => clearCompound(tsm, o));   // the temple's lawn: no forest on it
  // (the clear look) a compound round every house in Panjim: walls, gates, drives, yards
  const lmAt = d.lm.flatMap(l => l.at.map(([x, y]) => l.name === 'church' ? [x * T - 35, y * T, 48] : [x * T, y * T, 22]));   // (no scrub on the landmarks' own ground, nor on the church's steps)
  if (CLEAR) patchLampShader(); const lampLight = CLEAR && lampMapReady ? new LampLight(blds.list) : null; if (lampLight) scene.add(lampLight.light, lampLight.light.target);   // (the clear look's nights: every lamp lights what is round it)
  const plots = CLEAR && STREET_DETAIL && !(d as { away?: string }).away ? new Plots(g, bi, blds.list, roads.segs, (x, z) => g.isWet(x, z), () => false, (x, z) => lmAt.some(([a, b, r]) => Math.hypot(a - x, b - z) < r) || !!g.fort?.bare(x, z)) : null; if (plots) { scene.add(plots.group, laneArrows(d, g)); }
  for (const l of d.lm) if (l.name === 'church') for (const [x, y] of l.at) treeTrims.push(o => clearTrees(o, [x * T - 80, y * T - 16, x * T + 24, y * T + 20]));   // (none on the church's terrace and steps)
  // the scenery that never moves, placed once instead of every frame (world/freeze.ts): the stutter flying over towns
  scene.matrixAutoUpdate = false; scene.updateMatrix();   // (the scene itself never moves: else it forces all of the below to update every frame)
  freeze(treeGroup); freeze(terrain); freeze(blds.group); freeze(roads.group);
  // the pieces of Goa round this one, drawn past its edges as the child comes near them (not on a day trip)
  const nbrs = (d as { away?: string }).away ? null : new Neighbours(d.piece ?? { r: 0, c: 0 }, d.W, d.H, LIGHT, LIGHT || PACE); if (nbrs) { nbrs.home = g; scene.add(nbrs.group); freeze(nbrs.group); }   // (its blocks never move once placed)
  const inPiece = (x: number, z: number) => x >= 0 && z >= 0 && x < d.W * T && z < d.H * T;
  await loaderStep(88, 'Parking the cars, waking up the people…');

  const child = new Player({ fine: LIGHT ? 0.35 : 0.5 }); child.obj.name = 'player people'; child.obj.traverse(o => { o.receiveShadow = false; });   // (never lost in a street's shade)
  scene.add(child.obj, child.hand); const paddle = rowboat.obj.getObjectByName('paddle')!;
  const move = new Movement(g, bi, si);
  if (nbrs) move.beyond = nbrs;   // the next pieces of Goa are walked on as this one is: no edge, no loading (one Goa)
  /** The ground's height anywhere: this piece, or the rest of Goa streamed in round it. */
  const groundAt = (x: number, z: number) => (inPiece(x, z) ? null : nbrs?.groundAt(x, z)) ?? church?.at(x, z)?.deckAt?.(x, z) ?? g.groundAt(x, z);
  // start below the Church of the Immaculate Conception, where the canvas game starts
  const OX = d.ox ?? 0, OY = d.oy ?? 0;   // the old Panjim map's tile x, shifted since the map grew west to Dona Paula
  const home = !d.piece && !(d as { away?: string }).away;   // the home map (Panjim): some things are placed on it by hand
  let px = (92 + OX) * T, pz = (34 + OY) * T;
  // arriving from the next piece of Goa (?at=x,z): where, which way, at what time, with what points, and in the air?
  const arrive = (() => { const q = new URLSearchParams(location.search), a = q.get('at')?.split(',').map(Number); return a && a.length === 2 && a.every(Number.isFinite) ? { x: a[0], z: a[1], h: Number(q.get('h') ?? 0), t: Number(q.get('t') ?? NaN), pts: Number(q.get('pts') ?? 0), fly: q.get('fly'), alt: Number(q.get('alt') ?? 120) } : null; })();
  if (arrive) { px = arrive.x; pz = arrive.z; }
  // progress kept on this device (systems/save.ts); a plain visit carries on on the piece of Goa you were last on
  const saved = loadSave(), pieceK = (d as { away?: string }).away ? 'trip:' + (d as { away?: string }).away : (pieceKey() ?? '');
  if (saved?.at && !arrive && !RIDE && !/[?&](piece|map|at)=/.test(location.search) && saved.at.piece !== pieceK) {
    const u = new URL(location.href); if (saved.at.piece) u.searchParams.set('piece', saved.at.piece); u.searchParams.set('at', `${saved.at.x},${saved.at.z}`); u.searchParams.set('h', String(saved.at.h)); u.searchParams.set('t', String(saved.min)); u.searchParams.set('pts', String(saved.points));
    location.replace(u.toString()); await new Promise(() => {});   // the page goes; nothing more to do here
  }
  else if (!home && d.places.length) { px = d.places[0][1] * T; pz = d.places[0][2] * T; }   // a piece of Goa: start in its biggest town
  if (!move.free(px, pz)) for (let r = 2; r < 200 && !move.free(px, pz); r += 2) { px = (92 + OX) * T + r; }

  // the living layer of this piece (world/pieceWorld.ts): its streets' traffic, people, crowd, tasks, lamps, shops and
  // the rest. The next pieces of Goa get theirs as you near them (below); the one you are in is `cur`, and its systems
  // are the ones the game talks to (`traffic`, `people`...), in its own metres: (px - ox, pz - oz)
  const town = home ? null : townProfile(d, pieceKey() ?? (d as { away?: string }).away ?? 'goa');
  const here0 = (d as { away?: string }).away ? null : { r: d.piece?.r ?? 0, c: d.piece?.c ?? 0 };
  const W0 = new PieceWorld({ key: here0 ? `r${here0.r}c${here0.c}` : 'trip', r: here0?.r ?? 0, c: here0?.c ?? 0, d, g, segs: roads.segs, si, bi, houses: blds.list, free: (x, z) => move.free(x, z) }, 0, 0);
  const crowdOn = !location.search.includes('crowd=off');   // (?crowd=off: the streets as they were)
  { const it = W0.build({ phone: PACE, town, sx: px, sz: pz, lights: true, crowd: crowdOn, clock: () => day.min, points: () => st.points }); while (!it.next().done) { /* all at once, under the loader */ } }
  scene.add(W0.group);
  const net = W0.net, streetLife = W0.streetLife, day = W0.lamps;   // (the game's clock is the home piece's: its lamps and the day's light)
  let { traffic, signals, people, crowd, quests, areaMgr, shops, assistants, rentals, cows, bikes, pets, pumps } = W0;
  let cur = W0, ox = 0, oz = 0;
  let adoptHere = () => {}, lifeTick = () => {};   // (set below, once the rest of the game is there)
  const lives: PieceWorld[] = [W0];
  const moonPh = moonOverride() ?? moonPhase(); let moon: MoonState = moonAt(0, moonPh);   // (the real phase, from the date; ?moon=full to test)
  // the areas of Goa with their own scenery and characters (Fontainhas, Miramar...) load as the child comes near them
  const sand = beachSand(d);
  if (sand.length) d.places.push(['Miramar', sand.reduce((a, q) => a + q[0], 0) / sand.length / T, sand.reduce((a, q) => a + q[1], 0) / sand.length / T]);
  // Dona Paula lies past the map's southern edge: its land is walkable, and the pilots go there
  if (home) { shiftDP(((d.ox ?? 90) - 90) * T, (d.oy ?? 0) * T); move.extra.push(donaPaulaLand); }   // Dona Paula's jetty, out over the water (on the home map only)
  const dangerEl = document.createElement('div'); dangerEl.id = 'danger'; dangerEl.style.display = 'none';
  dangerEl.innerHTML = '<div class="arr">➤</div><div class="txt"></div>'; document.body.appendChild(dangerEl);
  const dangerArrow = dangerEl.querySelector('.arr') as HTMLElement, dangerTxt = dangerEl.querySelector('.txt') as HTMLElement;
  const dst = document.createElement('style');
  dst.textContent = `#danger{position:fixed;transform:translate(-50%,-50%);pointer-events:none;z-index:20;text-align:center;color:#fff;font:700 13px system-ui,sans-serif;text-shadow:0 1px 3px #000}
#danger .arr{font-size:34px;color:#ff2a2a;line-height:1;filter:drop-shadow(0 0 4px #000)}
#danger .txt{background:rgba(180,20,20,.85);padding:2px 7px;border-radius:8px;margin-top:2px;white-space:nowrap}
#danger.hot .arr{animation:dpulse .35s infinite alternate;font-size:44px}
#danger.hot .txt{background:#e01010}
@keyframes dpulse{from{opacity:1}to{opacity:.35}}`; document.head.appendChild(dst);
  // "I love Goa" on the riverfront: the open bank west of the Old Secretariat, where the road leaves room by the water
  if (home) {
    let best: [number, number] | null = null, bd = 1e9;
    for (let x = (60 + OX) * T; x <= (135 + OX) * T; x += 4) for (let z = OY * T; z <= (30 + OY) * T; z += 3) {
      if (g.landAt(x, z) < 0.9 || si.at(x, z) || bi.solid(x, z, 5) || g.landAt(x, z - 12) > 0.5) continue;
      if ([[-6, 0], [6, 0], [0, 3]].some(([a, b]) => si.at(x + a, z + b) || g.landAt(x + a, z + b) < 0.9)) continue;
      const dd = Math.hypot(x - (75.4 + OX) * T, z - (9.5 + OY) * T); if (dd < bd) { bd = dd; best = [x, z]; }
    }
    if (best) scene.add(buildLoveSign(best[0], g.heightAt(best[0], best[1]), best[1], 0));
  }
  await loaderStep(96, 'Almost there, patrao…');
  const map = new Minimap(d);
  if (nbrs) map.blocks = () => nbrs.pictures();   // the blocks loaded past this piece, drawn as sharp as this piece
  // the towns and villages of all Goa by name (tools/fetch_placenames.py), placed on this piece's tiles
  fetch(`${import.meta.env.BASE_URL}data/placenames.json`).then(r => r.ok ? r.json() : []).then((list: [string, number, number, number][]) => {
    const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180) / T, ky = 110540 / T;
    map.names = list.map(([n, rank, lat, lon]) => [n, rank, (lon - clon) * kx + d.W / 2, (clat - lat) * ky + d.H / 2] as [string, number, number, number]);
  }).catch(() => { /* the map without names */ });
  scene.add(buildPromenade(d, g, bi, (x, z) => { const s = si.at(x, z); return !!s && s.half > 2; }, drawnLand));   // no railing across a street
  const places2 = new Places(d, g, scene, p => hud.whisper(`Okay, ${p.name}. Follow the green light, patrao. ${p.note}`, 6));
  const rings = new SkyRings((x, z) => g.groundAt(x, z)); scene.add(rings.group);   // flying there: a ring over the place to fly through
  places2.trips = new URLSearchParams(location.search).get('map') ? [['Back to Panjim', '', 'The pilot flies you home to the city']] : [['Selaulim Dam', 'selaulim', 'Sanguem, South Goa · the dam, the lake and the spillway']];
  const passport = new Passport(places2.list.map(p => p.name)); passport.onNew = () => sfx.done();
  // things to do, on the big map
  const ACT: Record<string, [string, string]> = { 'Dona Paula': ['🛥️', 'Jet ski · Dona Paula'], 'Miramar': ['🚙', 'Stuck cars · Miramar'], 'Old Goa': ['⛪', 'Old Goa churches'], 'Kingfisher Villa': ['🏡', 'Kingfisher Villa'], 'IFFI': ['🎬', 'IFFI'], 'Fontainhas': ['🎨', 'Fontainhas lanes'], "Tito's Lane": ['🪩', "Tito's Lane · nightlife"] };
  map.activities = areaList(d).filter(a => ACT[a.name]).map(a => ({ x: a.x, z: a.z, icon: ACT[a.name][0], name: ACT[a.name][1] }));
  // what's on: events and ads as pins on the big map; pick one to zoom in, read it and be guided there
  const evCard = new EventCard(
    e => { places2.target = { name: e.title, x: e.x, z: e.z, note: '', seen: false }; map.close(); hud.whisper(`Okay, ${e.where}. Follow the green light, patrao.`, 6); },
    e => { map.close(); places2.onTravel({ name: e.where, x: e.x, z: e.z, note: '', seen: false }); },
    () => map.unzoom());
  map.onPick = e => (e ? evCard.show(e) : evCard.hide());
  // What's on is the events only (at the tourist places; samples for now); the button shows only when something is on
  // here. Shops, ads and stories keep their pins in the town itself.
  let allEv: GoaEvent[] = [];

  loadEvents(d).then(ev => { allEv = ev; const shown = ev.filter(e => e.type === 'event'); map.events = shown; places2.events = [...shown].sort((a, b) => Number(b.on) - Number(a.on) || Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz)); scene.add(buildPlaques(ev.filter(e => e.type === 'story'), (x, z) => g.heightAt(x, z), (x, z) => move.free(x, z))); });
  setupShare(document.getElementById('bShare')!);
  // What's on: one list of what is happening (events, stories, ads) and the places, nearest first
  places2.here = () => [px, pz];
  places2.net = net; places2.yAt = (x, z) => move.standY(x, z);   // the guide leads along the streets
  // What's on is one screen: the whole map with every event, story and ad pinned on it, and the list under it (beside it
  // on a wide screen). The What's on button and a tap on the minimap both open it; ✕ closes both.
  let whats = false;
  const openWhats = () => { if (whats) return; whats = true; map.stayOpen = true; document.body.classList.add('whats'); map.open(); places2.show(); };
  const closeWhats = () => { if (!whats) return; whats = false; map.stayOpen = false; document.body.classList.remove('whats'); evCard.hide(); places2.hide(); map.close(); };
  places2.onShow = e => { map.openOn(e); evCard.show(e); if (e.type === 'story') passport.give('story'); };
  places2.onFocus = (x, z) => { evCard.hide(); map.focus(x, z); };
  places2.onHide = () => closeWhats();
  map.onOpen = () => { if (!whats) map.focus(px, pz, 110); }; map.onClose = () => closeWhats();
  // your own waypoint: tap an empty spot on the big map, then follow the green light (tap the pin again to take it off)
  map.onWaypoint = at => {
    if (!at) { if (places2.target?.name === 'Waypoint') places2.target = null; hud.whisper('Waypoint off, patrao.', 2); return; }
    places2.target = { name: 'Waypoint', x: at[0], z: at[1], note: '', seen: false };
    hud.whisper(`Waypoint set near ${nearestPlace(at[0], at[1])}. Close the map and follow the green light, patrao.`, 5, true);
  };
  // which town the child is in: the nearest of the towns on the map
  const TOWNS: Record<string, string> = { 'Panaji': 'Panjim', 'Church Square': 'Panjim', 'Fontainhas': 'Panjim', 'Panjim Bazaar': 'Panjim', 'Campal': 'Panjim', 'Altinho': 'Panjim', 'Patto': 'Panjim', 'Miramar': 'Miramar', 'Caranzalem': 'Caranzalem', 'Dona Paula': 'Dona Paula', 'Taleigao': 'Taleigao', 'Goa University': 'Taleigao', 'Old Goa': 'Old Goa', 'Sinquerim': 'Sinquerim', 'Fort Aguada': 'Sinquerim', 'Kingfisher Villa': 'Sinquerim', 'Ribandar': 'Ribandar', 'Betim': 'Betim', 'Porvorim': 'Porvorim', "Tito's Lane": 'Baga' };
  const townAnchors = [...d.places.filter(q => TOWNS[q[0]]).map(q => ({ t: TOWNS[q[0]], x: q[1] * T, z: q[2] * T })), ...beachesOn(d).map(b => ({ t: b.name, x: b.x, z: b.z }))];
  const shopNamed = new Set(shops.list.map(sh => sh.was));   // never a business's name as the town
  if (!home) townAnchors.push(...d.places.filter(q => !shopNamed.has(q[0])).slice(0, 40).map(q => ({ t: q[0], x: q[1] * T, z: q[2] * T })));   // a piece of Goa: its own towns and villages (the biggest first)
  const townEl = document.getElementById('town')!;
  for (const id of ['mapBtn', 'town']) document.getElementById(id)!.addEventListener('click', e => { (e.currentTarget as HTMLElement).blur(); if (!map.isBig) { map.focus(px, pz, 110); } });
  setInterval(() => { if (!inPiece(px, pz) && nbrs) { const n = nbrs.placeNear(px, pz) || nbrs.pieceAt(px, pz)?.p.name || ''; map.town = n; if (townEl.textContent !== n) townEl.textContent = n; return; } let best = '', bd = 1e9; for (const a of townAnchors) { const dd = Math.hypot(a.x - px, a.z - pz); if (dd < bd) { bd = dd; best = a.t; } } if (bd > 2500) { let nd = 1e9; for (const q of d.places) { if (shopNamed.has(q[0])) continue; const dd = Math.hypot(q[1] * T - px, q[2] * T - pz); if (dd < nd) { nd = dd; best = q[0]; } } } map.town = best; if (townEl.textContent !== best) townEl.textContent = best; }, 1000);
  document.getElementById('bWhat')!.addEventListener('click', e => { (e.currentTarget as HTMLElement).blur(); if (whats) closeWhats(); else openWhats(); });
  document.getElementById('bPass')!.addEventListener('click', e => { (e.currentTarget as HTMLElement).blur(); passport.toggle(); });
  // Discover: themes of places to find (waterfalls and lakes first), glowing drops on this map, stamps in the passport
  const disc = new Discover(d, g); scene.add(disc.group); disc.here = () => [px, pz];
  disc.onGuide = p => { places2.target = { name: p.name, x: p.x, z: p.z, note: '', seen: false }; hud.whisper(`Okay, ${p.name}. Follow the green light, patrao.`, 6); };
  disc.onGo = p => places2.onTravel({ name: p.name, x: p.x, z: p.z, note: '', seen: false });
  disc.onFound = p => { st.points += 10; passport.give(disc.stampId(p)); };
  const rail = new Railways(d, g); scene.add(rail.group); const railReady = rail.load(); rail.outside = (x, z) => nbrs?.groundAt(x, z) ?? null;   // the Konkan and the ghat line, and their trains
  const spray = new FallSpray(g); scene.add(spray.group);   // the mist off each waterfall's pool (its white water is on the ground)
  disc.loadAll().then(ths => {   // the Goa trail: each theme's places here are stamps, and pins on the big map
    for (const th of ths) for (const p of th.places) if (p.here && p.kind === 'fall') spray.add(p.x, p.z);
    spray.update(0, px, pz, 2500);   // (arriving at a big fall: its parts are fetched under the loader)
    // every other named church, chapel, temple and mosque here, on the maps (those already in the trail are shown as such)
    fetch(`${import.meta.env.BASE_URL}data/worship.json`).then(r => r.ok ? r.json() : null).then((wj: { places: [string, string, number, number][] } | null) => {
      if (!wj) return;
      const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540, known = map.activities;
      const ICON: Record<string, string> = { c: '⛪', h: '🛕', m: '🕌', o: '🙏' };
      map.worship = wj.places.map(([name, rel, la, lo]) => ({ name, icon: ICON[rel] ?? '🙏', x: (lo - clon) * kx + d.W * T / 2, z: (clat - la) * ky + d.H * T / 2 }))
        .filter(w => w.x > 0 && w.z > 0 && w.x < d.W * T && w.z < d.H * T && !known.some(a => Math.hypot(a.x - w.x, a.z - w.z) < 80));
      happenings.replan();   // today's weddings, feasts and zatras need these churches and temples
    }).catch(() => { /* no list: the trail's places only */ });
    spray.clearTrees(treeGroup); treeTrims.push(o => spray.clearTrees(o));   // bare rock down the big falls
    for (const th of ths) { const here = th.places.filter(p => p.here); passport.addTheme(th.title, here.map(p => ({ id: disc.stampId(p), name: p.name, icon: th.icon }))); map.activities = [...map.activities, ...here.map(p => ({ x: p.x, z: p.z, icon: th.icon, name: p.name }))]; }
    if (saved) { for (const id of saved.finds) disc.restore(id); for (const id of saved.stamps) passport.restore(id); }
  });
  document.getElementById('bDisc')!.addEventListener('click', e => { (e.currentTarget as HTMLElement).blur(); passport.close(); disc.toggle(); });
  const mapX = document.getElementById('mapX')!; mapX.addEventListener('click', () => { if (whats) closeWhats(); else map.close(); });
  setInterval(() => { mapX.style.display = map.isBig && !whats ? 'block' : 'none'; }, 200);
  // the car you drive is car-sized: its four corners must be on open ground and its body clear of trees, posts and other
  // cars; a hit at an angle slides along, as walking does
  let shake = 0;
  /** The scooter's and the car's controls: W or a held finger to go, S or a finger slid down to brake, A/D or a slide to steer. */
  let tooted = false;
  const saddle = () => {
    const f = input.held(), ax = (input.has('d') || input.has('arrowright') ? 1 : 0) - (input.has('a') || input.has('arrowleft') ? 1 : 0), dead = (v: number, n: number) => Math.sign(v) * Math.max(0, Math.abs(v) - n);
    const stop = f ? Math.max(0, Math.min(1, (f.dy - 50) / 50)) : input.has('s') || input.has('arrowdown') || input.has(' ') ? 1 : 0;
    return { f, stop, go: stop ? 0 : f ? 1 : input.has('w') || input.has('arrowup') ? 1 : 0, steer: f ? Math.max(-1, Math.min(1, dead(f.dx, 10) / 85)) : ax };
  };
  const carStep = (x: number, z: number, dx: number, dz: number): [number, number] => {
    const c = drive.riding, h = c ? c.h : Math.atan2(dz, dx), hx = Math.cos(h), hz = Math.sin(h);
    const ok = (X: number, Z: number) => {
      for (const [a, b] of [[3, 1.2], [3, -1.2], [-3, 1.2], [-3, -1.2], [3.4, 0]].map(q => [q[0] * CAR_K, q[1] * CAR_K])) if (!move.free(X + hx * a - hz * b, Z + hz * a + hx * b)) return false;
      for (const k of carCircles(X, Z, h, 7 * CAR_K, 1.35 * CAR_K)) if (move.obs?.hit(k.x, k.z, k.r, c ?? undefined, move.alive, move.me?.up)) return false;
      return true;
    };
    if (!ok(x, z)) return [x + dx, z + dz];   // already wedged in (just got in beside a wall): let it drive out
    if (ok(x + dx, z + dz)) return [x + dx, z + dz];
    for (const a of [0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) { const cs = Math.cos(a), sn = Math.sin(a), mx = (dx * cs - dz * sn) * cs, mz = (dx * sn + dz * cs) * cs; if (ok(x + mx, z + mz)) return [x + mx, z + mz]; }
    return [x, z];
  };
  const drive = new Drive(net, (x, z) => g.heightAt(x, z), (x, z) => move.free(x, z), streetLife.parked); scene.add(drive.group);
  const boats = new Boats(g, d.casinos ?? []); scene.add(boats.group);

  const rig = new CameraRig(), input = new Input(renderer.domElement), hud = new Hud();
  const st = { points: 0, lamp: true };
  let knockX = 0, knockZ = 0, hurtT = 0;
  // whoever answers: their words in a speech bubble over their head (when there is one to point at), else the box
  const say = (m: string, secs: number, at?: { x: number; z: number; y?: number }) => { if (at) bubbles.speak(at.x, (at.y ?? groundAt(at.x, at.z)) + 3.4, at.z, m, secs); else hud.whisper(m, secs, true); };
  /** Someone in the current piece (its metres), where they stand in the game's. */
  const G = <P extends { x: number; z: number }>(o: P) => ({ x: o.x + ox, z: o.z + oz });
  const talk = (at?: { x: number; z: number }) => {
    adoptHere();   // (talking to the next piece's people: it is the one you are in now)
    const lx = px - ox, lz = pz - oz;   // (the current piece's metres)
    const said = areaMgr.talk(lx, lz); if (said) { say(said, 9, at); guide.did('talk'); return; }
    const giver = quests.giverNear(lx, lz); if (giver) { say(quests.accept(giver), 10, at); sfx.pick(); guide.did('talk'); return; }   // tasks start only when you ask
    const tt = assistants.near(lx, lz); if (tt) { say(assistants.talk(tt), 6, at ?? G(tt)); passport.give('assistant'); return; }
    const pet = pets.near(lx, lz, 2.5) ?? (people.near(lx, lz) ? null : pets.near(lx, lz));
    if (pet) { const m = pets.feed(pet); hud.whisper(m, 7, true); guide.did('feed'); if (pets.mine === pet && pet.fed === 3) { sfx.done(); sfx.bark(); passport.give('dog'); } else sfx.pick(); return; }
    const p = people.near(lx, lz);
    if (p) { say(people.talk(lx, lz, quests.target), 7, at ?? G(p)); guide.did('talk'); sfx.pick(); return; }
    const c = crowd.talk(lx, lz);
    if (c) { say(c.line, 6, G(c)); guide.did('talk'); sfx.pick(); }
    else hud.whisper('Nobody here to ask, patrao. Go near someone and ask.');
  };
  // tap a bubble: the child walks over, then does it
  let walkTo: { x: number; z: number; then: () => void } | null = null;
  const bubbles = new Bubbles(), guide = new Guide();
  // the little plane: take off from anywhere, fly over Goa, land wherever there is open ground
  const plane = new Plane(); scene.add(plane.obj, plane.pool); const banners = new BannerPlanes(LIGHT || matchMedia('(pointer: coarse)').matches); scene.add(banners.group);   // (the invitation, towed across the sky while you fly)
  const flyBtn = document.getElementById('bFly')!;
  const shopNames = new Set(shops.list.map(sh => sh.was));   // no business names in what the game says (places and areas only)
  const nearestPlace = (x: number, z: number) => { if (!inPiece(x, z) && nbrs) return nbrs.placeNear(x, z) || nbrs.pieceAt(x, z)?.p.name || 'here'; let best = 'here', bd = 1e9; for (const q of d.places) { if (shopNames.has(q[0])) continue; const dd = Math.hypot(q[1] * T - x, q[2] * T - z); if (dd < bd) { bd = dd; best = q[0]; } } return best; };
  plane.onLanded = (x, z) => {
    // (landed on another piece of Goa: it is all one Goa now, so you simply walk on from there)
    px = x; pz = z; child.obj.visible = true; rig.groundView(); flyBtn.textContent = '✈ Fly'; sfx.done(); document.body.classList.remove('flying');
    blds.lazy.ensure(px, pz, 700); (terrain.userData.lazy as LazyChunks).ensure(px, pz, 1500); roads.lazy.ensure(px, pz, 1500);
    hud.whisper(`Landed near ${nearestPlace(px, pz)}! The pilot waves bye-bye. "Next time pay for petrol, patrao."`, 5, true);
  };
  const fly = () => {
    if (plane.flying) { plane.land(); hud.whisper('Coming down! Find a field or a road under you, patrao.', 3); return; }
    if (map.isBig) return;
    if (drive.riding) { drive.park(); }
    if (bikes.riding) bikes.park(px - ox, pz - oz);
    if (traffic.riding) traffic.hopOff(); jeeps.riding = null;
    walkTo = null; child.obj.visible = false;
    plane.takeOff(px, pz, move.standY(px, pz), child.heading); rig.flyView(); flyBtn.textContent = '🛬 Land'; passport.give('fly'); document.body.classList.add('flying');
    hud.whisper('Up we go! Stick left and right to turn, up to climb, down to dive; scroll or pinch to go higher or lower. Go high for the whole taluka! Land comes down anywhere.', 8, true);
  };
  bubbles.onTap = () => unlockAudio();
  // (?ride=1) the scooter ride on 18th June Road, a test: the dressed street and the scooter, loaded only then
  let scoot: Scooter | null = null, scoots: Scooter[] = [], horn: Horn | null = null, hornDown = false, rideRain: RideRain | null = null, kerbed: { x: number; z: number }[] = []; const viewBtn = document.createElement('button'), hornBtn = document.createElement('button');
  const rideOff = () => { if (!scoot?.on) return; look.riding(false); child.ride(null); horn?.release(); horn = null; scoot.dismount(); eye.on = false; viewBtn.style.display = hornBtn.style.display = 'none'; document.body.classList.remove('scoot'); const c = rig.camera; c.fov = 32; c.near = 1; c.up.set(0, 1, 0); c.updateProjectionMatrix(); child.obj.visible = true; rig.reset(); for (const o of [2, -2]) { const x = scoot.x - Math.sin(scoot.h) * o, z = scoot.z + Math.cos(scoot.h) * o; if (move.free(x, z)) { px = x; pz = z; break; } } };
  const rideOn = () => { if (!scoot) return; walkTo = null; scoot.mount(); scoot.seen(0); child.ride(scoot.model); eye.on = true; look.riding(true); pace?.fresh(); viewBtn.style.display = hornBtn.style.display = 'block'; document.body.classList.add('scoot'); rig.aim(40, null, null); hud.whisper(LIGHT || matchMedia('(pointer: coarse)').matches ? 'Hold anywhere to go, slide to steer, slide down to brake.' : 'W to go, S to brake, A/D to lean into the turns. V for the view from behind.', 6); };
  let hornKit!: typeof import('./entities/scooters/horns'); let pace: Pace | null = null;   // (30 frames a second at least: world/pace.ts; made at the end)
  let rideStart: (() => void) | null = null;
  const rideView = () => { if (scoot?.on) scoot.first = !scoot.first; else if (seat?.on) seat.swap(); };
  // (with the ride) a car is driven from its driver's seat, as the scooter is ridden from the saddle
  let seat: import('./entities/cockpit').Seat | null = null;
  const seatOn = () => { const c = drive.riding; if (!seat || !c) return; walkTo = null; seat.enter(c.obj, SPECS[c.model], c.col, c.h); eye.on = true; look.riding(true); pace?.fresh(); viewBtn.style.display = hornBtn.style.display = 'block'; document.body.classList.add('scoot', 'incar'); rig.aim(40, null, null); hud.whisper(LIGHT || matchMedia('(pointer: coarse)').matches ? 'Hold anywhere to go, slide to steer, slide down to brake.' : 'W to go, S to brake, A/D to steer, H for the horn. V for the view from behind.', 6); };
  const seatOff = () => { if (!seat?.on) return; seat.leave(); look.riding(false); eye.on = false; viewBtn.style.display = hornBtn.style.display = 'none'; document.body.classList.remove('scoot', 'incar'); const c = rig.camera; c.fov = 32; c.near = 1; c.up.set(0, 1, 0); c.updateProjectionMatrix(); rig.reset(); };
  // a scooter: the realistic ride, at this spot and hour (systems/realRide.ts), or on in the town as it is
  let ridden: import('./entities/bikes').Bike | null = null;
  const RX = (d.piece?.c ?? 0) * d.W * T, RZ = -(d.piece?.r ?? 0) * d.H * T;   // (this piece's place on the home map, which the ride goes by)
  const realRide = !(d as { away?: string }).away && !RIDE ? new RealRide((o, riding) => {
    o = { ...o, x: o.x - RX, z: o.z - RZ };
    if (!inPiece(o.x, o.z) && (!nbrs || nbrs.groundAt(o.x, o.z) === null)) {   // (ridden far off into another piece of Goa: the town there opens)
      const nb = pieces.find(p => { const x = o.x + RX - p.c * d.W * T, z = o.z + RZ + p.r * d.H * T; return x >= 0 && z >= 0 && x < d.W * T && z < d.H * T; });
      if (nb) { child.heading = o.h; day.min = o.min; if (travelTo(nb, o.x + RX - nb.c * d.W * T, o.z + RZ + nb.r * d.H * T, false, riding)) return; }
    }
    px = o.x; pz = o.z; child.heading = o.h; day.min = o.min; walkTo = null; move.track(px, pz, true);
    if (!inPiece(px, pz)) adoptHere();   // (just over into the next piece, which is here already)
    let x = o.x, z = o.z; for (let r = 0; r < 60 && !move.clear(x, z); r += 0.7) { x = o.x + Math.cos(r * 2.4) * r * 0.4; z = o.z + Math.sin(r * 2.4) * r * 0.4; }   // (the nearest open ground)
    px = x; pz = z; move.track(px, pz, true); if (o.car && ridden === null) { hud.whisper('Parked. Pull the handbrake, patrao.', 3); if (!riding) return; } if (riding) { mountIn3D(); return; } if (ridden && cur === W0 && inPiece(px, pz)) { bikes.mount(ridden); bikes.follow(o.x, o.z, o.h, performance.now() / 1000, (X, Z) => move.standY(X, Z)); bikes.park(o.x, o.z); } ridden = null;
    hud.whisper('Parked. Keys in your pocket, patrao.', 3);
  }, () => { ridden = null; hud.whisper('No road to ride just here, patrao. Try nearer a street.', 4); }, on => {   // (a phone has not the room for both: the town's pictures go, and are made again)
    if (!PACE) return; if (on) renderer.forceContextLoss(); else { renderer.forceContextRestore(); renderer.shadowMap.needsUpdate = true; }
  }) : null;
  const mountIn3D = () => { bikes.mount(ridden ?? bikes.own(px - ox, pz - oz)); ridden = null; hud.whisper(matchMedia('(pointer: coarse)').matches ? 'Vroom! Push the stick to ride. Go slow near the church, patrao.' : 'Vroom! W A S D to ride, F to get off. Go slow near the church, patrao.', 4); };
  const askRide = () => realRide!.ask(() => startReal(), () => startReal(true), mountIn3D);
  const startReal = (car = false) => { realRide!.open({ x: px + RX, z: pz + RZ, h: child.heading, min: day.min, car }, rain.on ? 'monsoon' : 'clear'); };
  const lift = () => {
    if (scoot?.on) { rideOff(); hud.whisper('Parked. Keys in your pocket, patrao.', 3); return; }
    if (scoot?.near(px, pz) && !drive.riding && !traffic.riding && !bikes.riding) { rideOn(); return; }
    if (jeeps.riding) { jeeps.off(); return; }
    adoptHere();   // (a lift from the next piece's traffic: it is the one you are in now)
    if (drive.riding) { drive.lights(0); const o = drive.park(); if (o && move.free(o.x, o.z)) { px = o.x; pz = o.z; } child.obj.visible = true; pets.hopOut(px - ox, pz - oz); hud.whisper('Parked. Pull the handbrake, patrao, this is Goa, everything rolls downhill.', 3); return; }
    const car = traffic.riding || bikes.riding ? null : drive.near(px, pz);
    if (car) { const cc = drive.enter(car); passport.give('drive'); guide.did('drive'); rig.driveView(); child.obj.visible = false; if (seat) { seatOn(); return; } hud.whisper(cc.taxi ? 'Taxi uncle is having tea, he says take it, bring it back full tank! W to go, S to brake, A/D to steer, H to honk.' : 'Keys in the ignition! W to go, S to brake, A/D to steer, H to honk. Drive slow, no?', 6); return; }
    if (bikes.riding) { bikes.park(px - ox, pz - oz); hud.whisper('Parked. Lock it, no? Somebody will take it otherwise.', 2); return; }
    const bk = traffic.riding ? null : bikes.near(px - ox, pz - oz);
    if (bk?.kind === 'scooter' && realRide?.covers(px + RX, pz + RZ)) { ridden = bk; askRide(); return; }
    if (bk) { bikes.mount(bk); hud.whisper(bk.kind === 'scooter' ? 'Vroom! Keys were in it only. Go slow near the church, men.' : 'Tring tring! Pedal, patrao, pedal!', 3); return; }
    if (traffic.riding) { const o = traffic.hopOff(); if (o && move.free(o.x + ox, o.z + oz)) { px = o.x + ox; pz = o.z + oz; } else if (cur === W0) { px = Math.max(T * 1.5, Math.min((d.W - 1.5) * T, px)); pz = Math.max(T * 1.5, Math.min((d.H - 1.5) * T, pz)); } }
    else if (takeJeep()) return;
    else if (!traffic.hopOn(px - ox, pz - oz)) hud.whisper('No vehicle near. Stand beside the road and wait for a pilot.', 3);
  };
  // the keys, all of them, on a card (⌨ Keys at the bottom, or K)
  const keysEl = document.getElementById('keys')!;
  document.getElementById('help')!.addEventListener('click', e => { (e.currentTarget as HTMLElement).blur(); keysEl.classList.toggle('open'); });
  keysEl.addEventListener('click', e => { if (e.target === keysEl || (e.target as Element).closest('.x')) keysEl.classList.remove('open'); });
  input.onKey = k => {
    unlockAudio();
    if (k === '[' || k === 'pagedown') rig.tiltBy(-0.1);
    if (k === ']' || k === 'pageup') rig.tiltBy(0.1);
    if (k === 'n') day.min = day.night ? 7 * 60 : 19 * 60 + 30;
    if (k === 't') talk();
    if (k === 'j') passport.toggle();
    if (k === 'c') { if (photo.on) photo.close(); else photo.open(); }
    if (k === 'f') { if (!plane.flying) lift(); }
    if (k === 'y') fly();
    if (k === 'l') st.lamp = !st.lamp;
    if (k === 'p') document.getElementById('bWhat')!.click();
    if (k === '0' || k === 'home') rig.reset();
    if (k === 'm') document.getElementById('map')!.click();
    if (k === 'h' && drive.riding && !seat?.on) sfx.honk();
    if (k === 'v') rideView();
    if (k === 'k') keysEl.classList.toggle('open');
    if (k === 'escape') closeTop();
  };
  for (const ev of ['pointerdown', 'pointerup', 'touchend']) addEventListener(ev, unlockAudio, { passive: true });   // (phones only let sound start as the finger lifts)
  const onTraffic = (kind: string, text: string) => {
    if (plane.flying) return;   // the street's honks and bumps are not heard up there
    if (kind === 'honk') { if (Math.random() < 0.5) sfx.honk(); return; }
    if (kind === 'crash') sfx.crash();
    if (text) hud.whisper(text, 4);
  };
  /** A piece's living layer joins the game: its traffic's honks, its rental cars' warnings, its areas' look and people. */
  const hookWorld = (w: PieceWorld) => {
    w.traffic.onEvent = (k, t) => { if (w === cur) onTraffic(k, t); };
    w.rentals.onWarn = m => { if (w !== cur) return; hud.whisper(m, 3, true); sfx.honk(); };
    w.areaMgr.onLoaded = (name, grp, inst, first) => {
      if (name === 'Fontainhas') toonify(grp, [], () => true); else toonify(grp, [grp], () => false);   // the cartoon look, ink outlines as before
      if (first && inst.cast?.length) w.people.add(inst.cast);   // the area's own people move into town
    };
  };
  hookWorld(W0);
  for (const sel of ['.btns', '.act', '#audioBtns']) document.querySelector(sel)?.addEventListener('contextmenu', e => e.preventDefault());   // a long press on a button is not a copy menu
  const btn = (id: string, f: () => void) => document.getElementById(id)!.addEventListener('click', e => { (e.currentTarget as HTMLElement).blur(); unlockAudio(); f(); });
  // the turn buttons turn the view for as long as they are held (and work while the other thumb walks)
  for (const [id, dir] of [['bL', -1], ['bR', 1]] as [string, number][]) {
    const b = document.getElementById(id)!;
    b.addEventListener('pointerdown', e => { e.preventDefault(); input.btnTurn = dir; b.setPointerCapture(e.pointerId); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { input.btnTurn = 0; });
  }
  const zoomOrClimb = (steps: number) => { if (plane.flying) plane.above = Math.max(35, Math.min(3000, plane.above * Math.pow(0.8, steps))); else rig.zoom(steps); };   // flying: scroll, pinch and + − take the plane down and up
  btn('bIn', () => zoomOrClimb(2)); btn('bOut', () => zoomOrClimb(-2));
  { const b = document.getElementById('bBoost')!;   // flying: hold to go twice as fast
    b.addEventListener('pointerdown', e => { e.preventDefault(); input.btnBoost = true; b.setPointerCapture(e.pointerId); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { input.btnBoost = false; }); }
  btn('bHome', () => rig.reset()); btn('bTiltD', () => rig.tiltBy(-0.12)); btn('bTiltU', () => rig.tiltBy(0.12));
  if (realRide) {   // your own scooter, wherever you stand
    const b = document.createElement('button'); b.id = 'bReal'; b.textContent = '🛵 Ride'; b.title = 'Ride a scooter, close up'; b.style.display = 'none'; document.querySelector('.act')!.prepend(b);
    b.addEventListener('click', () => { b.blur(); if (plane.flying || traffic.riding) return; if (drive.riding && !REAL) return; if (drive.riding) { ridden = null; const c = drive.riding; if (seat?.on) seatOff(); drive.lights(0); drive.park(); child.obj.visible = true; px = c.x; pz = c.z; child.heading = c.h; startReal(true); return; } if (!bikes.riding) { ridden = null; askRide(); } else { ridden = bikes.riding; bikes.park(px - ox, pz - oz); startReal(); } });
    setInterval(() => { const show = !above.on && !plane.flying && !traffic.riding && bikes.riding?.kind !== 'cycle' && realRide.covers(px + RX, pz + RZ) && (REAL || !(bikes.riding || drive.riding)), t = bikes.riding || drive.riding ? '✨ Realistic' : '🛵 Ride'; b.style.display = show ? '' : 'none'; if (b.textContent !== t) b.textContent = t; }, 500);
  }
  btn('bTalk', () => { if (!plane.flying) talk(); }); btn('bLift', () => { if (!plane.flying) lift(); }); btn('bFly', fly);
  // My Goa trip: tokens on the big map, the km of each leg and the total (ui/itinerary.ts)
  const trip = new Itinerary(d, net, map);
  trip.trail = () => disc.themes.flatMap(t => t.places); trip.say = m => hud.whisper(m, 6, true);
  trip.onOpen = () => { closeWhats(); disc.close(); disc.hideCard(); passport.close(); };
  if (trip.ok) {
    disc.onTrip = p => trip.addPlace(p);
    const tb = document.createElement('button'); tb.id = 'bTrip'; tb.className = 'opt'; tb.textContent = '🗺️ Trip'; document.getElementById('bShare')!.before(tb);
    btn('bTrip', () => trip.open(px, pz));
  }
  // the detail setting, High or Light (world/look.ts): kept on this device; the game reloads where you are to change it
  {
    const qb = document.createElement('button'); qb.id = 'bDetail';   // beside sound and music: a setting, not an action
    qb.textContent = QUALITY === 'high' ? 'HD' : 'LT'; qb.style.font = '700 12px Mukta, system-ui, sans-serif';
    qb.title = qb.ariaLabel = QUALITY === 'high' ? 'Detail: High. Tap for Light (plainer towns, easier on the phone)' : 'Detail: Light. Tap for High (the close-up detail of the old towns)';
    document.getElementById('audioBtns')!.append(qb);
    qb.addEventListener('click', () => {
      saveQuality(QUALITY === 'high' ? 'light' : 'high'); persist();
      const u = new URL(location.href); for (const k of ['detail', 'piece', 'at', 'h', 't', 'pts', 'fly', 'alt']) u.searchParams.delete(k); u.searchParams.set('play', '');
      hud.whisper(QUALITY === 'high' ? 'Light it is, patrao. One moment…' : 'High it is, patrao. One moment…', 3, true);
      setTimeout(() => { location.href = u.toString(); }, 300);
    });
  }
  // ⋯ on phones: the rest of the buttons; picking one folds them away again
  btn('bMore', () => document.body.classList.toggle('more'));
  for (const b of document.querySelectorAll('.act .opt')) b.addEventListener('click', () => document.body.classList.remove('more'));
  addEventListener('pointerdown', e => { if (document.body.classList.contains('more') && !(e.target as Element).closest?.('.act .opt, #bMore')) document.body.classList.remove('more'); }, true);   // a tap anywhere else folds it away
  // photo mode: a postcard to keep or share
  loadTalukas(); backCloses();
  let goldenWas: [number, number] | null = null;
  const photo = new PhotoMode({ canvas: renderer.domElement, render: () => look.render(), town: () => { const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540; return talukaTown(clat - (pz - d.H * T / 2) / ky, clon + (px - d.W * T / 2) / kx); }, turn: r => rig.turn(r), zoom: s => rig.zoom(s),
    me: on => { child.obj.visible = on && !drive.riding && !plane.flying; plane.obj.visible = on && plane.flying; }, onShot: () => passport.give('photo'),
    tilt: on => look.tiltShift(on), tiltOn: () => look.tiltOn, aerial: on => rig.aerial(on),
    // golden hour: the sun low in the west at ten to six, held there while the camera is open; then the day's own time
    golden: on => { if (on) { goldenWas = [day.min, day.rate]; day.min = 1065; day.rate = 0; } else if (goldenWas) { [day.min, day.rate] = goldenWas; goldenWas = null; } look.golden(on); },
    // the shot itself: drawn at about 2160 pixels on the long side (shrunk to the postcard's 1080, so every edge is smooth)
    hiRes: on => {
      const w = app.clientWidth, h = app.clientHeight;
      if (on) { const pr = Math.min(4, Math.max(renderer.getPixelRatio(), 2160 / Math.max(w, h, 1))); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); look.shoot(true, pr); }
      else { renderer.setPixelRatio(pixelMode ? pixelPR() : basePR); look.shoot(false); resize(); }
    } });
  btn('bPhoto', () => photo.open());
  // food of Goa: from the poder, the bhaji stall, the shacks, the beach aunties and the cafés (a passport collection)
  passport.addTheme('Food of Goa', FOODS.map(f => ({ id: 'food:' + f.id, name: f.name, icon: f.icon })));
  let ate = 0;
  const eat = (what: string, who: string) => {
    const menu = foodOf(what); if (!menu.length) return;
    const f = menu[ate++ % menu.length];
    hud.whisper(`${f.icon} ${f.name}${who ? ` from ${who}` : ''}: ${f.line}`, 7, true); sfx.pick(); passport.give('food:' + f.id);
  };
  // the river ferries: each boat runs its real route; wait at a ramp and ride across
  const ferries = new Ferries(); scene.add(ferries.group); ferries.load(d, T, (x, z, not) => { let best = 'the other bank', bd = 1e9; for (const q of d.places) { if (q[0] === not || shopNames.has(q[0]) || /setu|ponte|bridge|church|temple|chapel|market|road|circle|stand|ferry/i.test(q[0])) continue; const dd = Math.hypot(q[1] * T - x, q[2] * T - z); if (dd < bd) { bd = dd; best = q[0]; } } return best; });
  ferries.onBoard = f => { if (bikes.riding) bikes.park(px - ox, pz - oz); if (drive.riding) { drive.park(); child.obj.visible = true; } passport.give('ferry'); sfx.honk(); hud.whisper(`All aboard the ${f.name}! Free for people on foot, patrao. Hold the railing.`, 6, true); };
  ferries.onLanded = (x, z) => { for (let r = 0; r < 80; r += 3) for (let a = 0; a < 6.28; a += r ? 3 / r : 7) { const qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r; if (move.free(qx, qz) && !g.isWet(qx, qz)) { px = qx; pz = qz; hud.whisper('Across the river! Mind the step, patrao.', 4, true); return; } } };
  // the jeeps from Collem to Dudhsagar, on the real forest road and through its fords (world/jeeps.ts)
  const jungleHere = inJungle(d);
  // the full trees' ring: `treeFar` metres, its middle, and where the bottom of the screen meets the ground (the nearest
  // ground in view): the ring runs from there to the child and on past it (in flight the camera trails hundreds of metres
  // behind and above the plane, looking down at it); the far canopies start past the plane, small on screen
  let outT = 0, outGoal = 1e9, landIn = 1e9; let ringFar = 0, ringGoal = 0; const foldAt = new THREE.Vector3();
  const treeRing = (treeFar: number) => {
    if (g.glen?.temple && !g.patch && treeFar && !plane.flying && !above.on && rig.span < 150 && jungleHere(px, pz)) return { bx: px, bz: pz, tcx: px, tcz: pz, treeR: treeFar };   // (round you, whichever way you look: turning the view changes no tree)
    const cam = rig.camera.position; bottomRay.set(0, -0.9, 0.5).unproject(rig.camera).sub(cam).normalize();
    const gyc = groundAt(px, pz), tb = bottomRay.y < -0.03 ? Math.min(3000, (cam.y - gyc) / -bottomRay.y) : 0;
    const bx = cam.x + bottomRay.x * tb, bz = cam.z + bottomRay.z * tb, half = hyp(px - bx, pz - bz) / 2;
    return { bx, bz, tcx: (bx + px) / 2, tcz: (bz + pz) / 2, treeR: treeFar ? Math.min(!plane.flying && jungleHere(px, pz) ? 700 : treeFar * (LIGHT ? 1.6 : 1.15), Math.max(treeFar, half + 220)) : 0 };
  };
  const jeeps = new Jeeps((x, z) => inPiece(x, z) ? g.groundAt(x, z) : nbrs?.groundAt(x, z) ?? null); scene.add(jeeps.group); jeeps.load(d);
  jeeps.onSay = l => hud.whisper(l, 5, true);
  jeeps.onOff = (x, z, end) => { child.obj.visible = true; for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += r ? 2 / r : 7) { const qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r; if (move.free(qx, qz)) { px = qx; pz = qz; hud.whisper(end === 1 ? 'Dudhsagar! The falls are a short walk from here, up the river.' : end === 0 ? 'Back in Collem. Your bones will remember that road, patrao.' : 'Down you get. The jeeps pass here all day.', 6, true); return; } } };
  const takeJeep = () => { const j = jeeps.near(px, pz); if (!j) return false; if (bikes.riding) bikes.park(px - ox, pz - oz); jeeps.board(j); rig.driveView(); child.obj.visible = false; hud.whisper('In the jeep! Ten kilometres of forest road, and four times through water. Press Lift to get down.', 7, true); return true; };
  // the monsoon: rain from June to September, or any time with ☔
  const rain = new Rain(); scene.add(rain.obj);
  // Goa's weather by its seasons (systems/weather.ts): the monsoon's rain and storms, the clouds, the wind, the morning
  // mist and the spring haze, the same for everyone at the same hour; the ☔ button still makes it rain (or stop)
  const weather = new Weather(); let rainByHand = false;
  // storms (world/storm.ts): dark banks and rain shafts on the horizon when it rains; in a storm, lightning and thunder
  const storm = new Storm(PACE), stormTest = location.search.includes('storm=1'); let stormWas = false, gDay = 0, gLast = 0;
  const clouds = new Clouds(), birds = new Birds(d, g), trawlers = new Trawlers(d, g);
  scene.add(birds.group, trawlers.group, clouds.mesh);
  // happenings: the day's catch, weddings, feasts, zatras, football, dolphins (systems/happenings.ts), planned each game
  // day from the real churches, temples and beaches of this map
  const happenings = new Happenings(d, g, c => people.build(c), () => [...map.activities, ...map.worship]
    .filter(a => a.icon === '⛪' || a.icon === '🛕').map(a => ({ x: a.x, z: a.z, name: a.name, kind: a.icon === '⛪' ? 'church' as const : 'temple' as const })));
  happenings.say = t => hud.whisper(t, 7, true); scene.add(happenings.group);
  const bow = rainbow(); scene.add(bow); let bowT = 0, wasRaining = false, hDay = -1, hLastMin = 0, liveT = 0;
  const applyWeather = () => { const w = weather.now; if (!rainByHand) rain.set(weather.raining); clouds.cover = w.cloud; clouds.wind = w.wind; clouds.windTo = w.windTo; clouds.heavy = weather.raining ? 1 : w.cloud > 0.8 ? 0.4 : 0; };
  weather.onChange = applyWeather; applyWeather(); weather.start();
  if (stormTest) { rainByHand = true; rain.set(true); }
  void monsoon;
  btn('bRain', () => { rainByHand = true; rain.set(!rain.on); hud.whisper(rain.on ? 'Monsoon! Paus ailo, the rain has come. Everything turns green and every road becomes a river.' : 'The rain stops. Steam rises off the roads.', 5, true); });
  btn('bAuto', () => {
    if (!drive.riding) return;
    if (drive.auto) { drive.auto = null; hud.whisper('Auto drive off. You have the wheel.', 2); return; }
    const t = places2.target; if (!t) { hud.whisper('Where to, patrao? Open What\'s on, pick a place and tap Guide, then press Auto drive.', 5, true); return; }
    if (drive.startAuto(t.x, t.z, t.name)) passport.give('auto'), hud.whisper(`Auto drive to ${t.name}. Sit back and look around, patrao! (Push the stick to take the wheel.)`, 5, true);
    else hud.whisper(`No road goes to ${t.name} from here, men.`, 3);
  });

  const places = d.places.map(([n, x, y]) => ({ n, X: x * T, Z: y * T }));

  // "Does this look right?" (db/REPORTS.md): 👍/👎 on a found place's card, and "Something off here?" for the spot you're at
  const reporter = new Reporter(), visitLine = new VisitLine(disc, reporter);   // (near a place with official links and facts: one small line)
  if (reporter.on) {
    reporter.piece = disc.mapKey; disc.reporter = reporter;
    reporter.view = () => plane.flying ? 'fly' : rig.top ? 'top' : 'street';
    const [clat, clon] = d.centre, kx = 111320 * Math.cos((d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
    const rb = document.createElement('button'); rb.id = 'bReport'; rb.className = 'opt'; rb.textContent = '📍 Something off?'; document.getElementById('bShare')!.before(rb);
    document.body.classList.add('rep');
    rb.addEventListener('click', () => document.body.classList.remove('more'));   // made after the ⋯ sheet's own fold-away
    btn('bReport', () => {
      let near = '', nd = 1e9; for (const a of townAnchors) { const dd = Math.hypot(a.x - px, a.z - pz); if (dd < nd) { nd = dd; near = a.t; } }   // a town or beach, never a business
      disc.hideCard(); disc.close();
      reporter.open({ label: near ? `Where you are, near ${near}` : 'Where you are', x: Math.round(px), z: Math.round(pz), lat: clat - (pz - d.H * T / 2) / ky, lon: clon + (px - d.W * T / 2) / kx });
    });
  }
  const look = new Look(renderer, scene, rig.camera);
  // the far land and sea round the map, drawn behind the game (loaded after the town: the game starts without it)
  let horizon: THREE.Group | null = null;
  let hills: { group: THREE.Group; update(time: number, px: number, pz: number, lit: number): void } | null = null;   // the mist on the hills behind the Tambdi Surla temple
  let sharp: SharpLand | null = null;   // from high up, the pieces round this one as sharp as its own overview
  if (HORIZON) buildHorizon(d).then(h => { if (!h) return; horizon = h; const far = new THREE.Scene(); far.add(h); if (g.glen?.temple && !g.patch) void import('./areas/tambdiMist').then(m => { hills = m.hillMist(g, g.glen!.temple!.x, g.glen!.temple!.z); h.add(hills.group); look.farSmooth = true; }); const ov = buildOverview(d, g, map.base, (d as { away?: string }).away ? null : d.piece ? `r${d.piece.r}c${d.piece.c}` : 'r0c0'); far.add(ov); (h.userData.mats as THREE.Material[]).push(ov.material as THREE.Material); sharp = new SharpLand(d, h.userData.heightAt, h.userData.mats); far.add(sharp.group); look.addFar(far); });
  const resize = () => {
    if (pixelMode) renderer.setPixelRatio(pixelPR());
    renderer.setSize(app.clientWidth, app.clientHeight, false); look.setSize(app.clientWidth, app.clientHeight, renderer.getPixelRatio());
  };
  // a new size wipes the canvas, so in play it waits for the moment just before the next picture is drawn (done after the
  // drawing, or between two frames, it left the screen empty for a blink)
  let sizeDue = false, duePR = 0;
  const resizeSoon = (ratio = 0) => { sizeDue = true; if (ratio) duePR = ratio; };
  const sizeNow = () => { if (!sizeDue) return; sizeDue = false; if (duePR) renderer.setPixelRatio(duePR); duePR = 0; resize(); };
  addEventListener('resize', () => resizeSoon()); resize();
  await loaderStep(97, 'Building the streets around you…');

  // the cartoon look: cel shading everywhere, ink outlines on everything solid but the ground, streets and buildings
  const flat = new Set(['roads', 'buildings', 'grass', 'street life', 'love sign']);
  const outlined = scene.children.filter(o => !flat.has(o.name) && o.type === 'Group');
  toonify(scene, outlined, o => { let p: THREE.Object3D | null = o; while (p) { if (flat.has(p.name)) return true; p = p.parent; } return false; });
  // the shaders of what stands already: the graphics card makes them while the rest is being built here
  { const s0 = RIDE && home ? [8878, 7080] : [px, pz]; plantNear(s0[0], s0[1]); }
  if (lampLight) day.useMap(); if (AAA) aaaTick(scene, 9, true); warm(renderer, scene, rig.camera, scene, look.clipPlanes, false); rehearse(renderer, () => look.render()); if (FAST && !LIGHT) prepareAudio();
  let inkT = 0, edgeT = 0, wasNight = false;
  const card = document.createElement('div'); document.body.appendChild(card);
  card.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;gap:14px;background:#0a0814cc;color:#f6e7c1;font:700 34px Georgia,serif;text-align:center;z-index:20;padding:24px';
  let cardT = 0;
  const showCard = (title: string, sub: string, secs = 4) => {
    card.innerHTML = `<div>${title}</div><div style="font:400 17px Georgia,serif;max-width:560px;line-height:1.45">${sub}</div>`;
    card.style.display = 'flex'; cardT = secs;
  };
  card.addEventListener('click', () => { card.style.display = 'none'; cardT = 0; });
  const clock = new THREE.Clock();
  // the lamp posts and signals are instanced over the whole map (17,000 lamps): draw only the ones near the child,
  // refreshed as they move (copying the nearby instances to the front and drawing just those)
  const instCull: THREE.InstancedMesh[] = [];
  for (const name of ['street lights', 'signals', 'bollards']) scene.getObjectByName(name)?.traverse(o => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.count > 400 && !m.instanceColor) instCull.push(m); });   // (lamp heads and glow pools are recoloured by index at dusk: left whole)
  let instAt: [number, number] = [-1e9, -1e9];
  const cullInstances = (r: number) => {
    if (Math.hypot(px - instAt[0], pz - instAt[1]) < 40) return; instAt = [px, pz];
    for (const m of instCull) {
      const u = m.userData as { all?: Float32Array; n?: number; col?: Float32Array };
      if (!u.all) { u.all = (m.instanceMatrix.array as Float32Array).slice(); u.n = m.count; u.col = m.instanceColor ? (m.instanceColor.array as Float32Array).slice() : undefined; }
      const src = u.all, dst = m.instanceMatrix.array as Float32Array, cd = m.instanceColor?.array as Float32Array | undefined; let k = 0;
      for (let i = 0; i < u.n!; i++) { const dx = src[i * 16 + 12] - px, dz = src[i * 16 + 14] - pz; if (dx * dx + dz * dz < r * r) { dst.set(src.subarray(i * 16, i * 16 + 16), k * 16); if (cd && u.col) cd.set(u.col.subarray(i * 3, i * 3 + 3), k * 3); k++; } }
      m.count = k; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  };
  // the sound of the place and the music
  const ambience = new Ambience(), music = new Music();
  const churches = (d.named ?? []).filter(q => q[0] === 'church').map(q => [q[2] * T, q[3] * T] as [number, number]);
  let where = { sea: 0, road: 0, trees: 0, church: 0, night: 0, minute: 0 }, whereT = 0;
  // pixel-art mode: the world drawn about 360 pixels tall and scaled up with hard pixels. Its button went on 17 Dec 2026
  // (the owner's call); ?pixel still shows it. The top view's button went too: the game is always the street view.
  if (pixelMode) { renderer.domElement.style.imageRendering = 'pixelated'; look.setPixel(true); resize(); }
  try { localStorage.removeItem('rk-pixel'); localStorage.removeItem('rk-view'); } catch { /* private mode */ }
  const bSound = document.getElementById('bSound')!, bMusic = document.getElementById('bMusic')!;
  const showAudio = () => { bSound.textContent = isSoundOn() ? '🔊' : '🔇'; bMusic.textContent = music.on ? '🎵' : '🎵'; bMusic.classList.toggle('off', !music.on); bSound.classList.toggle('off', !isSoundOn()); };
  bSound.addEventListener('click', e => { (e.currentTarget as HTMLElement).blur(); unlockAudio(); setSound(!isSoundOn()); showAudio(); });
  bMusic.addEventListener('click', e => { (e.currentTarget as HTMLElement).blur(); unlockAudio(); music.toggle(); showAudio(); });
  showAudio();
  let helped = 0, stepT = 0, waveT = 0, bubT = 0, lastPts = 0;
  let mapT = 0, mapSkip = 0, shopT = 0, cowSaid = false, cullT = 0;
  let highUp = false;
  const bottomRay = new THREE.Vector3();   // flying high (the full trees give way to the simple canopies)
  let lazyFar = 900;   // how far out the squares are built (set with the culling)
  const shopTag = document.createElement('div'); shopTag.id = 'shopTag'; document.body.appendChild(shopTag);
  shopTag.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);background:#7a1e1ee6;color:#fff4d8;font:600 14px Georgia,serif;padding:4px 12px;border-radius:6px;border:2px solid #f2c230;display:none;pointer-events:none;z-index:5';
  /** The ground under the scooter: the road's own surface (drawn a little above the land), the pavement, or a deck. */
  const rideY = (x: number, z: number) => { const y = move.standY(x, z), dk = move.deckY(x, z); return dk !== null ? Math.max(dk, g.groundAt(x, z) + 0.2) : y - g.heightAt(x, z) > 1 ? y : g.groundAt(x, z) + (si.at(x, z) ? 0.2 : onLine(x, z).d < 6.7 ? 0.35 : 0.12); };
  let mirrors: import('./entities/mirrors').Mirrors | null = null;
  if (RIDE && home) {
    const [mi2, st2, sc2, rn2, hk, lit] = await Promise.all([import('./entities/mirrors'), import('./areas/rideStreet'), import('./entities/scooter'), import('./areas/rideRain'), import('./entities/scooters/horns'), import('./areas/rideLight.bin?url').then(m => fetch(m.default)).then(r => r.arrayBuffer()).then(b => new Uint8Array(b)).catch(() => null)]), it = st2.buildRideStreet(d, g, blds.list, PACE, /[?&]soft=0/.test(location.search) ? null : lit); let r = it.next(); while (!r.done) r = it.next();
    hornKit = hk; scene.add(r.value.group); kerbed = r.value.parked; rideRain = new rn2.RideRain(r.value.group, g, PACE); scene.add(rideRain.group); if (/[?&]rain=1(&|$)/.test(location.search)) { rainByHand = true; rain.set(true); look.wet = 1; } console.info('ride street', JSON.stringify(r.value.stats)); scoots = ([['activa', 'grey'], ['dio', 'red'], ['fascino', 'yellow'], ['chetak', 'green']] as const).map(([k, c]) => new sc2.Scooter(k, c, PACE)); scene.add(...scoots.map(o => o.obj)); mirrors = /[?&]mirrors=0/.test(location.search) ? null : new mi2.Mirrors(renderer, scene, PACE ? 3 : 2, PACE ? 256 : 512); scoot = scoots.find(o => location.search.includes('scooter=' + o.kind)) ?? scoots[0]; scoot.obj.userData.stats = r.value.stats; seat = new (await import('./entities/cockpit')).Seat();
    // parked at the left kerb, just in from Church Square, with you beside it (unless the address says where you are)
    const q = onLine(8878, 7080), hd = Math.atan2(q.dz, q.dx); [scoot, ...scoots.filter(o => o !== scoot)].forEach((o, i) => o.place(q.x + q.dz * 2.6 - q.dx * i * 2.7, q.z - q.dx * 2.6 - q.dz * i * 2.7, hd, rideY));   // (all four in a row, take the one you like)
    if (!/[?&]at=/.test(location.search)) { px = q.x + q.dz; pz = q.z - q.dx; }   // (known now, so the town is built round here and nowhere else first)
    if (!/[?&]at=/.test(location.search)) rideStart = () => { day.min = Number(new URLSearchParams(location.search).get('t') ?? 600); px = q.x + q.dz * 1; pz = q.z - q.dx * 1; child.heading = hd; opening = null; rig.aim(34, 0.2, hd + Math.PI - 0.35, true); const cm = new URLSearchParams(location.search).get('car') as keyof typeof SPECS | null; if (cm && SPECS[cm]) { drive.enter(drive.bring(cm, SPECS[cm].colours[0], q.x + q.dz * 2 + q.dx * 6, q.z - q.dx * 2 + q.dz * 6, hd)); child.obj.visible = false; seatOn(); } else if (/[?&]on=1(&|$)/.test(location.search)) rideOn(); };   // (mid-morning; on=1: already on it)
    const css = document.createElement('style'); css.textContent = 'body.scoot .btns, body.scoot .act > :not(#bLift):not(#bRain), body.scoot #help, body.scoot #guide, body.scoot #bubbles, body.scoot #stick, body.scoot #stickGhost, body.scoot #objective { display: none !important } body.scoot #say { bottom: auto !important; top: 64px !important } @media (max-width: 700px) { body.scoot #say { top: 182px !important } body.incar #say { top: 182px !important; bottom: auto !important } } @media (min-width: 701px) { body.incar #say { translate: 150px 0 } }'; document.head.append(css);
    viewBtn.textContent = '👁 View'; viewBtn.id = 'bRide'; viewBtn.style.cssText = 'position:fixed;right:12px;bottom:26px;z-index:6;display:none;font:700 14px Mukta,sans-serif;padding:9px 13px;border:0;border-radius:18px;background:rgba(20,24,34,.72);color:#fff4d8'; viewBtn.addEventListener('click', () => { viewBtn.blur(); rideView(); }); document.body.append(viewBtn);
    hornBtn.textContent = '📣 Horn'; hornBtn.id = 'bHorn'; hornBtn.style.cssText = viewBtn.style.cssText; hornBtn.style.bottom = '78px'; hornBtn.addEventListener('pointerdown', e => { e.stopPropagation(); hornBtn.setPointerCapture(e.pointerId); hornDown = true; }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) hornBtn.addEventListener(k, () => { hornDown = false; hornBtn.blur(); }); document.body.append(hornBtn);
  }
  (window as unknown as { rk: unknown }).rk = { get seat() { return seat; }, eye, room, get work() { return ownWork; }, get scoot() { return scoot; }, rideOn, rideOff, jeeps, storm, kula, happenings, map, weather, clouds, birds, trawlers, rail, spray, disc, blist: blds.list, segs: roads.segs, farTrees, treeGroup, places2, nbrs, nbStats, plane, banners, ferries, bubbles, guide, passport, get walkTo() { return walkTo; }, look, get rentals() { return rentals; }, get areaMgr() { return areaMgr; }, get cows() { return cows; }, THREE, d, g, si, bi, get signals() { return signals; }, scene, renderer, rig, child, day, get traffic() { return traffic; }, get people() { return people; }, get crowd() { return crowd; }, get quests() { return quests; }, lives, get cur() { return cur; }, get off() { return [ox, oz]; }, st, move, get drive() { return drive; }, carStep: (x: number, z: number, dx: number, dz: number) => carStep(x, z, dx, dz), get pos() { return [px, pz]; }, set pos(v: number[]) { px = v[0]; pz = v[1]; } };
  // (development only: ?audit=r0c0,r1c0,...: run the roads/buildings/ground audit on each piece in turn, results to the local receiver)
  if (import.meta.env.DEV && location.search.includes('audit=')) setTimeout(async () => {
    const list = (new URLSearchParams(location.search).get('audit') ?? '').split(',').filter(Boolean), src = localStorage.getItem('goaAuditSrc');
    if (src) { (0, eval)(src); const r = (window as unknown as { goaAudit: () => { piece: string } }).goaAudit(); await fetch(`http://127.0.0.1:8766/?name=audit_${r.piece}.json`, { method: 'POST', body: JSON.stringify(r) }).catch(() => {}); }
    const next = list.slice(1); if (next.length) location.href = `${location.pathname}?piece=${next[0]}&audit=${next.join(',')}`;
  }, 5000);
  // the sun's disc (a soft glowing sprite, not fogged)
  const sunDisc = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d')!;
    const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.42, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), fog: false, depthWrite: false, transparent: true }));
    s.renderOrder = -1; scene.add(s); return s;
  })();
  // each new day starts somewhere else in Panjim, with a different task (and the day number is kept)
  const STARTS = [...((d as { start?: string[] }).start ?? []), 'Church Square', 'Miramar', 'Fontainhas', 'Campal', 'Panjim Bazaar', 'Altinho', 'Patto'];
  let dayNo = 0;   // days played (kept in the save on this device)
  let travellingNow = () => false, persist2: (key: string, x: number, z: number) => void = () => {};
  if (saved) { dayNo = saved.day; if (!arrive) day.min = goaMinutes(); }   // the day picks up at Goa's own time of day (then runs at the game's pace)
  // who has been helped today, per piece of Goa ('' home): kept in the save, so leaving and opening the game again does not ask twice
  const helpedBy: Record<string, string[]> = saved?.helped?.day === saved?.day ? { ...saved?.helped?.by } : {}, hKey = (w: PieceWorld) => (w === W0 ? pieceK : w.key === 'r0c0' ? '' : w.key);
  if (church) W0.cows.yAt = (x, z) => move.standY(x, z);
  if (church) W0.quests.settle((x, z) => move.standY(x, z), (x, z) => !!church.at(x, z));
  const startDay = (first: boolean, before = '') => {
    if (!first) { for (const k of Object.keys(helpedBy)) delete helpedBy[k]; for (const w of lives) if (w.ready && w.quests !== quests) w.quests.startDay(); }   // (a new morning: everyone asks again)
    const pool = d.places.filter(q => STARTS.includes(q[0]) || q[0] === 'Miramar'), pick = pool[Math.floor(Math.random() * pool.length)];
    let name = pick?.[0] ?? 'Church Square'; const ride = !!rideStart; if (ride) { px = scoot?.x ?? px; pz = scoot?.z ?? pz; }   // (the ride has a start of its own)
    const p = first && !ride ? pick : null;
    if (!first || !pick || ride) { let nd = 1e9; for (const q of cur.d.places) { const dd = Math.hypot(q[1] * T + ox - px, q[2] * T + oz - pz); if (dd < nd) { nd = dd; name = q[0]; } } }   // morning finds you where you are (on whichever piece)
    if (p) {
      let x = p[1] * T, z = p[2] * T;
      for (let r = 0; r < 300 && !move.free(x, z); r += 3) { x = p[1] * T + Math.cos(r) * r; z = p[2] * T + Math.sin(r) * r; }
      if (move.free(x, z)) { if (traffic.riding) traffic.hopOff(); if (bikes.riding) bikes.park(px - ox, pz - oz); px = x; pz = z; }
    }
    const task = quests.startDay(helpedBy[hKey(lives.find(w => w.quests === quests) ?? W0)]);
    hud.whisper(first ? `${before}Good ${ride || day.min < 720 ? 'morning' : day.min < 1020 ? 'afternoon' : 'evening'}, patrao! Day ${dayNo + 1}: you are in ${name} today. ${task ?? ''}` : `${before}Good morning, patrao! Day ${dayNo + 1}, near ${name}. ${task ?? ''}`, 10, true);
  };
  places2.onTravel = async p => {
    // somewhere else in Goa (an event on another piece): fly there, landing in that piece at the spot
    const over = !inPiece(p.x, p.z) ? nbrs?.pieceAt(p.x, p.z) : null;
    if (over) { places2.target = { ...p, seen: false }; if (!plane.flying) fly(); hud.whisper(`${p.name} is that way, patrao! Fly through the ring over it.`, 6, true); return; }   // (all one Goa: you fly there yourself)
    let x = p.x, z = p.z;
    for (let r = 0; r < 300 && !move.free(x, z); r += 3) { x = p.x + Math.cos(r) * r; z = p.z + Math.sin(r) * r; }
    if (!move.free(x, z)) { hud.whisper(`The pilot can't find a way to ${p.name}, men.`, 3); return; }
    hud.whisper(`Waiting for a pilot to ${p.name}...`, 3, true);
    await W0.areaMgr.ready(x, z);
    blds.lazy.ensure(x, z, 600); (terrain.userData.lazy as LazyChunks).ensure(x, z, 1500); roads.lazy.ensure(x, z, 1500);   // the houses there, built before the pilot drops you
    if (traffic.riding) traffic.hopOff(); if (bikes.riding) bikes.park(px - ox, pz - oz); if (drive.riding) { drive.park(); child.obj.visible = true; }
    px = x; pz = z; day.min = Math.min(day.min + 10, 1439);   // the ride takes ten minutes
    hud.whisper(`The pilot drops you at ${p.name}. "Thirty rupees, patrao. Okay okay, for you twenty." ${p.note}`, 6, true);
  };
  if (!saved) day.min = goaMinutes();   // the day starts at Goa's own time of day
  startDay(true);
  // the rest of the save: stamps, the places visited and the map seen here, the points, and where you were
  if (saved) {
    for (const id of saved.stamps) passport.restore(id);
    trip.load(saved.trip);
    for (const n of saved.seen[pieceK] ?? []) { const p = places2.list.find(q => q.name === n); if (p) p.seen = true; }
    if (saved.fog[pieceK]) map.importFog(saved.fog[pieceK]);
    if (!arrive) st.points = saved.points;
    if (!arrive && saved.at && saved.at.piece === pieceK) {   // back where you were (the nearest open ground)
      const { x: sx, z: sz } = saved.at; let spot: [number, number] | null = null;
      for (let r = 0; r < 80 && !spot; r += 3) for (let a = 0; a < 6.28 && !spot; a += r ? 3 / r : 7) { const x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r; if (move.free(x, z) && !g.isWet(x, z)) spot = [x, z]; }
      if (spot) { [px, pz] = spot; child.heading = saved.at.h; }
    }
    if (!arrive) hud.whisper(`Welcome back, patrao! Day ${dayNo + 1}, near ${nearestPlace(px, pz)}.${quests.objective ? ` ${quests.objective}` : ""}`, 9, true);
  }
  if (trip.ok && trip.fromLink()) setTimeout(() => { hud.whisper(`A trip for you, patrao: ${trip.stops.map(s => s.n).join(' → ')}. Open 🗺️ Trip to see it.`, 9, true); }, 1500);   // a shared trip link
  // saved every few seconds and when the page is left: on this device only
  let resetting = false;
  const snapshot = (): SaveData => {
    const s: SaveData = { v: 1, stamps: passport.earned, finds: [...new Set([...(saved?.finds ?? []), ...disc.foundIds])], seen: { ...(saved?.seen ?? {}) }, fog: { ...(saved?.fog ?? {}) }, points: st.points, day: dayNo, min: Math.round(day.min), trip: trip.ok ? trip.save() : saved?.trip };
    for (const w of lives) if (w.ready) helpedBy[hKey(w)] = w.quests.helped; s.helped = { day: dayNo, by: { ...helpedBy } };
    s.seen[pieceK] = places2.list.filter(p => p.seen).map(p => p.name); s.fog[pieceK] = map.exportFog();
    if (!pieceK.startsWith('trip:')) {
      const o = !inPiece(px, pz) ? nbrs?.pieceAt(px, pz) : null;   // flown over another piece of Goa: saved on that one
      s.at = o ? { piece: o.p.key === 'r0c0' ? '' : o.p.key, x: Math.round(o.x), z: Math.round(o.z), h: +child.heading.toFixed(2) } : { piece: pieceK, x: Math.round(px), z: Math.round(pz), h: +child.heading.toFixed(2) };
    }
    return s;
  };
  const persist = () => { if (!resetting && !above.on && !travellingNow()) writeSave(snapshot()); };
  persist2 = (key, x, z) => { if (resetting) return; const sn = snapshot(); sn.at = { piece: key === 'r0c0' ? '' : key, x: Math.round(x), z: Math.round(z), h: +child.heading.toFixed(2) }; writeSave(sn); };   // leaving for another piece: carry on there next time
  setInterval(persist, 10000); addEventListener('pagehide', persist); document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
  passport.onReset = () => { resetting = true; clearSave(); const u = new URL(location.href); u.search = ''; location.href = u.toString(); };
  // opened behind the map home: the town from above until you zoom down to the street (systems/fromAbove.ts)
  const above = new FromAbove(rig, app, (x, z) => {
    // the nearest street (or, far from one, the nearest open ground), looking a way with no house between you and the camera
    const ok = (X: number, Z: number, road: boolean) => move.free(X, Z) && !g.isWet(X, Z) && (!road || !!si.at(X, Z));
    const nearest = (road: boolean, far: number): [number, number] | null => { for (let q = 0; q < far; q += 3) for (let a = 0; a < 6.28; a += 3 / Math.max(3, q)) { const X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; if (ok(X, Z, road)) return [X, Z]; } return null; };
    [px, pz] = nearest(true, 90) ?? nearest(false, 150) ?? [x, z];
    let best = 0, clear = -1;
    for (const t of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.1, -2.1, 2.6, -2.6, 3.1]) { const w = rig.yaw + t; let q = 4; while (q < 60 && move.free(px + Math.cos(w) * q, pz + Math.sin(w) * q)) q += 2; if (q > clear + 6) { clear = q; best = t; } }
    rig.turn(best); child.obj.visible = true; hud.whisper(`Welcome to ${nearestPlace(px, pz)}, patrao!`, 4, true);
  });
  above.rising = persist; if (above.on) look.rest(true);   // (so the resting effects' shaders are not made before the town is first shown)
  (window as unknown as { rkSave: unknown }).rkSave = { snapshot, persist };
  let opening: { eye: [number, number, number]; at: [number, number, number]; x: number; z: number; wait: number; t: number; was: number } | null = null;   // coming to a great sight: seen whole first, then down to where you stand
  if (arrive) {   // come over from the next piece of Goa: where we were, the time, the points, still flying
    px = arrive.x; pz = arrive.z; child.heading = arrive.h; st.points = arrive.pts || 0;
    const seen = arrive.fly ? null : fallsArrival(d, px, pz); if (seen) { px = seen.x; pz = seen.z; child.heading = seen.heading; }
    if (!arrive.fly && !(move.free(px, pz) && !g.isWet(px, pz))) {   // on foot (a place picked on the map home): the nearest open, dry ground
      let spot: [number, number] | null = null;
      for (let r = 3; r < 150 && !spot; r += 3) for (let a = 0; a < 6.28 && !spot; a += 3 / r) { const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r; if (move.free(x, z) && !g.isWet(x, z)) spot = [x, z]; }
      if (spot) [px, pz] = spot;
    }
    if (church && !arrive.fly && Math.hypot(px - church.mid[0], pz - church.mid[1]) < 45) { [px, pz] = church.foot; child.heading = 0; rig.aim(rig.wanted, null, Math.PI, true); }   // Panjim's church: from the square, looking up the stairs (its pin is behind the terrace wall)
    if (seen && !above.on) { opening = { eye: seen.eye, at: seen.at, x: px, z: pz, wait: 2.5, t: 0, was: 0 }; rig.aim(CameraRig.SPAN, seen.tilt ?? CameraRig.TILT, seen.yaw, true); }
    if (Number.isFinite(arrive.t)) day.min = arrive.t;
    if (realRide && new URLSearchParams(location.search).get('on') === 'scooter') { mountIn3D(); const u = new URL(location.href); u.searchParams.delete('on'); history.replaceState(history.state, '', u); }   // (still on the scooter you came over on)
    if (arrive.fly) { plane.takeOff(px, pz, move.standY(px, pz) + arrive.alt, arrive.h); plane.phase = 'cruise'; plane.above = arrive.alt; plane.speed = 65; child.obj.visible = false; rig.flyView(); flyBtn.textContent = '🛬 Land'; document.body.classList.add('flying'); }
    if (above.on) { above.x = px; above.z = pz; child.obj.visible = false; } else hud.whisper(`Welcome to ${nearestPlace(px, pz)}, patrao!`, 4, true);
  }
  // the pieces of Goa: the one this is and the ones next to it. Going over an edge loads the next one (a short
  // "Travelling to..." while it downloads), at the same spot, heading the same way.
  type PieceInfo = { key: string; r: number; c: number; name: string; centre: [number, number]; W: number; H: number };
  let pieces: PieceInfo[] = [];
  const here = (d as { away?: string }).away ? null : { r: d.piece?.r ?? 0, c: d.piece?.c ?? 0 };
  fetch(`${import.meta.env.BASE_URL}data/goa/index.json`).then(r => r.ok ? r.json() : []).then(p => { pieces = p; }).catch(() => {});
  const nextPiece = (dr: number, dc: number) => here ? pieces.find(p => p.r === here.r + dr && p.c === here.c + dc) ?? null : null;
  let travelling = false; travellingNow = () => travelling;
  /** On to another piece of Goa, at (nx, nz) in its own metres: a short "Travelling to..." while it loads. */
  const travelTo = (nb: PieceInfo, nx: number, nz: number, flying: boolean, riding = false) => {
    if (travelling) return false;
    travelling = true; persist2(nb.key, nx, nz);
    const m = 7 * T; nx = Math.max(m, Math.min(nb.W * T - m, nx)); nz = Math.max(m, Math.min(nb.H * T - m, nz));
    const u = new URL(location.href);
    u.searchParams.delete('map'); if (nb.key === 'r0c0') u.searchParams.delete('piece'); else u.searchParams.set('piece', nb.key);
    u.searchParams.set('at', `${Math.round(nx)},${Math.round(nz)}`); u.searchParams.set('h', child.heading.toFixed(2)); u.searchParams.set('t', String(Math.round(day.min))); u.searchParams.set('pts', String(st.points));
    if (flying) { u.searchParams.set('fly', '1'); u.searchParams.set('alt', String(Math.round(plane.above))); } else { u.searchParams.delete('fly'); u.searchParams.delete('alt'); }
    if (riding) u.searchParams.set('on', 'scooter'); else u.searchParams.delete('on');
    showCard(flying ? `Travelling to ${nb.name}…` : `Landing in ${nb.name}…`, flying ? 'Over the next bit of Goa, patrao.' : 'Meeting the people here, patrao!', 30);
    setTimeout(() => { location.href = u.toString(); }, 300);
    return true;
  };
  const travel = (dr: number, dc: number) => {
    const nb = nextPiece(dr, dc); if (!nb) return false;
    // the same spot on the next piece: all of Goa is laid out on one grid, so it is just a whole piece over
    return travelTo(nb, px - dc * d.W * T, pz + dr * d.H * T, plane.flying);
  };
  /** Over the edge? Which way (rows north, columns east), if there is a piece of Goa that way. */
  const edgeWay = (x: number, z: number, m: number): [number, number] | null => {
    const dr = z < m ? 1 : z > d.H * T - m ? -1 : 0, dc = x < m ? -1 : x > d.W * T - m ? 1 : 0;
    if (!dr && !dc) return null;
    if (nextPiece(dr, dc)) return [dr, dc];
    if (dr && nextPiece(dr, 0)) return [dr, 0];
    if (dc && nextPiece(0, dc)) return [0, dc];
    return null;
  };
  // the squares around where the child starts are built now; the rest of Goa as the child travels (or in idle moments)
  if (rideStart && scoot) { px = scoot.x; pz = scoot.z; }   // (the ride starts at its own street, wherever the day began: else its road was not built yet)
  blds.lazy.ensure(px, pz, 450); (terrain.userData.lazy as LazyChunks).ensure(px, pz, 1000); roads.lazy.ensure(px, pz, 860);   // (out to 450 m, 1 km and 860 m, the roads' squares being 1.2 km wide: nearer, and one whose corner you stand in was left out; the rest, in the haze, in the first second or two of play, below)
  if (above.on || plane.flying) plantNear(px, pz, Infinity); else plantNear(px, pz);   // (from the sky all of them are in sight)
  const startedAt = performance.now();
  // what you can bump into besides walls: trunks, posts, signals, bollards, the parked cars, traffic, taxis and cows
  let obsRef: Obstacles | null = null;
  {
    const obs = new Obstacles();
    obs.addFrom(treeGroup, 0.5); onTrees = o => obs.addFrom(o, 0.5);
    scene.traverse(o => { if (o.name === 'street lights' || o.name === 'signals') obs.addFrom(o, 0.3); if (o.name === 'bollards') obs.addFrom(o, 0.35, 0); });
    for (const pc of streetLife.parked) for (const c of carCircles(pc.x, pc.z, pc.h, 7 * CAR_K, 1.4 * CAR_K, pc)) obs.add(c);
    obsRef = obs;
    const R: Record<string, number> = { bus: 1.7 * CAR_K, car: 1.4 * CAR_K };
    obs.moving.push(() => lives.flatMap(w => w.ready ? w.traffic.list.flatMap(v => move.me && Math.abs(v.obj.position.y - move.me.y) > 3 ? [] : carCircles(v.x + w.ox, v.z + w.oz, Math.atan2(v.hz, v.hx), v.len, R[v.kind] ?? 0.6, v)) : []));
    obs.moving.push(() => drive.list.flatMap(c => carCircles(c.x, c.z, c.h, 7 * CAR_K, 1.4 * CAR_K, c)));
    obs.moving.push(() => lives.flatMap(w => w.ready ? w.cows.list.map(c => ({ x: c.x + w.ox, z: c.z + w.oz, r: 1 })) : []));
    if (nbrs) { nbrs.onBlock = (t, _k, all) => { const w = warm(renderer, all, rig.camera, scene, look.clipPlanes); if (FAST) void w.finally(() => requestAnimationFrame(() => { if (all.parent) obs.addFrom(t, 0.5); })); else obs.addFrom(t, 0.5); }; nbrs.onDrop = t => obs.forget(t); }   // the trunks on the next pieces of Goa too (forgotten again when the block is dropped)
    move.obs = obs; move.alive = c => !(c.tag && typeof c.tag === 'object' && 'start' in (c.tag as object)) || (c.tag as { mesh: unknown }).mesh !== null;   // a kerb car driven away is gone
  }
  void railReady.then(() => { warm(renderer, rail.group, rig.camera, scene, look.clipPlanes); warmMaterials(renderer, (rail as unknown as { mats: THREE.Material[] }).mats, rig.camera, scene, look.clipPlanes); });   // (the tracks come a little later, a stretch at a time as you near it: theirs too)
  if (!above.on && !plane.flying && !opening) {   // the first view: not from inside a tree or behind a wall
    const spots = [new THREE.Vector3(px, move.standY(px, pz), pz)], add = (x: number, z: number) => { if (move.clear(x, z) && !g.isWet(x, z)) spots.push(new THREE.Vector3(x, move.standY(x, z), z)); };
    if (arrive) for (let r = 5; r <= 60; r += 5) for (let a = 0; a < 6.28; a += Math.max(0.4, 6 / r)) add(px + Math.cos(a) * r, pz + Math.sin(a) * r);   // (come to a place, not back to where you were: a few steps aside where its walls hide you)
    const ts1 = g.glen?.temple, folds = !!ts1 && Math.hypot(px - ts1.x, pz - ts1.z) < 60;   // (at the Tambdi Surla temple the trees in the way fold aside: the usual view, not one turned away from them)
    const v = openView(rig, spots, app.clientWidth / Math.max(1, app.clientHeight), folds ? new THREE.Group() : treeGroup, [...blds.list, ...sites], groundAt); px = v.at.x; pz = v.at.z; rig.aim(rig.wanted, v.tilt, v.yaw, true);
  }
  { const t = g.glen?.temple; if (t && !above.on && !plane.flying && Math.hypot(px - t.x, pz - t.z) < 150) await Promise.race([areaMgr.ready(px, pz), new Promise(r => setTimeout(r, 6000))]); }   // (arriving at the Tambdi Surla temple: it is there when the loader goes)
  if (AAA) aaaTick(scene, 9, true); if (lampLight) day.useMap();   // (the lamp map's town has no real lamp lights: with them still there every shader was made for four lights, and all over again in the first frame)
  warm(renderer, scene, rig.camera, scene, look.clipPlanes);   // every shader made now, under the loader, not as each thing first comes into view
  await loaderStep(100, 'Aao, welcome to Goa!');   // (it goes once the town has been drawn: see the loop at the end)
  // festivals by the real calendar: Christmas stars on the houses now
  const fests = festivalsOn();
  const starGroup = fests.some(f => f.id === 'christmas') ? christmasStars(blds.list, town ? town.catholic : 0.45) : null; if (starGroup) scene.add(starGroup);
  // the sounds of the day: the Angelus at noon and six, temple bells, the poder's horn in the morning
  const churchSpots = (d.named ?? []).filter(q => q[0] === 'church').map(q => ({ x: q[2] * T, z: q[3] * T })), templeSpots = (d.named ?? []).filter(q => q[0] === 'temple').map(q => ({ x: q[2] * T, z: q[3] * T }));
  let lastMin = day.min, bellT = 0, hornT = 0;
  setInterval(() => {
    const near = (l: { x: number; z: number }[]) => l.reduce((a, q) => Math.min(a, Math.hypot(q.x - px, q.z - pz)), Infinity);
    for (const at of [720, 1080]) if (lastMin < at && day.min >= at) sounds.churchBell(Math.max(0, 1 - near(churchSpots) / 1500), 12);
    lastMin = day.min;
    bellT -= 1; const dt2 = near(templeSpots); if (dt2 < 120 && bellT <= 0 && day.min > 330 && day.min < 1260) { bellT = 6 + Math.random() * 6; sounds.templeBell(1 - dt2 / 120); }
    hornT -= 1; if (day.min > 360 && day.min < 630 && hornT <= 0) { const pd = people.list.filter(p => /poder|baker/.test(p.c.job) && p.phase !== 'home').reduce((a, p) => Math.min(a, Math.hypot(p.x + ox - px, p.z + oz - pz)), Infinity); if (pd < 80) { hornT = 5 + Math.random() * 4; sounds.poderHorn(1 - pd / 80); } }
  }, 1000);
  // straight in (Dec 2026): the map home is the front page, with its own Carry on and Start fresh; a link into the game
  // (a place, a trip, a bookmark) is where the player wants to be, so there is no start screen. Sound waits for the
  // first tap or key, as browsers ask. A festival today is told once you are in.
  const title = false;
  try { sessionStorage.setItem('vg_started', '1'); } catch { /* private mode */ }
  const told = fests.find(f => f.line); if (told) setTimeout(() => hud.whisper(told.line, 7, true), 4000);
  // ---- the next pieces of Goa come alive (world/pieceWorld.ts) ----
  // Near an edge, the piece over it is fetched and worked out in the worker, then its living layer (traffic, people,
  // crowd, tasks, lamps, shops...) is made a few milliseconds a frame. About a kilometre inside it (or the moment you talk
  // to its people or wave down its traffic) it becomes the current piece. Far behind, it is dropped again. Phones keep
  // fewer (memory): at most two pieces besides the one you started on. The starting piece's own is never dropped.
  const NEAR = PACE ? 900 : 1500, DROP = PACE ? 2000 : 3000, HAND = 1000, MAXN = PACE ? 2 : 3;
  type Rect = { x: number; z: number; w: number; h: number };
  const rectOf = (p: { r: number; c: number; W: number; H: number }): Rect => ({ x: (p.c - (here?.c ?? 0)) * d.W * T, z: ((here?.r ?? 0) - p.r) * d.H * T, w: p.W * T, h: p.H * T });
  const rectW = (w: PieceWorld): Rect => ({ x: w.ox, z: w.oz, w: w.d.W * T, h: w.d.H * T });
  /** How far outside a piece (x, z) is (0 inside), and how deep inside it (negative outside). */
  const outside = (x: number, z: number, R: Rect) => Math.hypot(Math.max(R.x - x, 0, x - R.x - R.w), Math.max(R.z - z, 0, z - R.z - R.h));
  const depth = (x: number, z: number, R: Rect) => Math.min(x - R.x, R.x + R.w - x, z - R.z, R.z + R.h - z);
  const lifeStats = { made: [] as { key: string; town: string; ms: number; worst: number; steps: number }[], handovers: [] as string[], dropped: [] as string[], worst: 0, slow: [] as [string, number][] };
  (window as unknown as { rkLife: unknown }).rkLife = lifeStats;
  let making: { key: string; it: Generator<void, PieceWorld>; t0: number; worst: number; steps: number } | null = null, fetching = '';
  function* makeLife(p: GoaPiece, got: { d: typeof d; wet: Uint8Array; corner: Float32Array }, ex: number, ez: number): Generator<void, PieceWorld> {
    const base = yield* pieceBase(p, got), R = rectOf(p); lifeStage.now = 'town';
    base.d = townFirst(base.d, ex - R.x, ez - R.z);   // its people: the town or village you are walking into
    const w = new PieceWorld(base, R.x, R.z); yield; lifeStage.now = 'townProfile'; const tp = yield* townProfileSteps(base.d, p.key), f = base.d.places[0]; yield;
    yield* w.build({ phone: PACE, town: tp, sx: f ? f[1] * T : base.d.W * T / 2, sz: f ? f[2] * T : base.d.H * T / 2, lights: false, crowd: crowdOn, clock: () => day.min, points: () => st.points });
    lifeStage.now = 'toon'; toonify(w.group, w.group.children.filter(o => o.name !== 'street life' && o.name !== 'shops'), () => false); yield;
    // its shaders made now, a part at a time, not as each thing first comes into view
    for (const o of [...w.group.children]) { lifeStage.now = 'warm ' + o.name; warm(renderer, o, rig.camera, scene, look.clipPlanes); yield; }
    lifeStage.now = 'obstacles';
    if (obsRef) {
      obsRef.addFrom(w.lamps.lamps, 0.3); yield; obsRef.addFrom(w.signals.group, 0.3); yield;
      let n = 0; for (const pc of w.streetLife.parked) { for (const c of carCircles(pc.x + w.ox, pc.z + w.oz, pc.h, 7 * CAR_K, 1.4 * CAR_K, pc)) obsRef.add({ ...c, from: w.group }); if (++n % 400 === 0) yield; }
    }
    return w;
  }
  /** A slice of the living layer being made (from the frame's building budget). */
  const lifeStep = (budget: number) => {
    if (!making) return;
    const t0 = performance.now();
    for (;;) {
      const t1 = performance.now(); const r = making.it.next(), dt = performance.now() - t1; making.steps++; making.worst = Math.max(making.worst, dt); if (dt > 40 && lifeStats.slow.length < 30) lifeStats.slow.push([lifeStage.now, Math.round(dt)]); lifeStats.worst = Math.max(lifeStats.worst, dt);
      if (r.done) {
        const w = r.value; scene.add(w.group); hookWorld(w);
        lives.push(w); lifeStats.made.push({ key: w.key, town: w.name, ms: Math.round(performance.now() - making.t0), worst: Math.round(making.worst), steps: making.steps });
        making = null; break;
      }
      if (performance.now() - t0 >= budget) break;
    }
  };
  const adopt = (w: PieceWorld) => {
    if (w === cur || !w.ready) return;
    cur = w; ox = w.ox; oz = w.oz;
    ({ traffic, signals, people, crowd, quests, areaMgr, shops, assistants, rentals, cows, bikes, pets, pumps } = w);
    lifeStats.handovers.push(w.key);
    if (!w.met) { w.met = true; const task = quests.startDay(helpedBy[hKey(w)]); hud.whisper(`Welcome to ${w.name}, patrao! ${task ?? ''}`.trim(), 8, true); }
  };
  W0.met = true;
  /** The piece you are standing in becomes the current one (before talking to its people or waving down its traffic). */
  adoptHere = () => { if (traffic.riding || bikes.riding || plane.flying) return; const w = lives.find(q => q !== cur && q.ready && depth(px, pz, rectW(q)) > 0); if (w) adopt(w); };
  const dropLife = (w: PieceWorld) => { w.dispose(); obsRef?.forget(w.group); lives.splice(lives.indexOf(w), 1); lifeStats.dropped.push(w.key); };
  lifeTick = () => {
    if (!here || !nbrs || !pieces.length) return;
    if (!traffic.riding && !bikes.riding && !plane.flying) for (const w of lives) if (w !== cur && w.ready && depth(px, pz, rectW(w)) > HAND) { adopt(w); break; }
    for (const w of [...lives]) if (w !== W0 && w !== cur && outside(px, pz, rectW(w)) > DROP) dropLife(w);
    if (making || fetching || (plane.flying && plane.above > 250)) return;   // (from high up the streets' life is not seen)
    const cand = pieces.filter(p => !(p.r === here.r && p.c === here.c) && !lives.some(w => w.key === p.key)).map(p => ({ p, dd: outside(px, pz, rectOf(p)) })).filter(a => a.dd < NEAR).sort((a, b) => a.dd - b.dd)[0];
    if (!cand) return;
    if (lives.length - 1 >= MAXN) {   // no room: the farthest of the others makes way, if it is further off than this one
      let far: PieceWorld | null = null, fd = -1;
      for (const w of lives) { if (w === W0 || w === cur) continue; const dd = outside(px, pz, rectW(w)); if (dd > fd) { fd = dd; far = w; } }
      if (!far || fd <= cand.dd + 300) return;
      dropLife(far);
    }
    const p = cand.p as GoaPiece, ex = px, ez = pz; fetching = p.key;
    fetchPiece(p).then(got => { if (got.error) throw new Error(got.error); making = { key: p.key, it: makeLife(p, got, ex, ez), t0: performance.now(), worst: 0, steps: 0 }; })
      .catch(e => console.warn('piece life', p.key, e)).finally(() => { fetching = ''; });
  };
  // (a distance without Math.hypot, which makes garbage on every call: these loops run over thousands of things a frame)
  const hyp = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c);
  const cells = { n: -1, at: new Float64Array(0), was: new Uint8Array(0) };   // the squares of trees: where each is, and whether it was in reach
  const was = { x: 0, z: 0, dx: 0, dz: 0 }; let behind = false, aheadN = 0;   // (which way the plane goes; whether squares in reach still wait to be built)
  let treeRest: Generator<void, void> | null = null;   // the rest of the trees, nearest first (begun when the loader goes)
  let ownWork = 0, buildT = 0;   // ms a frame: the game's work without the building of what comes into view, and that building
  const frame = (dt: number) => { if (rideStart) { rideStart(); rideStart = null; } const f0 = performance.now(); buildT = room.used = 0; room.at = f0; room.more = ownWork > 40 ? Math.min(40, ownWork * 0.25) : 0; const save = (FAST && !PACE || (PACE && RIDE && !!(scoot?.on || seat?.on))) && f0 - startedAt > 4000, share = Math.max(plane.flying ? 4 : nearFirst() ? Math.max(Math.min(5, Math.max(2.5, 29 - ownWork)), room.more) : 2.5, 22 - ownWork); room.credit = save ? Math.min(share, room.credit + share) : 1; room.ms = save ? Math.max(0.6, room.credit) : Infinity; step(dt); ownWork += (performance.now() - f0 - buildT - room.used - ownWork) * 0.1; if (save) room.credit = Math.max(-60, room.credit - buildT - room.used); };
  const step = (dt: number) => {
    if (title) rig.turn(dt * 0.07);   // the start screen: the camera circles slowly
    photo.update(dt); rain.update(dt, rig.camera.position); look.wet += ((rain.on ? 1 : 0) - look.wet) * Math.min(1, dt * 0.5); day.wet = look.wet;
    const night = day.night;
    // the sky and the sea: the weather, clouds, birds, the trawlers. On the ground the clouds, boats and
    // planes are drawn with the far land behind everything (the camera's reach is short there); flying, among the rest
    { const far = look.far ?? scene, sky = plane.flying ? scene : far;
      if (clouds.mesh.parent !== sky) sky.add(clouds.mesh); if (trawlers.group.parent !== sky) sky.add(trawlers.group);
      weather.update(dt);
      { // the season's storms: a rain turns stormy by Goa's calendar (the ☔ button's rain is a monsoon shower); the season's thunder always
        const month = new Date().getMonth() + 1; if (day.min < gLast - 600) gDay++; gLast = day.min;
        if (!rainByHand) { const want = weather.raining || mayEvening(month, day.min, gDay); if (want !== rain.on) rain.set(want); }   // and May evenings
        if (rain.on && !stormWas) storm.stormy = stormTest || weather.now.thunder || Math.random() < stormChance(rainByHand ? 7 : month, day.min);
        if (weather.now.thunder) storm.stormy = true; stormWas = rain.on;
        if (storm.group.parent !== far) far.add(storm.group); if (storm.bolts.parent !== sky) sky.add(storm.bolts);
        storm.update(dt, look.wet, rig.camera, day.dark); weather.setFlash(storm.flash);
        clouds.heavy = Math.max(weather.now.cloud > 0.8 ? 0.4 : 0, look.wet); clouds.cover = Math.max(weather.now.cloud, look.wet * 0.95); }   // the clouds thicken and darken as the rain comes on
      clouds.update(dt, px, pz, day.min);
      // a new game day (the clock went round midnight, or the first frame): plan its happenings
      if (hDay < 0 || day.min < hLastMin - 600) { hDay = hDay < 0 ? dayNo : hDay + 1; happenings.plan(hDay); } hLastMin = day.min;
      happenings.update(dt, waterTime.value, day.min, px, pz, rig.camera.position, night);
      if ((liveT -= dt) <= 0) { liveT = 1; map.live = happenings.on(day.min).map(h => ({ x: h.x, z: h.z, icon: h.icon, name: h.name })); }
      // a rainbow when the rain stops by day (or a light shower with the sun out): opposite the sun, for a while
      { const r = weather.raining; if (wasRaining && !r) bowT = 240; if (r && weather.now.rain < 1.5 && weather.now.cloud < 0.85) bowT = Math.max(bowT, 30); wasRaining = r;
        bowT -= dt; const show = bowT > 0 && !night && day.min > 420 && day.min < 1080;
        bow.visible = show; if (show) { const east = day.min > 720 ? 1 : -1, u = bow.material as THREE.ShaderMaterial; bow.position.set(px + east * 4500, 0, pz - 1200); bow.rotation.set(0, east * Math.PI / 2, 0); u.uniforms.uA.value = Math.min(1, bowT / 30); } } birds.update(dt, px, pz, night); trawlers.update(dt, px, pz, night); }
    // a night passes three times faster than a day
    day.rate = goldenWas ? 0 : night ? 3 : 2;   // (held still at golden hour while the camera is open)
    let speed = 0;
    ferries.update(dt); jeeps.update(dt, px, pz, day.dark);
    const ah = areaMgr.hold(), held = plane.flying ? null : ferries.hold() ?? jeeps.hold() ?? (ah && { ...ah, x: ah.x + ox, z: ah.z + oz });   // on a ride: a ferry, or in an area (a jet ski at Dona Paula)
    plane.lights(day.dark, performance.now() / 1000);   // the plane's lights at dusk and at night (off once it lands)
    banners.update(dt, plane, day.dark, (x, z) => inPiece(x, z) ? g.groundAt(x, z) : nbrs?.groundAt(x, z) ?? 0);
    if (plane.flying) {
      const m = input.move(), w = Math.abs(m.x) > 0.12;   // flying: the stick's sideways push banks and turns, its up and down climbs and dives
      plane.climb = Math.max(-1, Math.min(1, -m.y * (Math.abs(m.y) > 0.15 ? 1 : 0) + (input.has('r') || input.btnClimb > 0 ? 1 : 0) - (input.has('f') || input.btnClimb < 0 ? 1 : 0)));
      const said = plane.update(dt, w ? plane.h + m.x * 1.2 : null, input.has('shift') || input.btnBoost, (x, z) => inPiece(x, z) ? g.groundAt(x, z) : nbrs?.groundAt(x, z) ?? 0,   // past this piece: the streamed-in land of the rest of Goa
        (x, z) => (x > T * 6 && z > T * 6 && x < (d.W - 6) * T && z < (d.H - 6) * T) || (nbrs ? !!nbrs.pieceAt(x, z) : !!edgeWay(x, z, T * 6)),   // over Goa: fly on
        (x, z) => { for (let r = 0; r < 160; r += 4) for (let a = 0; a < 6.28; a += r ? 4 / r : 7) { const qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r; if (inPiece(qx, qz) ? move.clear(qx, qz, 2) && !g.isWet(qx, qz) : move.clear(qx, qz, 2)) return [qx, qz]; } return null; });   // (landing: clear of trunks too, not set down inside a palm grove)
      if (said && said !== 'landed') hud.whisper(said, 3);
      if (plane.flying) { px = plane.x; pz = plane.z; child.heading = plane.h; rig.chase(plane.h, dt * 1.5); rig.flyHeight(plane.above); if (!nbrs) { const way = edgeWay(px, pz, T * 3); if (way) travel(way[0], way[1]); } }   // the view swings round behind the plane; the rest of Goa streams in round it (no loading while flying)
    } else if (held) {
      if (bikes.riding) bikes.park(px - ox, pz - oz);
      if (traffic.riding) traffic.hopOff();
      px = held.x; pz = held.z; child.heading = held.heading; if (jeeps.riding) { child.obj.visible = false; rig.chase(held.heading, dt); }
    } else if (drive.riding && drive.auto) {
      // auto drive: the car takes the streets to the destination; the view is yours to turn and zoom. Any push on the
      // stick or the keys takes the wheel back.
      const m = input.move();
      if (Math.hypot(m.x, m.y) > 0.3) { drive.auto = null; hud.whisper('You take the wheel, patrao.', 2); }
      else if (drive.stepAuto(dt, (x, z) => move.standY(x, z))) { sfx.done(); hud.whisper(`Reached ${places2.target?.name ?? 'the place'}! Press Park to get out.`, 6, true); }
      px = drive.riding.x; pz = drive.riding.z; child.heading = drive.riding.h;
      drive.lights(day.dark);
    } else if (drive.riding && seat?.on) {
      // from the driver's seat: the same keys and the same finger as the scooter
      const { go, stop, steer: s0, f } = saddle(), s = seat.steer(dt, s0, !!f), n = Math.max(1, Math.ceil(dt / 0.034)); let hit = 0; for (let i = 0; i < n; i++) { drive.drive(dt / n, go, stop, s, carStep, (x, z) => move.standY(x, z)); hit = Math.max(hit, drive.bump); }
      const toot = hornDown || input.has('h'); if (toot && !tooted) sfx.honk(); tooted = toot; if (hit > 0.05) { sfx.thud(hit); shake = Math.max(shake, hit * 0.12); }
      px = drive.riding.x; pz = drive.riding.z; child.heading = drive.riding.h; rig.chase(drive.riding.h, dt); drive.lights(day.dark);
    } else if (drive.riding) {
      // driving: up/down is the accelerator and brake, left/right steers; the camera swings round behind
      const m = input.move(), mag = Math.min(1, Math.hypot(m.x, m.y));
      let thr = 0, steer = 0;
      if (mag > 0.15) {
        // the way the player points, on the ground, against the way the car faces
        const w = rig.screenToGround(m.x, m.y), want = Math.atan2(w.z, w.x), h = drive.riding.h;
        const diff = Math.atan2(Math.sin(want - h), Math.cos(want - h));
        if (Math.abs(diff) < 2.3) { thr = mag; steer = Math.max(-1, Math.min(1, diff * 1.8)); }   // ahead or to a side: go and turn
        else { thr = -mag; steer = 0; }                                                              // straight back: brake, then reverse
      }
      drive.update(dt, thr, steer, carStep, (x, z) => move.standY(x, z));
      if (drive.bump > 0.05) { sfx.thud(drive.bump); shake = Math.max(shake, drive.bump * 0.9); if (drive.bump > 0.6) sfx.crash(); }
      px = drive.riding.x; pz = drive.riding.z; child.heading = drive.riding.h; rig.chase(drive.riding.h, dt);
      drive.lights(day.dark);
    } else if (scoot?.on) {
      // the scooter: W or a held finger to go, A/D or a slide to steer (entities/scooter.ts)
      const { go, stop, steer, f } = saddle();
      const n = Math.max(1, Math.ceil(dt / 0.034)); let hit = 0; for (let i = 0; i < n; i++) { scoot.update(dt / n, go, stop, steer, !!f, (x, z) => move.clear(x, z, 0.4) && !kerbed.some(k => Math.hypot(k.x - x, k.z - z) < 0.75) && !scoots.some(o => o !== scoot && Math.hypot(o.x - x, o.z - z) < 0.75), rideY, (x, z) => !!si.at(x, z)); hit = Math.max(hit, scoot.bump); }
      if (hornDown || input.has('h')) { const a = audio(); if (!horn && a) { horn = new hornKit.Horn(a.ctx, a.out, hornKit.HORNS[scoot.kind]); } horn?.magneto(); } else horn?.release();
      if (hit > 0.15) { sfx.thud(hit); shake = Math.max(shake, hit * 0.12); }
      px = scoot.x; pz = scoot.z; child.heading = scoot.h; rig.chase(scoot.h, dt);
    } else if (traffic.riding) {
      // riding: the child sits on the vehicle
      const v = traffic.riding; px = v.x + ox; pz = v.z + oz; child.heading = Math.atan2(v.hz, v.hx);
    } else {
      // walk: screen directions turned to the ground under the current view
      const m = input.move(), run = input.has('shift') ? 2 : 1;
      speed = Math.hypot(m.x, m.y) * 32 * run * bikes.boost;
      const boatWater = (x: number, z: number) => g.landAt(x, z) < 0.5 && !si.at(x, z) && x > T && z > T && x < (d.W - 1) * T && z < (d.H - 1) * T;
      if (!rowboat.on && !bikes.riding && boatWater(px, pz)) rowboat.board();   // (back from a save, or set down on the water)
      if (speed > 0) { walkTo = null; guide.walking(dt); }
      else if (walkTo) {   // on the way to something tapped
        const dx = walkTo.x - px, dz = walkTo.z - pz, L = Math.hypot(dx, dz);
        if (L < 1.8) { const w = walkTo; walkTo = null; w.then(); }
        else { const st2 = Math.min(L, 9 * dt); child.heading = Math.atan2(dz, dx); const ox = px, oz = pz; [px, pz] = move.step(px, pz, dx / L * st2, dz / L * st2); speed = 9; if (Math.hypot(px - ox, pz - oz) < st2 * 0.2) {   // stuck (a wall in the way): step round to an open spot beside it
          const w = walkTo; walkTo = null;
          for (let r = 1.5; r < 6; r += 0.75) { let ok = false; for (let a = 0; a < 6.28; a += 0.5) { const x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r; if (move.free(x, z)) { px = x; pz = z; ok = true; break; } } if (ok) break; }
          w.then();
        } }
      }
      stepT -= dt; if (speed > 0 && !bikes.riding && !rowboat.on && stepT <= 0) { stepT = 0.36; sfx.step(); }
      if (speed > 0 && rowboat.on) {   // paddling: anywhere on the river or the sea; onto a bank (or a jetty, a street) and you step out
        const w = rig.screenToGround(m.x, m.y), L = Math.hypot(w.x, w.z) || 1, k = 0.45;
        child.heading = Math.atan2(w.z, w.x);
        const nx = px + (w.x / L) * speed * k * dt, nz = pz + (w.z / L) * speed * k * dt;
        if (boatWater(nx, nz)) { px = nx; pz = nz; }
        else if (move.free(nx, nz)) { rowboat.leave(); px = nx; pz = nz; hud.whisper('Back on dry land, patrao.', 3); }
        else { const sx = px + (w.x / L) * speed * k * dt, sz = pz; if (boatWater(sx, sz)) px = sx; else if (boatWater(px, nz)) pz = nz; }   // slide along a wall or a pier
      } else if (speed > 0) {
        const w = rig.screenToGround(m.x, m.y), L = Math.hypot(w.x, w.z) || 1;
        child.heading = Math.atan2(w.z, w.x);
        const ox = px, oz = pz;
        [px, pz] = move.step(px, pz, (w.x / L) * speed * dt, (w.z / L) * speed * dt);
        if (!bikes.riding && Math.hypot(px - ox, pz - oz) < speed * dt * 0.3) {   // stopped at the water's edge: into the canoe
          const ax = px + (w.x / L) * 2.5, az = pz + (w.z / L) * 2.5;
          if (boatWater(ax, az)) { px = ax; pz = az; rowboat.board(); hud.whisper('Hop in, patrao! A canoe. Paddle about, and paddle back to the bank to get out.', 5); }
        }
        // walked into the edge of the map: say so, rather than seeming stuck
        const nearEdge = px < T * 4 || pz < T * 4 || px > (d.W - 4) * T || pz > (d.H - 4) * T;
        edgeT -= dt;
        const way = nearEdge ? edgeWay(px, pz, T * 4) : null;
        if (way) { if (!nbrs) travel(way[0], way[1]); }   // walked off this piece of Goa: straight on into the next (a day trip's map, with no Goa round it: the old way)
        else if (nearEdge && Math.hypot(px - ox, pz - oz) < 0.01 && edgeT <= 0) { edgeT = 6; hud.whisper('That much only we have built, bhurgea. Turn back, no?', 3); }
      }
      // thrown by a vehicle
      if (Math.abs(knockX) + Math.abs(knockZ) > 0.1) {
        [px, pz] = move.step(px, pz, knockX * dt, knockZ * dt);
        knockX *= 1 - Math.min(1, dt * 4); knockZ *= 1 - Math.min(1, dt * 4);
      }
    }
    [px, pz] = above.tick(px, pz, plane.flying || !!drive.riding || !!traffic.riding || !!bikes.riding || !!held || rowboat.on || map.isBig); if (above.on) child.obj.visible = false;
    const gy = move.track(px, pz, plane.flying || above.on || rowboat.on || !!held || !!traffic.riding), up = plane.flying || above.on;   // (up: nobody on the street to be hit, barked at or shown things)
    if (rowboat.on && (plane.flying || drive.riding || traffic.riding || held)) rowboat.leave();
    bikes.follow(px - ox, pz - oz, child.heading, performance.now() / 1000, (x, z) => move.standY(x + ox, z + oz));
    const py = plane.flying ? plane.y : held ? held.y : rowboat.on ? rowboat.seat : drive.riding ? gy + 1.2 * CAR_K : traffic.riding ? traffic.riding.obj.position.y + 2.2 * CAR_K : bikes.riding ? bikes.riding.obj.position.y + 0.45 : gy;
    child.obj.position.set(px, py, pz);
    if (!scoot?.on) for (const o of scoots) { o.seen(Math.hypot(o.x - px, o.z - pz)); if (Math.hypot(o.x - px, o.z - pz) < Math.hypot(scoot!.x - px, scoot!.z - pz)) scoot = o; }   // (the one you stand nearest to is the one you get on)
    if (scoot?.on) { child.obj.visible = !scoot.first; child.boy.own(scoot.first); if (!scoot.first) { const q = scoot.seat.getWorldPosition(new THREE.Vector3()); child.obj.position.set(q.x, q.y - 0.55, q.z); } }
    const lampLit = st.lamp;   // the child's torch (L turns it off)
    rowboat.update(dt, px, pz, child.heading, speed > 0);
    child.row(rowboat.on ? paddle : null); child.update(dt, rowboat.on ? 0 : speed, night && lampLit);
    child.obj.rotation.z = hurtT > 0 ? Math.sin(hurtT * 30) * 0.15 : 0; hurtT = Math.max(0, hurtT - dt);

    moon = moonAt(day.min, moonPh, moon); day.moonLight = moon.light;   // the moon: its light at night, its place in the sky
    day.update(dt, scene, hemi, sun, px, pz);
    if (look.wet > 0) { sun.intensity *= 1 - 0.65 * look.wet; hemi.color.lerp(new THREE.Color(0x9aa4ae), 0.3 * look.wet); }   // under the monsoon banks: overcast, hardly a shadow, grey
    if (storm.flash > 0) { hemi.intensity += storm.flash * 4; hemi.color.lerp(new THREE.Color(0xe4ecff), storm.flash); }   // the lightning lights everything for a blink
    if (above.on) { hemi.intensity += 0.5 + day.dark * 1.3; hemi.color.lerp(new THREE.Color(0xfff0dc), 0.6 * day.dark); }   // from above, brighter: the streets must read at dusk and at night too
    windowsLit.value = Math.max(0, day.dark * 1.6 - 0.6);
    waterTime.value += dt; spray.update(waterTime.value, px, pz, 2500, rig.camera.position); rail.update(dt, px, pz);
    const lx = px - ox, lz = pz - oz;   // (where the child is in the current piece's own metres)
    // the other pieces' living layers round you go on living too (their people, traffic, lamps), unless far off
    for (const w of lives) if (w !== cur && w.ready) {
      const wx = px - w.ox, wz = pz - w.oz, away = Math.hypot(Math.max(-wx, 0, wx - w.d.W * T), Math.max(-wz, 0, wz - w.d.H * T));
      if (away > 1500) continue;
      w.signals.update(dt); w.traffic.update(dt, wx, wz, night); w.people.update(dt, day.min, wx, wz); w.crowd.update(dt, day.min, wx, wz, plane.flying && plane.above > 200, PACE ? 0.3 : 0.8);
      w.cows.update(dt); w.areaMgr.update(dt, performance.now() / 1000, wx, wz); w.lamps.min = day.min; w.lamps.lampsNow(wx, wz);
    }
    if (cur !== W0) { cur.lamps.min = day.min; cur.lamps.lampsNow(lx, lz); }   // (the home piece's lamps are the game clock's, above)
    signals.update(dt);
    const hit = traffic.update(dt, lx, lz, night, gy);
    if (hit && scoot?.on) { if (Math.abs(scoot.v) > 1) sfx.thud(0.4); scoot.v *= 0.3; }
    else if (hit && !traffic.riding && !drive.riding && !up) { knockX = hit.kx; knockZ = hit.kz; hurtT = 0.6; }
    people.update(dt, day.min, lx, lz);
    crowd.update(dt, day.min, lx, lz, plane.flying && plane.above > 200, PACE ? 0.6 : 1.5);
    if (!drive.riding && !traffic.riding && !up) { const call = assistants.update(dt, lx, lz, performance.now() / 1000); if (call) { const t = assistants.near(lx, lz) ?? assistants.list.reduce((a, b) => Math.hypot(a.x - lx, a.z - lz) < Math.hypot(b.x - lx, b.z - lz) ? a : b); say(call, 4, G(t)); passport.give('assistant'); } }
    { const c = rentals.closest(lx, lz); pets.update(dt, lx, lz, input.has('shift'), !!(drive.riding || traffic.riding || bikes.riding || up), c ? c.d : 1e9, sfx.bark); }
    // the rental cars: hit by one and you wake up elsewhere, nothing lost (safe while riding a pilot or the bus)
    if (rentals.update(dt, lx, lz, night, !!traffic.riding || up || !!scoot?.on || !!seat?.on)) {
      sfx.crash(); rentals.clearNear(lx, lz); if (drive.riding) { drive.park(); child.obj.visible = true; }
      if (bikes.riding) bikes.park(lx, lz);
      // you wake up in one of the town's places: Panjim's, or the piece you are on (its own town)
      const spots = cur === W0 ? d.places.filter(q => STARTS.includes(q[0])) : cur.d.places.slice(0, 1), q = spots[Math.floor(Math.random() * spots.length)];
      let x = q[1] * T + ox, z = q[2] * T + oz; for (let r = 0; r < 300 && !move.free(x, z); r += 3) { x = q[1] * T + ox + Math.cos(r) * r; z = q[2] * T + oz + Math.sin(r) * r; }
      px = x; pz = z;
      showCard('Oops, a rental car!', `A rental car with the red sign got you, patrao. You wake up in ${q[0]}. Keep away from those cars!`, 4);
    }
    // the danger indicator: a red arrow at the screen edge pointing at the nearest rental within 120 m
    {
      const c0 = traffic.riding ? null : rentals.closest(lx, lz), c = c0 && { ...c0, x: c0.x + ox, z: c0.z + oz };
      if (!c || c.d > 120) dangerEl.style.display = 'none';
      else {
        const v = new THREE.Vector3(c.x, groundAt(c.x, c.z) + 3, c.z).project(rig.camera);
        let sx = v.x, sy = -v.y; if (v.z > 1) { sx = -sx; sy = -sy; }
        const onScreen = v.z <= 1 && Math.abs(sx) < 0.85 && Math.abs(sy) < 0.8;
        const k = onScreen ? 1 : 0.85 / Math.max(Math.abs(sx), Math.abs(sy) / 0.8 * 0.85, 1e-3);
        const X = (sx * k * 0.5 + 0.5) * innerWidth, Y = (sy * k * 0.5 + 0.5) * innerHeight;
        const ang = Math.atan2(sy, sx) * 180 / Math.PI, hot = c.lunge || c.d < 35;
        dangerEl.style.display = 'block'; dangerEl.style.left = `${X}px`; dangerEl.style.top = `${onScreen ? Y - 40 : Y}px`;
        dangerEl.className = hot ? 'hot' : '';
        dangerArrow.style.transform = onScreen ? 'rotate(90deg)' : `rotate(${ang}deg)`;
        dangerTxt.textContent = `${c.lunge ? 'COMING AT YOU! ' : 'Rental '}${Math.round(c.d)} m`;
      }
    }
    // rush hours: the roads fill up 8-10 am and 5-7:30 pm, thin out at midday and empty late at night
    { const h = day.min / 60, n = (h >= 8 && h < 10) || (h >= 17 && h < 19.5) ? 58 : (h >= 7 && h < 21) ? 34 : (h >= 21 && h < 23) || (h >= 6 && h < 7) ? 20 : 10; for (const w of lives) if (w.ready) w.traffic.count = n; }
    const az = areaMgr.tick(lx, lz); if (az) { if (/sand|beach|push/i.test(az.msg ?? '')) passport.give('beach'); if (/jet ?ski/i.test(az.msg ?? '')) passport.give('jetski'); st.points = Math.max(0, st.points + az.pts); if (az.msg) { sfx.done(); hud.whisper(az.msg, 6, true); } }
    boats.update(dt, day.dark, day.min, px, pz, windowsLit.value); cows.update(dt); if (!(PACE && map.busy)) areaMgr.update(dt, performance.now() / 1000, lx, lz); if (plane.flying || Math.min(px, pz, d.W * T - px, d.H * T - pz) < 500) room.near = -1e9;   // (in the air, or close to the next piece: that comes as quickly)
   
    // the shop the child is standing by
    shopT -= dt;
    if (shopT <= 0) {
      const lb = document.getElementById('bLift')!, lt = scoot?.on ? 'Get off' : scoot?.near(px, pz) ? '🛵 Ride' : drive.riding ? 'Park' : bikes.riding ? 'Get off' : traffic.riding ? 'Get off' : drive.near(px, pz) ? '🚗 Drive' : bikes.near(lx, lz) ? 'Ride' : 'Lift';
      if (lb.textContent !== lt) { lb.textContent = lt; lb.classList.toggle('hot', lt === '🚗 Drive'); }
      const ab = document.getElementById('bAuto')!; ab.style.display = drive.riding ? '' : 'none'; const at = drive.auto ? 'Stop auto' : 'Auto drive'; if (ab.textContent !== at) { ab.textContent = at; ab.classList.toggle('hot', !!drive.auto); }
      shopT = 0.4; let nm = '';
      for (const s of shops.list) if (Math.hypot(s.x - lx, s.z - lz) < 12) { nm = s.name; break; }
      shopTag.textContent = nm; shopTag.style.display = nm && !up ? 'block' : 'none'; townEl.style.visibility = nm && !up ? 'hidden' : '';   // (one name at a time: they lie in the same place)
      const cw = cows.near(lx, lz, 4); if (cw && !cowSaid) { hud.whisper(['Moo. The cow does not move, men. Go around.', 'Aay deva, a cow sitting right in the middle!', 'Careful, patrao, she is chewing. Don\'t disturb.'][Math.floor(Math.random() * 3)], 3); cowSaid = true; } else if (!cw) cowSaid = false;
    }
    pumps.update(dt, lx, lz, 100);
    // morning: a new day, a new place
    if (night !== wasNight) {
      if (!night) { dayNo++; startDay(false); }
      wasNight = night;
    }
    if (cardT > 0) { cardT -= dt; if (cardT <= 0) card.style.display = 'none'; }
    const q = above.on ? null : quests.update(dt, lx, lz);
    if (q && q.msg.length > 40) { helped++; passport.give('help1'); if (helped >= 3) passport.give('help3'); }
    if (q) { st.points += q.pts; const big = q.msg.length > 40; (big ? sfx.done : sfx.pick)(); hud.whisper(q.msg, big ? 9 : 2); }

    // the view: held keys turn it steadily, the mouse turns it as it is dragged, it zooms in steps
    if (seat?.on && !drive.riding) seatOff();   // (got out, one way or another)
    const looked = scoot?.on || seat?.on ? (input.held() ? 0 : input.turnDelta * 0.6) + input.heldTurn() * 2 * dt : 0; if (!scoot?.on && !seat?.on) rig.turn(input.heldTurn() * 2.2 * dt + input.turnDelta); input.turnDelta = 0;
    if (input.tiltDelta) { rig.tiltBy(input.tiltDelta); input.tiltDelta = 0; }
    if (input.zoomDelta) { zoomOrClimb(input.zoomDelta); input.zoomDelta = 0; }
    above.jumped(child.obj.position);
    rig.rise = g.glen && !plane.flying && !above.on ? g.glen.lift(px, pz, rig.yaw) * Math.max(0, Math.min(1, (0.5 - rig.tilt) / 0.25)) : 0;   // (looking up the Tambdi Surla falls)
    rig.update(dt, child.obj.position, app.clientWidth / Math.max(1, app.clientHeight));
    if (scoot?.on) { opening = null; scoot.camera(rig.camera, dt, looked, (x, z) => move.free(x, z), day.dark, look.wet); if (mirrors) { const e = scoot.eyeAt; if (mirrors.draw(e.x, e.y, e.z, scoot.h, scoot.lean, look.clipPlanes, [scoot.obj, child.obj], day.dark, look.wet, scoot.first ? 1 : 4)) scoot.mirror(mirrors.picture); } }
    if (seat?.on && drive.riding) { const c = drive.riding; opening = null; seat.camera(rig.camera, dt, looked, c.x, c.z, c.h, drive.v, (x, z) => move.free(x, z), day.dark); if (mirrors && seat.first) { const e = seat.eyeAt; if (mirrors.draw(e.x, e.y, e.z, c.h, 0, look.clipPlanes, [c.obj, child.obj], day.dark, look.wet)) seat.mirror(mirrors.picture); } }
    if (opening) {   // the whole of it from the air, then a glide down to the usual view behind you (at once if you set off or turn the view)
      const c = rig.camera, o = opening, now = performance.now(), el = o.was ? Math.min(0.5, (now - o.was) / 1000) : 0; o.was = now;   // (by the clock: a slow phone does not wait longer)
      if (!document.getElementById('loading')) { o.wait -= el; if (Math.hypot(px - o.x, pz - o.z) > 0.5) o.wait = 0; if (o.wait <= 0) o.t = Math.min(1, o.t + el / 4); }
      const k = o.t * o.t * (3 - 2 * o.t), q = c.quaternion.clone(), p = c.position.clone();
      c.position.set(...o.eye); c.lookAt(...o.at); c.quaternion.slerp(q, k); c.position.lerp(p, k); c.fov = 46 + (32 - 46) * k; c.far = Math.max(c.far, 4000 * (1 - k)); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
      if (o.t >= 1) { c.fov = 32; opening = null; }
    }
    { const cp = rig.camera.position, low = groundAt(cp.x, cp.z) + 4; if (!plane.flying && !eye.on && cp.y < low) { cp.y = low; rig.camera.lookAt(child.obj.position.x, child.obj.position.y + 2, child.obj.position.z); } }   // never inside a hill (looking low, out to the horizon)
    if (plane.flying && rig.camera.far < 9000) { rig.camera.far = 9000; rig.camera.updateProjectionMatrix(); }   // flying: out to the clouds and the boats at sea
    if (shake > 0.01) { rig.camera.position.x += (Math.random() - 0.5) * shake; rig.camera.position.y += (Math.random() - 0.5) * shake; shake *= Math.pow(0.02, dt); }
    // the sun follows the child so its shadows are always sharp where you are
    // the sun crosses from east (morning) to west (evening), low early and late
    const sa = Math.max(0.2, Math.min(Math.PI - 0.2, (day.min - 360) / 720 * Math.PI)), sh = Math.max(0.6, Math.sin(sa))   // never so low that poles and palms cast long stripes across the town;
    sun.position.set(px + Math.cos(sa) * 260, py + sh * 260, pz + 80); sun.target.position.set(px, py, pz);
    if (lampLight) { day.useMap(); lampLight.update(day.dark, px, pz, () => day.litLamps().map(p => new THREE.Vector3(p.x + ox, p.y, p.z + oz)), day.litKey + ox + ',' + oz); }
    if (CLEAR) { const s = goaSun(day.min); sun.position.set(px + s.x * 330, py + s.y * 330, pz + s.z * 330); { const lit = 1 - day.dark; sun.intensity *= 1 + 0.75 * lit; hemi.intensity *= 1 - 0.38 * lit; } }   // where the sun really stands over Goa: in December low in the south even at noon, long shadows all day
    plots?.near(px, pz, plane.flying && plane.above > 350 ? 60 : PACE || (AAA && !detailView.high && !above.on && !plane.flying) ? 160 : FAST && plane.flying ? 200 : 300, room.credit > 0 && !(plane.flying && behind) ? 2.5 : 0, FAST && plane.flying);
    viewUp.on = rig.camera.position.y - py > 45; viewUp.far = plane.flying || (viewUp.on && rig.tilt < 0.42);   // (looking down on the town, the top of the picture is still well under the horizon)
    if (STREET_DETAIL) detailView.high = viewUp.on;   // (the pilot's detail reaches out to the edge of the high view)
    if (STREET_DETAIL) { const want = rig.span < 45 ? 70 : rig.span < 130 && !detailView.high ? 110 : SHADOW_FAR, sc = sun.shadow.camera; if (CLEAR) { sun.shadow.normalBias = want / 2048 * 1.7; sun.shadow.bias = -0.0003; }   // (a texel or so: at the old 1.4 m a shadow stood clear of what cast it, and small things had none)
      if (sc.right !== want) { sc.left = sc.bottom = -want; sc.right = sc.top = want; sc.updateProjectionMatrix(); renderer.shadowMap.needsUpdate = true; } }   // the close-up pilot: close in, the shadow map spent on the nearest 70 m (twice as sharp); the high view, the nearest 110 m
    if (day.dark > 0.5 && moon.up > 0) { const md = moon.dir; sun.position.set(px + md.x * 260, py + Math.max(0.6, md.y) * 260, pz + md.z * 260); }   // at night the light is the moon's, from where it is
    look.setMoon(moon.dir, moon.sun, moon.lit, day.dark);
    { const mu = moonUniforms; mu.uMoon.value.set(moon.dir.x, moon.dir.y, moon.dir.z, moon.lit * moon.up * Math.max(0, day.dark * 1.6 - 0.6) * (1 - day.wet)); mu.uMoonT.value += dt; }   // its path on the water: only at night
    { const cp = rig.camera.position, want = g.glen && !g.patch && !above.on && !plane.flying ? coverAt(cp.x, cp.z) * Math.max(0, Math.min(1, (13 - (cp.y - g.groundAt(cp.x, cp.z))) / 5)) : 0; look.underTrees += (want - look.underTrees) * Math.min(1, dt * 1.6); }
    farTrees.grey.value = g.glen && !g.patch ? look.upland : 0;
    if (look.upland > 0) { const k = look.upland * (1 - day.dark); sun.intensity *= 1 - 0.62 * k; hemi.intensity *= 1 + (g.glen ? 3.2 : 1.75) * k; }   // round Dudhsagar the soft light of the monsoon's cloud, as in every photograph of it running full
    look.upland = !plane.flying && g.wild ? g.glen && !g.patch ? g.glen.mood(px, pz) : g.wild.jungle(px, pz) : 0; look.setSun(new THREE.Vector3(Math.cos(sa), Math.sin(sa) * 0.9 + (day.dark > 0.5 ? -0.4 : 0), 0.3).normalize(), day.dark);   // the sky follows the sun (the new look)
    // the sun itself, low over the sea in the evening: yellow, then deep orange as it goes down
    const eve = Math.max(0, Math.min(1, (day.min - 990) / 130));
    sunDisc.visible = !NEW_LOOK && day.min > 900 && day.min < 1150;   // the new look's sky draws its own sun
    if (sunDisc.visible) {
      const cam = rig.camera.position, dirS = new THREE.Vector3(Math.cos(sa), 0.012 + 0.05 * (1 - eve), 0.12).normalize();
      sunDisc.position.copy(cam).addScaledVector(dirS, 850); sunDisc.scale.setScalar(70 + eve * 40);
      (sunDisc.material as THREE.SpriteMaterial).color.setRGB(1, 0.85 - eve * 0.45, 0.45 - eve * 0.35);
    }
    const camRaw = rig.camera.position.distanceTo(child.obj.position), camD = Math.min(camRaw, plane.flying ? 650 : Infinity);   // in the air the town is drawn no further out than from 650 m (the far land beyond): climbing costs nothing
    const fog = scene.fog as THREE.Fog; fog.near = Math.max(260, camD * 1.5) * (NEW_LOOK ? 1.6 : 1);
    let cullFar = (Math.max(900, camD * 4.5) * (NEW_LOOK ? 1.4 : 1) + 150) * (LIGHT ? 0.72 : 1);   // the town is drawn out to here (phones: less far)
    if (plane.flying && plane.above > 350) cullFar = Math.min(cullFar, plane.above > 500 ? 80 : LIGHT ? 1400 : 2600);   // high up the overview shows the ground: less 3D under the plane, and above 500 m only the plane itself
    const vale = g.glen && !g.patch && !plane.flying && !above.on ? g.glen.clearing(px, pz) : 0; if (vale > 0) { cullFar = Math.max(cullFar, cullFar + ((LIGHT ? 1350 : 2400) - cullFar) * vale); rig.camera.far = Math.max(rig.camera.far, cullFar + 500); rig.camera.updateProjectionMatrix(); }   // (from the Tambdi Surla temple the hills behind are seen, their forest with them: the far land starts only 1.4 km off down in a valley)
    if (above.on) { cullFar = Math.min(cullFar, camRaw * 1.5 + 300); fog.near = camRaw * 2; }   // looking down on the town: only what the screen shows
    if (plane.flying) fog.near = Math.max(fog.near, camRaw * 1.2);   // high up: the haze starts further out, so the taluka shows
    fog.far = horizon ? 2 * Math.max(cullFar, camRaw * 4) - fog.near : cullFar - 150;
    { const hz = Math.max(0.5, Math.min(1, weather.now.vis / 15000)) * (1 - look.wet * 0.35); fog.near *= hz; fog.far *= 0.4 + 0.6 * hz; }   // thick air: the haze closes in   // with the far land behind, the haze is half way at the town's edge (look.ts bends the rest)
    if (look.upland > 0 && !above.on && g.wild) { const k = look.upland, cp = rig.camera.position, D = Math.max(camRaw * 0.4, g.patch ? hyp(cp.x - g.patch.ox - 4205, cp.z - g.patch.oz - 1850) : g.glen!.far(cp.x, cp.z)); fog.near += (-150 - fog.near) * k; fog.far += (Math.max(g.glen && !g.patch ? 1600 + 6400 * g.glen.clearing(cp.x, cp.z) : 1600, D * 4.2) - fog.far) * k; }   // round Dudhsagar the air itself is wet: the haze starts at once and greys the far slopes (the drone film), as much from further back as from close
    const hzA = Math.max(0.5, Math.min(1, weather.now.vis / 15000));   // (thick air brings even the plane's haze in)
    if (plane.flying) {   // in the air the ground is at least the plane's height away: the haze is measured from there, so the land
      // below keeps its own colours (the Ghats' dark forest, the paddy's patchwork, as from space) and only the far
      // horizon softens. Was: above 500 m the 3D is drawn to 80 m only, and the haze, worked out from that, ended
      // nearer than it began, greying out everything under the plane (17 Dec 2026)
      fog.near = Math.max(fog.near, plane.above * 4 * hzA);
      fog.far = Math.max(fog.far, fog.near + plane.above * 30);
    }
    if (g.glen?.temple && !g.patch) hillWood.value = [g.glen.temple.x, g.glen.temple.z, plane.flying ? 0 : g.glen.clearing(px, pz), 9000];
    hills?.update(waterTime.value, px, pz, Math.max(0.05, (1 - 0.93 * day.dark) * (1 - 0.3 * look.wet)));
    if (horizon) { lightHorizon(horizon, day.dark, look.dusk, (0.65 + moon.light) / 1.1, look.wet); look.setClip(px, pz, cullFar); { const soft = !!g.glen?.temple && !g.patch && !plane.flying && !above.on, r0 = ringFade.value.z; let to = cullFar; if (soft) { const c = (terrain.userData.lazy as LazyChunks).clearTo(px, pz, cullFar); if (c < cullFar) to = Math.max(300, c - 170); if (r0 > 0) to = r0 + Math.max(-dt * 900, Math.min(dt * 330, to - r0)); } ringFade.value.set(px, pz, to); landIn = Math.min(to, nbrs?.rings(px, pz, cullFar, dt, soft) ?? to); } }
    let near = '', nd = 1e9;
    for (const p of places) { const dd = hyp(p.X - px, p.Z - pz); if (dd < nd) { nd = dd; near = p.n; } }
    if (!above.on) map.reveal(px, pz, plane.flying ? 30 : 12); map.route = places2.target ? places2.path : [];
    mapT -= dt;
    if (mapT <= 0) { mapT = map.busy ? 0 : PACE ? 0.25 : 0.1; map.wp = places2.target?.name === 'Waypoint' ? [places2.target.x, places2.target.z] : null; map.draw(px, pz, rig.yaw, [...quests.pins.map(s => ({ ...s, x: s.x + ox, z: s.z + oz })), ...(places2.target ? [{ x: places2.target.x, z: places2.target.z, name: places2.target.name, done: false }] : [])], night); }
    // vehicles, people and quest markers come and go: give the new ones the cartoon look too
    inkT -= dt;
    if (inkT <= 0) { inkT = 0.5; for (const w of lives) if (w.ready) for (const gr of [w.traffic.group, w.people.group, w.quests.group]) toonify(gr, [gr], () => false); }
    if (!veil) visitLine.update(px, pz);   // (not before the loader has gone)
    disc.update(px, pz, performance.now() / 1000, !up);   // places are found on foot, not from the air
    const seen = places2.update(px, pz, rig.camera, performance.now() / 1000, !up);
    if (seen) { st.points += 5; hud.whisper(`${seen.name}! ${seen.note}`, 6); passport.give('p:' + seen.name); }
    // flying to a place: its ring in the sky; through it is arriving (the trail's places there are found, as on foot)
    if (rings.update(dt, performance.now() / 1000, places2.target, plane.flying ? plane.obj.position : null)) {
      const tg = places2.target!; places2.target = null; sfx.done();
      disc.update(tg.x, tg.z, performance.now() / 1000, true);
      const known = places2.list.find(q => q === tg || q.name === tg.name);
      if (known && !known.seen) { known.seen = true; st.points += 5; passport.give('p:' + known.name); }
      hud.whisper(tg.name === 'Waypoint' ? 'Right through, patrao! You made it.' : `Welcome to ${tg.name}, patrao!${known?.note ? ' ' + known.note : ''}`, 6);
    }
    // the full trees' ring goes with the view every frame, and the trees between the camera and you fold away softly (three
    // times a second, with the squares below, whole rows of trees came and went in steps)
    ringFar = !ringFar || !ringGoal ? ringGoal : ringFar + Math.max(-dt * 150, Math.min(dt * 150, ringGoal - ringFar));   // (another size of ring, in and out of the jungle, comes gently)
    if (g.glen?.temple && !g.patch) {   // the forest round Tambdi Surla: its far crowns only as far out as the land and its trees are all there, and from there they grow in, tree by tree
      if ((outT -= dt) <= 0) { outT = 0.25; const far = Math.min(cullFar, 2300), [ax, az, ar] = plantedTo; outGoal = plane.flying || above.on ? 1e9 : Math.min(far, ar === Infinity ? far : Math.max(0, ar - 170 - hyp(ax - px, az - pz)), (terrain.userData.lazy as LazyChunks).clearTo(px, pz, far), nbrs?.clearTo(px, pz, far) ?? far); }
      const o = farTrees.out.value; o.x = px; o.y = pz; if (outGoal > 1e8) o.z = 1e9; else { if (o.z > 1e8) o.z = outGoal; o.z += Math.max(-dt * 700, Math.min(dt * 240, outGoal - o.z)); if (o.z < 1e8 && landIn < 1e8) { const k = Math.max(0, Math.min(1, (landIn / cullFar - 0.75) / 0.25)); o.z = Math.min(o.z, landIn * (0.74 + 0.22 * k)); } }   // (and never past the ground they stand on, which dissolves in ahead of them)
    }
    { const { tcx, tcz, treeR } = treeRing(ringFar); farTrees.eye.value.set(tcx, tcz); farTrees.near.value = treeR;
      const fold = !plane.flying && rig.span < 260 && jungleHere(px, pz) ? 1 : 0, f = farTrees.fold; f.value += Math.max(-dt * 1.5, Math.min(dt * 1.5, fold - f.value));
      if (f.value > 0) farTrees.clear.value = rig.camera.position.distanceTo(foldAt.set(px, g.groundAt(px, pz), pz)); }
    // performance: hide what is far away (trees by map square, and small things one by one); the haze hides the rest
    cullT -= dt;
    if (cullT <= 0) {
      cullT = 0.3;
      for (const w of lives) if (w.ready) w.areaMgr.refresh(px - w.ox, pz - w.oz);
      lifeTick();   // the next piece's living layer: made as you near it, handed over once you are well inside, dropped far behind
      const far = cullFar, near = 320;
      cullInstances(LIGHT ? 380 : 520); if (FAST) day.thinHeads(px, pz, 520); map.loadedR = far; for (const w of lives) if (w !== W0 && w.ready) w.cullInstances(px - w.ox, pz - w.oz, LIGHT ? 380 : 520);
      lazyFar = far;   // the squares coming into view are built a few at a time, every frame (below)
      cullChunks(blds.group, px, pz, far); lodBuildings(blds.group, rig.camera.position.x, rig.camera.position.y, rig.camera.position.z); for (const sq of roads.group.children) cullChunks(sq, px, pz, far + 640);   // (road squares are 1200 m across, 850 m from middle to corner: at the houses' margin a street went while its near end was still in view, its cars left driving on grass; flying, a road square is built before the houses round it)
      nbrs?.lodBuildings(rig.camera.position);   // houses: near, every porch and tank; far, the light version
      { const overview = plane.flying && plane.above > 500; terrain.visible = blds.group.visible = roads.group.visible = !overview; }
      canopyAmount.value = plane.flying ? 1 - Math.max(0, Math.min(1, (plane.above - 450) / 70)) : 1;   // the woods' crowns on the flat land, gone in the overview   // over 500 m the map below, not a little disc of 3D ground under the plane   // the streets, square by square
      if (starGroup) cullChunks(starGroup, px, pz, Math.min(far, 900));   // Christmas stars near the child
      for (const w of lives) if (w.ready) { cullChunks(w.streetLife.group, px - w.ox, pz - w.oz, Math.min(far, NEW_LOOK ? 600 : far)); w.streetLife.near(px - w.ox, pz - w.oz, Math.min(far, NEW_LOOK ? 600 : far)); } cullChunks(terrain, px, pz, far + 100);   // building squares beyond the haze
      highUp = plane.flying && plane.above > (highUp ? 320 : 380);   // (a margin: hovering round one height switched the trees back and forth)
      const high = highUp;   // high up: the overview shows the green, and cars are specks
      // the full trees: out to where the haze takes them; flying high, still in a ring below the plane, so the woods under you
      // never turn into the simple canopies (they changed shape all at once as you climbed) and the swap happens far out
      ringGoal = plane.flying && plane.above > 500 ? 0 : !high && jungleHere(px, pz) ? 360 : high ? (LIGHT ? 300 : 450) : NEW_LOOK ? Math.min(far + 170, LIGHT ? 420 : 700) : far + 170;   // (over 500 m the overview: no trees left in a little patch under the plane)
      if (!ringFar) ringFar = ringGoal;   // (the very first look: the whole ring at once, or only the trees beside you stood until the next one)
      for (const w of lives) if (w.ready) w.traffic.group.visible = !high;
      // the full trees' ring: the same size, but centred from the camera two fifths of the way to the child (the camera trails
      // far behind the plane: centred on the child alone, the ground nearest the camera, biggest on screen, got the simple
      // canopies, flat blobs up close). A wider ring took a phone's frame past eleven million triangles
      const { bx, bz, tcx, tcz, treeR } = treeRing(ringFar);
      // (each 240 m square is drawn while any of it is inside the ring: its trees fade out tree by tree on the graphics card)
      // the squares of trees close to the camera's nearest ground or to the child in their fine make, the rest coarse
      const camP = rig.camera.position, farOff = (x: number, z: number) => hyp(x - camP.x, z - camP.z, camP.y * 0.4) > 450 + 170;   // (a square's middle; 170: half a square) past this, the trees' far kind
      const near1 = jungleHere(px, pz) ? 0.8 : 1;   // (a closed jungle: twice as many trees to the hectare)
      const fine = (x: number, z: number) => hyp(x - bx, z - bz) < (LIGHT ? 240 : 320) * near1 || hyp(x - px, z - pz) < (LIGHT ? 180 : 260) * near1;
      const groundReady = terrain.userData.ready as (x: number, z: number, half: number) => boolean;   // (trees wait for their ground)
      // (where each square is, kept in a list: to ask forty thousand squares one by one was a 10 ms frame, three times a second. Only
      // those in reach, or shown the last time, are looked at; the ground is asked once for all the kinds of tree on a square)
      const tk = treeGroup.children; if (cells.n !== tk.length) { const n0 = Math.min(Math.max(0, cells.n), tk.length); cells.n = tk.length; if (cells.was.length < tk.length) { const at = new Float64Array(tk.length * 4).fill(NaN), was = new Uint8Array(tk.length * 2).fill(1); at.set(cells.at); was.set(cells.was); cells.at = at; cells.was = was; } for (let i = n0; i < tk.length; i++) { const c = tk[i].userData.cell as [number, number] | undefined; if (c) { cells.at[i * 2] = c[0]; cells.at[i * 2 + 1] = c[1]; } } }
      const treeR2 = treeR + 210; let gx = NaN, gz = NaN, gr = false;
      for (let i = 0; i < tk.length; i++) { const cx = cells.at[i * 2], cz = cells.at[i * 2 + 1]; if (cx !== cx) continue; const inR = Math.abs(cx - tcx) < treeR2 && hyp(cx - tcx, cz - tcz) < treeR2; if (!inR && !cells.was[i]) continue;
        if (inR && (cx !== gx || cz !== gz)) { gx = cx; gz = cz; gr = groundReady(cx, cz, 119); } const c = [cx, cz], m = tk[i]; m.visible = inR && gr; cells.was[i] = inR ? 1 : 0; const lod = m.userData.lod as THREE.BufferGeometry[] | undefined; if (lod && m.visible) { const f = fine(c[0], c[1]); (m as THREE.Mesh).geometry = f ? lod[1] : farOff(c[0], c[1]) ? lod[2] ?? lod[0] : lod[0]; m.castShadow = f; } }   // (only the near trees cast shadows: the rest were half the frame's triangles again in the shadow pass)
      // far off, the simple canopies: from just inside where the full trees end, out to the haze (none above 500 m: the overview)
      const farTree = plane.flying && plane.above > 500 ? 0 : far;
      farTrees.band.value = LIGHT ? 90 : 130;
      for (const m of (treeGroup.userData.far as THREE.Group).children) { const c = m.userData.cell as [number, number]; m.visible = farTree > 0 && hyp(c[0] - px, c[1] - pz) < farTree + 680; }   // (none at all over 500 m)
      nbrs?.update(px, pz, far, treeR + 210, far + 400, plane.flying && plane.above > 500 ? 0 : far, [tcx, tcz]);
      nbrs?.treeDetail(fine, farOff);
      sharp?.update(px, pz, plane.flying);
      crops.update(px, pz, !plane.flying);
      kula?.update(px, pz, (x, z) => inPiece(x, z) ? g.heightAt(x, z) : nbrs?.groundAt(x, z) ?? null, (x, z) => inPiece(x, z) && (bi.solid(x, z, 2) || !!si.at(x, z)));   // [kula hook] the areca plantations round the player (world/kula.ts)   // any height: low over the coast the next piece's ground may not be in yet, and the far land's 40 m picture smears there (was above 350 m only)
      for (const w of lives) if (w.ready) for (const gr of w.smallStuff) for (const o of gr.children) o.visible = hyp(o.position.x + w.ox - px, o.position.z + w.oz - pz) < near || o.position.lengthSq() === 0;   // (people show and hide themselves)
      for (const o of drive.group.children) o.visible = hyp(o.position.x - px, o.position.z - pz) < near || o.position.lengthSq() === 0;
    }
    // the squares of houses and ground coming into view: one at a time, nearest first, while the frame has time (phones:
    // one a frame; a burst of them every few frames, tens of milliseconds each on a phone, was the lag)
    if (!(PACE && map.busy)) { const t0 = performance.now(), early = performance.now() - startedAt < 4000, most = PACE ? (early ? 6 : 0) : early ? 14 : plane.flying ? (FAST ? 6 : 7) : 4, budget = PACE ? most : Math.max(1.5, Math.min(most, room.ms)), used0 = room.used, slice = PACE ? 3 : Math.min(4, budget);   // (a square is built a slice of a few ms at a time; phones one slice a frame: several were the stutter flying over a town; in the first seconds more, for the squares left out of the start)
      // whichever square is nearest the child, here or past this piece's edge (the ground a little ahead of the houses)
      // flying, what lies ahead comes first: the land behind the plane is out of sight before it is built. On foot, with nothing left
      // to build round you, the squares farther out are made in the spare time, so the town is there when you take off
      const air = FAST && !PACE && plane.flying; if (air) { const v = Math.hypot(px - was.x, pz - was.z); if (v > 0.05 && v < 60) { was.dx += ((px - was.x) / v - was.dx) * 0.1; was.dz += ((pz - was.z) / v - was.dz) * 0.1; } } was.x = px; was.z = pz;
      const ax = px + (air ? was.dx * 260 : 0), az = pz + (air ? was.dz * 260 : 0), spare = FAST && !PACE && !plane.flying && !behind && !early, more = spare && ownWork < 20 && aheadN++ % 3 === 0 ? Math.max(0, 1250 - lazyFar) : 0;   // (one frame in three, and not where the frame is full already)
      const list = [{ lz: terrain.userData.lazy as LazyChunks, x: ax, z: az, r: lazyFar + 600 + more, bias: 150, shade: groundShade.at }, { lz: blds.lazy, x: ax, z: az, r: lazyFar + 300 + more, bias: 0, shade: groundShade.at }, { lz: roads.lazy, x: ax, z: az, r: lazyFar + 850 + more, bias: plane.flying ? 700 : 120, shade: groundShade.at }, ...lives.filter(w => w.ready).map(w => ({ lz: w.crowd.lazy, x: px - w.ox, z: pz - w.oz, r: w.crowd.buildR, bias: -60, shade: groundShade.at })), ...(nbrs?.waiting() ?? [])];
      behind = false;
      for (;;) {
        let best = null as (typeof list)[number] | null, bd = Infinity;
        for (const c of list) { const dd = c.lz.nearest(c.x, c.z, c.r) - c.bias; if (dd < bd) { bd = dd; best = c; } }
        if (best && (bd + best.bias < lazyFar + 300)) behind = true;   // (still something in reach to build)
        if (!best || (room.credit <= 0 && (plane.flying || bd + best.bias > 150))) break;   // (overspent: only what the child is about to stand on)
        const prev = groundShade.at; groundShade.at = best.shade; best.lz.ensureOne(best.x, best.z, best.r, slice); groundShade.at = prev;
        if (performance.now() - t0 >= budget || (more && !behind)) break;
      }
      if (treeRest && !PACE && (room.credit > 0 || plane.flying)) { const t1 = performance.now(), ms = plane.flying ? 8 : above.on ? 10 : scoot?.on || nearFirst() ? 2 : 5; do { if (treeRest.next().done) { treeRest = null; break; } } while (performance.now() - t1 < ms); room.ms = Math.max(0.6, room.ms - (performance.now() - t1)); }
      if (room.credit > 0 && !(air && behind)) lifeStep(PACE ? 3 : Math.min(5, Math.max(1.5, room.ms))); buildT = performance.now() - t0; room.used = used0; }   // (and a slice of the next piece's living layer, when one is being made)
    if (horizon) { const c = rig.camera.position, over = c.y - horizon.userData.heightAt(c.x, c.z); look.farNear = 60 + 1400 * Math.max(0, Math.min(1, (260 - over) / 200)) * Math.max(0, Math.min(1, (g.groundAt(px, pz) - 40) / 60)); if (hillWood.value[2]) look.farNear += (300 - look.farNear) * hillWood.value[2]; }   // (down in a valley of the Ghats the far land's coarse hills would hang over the camera)
    child.carry(); if (AAA) aaaTick(scene, dt);   // (the realistic pilot: what has been built since, upgraded)
    if (FAST) cullView(scene, rig.camera, px, pz, sun.shadow.camera.right, dt);   // (only what is in sight, or throws a shadow into it)
    if (rideRain) { const o = onLine(px, pz); rideRain.update(dt, look.wet, day.dark, rig.camera, renderer, g.groundAt(o.x, o.z) + 0.2, o.d < 150); }
    if (!(PACE && map.busy && ++mapSkip % 8) || sizeDue) { sizeNow(); if (FAST) { const draw = () => drawShown(treeGroup, () => look.render()); if (PACE && RIDE && (scoot?.on || seat?.on)) drawNear(scene, px, pz, draw); else draw(); } else look.render(); }   // (a phone: while the big map moves, the town behind it is drawn only now and then)
    // the things you can tap, a few times a second
    bubT -= dt;
    if (bubT <= 0) {
      bubT = 0.2;
      const on = !drive.riding && !traffic.riding && !bikes.riding && !held && !map.isBig && !up, list: (Thing & { d: number })[] = [];
      if (on) {
        // (x, z: in a piece's own metres; wx, wz: that piece's place) the bubbles of every piece round you, the next one's too
        let wx = 0, wz = 0;
        const add = (key: string, x0: number, z0: number, icon: string, label: string, act: () => void, h = 3) => { const x = x0 + wx, z = z0 + wz, d2 = Math.hypot(x - px, z - pz); if (d2 < 18) list.push({ key, x, z, y: groundAt(x, z) + h, icon, label, act, d: d2 }); };
        const go = (x0: number, z0: number, then: () => void) => { walkTo = { x: x0 + wx, z: z0 + wz, then }; };
        for (const w of lives) {
          if (!w.ready) continue; wx = w.ox; wz = w.oz;
          const lpx = px - wx, lpz = pz - wz; if (lpx < -40 || lpz < -40 || lpx > w.d.W * T + 40 || lpz > w.d.H * T + 40) continue;
          const k = w === W0 ? '' : w.key, ww = w.quests.waiting, gx = wx, gz = wz, at = (o: { x: number; z: number }) => ({ x: o.x + gx, z: o.z + gz });
          ww.forEach((q, i) => add(k + 'q' + i, q.at!.x, q.at!.z, '!', 'Help', () => go(q.at!.x, q.at!.z, () => talk(at(q.at!))), 3.6));
          for (const p of w.people.list) if (p.phase !== 'home' && !ww.some(q => Math.hypot(q.at!.x - p.x, q.at!.z - p.z) < 3)) add(k + 'p' + p.c.name, p.x, p.z, '💬', p.c.name.split(' ')[0].replace(/^(Mrs?\.|Mr\.|Fr\.|Dr\.)$/, p.c.name.split(' ')[1] ?? ''), () => go(p.x, p.z, () => talk(at(p))), 3.2);
          for (const t of w.assistants.list) add(k + 't' + t.shop.was, t.x, t.z, '₹', 'Deals', () => go(t.x, t.z, () => talk(at(t))), 3.2);
          for (const a of w.pets.list) if (a !== w.pets.mine) add(k + 'a' + a.hx + ',' + a.hz, a.x, a.z, '🍪', a.kind === 'dog' ? 'Feed' : 'Cat', () => go(a.x, a.z, () => talk(at(a))), 1.3);
          for (const p of w.people.list) if (p.phase === 'work' && foodOf(p.c.job).length) add(k + 'f' + p.c.name, p.x + 0.8, p.z, '🍛', 'Eat', () => go(p.x, p.z, () => eat(p.c.job, p.c.name.split(' ')[0])), 3.9);
          for (const s of w.shops.list) if (/cafe|restaurant|fast_food|bakery/.test(s.kind)) add(k + 's' + s.x + s.z, s.x, s.z, '🍛', s.kind === 'bakery' ? 'Bakery' : 'Café', () => go(s.x, s.z, () => eat(s.kind === 'bakery' ? 'bakery' : 'cafe', '')), 4.5);
        }
        wx = 0; wz = 0;   // (the rest are the game's own: already in its metres)
        for (const e of allEv) if (e.type === 'business') add('b' + e.id, e.x, e.z, '🏪', e.title.replace(' (sample)', ''), () => evCard.show(e), 5.5);
        const ramp = ferries.riding ? null : ferries.rampNear(px, pz);
        if (ramp) add('ferry', ramp.x, ramp.z, '⛴', 'Ferry', () => go(ramp.x, ramp.z, () => { if (!ferries.wait(ramp.f, ramp.end)) hud.whisper(`Waiting for the ${ramp.f.name}. It comes and goes all day, patrao: stand by the ramp.`, 5, true); }), 2.5);
        const jp = jeeps.near(px, pz, 45); if (jp && jp.parked !== null) add('jeep', jp.obj.position.x, jp.obj.position.z, '🚙', 'Jeep ride', () => go(jp.obj.position.x, jp.obj.position.z, () => takeJeep()), 4);
        const car = drive.near(px, pz, 14); if (car) add('car', car.x, car.z, '🚗', 'Drive', () => go(car.x, car.z, () => lift()), 2.6);
      }
      if (plane.flying && plane.phase === 'cruise' && plane.above < 220) {   // flying low: what's on below shows, tap one for its card
        const ICON: Record<string, string> = { event: '★', story: '✎', business: '🏪', ad: '₹' };
        for (const e of allEv) { const d2 = Math.hypot(e.x - px, e.z - pz); if (d2 < 1600) list.push({ key: 'f' + e.id, x: e.x, z: e.z, y: g.groundAt(e.x, e.z) + 14, icon: ICON[e.type] ?? '★', label: e.title.replace(' (sample)', '').slice(0, 26), act: () => evCard.show(e), d: d2 }); }
      }
      list.sort((a, b) => a.d - b.d); bubbles.set(list.slice(0, plane.flying ? 8 : 6));
      // stamps for places reached, the night, a car pushed out of the sand, the jet ski
      if (night) passport.give('night');
    }
    bubbles.update(rig.camera);
    // what is around the child, for the soundscape (a few times a second)
    whereT -= dt;
    if (whereT <= 0) {
      whereT = 0.4;
      let sea = 0; for (const r of [15, 35, 70]) for (let a2 = 0; a2 < 6.28; a2 += 0.785) if (g.isWet(px + Math.cos(a2) * r, pz + Math.sin(a2) * r)) sea = Math.max(sea, 1 - (r - 15) / 80);
      let road = 0; for (const r of [0, 12, 25]) for (let a2 = 0; a2 < 6.28; a2 += 1.57) if (si.at(px + Math.cos(a2) * r, pz + Math.sin(a2) * r)) road = Math.max(road, 1 - r / 40);
      let trees = 0; for (let a2 = 0; a2 < 6.28; a2 += 0.785) { const ch = d.rows[Math.floor((pz + Math.sin(a2) * 30) / T)]?.[Math.floor((px + Math.cos(a2) * 30) / T)]; if (ch === 'F' || ch === 'G' || ch === 'P') trees += 0.125; }
      let cd = 1e9; for (const [cx2, cz2] of churches) cd = Math.min(cd, Math.hypot(cx2 - px, cz2 - pz));
      where = { sea, road, trees, church: Math.max(0, 1 - cd / 700), night: day.dark, minute: day.min };
    }
    ambience.update(dt, where); music.update();
    if (st.points > lastPts) { const v = child.obj.position.clone(); v.y += 3; v.project(rig.camera); bubbles.pop(`+${st.points - lastPts} ⭐`, (v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight); }
    lastPts = st.points;
    // the sea, now and then, when it is close
    waveT -= dt; if (waveT <= 0) { waveT = 3.2; if ([[25, 0], [-25, 0], [0, 25], [0, -25]].some(([a, b]) => g.isWet(px + a, pz + b))) sfx.wave(); }
    const t = quests.target;
    const hint = t && quests.cur?.kind !== 'collect' ? `${Math.round(Math.hypot(t.x + ox - px, t.z + oz - pz) / 10) * 10} m` : '';
    hud.update(dt, renderer, { points: st.points, time: day.label + (night ? ' · night' : ''), placeName: nd < 400 ? near : '', objective: quests.objective, riding: !!traffic.riding || !!drive.riding, hint });
  };
  (window as unknown as { rkFrame: (dt: number) => void }).rkFrame = frame;   // for tests: run one frame by hand
  // adaptive resolution: draw fewer pixels when frames run slow, more when there is room, so it stays smooth
  let pr = renderer.getPixelRatio(), slow = 0, fast = 0, odd = false;
  pace = FAST && (!PACE || RIDE) && !pixelMode ? new Pace(renderer, look, PACE) : null;   // (phones in the ride too: a phone short of processor time was given fewer and fewer pixels, which helped nothing and never came back)
  (window as unknown as { rk: { pace: unknown } }).rk.pace = pace; if (FAST) { placeShown(scene); shadePass(renderer, scene); }
  const maxPR = LIGHT ? Math.min(1.75, devicePixelRatio) : Math.min(2, Math.max(1.5, devicePixelRatio)), minPR = LIGHT ? 1.25 : Math.min(1.25, devicePixelRatio);   // never so low it looks blurry
  // phones: 30 frames a second is smooth enough here and runs the GPU half as hard (they were getting hot)
  let plantTurn = false, resting = false;   // (riding on a phone: the far trees take turns with the other builders, which share one small budget a frame; five of them at work at once were a third of each frame, 25 Dec 2026)
  let fxMade = !above.on, wasUp = false, acc = 0, still = 0, shadowT = 0, lastPx = 0, lastPz = 0;
  for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(ev, () => { still = 0; }, { passive: true });
  above.open();
  let prep = 0; const prepT = performance.now();   // the first frame: gone through once without drawing, drawn when its shaders are made
  let veil = 2; const drawn = () => { if (veil && !--veil) { hideLoader(); if (FAST && !LIGHT) patient(renderer, AAA ? aaaPlain : undefined); treeRest = (function* () { for (const r of [1300, 2200, 3500, 6000, 8500, 11000, 14000, Infinity]) yield* plant(px, pz, r); })(); } };   // (the first frame puts everything near you on the card, seconds of it on a first visit: under the loader, not after it)
  renderer.setAnimationLoop(() => {
    if (realRide?.on) { clock.getDelta(); return; }   // (the realistic ride has the screen)
    // gone through again until a round asks for no new shader (each round builds a little more of what is round you)
    if (prep < 9 && !above.asleep) {
      const late = performance.now() - prepT > 12000; if (prep && !late && !shadersReady(renderer) || !late && (spray.coming(px, pz) || templeModel.coming)) return;   // (at the foot of a big fall its rock and water too are made before the loader goes; at Tambdi Surla the temple)
      const n = renderer.info.programs?.length ?? 0; if (AAA) aaaTick(scene, 9, true);
      if (!late) rehearse(renderer, () => { try { frame(0.016); } catch (e) { frameError(e); } });
      prep++; if (late || (prep > 1 && (renderer.info.programs?.length ?? 0) === n)) prep = 9; else return;
    }
    if (treeRest && (above.asleep || (PACE && !(RIDE && (scoot?.on || seat?.on) && !(plantTurn = !plantTurn && room.credit > 0))))) { const t0 = performance.now(); do { if (treeRest.next().done) { treeRest = null; break; } } while (performance.now() - t0 < (above.asleep ? 12 : plane.flying || above.on ? 9 : 5)); if (PACE) room.credit -= performance.now() - t0; }   // (a computer's game: out of what the frame has left for building, below)
    if (above.asleep) { drawn(); clock.getDelta(); if (!fxMade) { fxMade = true; look.rest(false); look.render(); look.rest(above.on); } return; }   // (the map has the screen)
    if (PACE) {
      acc += clock.getDelta();
      const idle = still > 3 && !plane.flying && !drive.riding && !traffic.riding && !map.busy;   // nothing going on: 15 frames a second
      resting = idle; if (acc < (idle ? 1 / 15.5 : 1 / 31)) return;
      still += acc; if (Math.hypot(px - lastPx, pz - lastPz) > 0.05) still = 0; lastPx = px; lastPz = pz;
      shadowT -= acc; if (shadowT <= 0) { shadowT = 0.25; renderer.shadowMap.needsUpdate = true; }
    }
    const dt = PACE ? acc : clock.getDelta(); acc = 0;
    if (above.on !== wasUp) { wasUp = above.on; look.rest(wasUp); if (!LIGHT) resizeSoon(wasUp ? Math.min(pr, Math.max(1, devicePixelRatio * 0.8)) : pr); slow = fast = 0; }   // (from above: fewer pixels, for a smooth slide over the town)
    for (const w of lives) for (const o of w.group.children) if (o.children[0]?.name === 'street detail') o.children[0].visible = !above.high;
    if (!PACE) { const high = CLEAR && detailView.high; renderer.shadowMap.autoUpdate = !above.on && !high; if ((above.on || high) && (shadowT -= dt) <= 0) { shadowT = above.on ? 0.25 : 0.12; renderer.shadowMap.needsUpdate = true; }
      if (FAST && !above.on && !high) { renderer.shadowMap.autoUpdate = false; if (odd = !odd) renderer.shadowMap.needsUpdate = true; } }   // (from above the shadows hardly move: four times a second; in the street, every other frame)
    // one bad frame must not stop the game: three.js asks for the next frame only after this one returns, so a single
    // error (a phone short of memory, a rare case somewhere) froze everything, the minimap too, for good
    const t0 = performance.now(); pace?.open();
    try { frame(Math.min(0.05, dt)); above.drawn(); } catch (e) { frameError(e); } drawn();
    pace?.close();
    if (pace) { if (!above.on && !resting) pace.tick(dt, performance.now() - t0); return; }   // (30 frames a second at least: world/pace.ts)
    if (dt > (PACE ? 1 / 22 : 1 / 28)) { slow++; fast = 0; } else if (dt < (PACE ? 1 / 29 : 1 / 57)) { fast++; slow = 0; }
    if (slow > 60 && !above.on && look.degrade()) slow = 0;   // too slow: first drop an effect, then draw fewer pixels
    if (pixelMode || above.on) { slow = fast = 0; return; }   // pixel-art mode has its own fixed resolution
    if (slow > 60 && pr > minPR) { pr = Math.max(minPR, pr - 0.25); resizeSoon(pr); slow = 0; }
    if (fast > 180 && pr < maxPR) { pr = Math.min(maxPR, pr + 0.25); resizeSoon(pr); fast = 0; }
  });
}

/** A frame that failed: noted (window.rkErrors, and the console once per kind) and the game carries on. */
const seenErr = new Set<string>();
function frameError(e: unknown) {
  const msg = e instanceof Error ? `${e.message} @ ${(e.stack ?? '').split('\n').slice(1, 3).join(' | ').trim()}` : String(e);
  const w = window as unknown as { rkErrors?: string[] }; (w.rkErrors ??= []).push(msg); if (w.rkErrors.length > 50) w.rkErrors.shift();
  if (!seenErr.has(msg)) { seenErr.add(msg); console.error('frame', e); }
}

start().catch(e => { const l = document.getElementById('loading'); if (l) l.textContent = 'Could not start: ' + e.message; console.error(e); });
