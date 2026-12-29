// Zoom in far enough on the map and it turns into the living town: the game itself, seen from above (its people, traffic,
// trees and houses), loaded in a frame behind the map while you are still coming closer. Zoom further and you are down on
// the street; zoom out and the map is back (systems/fromAbove.ts is the game's side of the door).
// The frame is at an address of its own (town.localhost), so the browser gives it its own process: building the town would
// otherwise freeze the map for seconds.
// Panjim only so far. The live site is put at two addresses, virtual-goa.pages.dev and town.virtual-goa.pages.dev (branch
// `town`): the same files, the second for the frame, so BOTH must be deployed each time. The test version is the same:
// test.virtual-goa.pages.dev and town-test.virtual-goa.pages.dev.
import type { Map as MlMapGl } from 'maplibre-gl';
import type { Grid } from './geo';
import { T } from './geo';
import type { FromTown, ToTown, TownView } from '../systems/fromAbove';
import { base, q } from './ui';
import { clearSave, isSave, writeSave, type SaveData, type SaveMessage } from '../systems/save';

const HOST = import.meta.env.DEV && location.hostname === 'localhost' ? 'town.localhost' : import.meta.env.MODE === 'trial' && location.hostname.startsWith('test.') ? 'town-' + location.hostname : location.hostname === 'virtual-goa.pages.dev' ? 'town.' + location.hostname : '';   // (systems/save.ts knows both forms)
export const TOWN = !!HOST;
const LOAD = 12.8;         // zoom: the town starts loading (well before it is wanted: it takes a while to build)
const IN = 0.6;            // metres a screen pixel: closer than this, the map fades into the town
export const PIECE = 'r0c0';   // the one part of Goa that opens so far (dev.ts shows it)

export function townUnder(o: { map: MlMapGl; grid: Grid; root: HTMLElement; street: () => boolean; saved: () => SaveData | null; keep: (d: SaveData) => void; timing: Record<string, number> }) {
  const { map, grid, root, timing } = o, D = Math.PI / 180;
  let frame: HTMLIFrameElement | null = null, ready = false, warmed = false, inside = false, moving = false, shown: ((n: number) => void) | null = null, asked = 0;
  const back = document.createElement('button'); back.id = 'hback'; back.type = 'button'; back.textContent = '🗺️ Map'; back.hidden = true; root.append(back);

  /** What the map shows, in the town's terms: the ground in the middle of the screen, and how far off the camera is. */
  const mapView = (): (TownView & { key: string }) | null => {
    const c = map.getCanvas(), W = c.clientWidth, H = c.clientHeight, at = map.unproject([W / 2, H / 2]), p = grid.piece(at.lat, at.lng); if (!p) return null;
    const a = map.unproject([W / 2 - 20, H / 2]), b = map.unproject([W / 2 + 20, H / 2]);
    return { key: p.p.key, x: p.x, z: p.z, mpp: a.distanceTo(b) / 40, tilt: (90 - map.getPitch()) * D, bearing: map.getBearing() * D };
  };
  const load = (v: TownView) => {
    const u = new URL(base, location.href), goa = new Date(Date.now() + 330 * 60000);
    u.hostname = HOST; u.search = ''; u.hash = '';
    for (const k of ['look', 'detail', 'lite', 'api']) { const w = q.get(k); if (w !== null) u.searchParams.set(k, w); }
    u.searchParams.set('at', `${Math.round(v.x)},${Math.round(v.z)}`); u.searchParams.set('h', '0');
    u.searchParams.set('t', String(goa.getUTCHours() * 60 + goa.getUTCMinutes())); u.searchParams.set('pts', String(o.saved()?.points ?? 0)); u.searchParams.set('over', '1');
    frame = document.createElement('iframe'); frame.id = 'htown'; frame.title = 'Goa, live'; const sv = o.saved(); if (sv) frame.name = JSON.stringify(sv);   // (your progress: the frame cannot read the map's storage; systems/save.ts)
    frame.src = u.toString(); frame.setAttribute('allow', 'autoplay; fullscreen; web-share; clipboard-write');
    root.prepend(frame);   // (under the map, drawn as usual: a see-through frame would be slowed down)
    timing.townAsked = Math.round(performance.now());
    addEventListener('message', e => {
      if (e.source !== frame!.contentWindow || e.origin !== u.origin) return; const m = e.data as FromTown | SaveMessage;
      if (m?.vg === 'ready') { ready = true; timing.townReady = Math.round(performance.now()); void warm(); }
      else if (m?.vg === 'load') far = Math.max(far, m.n * 0.8);
      else if (m?.vg === 'shown') shown?.(m.n);
      else if (m?.vg === 'leave') void leave(m.v);
      else if (m?.vg === 'save') { if (isSave(m.d)) { writeSave(m.d); o.keep(m.d); } }
      else if (m?.vg === 'fresh') { if (confirm('Start fresh? Your stamps, finds and the map you have seen on this device will be cleared.')) { clearSave(); location.href = new URL(base, location.href).toString(); } }
      else if (m?.vg === 'walk') root.classList.toggle('walking', m.on);
    });
  };
  const HOME: TownView = { x: 8881, z: 7097, mpp: IN, tilt: 0.7, bearing: 0 };   // the middle of Panjim
  // the loading screen, while the town is not there yet: the story of the first quest in pictures (taken in the game; the same as public/data/goa/load/tease.js), and how far along it is.
  // The game says how far it has loaded (systems/save.ts); getting it on the screen after that is the last fifth. Between
  // two reports the bar creeps on a little, never past the next one.
  const wall = document.createElement('div'); wall.id = 'hload'; wall.setAttribute('role', 'status');
  wall.innerHTML = '<i></i><i></i><i></i><i></i><small></small><div><b>Loading Panjim</b><p><u></u></p><span>0%</span><a class="advert" href="https://www.instagram.com/goabuilder/" target="_blank" rel="noopener"><ad-h>Do you want to</ad-h><ad-l><ad-i>🏪</ad-i>advertise your business</ad-l><ad-l><ad-i>📖</ad-i>post a story or a message</ad-l><ad-l><ad-i>📍</ad-i>share a place of interest?</ad-l><ad-b>DM us at @goabuilder</ad-b><ad-f>Free</ad-f></a><button type="button">Back to the map</button></div>'; root.append(wall);
  const pics = [...wall.querySelectorAll('i')], cap = wall.querySelector('small')!, SHOTS = ['Late night on the Atal Setu, going home to Panjim', 'Headlights in your mirrors', 'Let him pass, or get away?', 'Escape the drunk driver\nComing soon'], fill = wall.querySelector('u')!, num = wall.querySelector('span')!; let far = 0, drawn = 0, wallT = 0, since = 0, away = false;
  const paint = () => {
    const roof = warmed ? 100 : ready ? 99 : Math.min(80, far + 9), to = warmed ? 100 : Math.max(far, drawn + (roof - drawn) * 0.012); drawn += (to - drawn) * (to - drawn > 1 ? 0.18 : 1);
    fill.style.transform = `scaleX(${(drawn / 100).toFixed(4)})`; num.textContent = `${Math.floor(drawn)}%`; const k = Math.floor((performance.now() - since) / 3600) % pics.length; const w = SHOTS[k]; if (cap.textContent !== w) { cap.textContent = w; for (const n of [k, (k + 1) % pics.length]) if (!pics[n].style.backgroundImage) pics[n].style.backgroundImage = `url(${base}data/goa/load/story-${n + 1}${innerHeight > innerWidth ? 'p' : ''}.webp)`; } pics.forEach((p, n) => p.classList.toggle('on', n === k));
  };
  wall.querySelector('button')!.addEventListener('click', () => { away = true; bank(false); map.once('moveend', () => { away = false; }); map.easeTo({ zoom: 11.6, pitch: 45, duration: 900 }); });
  /** The loading screen comes up while the town is not there yet, and opens onto it. */
  let bankT = 0;
  const bank = (on: boolean) => { if (on === root.classList.contains('inbank')) return; root.classList.toggle('inbank', on); clearTimeout(bankT); clearInterval(wallT); if (on) { bankT = window.setTimeout(() => bank(false), 120000); since = performance.now(); paint(); wallT = window.setInterval(paint, 100); } };
  const tell = (m: ToTown) => frame?.contentWindow?.postMessage(m, '*');
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
  /** The town at this view, drawn for a few frames (or `most` ms on, whatever happened). */
  const show = (v: TownView, frames: number, most = 4000) => {
    const n = ++asked, done = new Promise<void>(r => { shown = k => { if (k === n) r(); }; });
    tell({ vg: 'show', v, frames, n }); return Promise.race([done, wait(most)]);
  };
  /** Built: draw what the map is showing a while, out of sight, so nothing is left to make when you come down to it. */
  const warm = async () => { moving = true; const v = mapView(); await show(v?.key === PIECE && v.mpp < 20 ? { ...v, mpp: Math.min(v.mpp, IN) } : HOME, 8, 30000); timing.townWarm = Math.round(performance.now()); moving = false; warmed = true; look(); if (!inside && !moving) tell({ vg: 'sleep' }); };
  const enter = async () => {
    if (!ready || moving || inside) return; moving = true;
    const v0 = mapView(); if (!v0) { moving = false; return; }
    await show(v0, 6);   // (the town gets that spot ready, still out of sight)
    const v = mapView(); if (!v || v.key !== PIECE || v.mpp > IN * 1.1 || o.street()) { tell({ vg: 'sleep' }); moving = false; return; }   // (off again meanwhile)
    map.stop(); await show(mapView() ?? v, 2);
    inside = true; root.classList.add('intown'); bank(false); back.hidden = false; timing.townIn = Math.round(performance.now());
    await wait(550); map.getContainer().classList.add('later'); tell({ vg: 'settle' }); frame!.focus(); moving = false;
  };
  const leave = async (v: TownView) => {
    if (!inside || moving) return; moving = true;
    const c = map.getCanvas(), [lat, lng] = grid.latlon(v.x / T, v.z / T);
    map.jumpTo({ center: [lng, lat], zoom: Math.log2(40075016.686 * Math.cos(lat * D) / (512 * Math.max(IN * 1.18, v.mpp))), pitch: Math.min(75, 90 - v.tilt / D), bearing: v.bearing / D, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
    c.focus(); map.getContainer().classList.remove('later'); await Promise.race([new Promise(r => map.once('idle', r)), wait(700)]);
    root.classList.remove('intown', 'walking'); back.hidden = true; inside = false;
    if (Math.abs(map.getBearing()) > 1) map.easeTo({ bearing: 0, duration: 700 });   // north up again, whichever way you were looking down there
    await wait(550); tell({ vg: 'sleep' }); moving = false;
  };
  back.addEventListener('click', () => { tell({ vg: 'back' }); });
  const look = () => {
    const z = map.getZoom(), v = z < LOAD || o.street() ? null : mapView(), here = !!v && v.key === PIECE;
    if (!here || inside || v!.mpp > (warmed ? IN : IN * 1.15)) bank(false); else if (!warmed && !away && v!.mpp < IN * 1.06) bank(true);
    if (!here || inside || moving || away) return;
    if (!frame) { if (!map.isMoving()) load(v!); return; }
    if (ready && v!.mpp < IN) void enter();
  };
  map.on('move', look); map.on('moveend', () => setTimeout(look, 0));
  /** Start building it now, out of sight. */
  return { begin() { if (!frame) load(HOME); } };
}
