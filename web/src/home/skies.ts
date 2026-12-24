// The map home's clouds (their pictures: tools/build_clouds.py). Something further
// down: clouds in layers. Zooming in, you come down through one layer after another: each swells,
// slides off to the sides and is gone, with the next one below it. They keep clear of the middle of the screen;
// And over a town that comes alive close up, a small sign to come closer.
// Plain page elements moved with the map: the map itself is not drawn again for them, so nothing runs while nobody
// touches the map. Live since 22 December 2026.
import { PHONE, base } from './ui';
import { movers } from './movers';

export const SKIES = true;
const LAYERS = [9.6, 11, 12.4, 13.8, 15.2];     // the zoom each layer hangs at
const GAP = PHONE ? 420 : 620;                  // pixels between clouds, at their own zoom
const MOST = PHONE ? 10 : 18;
const pic = (k: number) => `url(${base}data/goa/clouds/c${k}.webp)`;
const hash = (a: number, b: number, c: number) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647 - 77); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ramp = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)));
const world = (lat: number, lon: number): [number, number] => [(lon + 180) / 360, 0.5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI)];   // web-mercator, 0 to 1

/** What either of the home's two maps shows: the zoom, the middle, the turn and the tilt (degrees), and where a place is on the screen (`off`: at sea level, and even if it is off the screen). */
export interface Eye { z: number; lat: number; lon: number; bearing: number; pitch: number; at(lat: number, lon: number, off?: boolean): [number, number] | null;
  /** A spot on the screen no cloud may cover (the picked place's pin). */
  keep?: [number, number] | null }

/** `eye`: the view now, or null when the clouds are not wanted. `km`: a spot on the picture. `fly`: down to a town. Call what it returns whenever the view moves. */
export function skies(o: { under: HTMLElement; eye: () => Eye | null; km: (x: number, z: number) => [number, number]; toKm: (lat: number, lon: number) => [number, number]; fly: (lat: number, lon: number) => void; alive: { lat: number; lon: number; text: string }[] }) {
  const el = document.createElement('div'); el.id = 'hsky'; o.under.after(el);
  const layer = () => { const d = document.createElement('section'); el.append(d); return d; }, low = layer();   // the train and the boats go under the clouds, the plane over them (movers.ts)
  const one = (k: number) => { const b = document.createElement('div'), i = document.createElement('i'); b.append(i); b.style.opacity = '0'; if (k >= 0) i.style.backgroundImage = pic(k); el.append(b); return { b, i, key: '' }; };
  const pool = Array.from({ length: MOST }, () => one(-1));
  const life = movers(low, layer(), o.km, o.toKm);
  const signs = o.alive.map(a => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'halive'; b.innerHTML = '<i></i><span></span>'; b.querySelector('span')!.textContent = a.text;
    b.addEventListener('click', () => o.fly(a.lat, a.lon)); el.append(b); return { ...a, b };
  });
  return () => {
    const e = o.eye(); el.style.display = e ? '' : 'none'; life(e); if (!e) return;
    const z = e.z, W = el.clientWidth, H = el.clientHeight, c = world(e.lat, e.lon), a = e.bearing * Math.PI / 180, bs = Math.sin(a), bc = Math.cos(a), flat = 0.55 + 0.45 * Math.cos(e.pitch * Math.PI / 180);
    const want = new Map<string, { X: number; Y: number; s: number; op: number; k: number }>();
    LAYERS.forEach((L, li) => {
      const op0 = ramp(z, L - 1.3, L - 0.5) * (1 - ramp(z, L + 0.6, L + 1.35)); if (op0 <= 0) return;
      // (nearer the eye than the ground: they grow and slide faster than it)
      const s = 2 ** ((z - L) * 1.35), size1 = 512 * 2 ** L, gx = c[0] * size1 / GAP, gy = c[1] * size1 / GAP, rx = Math.ceil(W / 2 / (GAP * s) + 1), ry = Math.ceil(H / 2 / (GAP * s * flat) + 1);
      for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
        const ix = Math.floor(gx) + i, iy = Math.floor(gy) + j; if (hash(ix, iy, li) < 0.42) continue;
        const dx = (ix + 0.2 + hash(ix, iy, li + 9) * 0.6 - gx) * GAP * s, dy = (iy + 0.2 + hash(ix, iy, li + 19) * 0.6 - gy) * GAP * s;
        const X = dx * bc + dy * bs, Y = (-dx * bs + dy * bc) * flat, size = s * (0.5 + hash(ix, iy, li + 29) * 0.4); if (Math.abs(X) > W / 2 + 320 * size || Math.abs(Y) > H / 2 + 200 * size) continue;
        const pin = e.keep ? ramp(Math.hypot((X + W / 2 - e.keep[0]) / (320 * size), (Y + H / 2 - e.keep[1] + 16) / (200 * size)), 0.85, 1.35) : 1;
        const clear = pin * ramp(Math.hypot(X / (W * 0.5), Y / (H * 0.5)), 0.5 + size * 0.12, 0.95); if (op0 * clear < 0.03) continue;
        want.set(`${li},${ix},${iy}`, { X: X + W / 2, Y: Y + H / 2, s: size, op: op0 * clear * 0.96, k: Math.floor(hash(ix, iy, li + 39) * 4) });
      }
    });
    const free = pool.filter(p => { if (want.has(p.key)) return false; if (p.key) { p.key = ''; p.b.style.opacity = '0'; } return true; }), have = new Map(pool.map(p => [p.key, p]));
    for (const [k, w] of want) {
      let p = have.get(k); if (!p) { p = free.pop(); if (!p) continue; p.key = k; p.i.style.backgroundImage = pic(w.k); }
      p.b.style.transform = `translate3d(${w.X.toFixed(1)}px,${w.Y.toFixed(1)}px,0) scale(${w.s.toFixed(3)})`; p.b.style.opacity = w.op.toFixed(3);
    }
    for (const s of signs) { const q = e.at(s.lat, s.lon), on = !!q && q[0] > 0 && q[0] < W && q[1] > 60 && q[1] < H; s.b.hidden = !on; s.b.classList.toggle('far', z < 10.4); if (on) s.b.style.transform = `translate3d(${q![0].toFixed(1)}px,${q![1].toFixed(1)}px,0)`; }
    el.classList.toggle('still', z > 15.8);
  };
}
