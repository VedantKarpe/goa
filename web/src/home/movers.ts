// A little life on the map while all of Goa is on the screen: one train on the Konkan line, one plane in and out of
// Dabolim, three boats at sea. Seen from above like the land, larger than life, not a timetable. Page elements like the clouds
// (skies.ts): while the map moves they are set in place with it; at rest the browser's own animation carries them along,
// so the map is never drawn again for them. Gone by the time you are close.
import { PHONE, base } from './ui';
import type { Eye } from './skies';

const LINE: [number, number][] = [[15.862,73.788],[15.845,73.799],[15.817,73.807],[15.778,73.824],[15.71,73.816],[15.657,73.854],[15.624,73.883],[15.592,73.903],[15.579,73.902],[15.57,73.905],[15.549,73.922],[15.532,73.919],[15.516,73.926],[15.492,73.924],[15.475,73.928],[15.459,73.928],[15.437,73.921],[15.423,73.912],[15.404,73.907],[15.384,73.916],[15.366,73.916],[15.339,73.908],[15.331,73.909],[15.271,73.956],[15.268,73.962],[15.266,73.994],[15.263,73.999],[15.255,74.004],[15.214,74.002],[15.198,74.016],[15.166,74.022],[15.15,74.022],[15.126,74.033],[15.079,74.029],[15.022,74.034],[15.002,74.041],[14.988,74.051],[14.968,74.051],[14.946,74.072],[14.936,74.093],[14.881,74.142],[14.871,74.159],[14.848,74.175]];   // the Konkan Railway through Goa, north to south (OpenStreetMap, as data/railways.json)
// (made and lit in 3D, drawn from straight above: tools/build_movers.js)
const pic = (n: string) => `url(${base}data/goa/movers/${n}.webp)`;
type P = { x: number; z: number; s: number; o: number; up: number };      // km on the picture, size, how solid, how high (pixels above its shadow)
interface Mover { b: HTMLElement; w: number; h: number; at: (t: number) => P; run: Animation | null }

/** The spot `u` (0 to 1) along a line. */
function along(l: [number, number][]) {
  const s = [0]; for (let i = 1; i < l.length; i++) s.push(s[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
  return (u: number): [number, number] => { const d = Math.max(0, Math.min(1, u)) * s[s.length - 1]; let i = 1; while (i < s.length - 1 && s[i] < d) i++; const k = (d - s[i - 1]) / (s[i] - s[i - 1] || 1); return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k]; };
}
/** The same line with its corners eased, so that a train bends round them: each spot is the mean of the `w` km about it. */
function eased(l: [number, number][], len: number, w: number) {
  const f = along(l), n = Math.round(len * 2);
  return along(Array.from({ length: n + 1 }, (_, i) => { const u = i / n, r = Math.min(w / 2 / len, u, 1 - u); let x = 0, z = 0, s = 0; for (let j = -6; j <= 6; j++) { const g = 1 - Math.abs(j) / 7, q = f(u + r * j / 6); x += q[0] * g; z += q[1] * g; s += g; } return [x / s, z / s] as [number, number]; }));
}
/** A smooth closed loop through these spots. */
const loop = (p: [number, number][]) => along(p.flatMap((b, i) => { const n = p.length, a = p[(i + n - 1) % n], c = p[(i + 1) % n], d = p[(i + 2) % n], f = (k: 0 | 1, t: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); return Array.from({ length: 12 }, (_, q) => [f(0, q / 12), f(1, q / 12)] as [number, number]); }).concat([p[0]]));
const ends = (u: number, k: number) => Math.max(0, Math.min(1, u / k, (1 - u) / k));

export const MOVERS_TO = 11.4;                 // the zoom by which they are gone
/** `low`: the layer under the clouds; `high`: over them. Returns what to call whenever the view moves (null: not wanted). */
export function movers(low: HTMLElement, high: HTMLElement, km: (x: number, z: number) => [number, number], toKm: (lat: number, lon: number) => [number, number]) {
  const all: Mover[] = [], k = PHONE ? 0.86 : 1, add = (to: HTMLElement, n: string, w: number, h: number, at: (t: number) => P) => {
    const b = document.createElement('b'); b.style.cssText = `width:${w * k}px;height:${h * k}px;margin:${-h * k / 2}px 0 0 ${-w * k / 2}px;background-image:${pic(n)};opacity:0`; to.append(b); all.push({ b, w: w * k, h: h * k, at, run: null });
  };
  // the train: down the coast and back, its coaches following round the bends (`car`: how many km one is on this view, so they stay coupled)
  const KM = 131, RUN = 170, CARS = 5, rail = eased(LINE.map(([la, lo]) => toKm(la, lo)), KM, 9); let car = 1.6;
  for (let i = CARS - 1; i >= 0; i--) add(low, i ? 'coach' : 'engine', 13.4, 5.3, t => {
    const c = (t + 52) % (2 * RUN + 16), back = c > RUN + 8, u = ((back ? c - RUN - 8 : c) / RUN * (KM + CARS * car) - i * car) / KM, [x, z] = rail(back ? 1 - u : u); return { x, z, s: 1, o: u <= 0 || u >= 1 ? 0 : ends(u, 0.03), up: 0 };
  });
  // the boats, in long loops well off the coast: a cruise ship past all the beaches, a container ship in to Mormugao and out again, a trawler
  const boat = (n: string, w: number, h: number, l: [number, number][], T: number, t0: number) => { const p = loop(l); add(low, n, w, h, t => { const [x, z] = p(((t + t0) % T) / T); return { x, z, s: 1, o: 1, up: 0 }; }); };
  boat('liner', 126, 35, [[5, 6], [10, 27], [13, 45], [21, 62], [29, 82], [36, 99], [24, 101], [13, 80], [4, 58], [-3, 40], [-4, 18]], 620, 70);
  boat('cargo', 122, 34, [[-30, 62], [-8, 52], [6, 45], [15, 41.5], [14, 38], [2, 38], [-14, 44], [-30, 50], [-38, 56]], 420, 70);
  boat('trawler', 58, 17.7, [[27, 62], [31, 73], [33, 82], [39, 91], [34, 92], [26, 82], [22, 70], [22, 62]], 300, 20);
  // the plane: in from the sea to Dabolim, a while on the ground, then out across Goa, over the clouds and away
  const inn = along([[-60, 78], [-20, 58], [6, 47.5], toKm(15.3808, 73.8314)]), out = along([toKm(15.3808, 73.8314), [38, 45], [62, 50], [92, 42], [150, 8]]), FLY = 34;
  const fly = (t: number): P => {
    const c = (t + 16) % (2 * FLY + 24), a = c < FLY, u = a ? c / FLY : Math.min(1, Math.max(0, (c - FLY - 8) / FLY)), e = a ? 1 - (1 - u) ** 1.5 : u ** 1.5, [x, z] = (a ? inn : out)(e), hgt = Math.min(1, (a ? 1 - e : e) * 2.2);
    return { x, z, s: 0.55 + 0.45 * hgt, o: !a && (u <= 0 || u >= 1) ? 0 : Math.min(1, (a ? 1 - e : e) * 14), up: hgt * 30 };
  };
  add(high, 'shade', 38, 38, t => ({ ...fly(t), up: 0 })); add(high, 'plane', 36, 36, fly);

  const now = () => performance.now() / 1000, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let key = '', timer = 0, eye: Eye | null = null, big = 1, thin = 0, flat = 1;
  const spot = (m: Mover, t: number): [number, number, P] | null => { const p = m.at(t), q = eye!.at(...km(p.x, p.z)); return q && [q[0], q[1] - p.up * big, p]; };
  /** How one stands at a time: `a`, the way it faced just before (turns are taken the short way round). */
  const pose = (m: Mover, t: number, a: number | null) => {
    const q = spot(m, t), n = spot(m, t + 0.4) ?? q; if (!q || !n) return null; const dx = n[0] - q[0], dy = n[1] - q[1], go = Math.hypot(dx, dy) > 0.02;
    let r = go ? Math.atan2(dy / flat, dx) : a ?? 0; if (a !== null) r = a + Math.atan2(Math.sin(r - a), Math.cos(r - a));   // (lying flat on the tilted map)
    return { a: r, css: { transform: `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) scale(1,${flat.toFixed(3)}) rotate(${r.toFixed(3)}rad) scale(${(q[2].s * big).toFixed(3)})`, opacity: String(+(q[2].o * thin).toFixed(3)) } };
  };
  const halt = () => { clearTimeout(timer); for (const m of all) if (m.run) { m.run.cancel(); m.run = null; } };
  const SPAN = 24, STEP = 0.6;                 // seconds handed to the browser at a time
  const run = () => {
    halt(); if (!eye || still) return; const t0 = now();
    for (const m of all) {
      const ks: Keyframe[] = []; let a: number | null = null;
      for (let t = 0; t <= SPAN + 1e-6; t += STEP) { const p = pose(m, t0 + t, a); if (!p) { ks.length = 0; break; } a = p.a; ks.push({ ...p.css, offset: Math.min(1, t / SPAN) }); }
      if (ks.length > 1 && ks.some(q => q.opacity !== '0')) m.run = m.b.animate(ks, { duration: SPAN * 1000, fill: 'forwards' });
    }
    timer = window.setTimeout(run, SPAN * 1000 - 60);
  };
  return (e: Eye | null) => {
    if (!e || e.z > MOVERS_TO) { if (key !== 'off') { key = 'off'; halt(); eye = null; low.style.display = high.style.display = 'none'; } return; }
    const n = `${e.z.toFixed(4)},${e.lat.toFixed(5)},${e.lon.toFixed(5)},${e.bearing.toFixed(2)},${e.pitch.toFixed(2)},${low.clientWidth}`; if (n === key) return;
    if (key === 'off' || !key) low.style.display = high.style.display = '';
    key = n; eye = e; big = Math.min(1.7, Math.max(0.9, 1.25 ** (e.z - (PHONE ? 8.3 : 8.9)))); thin = Math.max(0, Math.min(1, (MOVERS_TO - e.z) / 0.9)); flat = Math.cos(e.pitch * Math.PI / 180); car = 12.7 * k * big / (512 * 2 ** e.z / (40075 * Math.cos(e.lat * Math.PI / 180))); halt();
    const t = now(); for (const m of all) { const p = pose(m, t, null); if (p) { m.b.style.transform = p.css.transform; m.b.style.opacity = p.css.opacity; } else m.b.style.opacity = '0'; }
    timer = window.setTimeout(run, 140);
  };
}
