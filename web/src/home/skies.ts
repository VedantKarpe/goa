// The map home's clouds (their pictures: tools/build_clouds.py). Three jobs:
//  - a border: a bank of cloud standing round the land where our picture of Goa stops, so its cut edges never show;
//  - something further down: clouds in layers. Zooming in, you come down through one layer after another: each swells,
//    slides off to the sides and is gone, with the next one below it. They keep clear of the middle of the screen;
//  - a bank that closes in over the last of the way to a town that is not built yet, and opens onto it (town.ts says when).
// And over a town that comes alive close up, a small sign to come closer.
// Plain page elements moved with the map: the map itself is not drawn again for them, so nothing runs while nobody
// touches the map. A trial: on in development only.
import { PHONE, base } from './ui';

export const SKIES = import.meta.env.DEV;
const LAYERS = [9.6, 11, 12.4, 13.8, 15.2];     // the zoom each layer hangs at
const GAP = PHONE ? 420 : 620;                  // pixels between clouds, at their own zoom
const MOST = PHONE ? 10 : 18;
const pic = (k: number) => `url(${base}data/goa/clouds/c${k}.webp)`;
const hash = (a: number, b: number, c: number) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647 - 77); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ramp = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)));
const world = (lat: number, lon: number): [number, number] => [(lon + 180) / 360, 0.5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI)];   // web-mercator, 0 to 1

/** The border: x, z (km on the picture, home.ts) and how wide each cloud is (km). The back row first, the front one a little in over the land. */
const BORDER: [number, number, number][] = (() => {
  const line: [number, number][] = [[7, -1], [57, -1], [60, 11], [77, 12], [80, 24], [97, 25], [97, 90], [79, 92], [76, 102], [56, 104]], out: [number, number, number][] = [];
  for (const [row, gap, wide] of [[11, 15, 36], [4, 10.5, 25], [-1, 8.5, 16]]) for (let k = 1, left = 0; k < line.length; k++) {
    const [ax, az] = line[k - 1], [bx, bz] = line[k], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l;
    for (; left < l; left += gap) { const n = out.length, j = hash(n, k, 5) - 0.5; out.push([ax + ux * left + uz * (row + j * 5), az + uz * left - ux * (row + j * 5), wide * (0.8 + hash(n, k, 6) * 0.45)]); } left -= l;
  }
  return out;
})();

/** What either of the home's two maps shows: the zoom, the middle, the turn and the tilt (degrees), and where a place is on the screen. */
export interface Eye { z: number; lat: number; lon: number; bearing: number; pitch: number; at(lat: number, lon: number): [number, number] | null }

/** `eye`: the view now, or null when the clouds are not wanted. `km`: a spot on the picture. `fly`: down to a town. Call what it returns whenever the view moves. */
export function skies(o: { under: HTMLElement; eye: () => Eye | null; km: (x: number, z: number) => [number, number]; fly: (lat: number, lon: number) => void; alive: { lat: number; lon: number; text: string; near: string }[] }) {
  const el = document.createElement('div'); el.id = 'hsky'; o.under.after(el);
  const one = (k: number) => { const b = document.createElement('div'), i = document.createElement('i'); b.append(i); b.style.opacity = '0'; if (k >= 0) i.style.backgroundImage = pic(k); el.append(b); return { b, i, key: '' }; };
  const wall = BORDER.map(([x, z, w], n) => ({ ...one(n % 4), w, lat: o.km(x, z)[0], lon: o.km(x, z)[1], flip: hash(n, 3, 8) < 0.5 ? -1 : 1, on: false }));
  const pool = Array.from({ length: MOST }, () => one(-1));
  const signs = o.alive.map(a => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'halive'; b.innerHTML = '<i></i><span></span>'; b.querySelector('span')!.textContent = a.text;
    b.addEventListener('click', () => o.fly(a.lat, a.lon)); el.append(b); return { ...a, b };
  });
  // the bank over the last of the way down (home.css moves it: #home.inbank)
  const bank = document.createElement('div'); bank.id = 'hbank';
  for (const [k, x, y, s] of [[0, 8, 14, 1.9], [1, 52, 4, 2.1], [2, 94, 16, 1.9], [3, 2, 50, 2], [1, 100, 54, 2], [2, 12, 88, 2.1], [0, 55, 98, 2.2], [3, 92, 90, 2], [2, 34, 40, 1.9], [0, 68, 62, 1.9]]) {
    const i = document.createElement('i'); i.style.cssText = `left:${x}%;top:${y}%;--s:${s};--x:${(x - 50) * 1.7}vw;--y:${(y - 50) * 1.7}vh;background-image:${pic(k)}`; bank.append(i);
  }
  const line = document.createElement('p'); line.textContent = o.alive[0]?.near ?? ''; bank.append(line); el.after(bank);

  return () => {
    const e = o.eye(); el.style.display = e ? '' : 'none'; if (!e) return;
    const z = e.z, W = el.clientWidth, H = el.clientHeight, c = world(e.lat, e.lon), a = e.bearing * Math.PI / 180, bs = Math.sin(a), bc = Math.cos(a), flat = 0.55 + 0.45 * Math.cos(e.pitch * Math.PI / 180);
    // the border, standing on the ground; close in it thins away (the street tiles draw what lies past it)
    const thin = 1 - ramp(z, 11.2, 12.2), kmPx = 512 * 2 ** z / (40075 * Math.cos(e.lat * Math.PI / 180));
    for (const w of wall) {
      const q = thin > 0 ? e.at(w.lat, w.lon) : null, s = w.w * kmPx / 460, on = !!q && q[0] > -330 * s && q[0] < W + 330 * s && q[1] > -220 * s && q[1] < H + 220 * s;
      if (on) { w.b.style.transform = `translate3d(${q![0].toFixed(1)}px,${q![1].toFixed(1)}px,0) scale(${(s * w.flip).toFixed(3)},${s.toFixed(3)})`; w.b.style.opacity = thin.toFixed(3); } else if (w.on) w.b.style.opacity = '0';
      if (on !== w.on) { w.on = on; w.b.style.visibility = on ? '' : 'hidden'; }
    }
    const want = new Map<string, { X: number; Y: number; s: number; op: number; k: number }>();
    LAYERS.forEach((L, li) => {
      const op0 = ramp(z, L - 1.3, L - 0.5) * (1 - ramp(z, L + 0.6, L + 1.35)); if (op0 <= 0) return;
      // (nearer the eye than the ground: they grow and slide faster than it)
      const s = 2 ** ((z - L) * 1.35), size1 = 512 * 2 ** L, gx = c[0] * size1 / GAP, gy = c[1] * size1 / GAP, rx = Math.ceil(W / 2 / (GAP * s) + 1), ry = Math.ceil(H / 2 / (GAP * s * flat) + 1);
      for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
        const ix = Math.floor(gx) + i, iy = Math.floor(gy) + j; if (hash(ix, iy, li) < 0.42) continue;
        const dx = (ix + 0.2 + hash(ix, iy, li + 9) * 0.6 - gx) * GAP * s, dy = (iy + 0.2 + hash(ix, iy, li + 19) * 0.6 - gy) * GAP * s;
        const X = dx * bc + dy * bs, Y = (-dx * bs + dy * bc) * flat, size = s * (0.5 + hash(ix, iy, li + 29) * 0.4); if (Math.abs(X) > W / 2 + 320 * size || Math.abs(Y) > H / 2 + 200 * size) continue;
        const clear = ramp(Math.hypot(X / (W * 0.5), Y / (H * 0.5)), 0.5 + size * 0.12, 0.95); if (op0 * clear < 0.03) continue;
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
