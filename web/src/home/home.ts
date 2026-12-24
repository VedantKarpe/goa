// The map home, the game's front page (every visit that isn't headed for a spot in Goa: see index.html): it opens on all of Goa, gently 3D, with what's on and the
// places of the Goa trail on it. Pick one: its card, then Walk in (that piece of Goa loads and you stand there) or Fly
// there (you arrive in the plane above it). Returning players can carry on where they left off. Nothing of the 3D
// game is loaded until a place is chosen: this module and its few small files are all the home asks for.
// (ui.ts has the chips, the sheet and the links; this file draws Goa with its own small WebGL relief.)
// Two maps in one: this light map opens Goa fast; once it is showing, MapLibre (mlmap.ts: our 30 m terrain, our picture
// or the street map with 3D buildings, our beams over today's events) loads quietly behind it and takes over, from the
// same view, when you zoom in close, pick a place or ask for the street map.
import { Relief, perspective, lookAt, mul, type Mat } from './relief';
import type { Spot } from './spots';
import type { MapInfo, Grid } from './geo';
import type { MlMap } from './mlmap';
import { TOWN, townUnder } from './town';
import { fetchAhead } from './ahead';
import { SKIES, skies, type Eye } from './skies';
import { seaOver } from './sea';
import { HomeUI, page, uncover, loadGrid, img, esc, REAL, PHONE, base } from './ui';

const HANDOFF = 30;   // km from the ground: closer than this, the hybrid hands over to MapLibre (a picked place is 26)

const FOV = 40 * Math.PI / 180, TAN = Math.tan(FOV / 2);
const t0 = performance.now();

type Cam = { x: number; z: number; d: number; tilt: number; head: number };

// ── the page ───────────────────────────────────────────────────────────────────────────────────────────────────────
const { root, chips: chipsEl, sheet } = page('<canvas id="hmap"></canvas><div id="hlabels"></div><div id="hpins"></div>'
  + '<div id="hml" class="later"></div><button id="hstyle" type="button">🗺️ Street map</button>');
const cv = root.querySelector<HTMLCanvasElement>('#hmap')!, pinsEl = root.querySelector<HTMLDivElement>('#hpins')!, labelsEl = root.querySelector<HTMLDivElement>('#hlabels')!;

let relief: Relief;
try { relief = new Relief(cv); } catch { uncover(); sheet.innerHTML = `<p>This browser can't draw the map. <a href="${base}">Start the game</a></p>`; throw new Error('no WebGL'); }

// ── state ──────────────────────────────────────────────────────────────────────────────────────────────────────────
let ui: HomeUI | null = null, dirty = true;
type P = { x: number; z: number; y: number };
const at = new Map<Spot, P>();   // each place on the sheet (km) and its drawn height
let towns: { n: string; r: number; x: number; z: number; y: number }[] = [], townsFrom: unknown = null;
const cam: Cam = { x: 50, z: 50, d: 260, tilt: 58, head: 24 }, goal: Cam = { ...cam };
let ease = 1.3;   // how quickly the view catches up (a second): the opening flight settles slowly, later moves quicker
let ml: MlMap | null = null, mlReady = false, handed = false, wantStreet = false, gridRef: Grid | null = null;
let town: { begin(): void } | null = null, sky: (() => void) | null = null, down: (() => void) | null = null, sea: ((on: boolean) => void) | null = null;   // the clouds and the sign over Panjim (skies.ts)

// ── data ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const timing: Record<string, number> = { start: Math.round(t0) };   // ms from the page being asked for
(window as unknown as { vgHome: unknown }).vgHome = { timing, cam, goal };

(async () => {
  const [grid, rel] = await Promise.all([loadGrid(), img(PHONE ? 'data/goa/relief-lo.png' : 'data/goa/relief.png')]);   // (320 m on a phone, 160 m elsewhere)
  const m: MapInfo = grid.m;
  relief.open = SKIES && !REAL;
  relief.setRelief(rel, m.w, m.h, m.px * 20 / 1000, PHONE ? 8 : 4, PHONE); relief.setPicture(null);
  fit(goal); cam.x = goal.x; cam.z = goal.z - 30; timing.ground = Math.round(performance.now());
  dirty = true;
  // a small copy first (a phone has it in a second or two), then the full picture
  const pic = REAL ? 'sat' : 'map'; let full = false;
  img(`data/goa/${pic}-lo.jpg`).then(p => { if (full) return; relief.setPicture(p); timing.pictureLo = Math.round(performance.now()); dirty = true; }).catch(() => {});
  const fullPic = img(`data/goa/${pic}.jpg`).then(p => { full = true; relief.setPicture(p); timing.picture = Math.round(performance.now()); dirty = true; }).catch(() => {});
  gridRef = grid;
  if (relief.open) img(`data/goa/beyond${PHONE ? '-lo' : ''}.webp`).then(p => { relief.setBeyond(p); timing.beyond = Math.round(performance.now()); dirty = true; }).catch(() => {});   // the land past the border
  // the light on the hills (80 m), after the picture on a phone (on a slow line the two would only slow each other down)
  void (PHONE ? fullPic : Promise.resolve()).then(() => img('data/goa/shade.jpg')).then(sh => { relief.setShade(sh); dirty = true; timing.shade = Math.round(performance.now()); }).catch(() => {});
  const u = ui = new HomeUI(chipsEl, sheet, grid);
  u.map = {
    focus(s, deep) {
      const p = place(s); goal.x = p.x; goal.z = p.z + (PHONE ? 1.2 : 0); goal.d = Math.min(cam.d, 26); goal.tilt = tiltFor(goal.d); goal.head = 0;
      if (deep) { cam.x = p.x; cam.z = p.z + 20; cam.d = 120; cam.tilt = 50; cam.head = 18; ease = 1.8; }
    },
    overview() { fit(goal); },
    redraw() { dirty = true; },
    at(s) { const p = place(s); return project(p.x, p.y, p.z, true); },
  };
  const place = (s: Spot) => { let p = at.get(s); if (!p) { const [x, z] = grid.km(s.lat, s.lon); at.set(s, p = { x, z, y: relief.heightAt(x, z) }); } return p; };
  pos = place;
  townsAt = () => {
    if (townsFrom !== u.towns) { townsFrom = u.towns; towns = u.towns.filter(r => r[1] <= 2).map(([n, r, la, lo]) => { const [x, z] = grid.km(la, lo); return { n, r, x, z, y: relief.heightAt(x, z) }; }); }
    return towns;
  };
  await u.load();
  timing.spots = Math.round(performance.now());
  // the rest of Goa, fetched behind the map once the map itself has all it needs
  const settled = (async () => { const till = performance.now() + 20000; while (performance.now() < till && !timing.mlReady) await new Promise(r => setTimeout(r, 500)); })();
  const ahead = fetchAhead({ grid, spots: u.spots, last: u.saved?.at ? u.saved.at.piece || 'r0c0' : null, settled });
  u.onPick = s => ahead.pick(s); (window as unknown as { vgHome: Record<string, unknown> }).vgHome.ahead = ahead.done;
  void u.begin(); dirty = true; void settled.then(() => u.listed());
  const kept = (at: Eye['at']) => u.picked ? at(u.picked.lat, u.picked.lon) : null;   // (its pin stays clear of the clouds)
  const ours = (): Eye => { const v = toMl(cam), e: Eye = { z: v.zoom, lat: v.center[1], lon: v.center[0], bearing: v.bearing, pitch: v.pitch, at: (la, lo, off) => { const [x, z] = grid.km(la, lo); return project(x, off ? 0 : relief.heightAt(x, z), z, off); } }; e.keep = kept(e.at); return e; };
  if (SKIES && !REAL) { const wet = seaOver(cv, (x, z) => grid.fromKm(x, z), (la, lo) => grid.km(la, lo)); sea = on => wet(on ? ours() : null); }
  if (SKIES && !REAL) sky = skies({ under: root.querySelector<HTMLElement>('#hml')!,
    eye: () => {
      if (!handed) return ours();
      const g = ml!.map; if (ml!.street) return null; const el = g.getContainer(), c = g.unproject([el.clientWidth / 2, el.clientHeight / 2]);
      const at: Eye['at'] = (la, lo) => { const q = g.project([lo, la]); return [q.x, q.y]; };
      return { z: g.getZoom(), lat: c.lat, lon: c.lng, bearing: g.getBearing(), pitch: g.getPitch(), at, keep: kept(at) };
    },
    km: (x, z) => grid.fromKm(x, z), toKm: (la, lo) => grid.km(la, lo),
    fly: (la, lo) => {
      town?.begin();
      down = () => ml!.map.flyTo({ center: [lo, la], zoom: 17.15, pitch: 50, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 4200, essential: true });
      if (handed) down(); else { const [x, z] = grid.km(la, lo); goal.x = x; goal.z = z; goal.d = HANDOFF - 1; goal.tilt = tiltFor(goal.d); }   // (the close-up map takes over on the way down)
    },
    alive: TOWN ? [{ lat: 15.4989, lon: 73.8278, text: 'Visit Panjim' }] : [] });
  {   // MapLibre, behind
    // MapLibre behind this map, once this one is all in (on a slow phone the two would only slow each other down)
    await Promise.race([fullPic, new Promise(r => setTimeout(r, 4000))]);
    const mod = await import('./mlmap');
    ml = await mod.createMlMap({ container: root.querySelector<HTMLElement>('#hml')!, root, ui: u, grid, street: false, timing, start: toMl(cam) });
    await ml.ready; mlReady = true; timing.mlReady = Math.round(performance.now()); dirty = true;
    if (TOWN && !REAL) {   // the living town: on a computer, begun as soon as the first screen has settled; on a phone, on the way to it
      town = townUnder({ map: ml.map, grid, root, street: () => ml!.street, saved: () => u.saved, keep: d => { u.saved = d; if (!u.picked) u.home(false); }, timing });
      if (!PHONE) setTimeout(() => town!.begin(), 1200);
    }
    if (wantStreet) handOver(true);
  }
})();
let pos: (s: Spot) => P = () => ({ x: 0, z: 0, y: 0 });
let townsAt: () => typeof towns = () => towns;

/** The same view in MapLibre's terms: the centre's lat/lon; the zoom where the ground is the same size on screen; v1's
 *  tilt from straight down is MapLibre's pitch, and a head turned east is a bearing turned west. */
function toMl(c: Cam) {
  const [lat, lon] = gridRef!.fromKm(c.x, c.z), H = cv.clientHeight || innerHeight;
  return { center: [lon, lat] as [number, number], zoom: Math.log2(40075016.686 * Math.cos(lat * Math.PI / 180) * H / (512 * 2000 * c.d * TAN)), pitch: c.tilt, bearing: -c.head };
}
/** The hybrid's change of maps: MapLibre from this very view, on to where this one was heading (or the picked place). */
function handOver(street = false) {
  if (!ml || !mlReady || handed || !ui) return;
  handed = true; const m = ml;
  m.map.resize(); m.map.jumpTo(toMl(cam));
  ui.map = m.side; m.side.redraw(); ui.stand();
  m.map.getContainer().classList.remove('later'); root.classList.add('handed');
  if (street) void m.setStreet(true).then(label);
  if (sky) { for (const ev of ['move', 'moveend', 'resize'] as const) m.map.on(ev, sky); m.map.on('style.load', () => setTimeout(sky!, 0)); sky(); }
  if (ui.picked) m.side.focus(ui.picked, false); else m.map.easeTo({ ...toMl(goal), duration: 700 });
  setTimeout(() => { cv.style.display = pinsEl.style.display = labelsEl.style.display = 'none'; sea?.(false); }, 600);
  down?.();   // (on the way to a town already)
  timing.handOver = Math.round(performance.now());
}
const styleBtn = root.querySelector<HTMLButtonElement>('#hstyle');
const label = () => { if (styleBtn) styleBtn.textContent = ml?.street ? '🎨 Game map' : '🗺️ Street map'; };
styleBtn?.addEventListener('click', () => {
  if (!handed) { if (mlReady) handOver(true); else { wantStreet = true; styleBtn.textContent = '🗺️ …'; } return; }
  void ml!.setStreet(!ml!.street).then(label);
});

/** The whole of Goa's land in view. */
function fit(c: Cam) {
  const W = cv.clientWidth || innerWidth, H = cv.clientHeight || innerHeight, aspect = W / H;
  // Goa's land: about 22-92 km east and 2-104 km south on the picture (the sea and the land past the border round it)
  const landW = 74, landH = 100, tall = aspect < 0.8;
  c.x = 55; c.z = tall ? 56 : 53; c.tilt = 28; c.head = 0;   // (a phone held upright: a little south, the sheet covers the bottom)
  c.d = Math.max(landH * 0.5 / TAN * 0.92, landW * 0.5 / (TAN * aspect));
}

// ── the camera ─────────────────────────────────────────────────────────────────────────────────────────────────────
let vp: Mat = new Float32Array(16), eye = [0, 0, 0];
function view() {
  const W = cv.clientWidth, H = cv.clientHeight, t = cam.tilt * Math.PI / 180, h = cam.head * Math.PI / 180;
  const ty = relief.heightAt(cam.x, cam.z) * 0.5;
  eye = [cam.x + cam.d * Math.sin(t) * Math.sin(h), ty + cam.d * Math.cos(t), cam.z + cam.d * Math.sin(t) * Math.cos(h)];
  vp = mul(perspective(FOV, W / H, cam.d * 0.05, cam.d * 4), lookAt(eye, [cam.x, ty, cam.z], [0, 1, 0]));
}
function project(x: number, y: number, z: number, off = false): [number, number] | null {
  const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; if (w <= 0) return null;
  const X = (vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w, Y = (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w;
  if (!off && (X < -1.15 || X > 1.15 || Y < -1.15 || Y > 1.15)) return null;
  return [(X + 1) / 2 * cv.clientWidth, (1 - Y) / 2 * cv.clientHeight];
}
const all: Cam = { x: 0, z: 0, d: 0, tilt: 0, head: 0 };
const clampCam = (c: Cam) => {
  if (relief.open) {   // no further out than all of Goa, and the middle kept nearer Goa's own the further out you are: never a tile lost in the blue
    fit(all); const m = all.d * 1.06, k = Math.max(0, Math.min(1, (c.d - m * 0.3) / (m * 0.7)));
    c.d = Math.max(3, Math.min(m, c.d)); c.x = Math.max(2 + (all.x - 10) * k, Math.min(92 - (84 - all.x) * k, c.x)); c.z = Math.max(2 + (all.z - 10) * k, Math.min(100 - (92 - all.z) * k, c.z)); return;
  }
  c.d = Math.max(3, Math.min(320, c.d));
  c.x = Math.max(-5, Math.min(relief.wKm + 5, c.x)); c.z = Math.max(-5, Math.min(relief.hKm + 5, c.z));
};
/** A little more tilt close in (the hills stand up), flatter far out (all of Goa reads as a map). */
const tiltFor = (d: number) => 22 + 14 * Math.max(0, Math.min(1, (120 - d) / 110));

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, PHONE ? 1.75 : 2);
  cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr); dirty = true;
}
addEventListener('resize', resize); resize();

const haze = REAL ? [0.24, 0.33, 0.37] : [0.68, 0.82, 0.86];
let firstFrame = 0, last = performance.now();
function frame(now: number, again = true) {
  if (handed) return;   // (the hybrid's MapLibre has the view now)
  if (again) requestAnimationFrame(t => frame(t));
  if (mlReady && goal.d < HANDOFF) { handOver(); return; }
  const a = 1 - Math.exp(-Math.min(0.1, (now - last) / 1000) * ease); last = now;
  let moving = false;
  for (const k of ['x', 'z', 'd', 'tilt', 'head'] as const) {
    const dv = goal[k] - cam[k]; if (Math.abs(dv) > (k === 'd' ? 0.01 : 0.002)) { cam[k] += dv * a; moving = true; } else cam[k] = goal[k];
  }
  if (!moving) ease = 9;
  if (!moving && !dirty) return;
  dirty = false; view();
  relief.draw(vp, eye, haze, [cam.d * 1.7, cam.d * 3.6]);
  if (relief.ready && !firstFrame) { firstFrame = Math.round(performance.now()); timing.firstFrame = firstFrame; }
  if (!timing.shown && (timing.pictureLo || timing.picture) && timing.spots && (timing.beyond || !relief.open)) { timing.shown = Math.round(performance.now()); requestAnimationFrame(uncover); }   // Goa, its edge and its pins are drawn: the cover goes
  drawPins(); drawTowns(); ui?.stand(); sky?.(); if (!handed) sea?.(true);
}
requestAnimationFrame(t => frame(t));
/** For tests and screenshots (a hidden tab barely animates): the view where it is heading, drawn now. */
(window as unknown as { vgHome: Record<string, unknown> }).vgHome.settle = () => { if (handed) { ml?.settle(); return; } Object.assign(cam, goal); dirty = true; last = performance.now(); frame(last, false); };
(window as unknown as { vgHome: Record<string, unknown> }).vgHome.ml = () => ({ ml, mlReady, handed, map: ml?.map });

// ── pins ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const pool: HTMLButtonElement[] = [], dots: HTMLElement[] = [];
type Cluster = { x: number; y: number; list: Spot[] };
let clusters: Cluster[] = [];
function drawPins() {
  if (!ui) return;
  const { picked, found, layer } = ui;
  const shown = ui.shown().sort((a, b) => b.rank - a.rank);
  const R = PHONE ? 46 : 40; clusters = [];
  for (const s of shown) {
    const q = pos(s), p = project(q.x, q.y + 0.08, q.z); if (!p) continue;
    const hit = s !== picked ? clusters.find(c => c.list[0] !== picked && Math.hypot(c.x - p[0], c.y - p[1]) < R) : null;
    if (hit) hit.list.push(s); else clusters.push({ x: p[0], y: p[1], list: [s] });
  }
  const close = cam.d < 30, boxes: number[][] = [];
  // a name under a pin only where it has room (the picked one, then What's on, first)
  const named = new Set<Cluster>();
  for (const c of [...clusters].sort((a, b) => Number(b.list[0] === picked) - Number(a.list[0] === picked))) {
    const s = c.list[0]; if (c.list.length > 1 || !(close || s === picked || s.layer === 'now' || s.gives)) continue;
    const w = Math.min(200, s.name.length * 7 + 16);
    if (s !== picked && boxes.some(b => Math.abs(b[0] - c.x) < (b[2] + w) / 2 + 4 && Math.abs(b[1] - c.y) < 22)) continue;
    boxes.push([c.x, c.y + 12, w]); named.add(c);
  }
  clusters.forEach((c, i) => {
    let b = pool[i];
    if (!b) { b = pool[i] = document.createElement('button'); b.className = 'hpin'; b.addEventListener('click', () => tapCluster(Number(b.dataset.i))); pinsEl.appendChild(b); }
    const s = c.list[0], n = c.list.length, sel = s === picked && n === 1;
    b.dataset.i = String(i); b.style.display = '';
    b.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0)`;
    b.style.setProperty('--c', s.colour);
    const html = `<i>${s.icon}</i>${n > 1 ? `<em>${n}</em>` : ''}${named.has(c) ? `<span>${esc(s.name)}</span>` : ''}`;
    if (b.dataset.h !== html) { b.innerHTML = html; b.dataset.h = html; }
    b.classList.toggle('sel', sel); b.classList.toggle('many', n > 1); b.classList.toggle('grey', !!s.listed); b.classList.toggle('found', n === 1 && found.has(s.id)); b.classList.toggle('soon', s.layer === 'now' && !s.on && n === 1);
    b.setAttribute('aria-label', n > 1 ? `${n} places near ${s.name}` : s.name);
  });
  for (let i = clusters.length; i < pool.length; i++) pool[i].style.display = 'none';
  // the rest of Goa's places as small dots under What's on (so you see how much there is)
  const rest = layer === 'all' ? [] : ui.spots.filter(s => !s.listed && !ui!.shows(s));
  let k = 0;
  for (const s of rest) {
    const q = pos(s), p = project(q.x, q.y, q.z); if (!p) continue;
    let e = dots[k]; if (!e) { e = dots[k] = document.createElement('i'); e.className = 'hdot'; pinsEl.prepend(e); }
    e.style.display = ''; e.style.transform = `translate3d(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px, 0)`; e.style.background = s.colour; k++;
  }
  for (let i = k; i < dots.length; i++) dots[i].style.display = 'none';
}

const labels: HTMLElement[] = [];
function drawTowns() {
  const maxRank = cam.d < 30 ? 2 : cam.d < 170 ? 1 : 0, placed: number[][] = []; let k = 0;
  for (const t of townsAt()) {
    if (t.r > maxRank) continue;
    const p = project(t.x, t.y, t.z); if (!p) continue;
    const w = t.n.length * 7 + 10;
    if (placed.some(r => Math.abs(r[0] - p[0]) < (r[2] + w) / 2 && Math.abs(r[1] - p[1]) < 18)) continue;
    if (clusters.some(c => Math.hypot(c.x - p[0], c.y - p[1]) < 26)) continue;
    placed.push([p[0], p[1], w]);
    let e = labels[k]; if (!e) { e = labels[k] = document.createElement('span'); e.className = 'htown'; labelsEl.appendChild(e); }
    e.style.display = ''; if (e.textContent !== t.n) e.textContent = t.n; e.classList.toggle('big', t.r === 0);
    e.style.transform = `translate3d(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px, 0)`; k++;
  }
  for (let i = k; i < labels.length; i++) labels[i].style.display = 'none';
}

function tapCluster(i: number) {
  const c = clusters[i]; if (!c) return;
  if (c.list.length === 1) { ui?.pick(c.list[0]); return; }
  // a cluster: zoom in on it until it splits (all of it in view)
  const xs = c.list.map(s => pos(s).x), zs = c.list.map(s => pos(s).z), span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  goal.x = (Math.max(...xs) + Math.min(...xs)) / 2; goal.z = (Math.max(...zs) + Math.min(...zs)) / 2;
  goal.d = Math.max(4, Math.min(cam.d / 2.2, span * 1.6 / TAN)); goal.tilt = tiltFor(goal.d); clampCam(goal);
}

// ── moving the map: drag, pinch, wheel ─────────────────────────────────────────────────────────────────────────────
const ptrs = new Map<number, { x: number; y: number }>(); let pinch = 0, moved = 0;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; ease = 22; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
cv.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch > 0 && d > 0) { goal.d = goal.d * pinch / d; goal.tilt = tiltFor(goal.d); clampCam(goal); } pinch = d; return; }
  const k = 2 * cam.d * TAN / cv.clientHeight, h = cam.head * Math.PI / 180, kz = k / Math.cos(cam.tilt * Math.PI / 180);
  goal.x -= (Math.cos(h) * dx + Math.sin(h) * dy * (kz / k)) * k; goal.z -= (-Math.sin(h) * dx * (k / kz) + Math.cos(h) * dy) * kz; clampCam(goal);
});
const lift = (e: PointerEvent) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; };
cv.addEventListener('pointerup', e => { lift(e); if (moved < 6 && ui?.picked) ui.home(); });
cv.addEventListener('pointercancel', lift);
/** + and − on the map, with a word beside them until they (or a pinch, or the wheel) have been used. */
if (SKIES) {
  const z = document.createElement('div'); z.id = 'hzoom'; z.innerHTML = `<button type="button" aria-label="Zoom in"><span>${PHONE ? 'Pinch or tap + to come closer' : 'Scroll or press + to come closer'}</span>+</button><button type="button" aria-label="Zoom out"><span>Out to all of Goa</span>−</button>`;
  root.append(z); const [zin, zout] = [...z.children] as HTMLElement[], zoomNow = () => handed ? ml!.map.getZoom() : toMl(cam).zoom;
  const step = (k: number) => { if (handed) { ml!.map.easeTo({ zoom: ml!.map.getZoom() + k, duration: 380 }); return; } ease = 14; goal.d *= 2 ** -k; goal.tilt = tiltFor(goal.d); clampCam(goal); };
  zin.addEventListener('click', () => step(1.2)); zout.addEventListener('click', () => step(-1.2));
  let z0 = NaN, inT = 0, outT = 0; const tick = window.setInterval(() => {   // (the first word goes once you are closer, the second comes then, for a while)
    if (!timing.idle && !handed) return; const n = zoomNow(); if (Number.isNaN(z0)) { z0 = n; zin.classList.add('say'); return; }
    if (n > z0 + 1 || ++inT > 40) zin.classList.remove('say');
    if (n > z0 + 2 && !root.classList.contains('intown')) { zout.classList.add('say'); if (++outT > 16) { zout.classList.remove('say'); clearInterval(tick); } }
  }, 500);
}
cv.addEventListener('wheel', e => { e.preventDefault(); ease = 14; goal.d *= e.deltaY > 0 ? 1.18 : 1 / 1.18; goal.tilt = tiltFor(goal.d); clampCam(goal); }, { passive: false });
