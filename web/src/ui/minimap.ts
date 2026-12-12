// The minimap, always north-up: the map's tiles, the streets, fog over what the child has not yet seen, pins for the
// current task, and a cone showing which way the view faces. Tap it to open the full map of Panjim.
import { T, pts, type PanjimData } from '../world/data';
import type { Spot } from '../systems/quests';
import type { GoaEvent } from './events';
import { packFog, unpackFog } from '../systems/save';
import { goaMap } from '../world/goaPic';

const COL: Record<string, string> = { G: '#5c7a40', F: '#3d6b38', M: '#2a4a30', W: '#2b6a8a', R: '#8a8478', L: '#9a9284', P: '#8aa050', S: '#d8c690', B: '#d8c690' };

/** A map's picture at S pixels a tile: the ground, water, houses and every road at its width (the minimap's own piece,
 *  and each block of the neighbouring pieces as it loads, so the map is as sharp there as here). */
export function paintMap(cv: HTMLCanvasElement, d: PanjimData, S: number) {
  cv.width = d.W * S; cv.height = d.H * S;
  const c = cv.getContext('2d')!;
  // the ground: one pixel a tile, then scaled up sharp (a fillRect per tile took half a second on a big piece)
  const px = new ImageData(d.W, d.H), rgb = new Map<string, number[]>(), hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  for (let y = 0; y < d.H; y++) { const row = d.rows[y]; for (let x = 0; x < d.W; x++) {
    const ch = row[x]; let v = rgb.get(ch); if (!v) rgb.set(ch, v = hex(COL[ch] ?? '#5c7a40'));
    const o = (y * d.W + x) * 4; px.data[o] = v[0]; px.data[o + 1] = v[1]; px.data[o + 2] = v[2]; px.data[o + 3] = 255;
  } }
  const tiles = document.createElement('canvas'); tiles.width = d.W; tiles.height = d.H; tiles.getContext('2d')!.putImageData(px, 0, 0);
  c.imageSmoothingEnabled = false; c.drawImage(tiles, 0, 0, d.W * S, d.H * S); c.imageSmoothingEnabled = true;
  c.fillStyle = '#2b6a8a'; for (const f of d.water) { c.beginPath(); pts(f).forEach(([x, y], i) => i ? c.lineTo(x * S, y * S) : c.moveTo(x * S, y * S)); c.fill(); }
  c.fillStyle = '#c9b89a'; for (const [f] of d.b) { c.beginPath(); pts(f).forEach(([x, y], i) => i ? c.lineTo(x * S, y * S) : c.moveTo(x * S, y * S)); c.fill(); }
  c.strokeStyle = '#ece4cf'; c.lineCap = 'round';
  for (const [f, w] of d.r) { c.lineWidth = Math.max(1, w * 1.5 / T * S); c.beginPath(); pts(f).forEach(([x, y], i) => i ? c.lineTo(x * S, y * S) : c.moveTo(x * S, y * S)); c.stroke(); }
}

export class Minimap {
  /** The map as a picture (tiles, water, houses, roads): also the overview under the plane. */
  base: HTMLCanvasElement;
  // the same map as shapes (tile units), drawn crisp at any zoom on the big map
  private vec: { water: Path2D; bld: Path2D; roads: [number, Path2D][] } | null = null;
  /** The shapes, made the first time the big map is zoomed in (not while the game loads: they take a while). */
  private shapes() {
    if (this.vec) return this.vec;
    const d = this.d, water = new Path2D(), bld = new Path2D();
    const path = (into: Path2D, f: Parameters<typeof pts>[0], close: boolean) => { pts(f).forEach(([x, y], i) => i ? into.lineTo(x, y) : into.moveTo(x, y)); if (close) into.closePath(); };
    for (const f of d.water) path(water, f, true);
    for (const [f] of d.b) path(bld, f, true);
    const byW = new Map<number, Path2D>();
    for (const [f, w] of d.r) { const lw = Math.round(w * 1.5 / T * 4) / 4; let p2 = byW.get(lw); if (!p2) byW.set(lw, p2 = new Path2D()); path(p2, f, false); }
    return this.vec = { water, bld, roads: [...byW.entries()].sort((x, y) => y[0] - x[0]) };
  }
  private fog: Uint8Array;
  private fogImg: ImageData;
  private fogCan: HTMLCanvasElement;
  private cv: HTMLCanvasElement;
  private big = false;
  private dirty = true;   // the whole fog picture is to be redrawn (at the start, and after a save is loaded)
  /** The patch of fog cleared since it was last drawn (tiles: x0, y0, x1, y1), redrawn on its own: walking cleared a few
   *  tiles at a time, and redrawing all of a big piece's fog for them cost a phone ~30 ms, several times a second. */
  private fogBox: [number, number, number, number] | null = null;
  /** What's on: event and ad pins (shown on the big map, and as small marks on the minimap). */
  events: GoaEvent[] = [];
  /** A pin was picked on the big map (null: zoomed back out). */
  onPick: (e: GoaEvent | null) => void = () => {};
  // the big map's zoom: centre (tiles) and how many tiles across; `zoom` is where it is heading, `view` where it is now
  private zoom: { x: number; y: number; span: number } | null = null;
  private view: { x: number; y: number; span: number } | null = null;
  private hits: { x: number; y: number; ev: GoaEvent[] }[] = [];
  private picked: GoaEvent | null = null;
  /** A finger or the mouse is moving the big map. */
  private dragging = false;
  /** The big map is moving: draw it every frame. */
  get busy() { return this.big && (this.dragging || (!!this.view && !!this.zoom && Math.abs(this.view.span - this.zoom.span) + Math.abs(this.view.x - this.zoom.x) + Math.abs(this.view.y - this.zoom.y) > 0.05)); }

  /** All of Goa as one picture (tools/build_goa_map.py), placed round this piece: the land past its edges, and the
   *  whole state when the big map is pulled right out. lx, ly: the picture's corner in this piece's tiles. */
  private goa: { img: HTMLImageElement; lx: number; ly: number; tw: number; th: number } | null = null;
  /** The other pieces' names, at their middles (this piece's tiles), for the zoomed-out big map. */
  private pieceNames: [string, number, number][] = [];
  /** The all-Goa picture and where it sits (for the trip postcard). */
  get goaPic() { return this.goa; }
  /** The trip planner (ui/itinerary.ts): while it is on, a tap on the big map drops a stop, a stop drags, a tap on one
   *  takes it off. Stops and legs in this piece's metres. */
  trip: { on: () => boolean; stops: () => [number, number][]; legs: () => { road: boolean; line: [number, number][] }[]; add: (x: number, z: number, tol: number) => void; move: (i: number, x: number, z: number, done: boolean) => void; remove: (i: number) => void } | null = null;
  /** Where the big map was last drawn: screen = o + tiles * k. */
  private xf = { ox: 0, oy: 0, k: 1 };
  /** Your own waypoint (world metres), set by a tap on an empty spot of the big map; null: none. */
  wp: [number, number] | null = null;
  /** A tap on the big map's empty ground: set the waypoint there (or, on the waypoint itself, take it off: null). */
  onWaypoint: ((at: [number, number] | null) => void) | null = null;
  /** The trip stop under a screen point (CSS pixels in the canvas), or -1. */
  private stopAt(mx: number, my: number) {
    const st = this.trip?.stops() ?? []; let best = -1, bd = 22;
    st.forEach(([x, z], i) => { const dd = Math.hypot(this.xf.ox + x / T * this.xf.k - mx, this.xf.oy + z / T * this.xf.k - my); if (dd < bd) { bd = dd; best = i; } });
    return best;
  }

  /** The pieces round this one with their sharp pictures (data/goa/map/rRcC.jpg, 10 m a pixel), fetched when the child
   *  comes within a couple of kilometres of them (at most six kept). lx, ly: the piece's corner in this piece's tiles. */
  private near: { key: string; lx: number; ly: number; w: number; h: number; img: HTMLImageElement | null; asked: boolean }[] = [];
  private sharpen(cx: number, cz: number) {
    const tx = cx / T, ty = cz / T, R = 2500 / T;
    for (const n of this.near) {
      const dd = Math.hypot(Math.max(n.lx - tx, 0, tx - n.lx - n.w), Math.max(n.ly - ty, 0, ty - n.ly - n.h));
      if (dd < R && !n.asked) {
        n.asked = true; const img = new Image();
        img.onload = () => { n.img = img; const kept = this.near.filter(q => q.img); if (kept.length > 6) { const far = kept.sort((a, b) => Math.hypot(b.lx + b.w / 2 - tx, b.ly + b.h / 2 - ty) - Math.hypot(a.lx + a.w / 2 - tx, a.ly + a.h / 2 - ty))[0]; far.img = null; far.asked = false; } };
        img.onerror = () => { n.asked = false; };
        img.src = `${import.meta.env.BASE_URL}data/goa/map/${n.key}.jpg`;
      }
    }
  }

  private async loadGoa() {
    const got = await goaMap; if (!got) return;   // (a day trip, or no all-Goa picture: just this piece)
    const { m, idx, img } = got, pc = this.d.piece ?? { r: 0, c: 0 }, W = idx[0].W, H = idx[0].H;
    this.goa = { img, lx: m.x0 - pc.c * W, ly: m.y0 + pc.r * H, tw: m.w * m.px, th: m.h * m.px };
    this.pieceNames = idx.filter(p => p.r !== pc.r || p.c !== pc.c).map(p => [p.name, (p.c - pc.c) * W + W / 2, -(p.r - pc.r) * H + H / 2]);
    this.near = idx.filter(p => p.r !== pc.r || p.c !== pc.c).map(p => ({ key: p.key, lx: (p.c - pc.c) * W, ly: -(p.r - pc.r) * H, w: W, h: H, img: null as HTMLImageElement | null, asked: false }));
  }
  private maxSpan() { return this.goa ? Math.max(this.full() * 1.2, this.goa.tw) : this.full() * 1.2; }

  constructor(private d: PanjimData) {
    void this.loadGoa();
    const S = d.W * d.H > 800_000 ? 2 : 4; // pixels a tile on the base image (fewer on a bigger map: the zoomed map draws shapes anyway)
    this.base = document.createElement('canvas');
    paintMap(this.base, d, S);
    this.fog = new Uint8Array(d.W * d.H);
    this.fogCan = document.createElement('canvas'); this.fogCan.width = d.W; this.fogCan.height = d.H;
    this.fogImg = this.fogCan.getContext('2d')!.createImageData(d.W, d.H);
    this.cv = document.getElementById('map') as HTMLCanvasElement;
    let lastTouch = 0, dragged = false, tok = -1, tokMoved = false, tapDone = 0;
    const toM = (e: { clientX: number; clientY: number }): [number, number] => { const r = this.cv.getBoundingClientRect(); return [(e.clientX - r.left - this.xf.ox) / this.xf.k * T, (e.clientY - r.top - this.xf.oy) / this.xf.k * T]; };
    const ptrs = new Map<number, { x: number; y: number }>(); let pinch = 0;
    const capture = (e: PointerEvent) => { try { this.cv.setPointerCapture(e.pointerId); } catch { /* a finger the browser no longer tracks */ } };
    const here = () => { if (!this.view || !this.zoom) { const f = { x: this.d.W / 2, y: this.d.H / 2, span: this.full() }; this.view = { ...f }; this.zoom = { ...f }; } return this.zoom; };
    const setTo = (x: number, y: number, span: number) => { const s = Math.max(8, Math.min(this.maxSpan(), span)); this.zoom = { x, y, span: s }; this.view = { x, y, span: s }; };
    this.cv.addEventListener('pointerdown', e => {
      if (!this.big) return;
      if (this.trip?.on() && !ptrs.size) {   // planning: a finger on a stop picks it up
        const r = this.cv.getBoundingClientRect(), i = this.stopAt(e.clientX - r.left, e.clientY - r.top);
        if (i >= 0) { tok = i; tokMoved = false; capture(e); this.dragging = true; return; }
      }
      capture(e); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragged = false; this.dragging = true; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
    this.cv.addEventListener('pointermove', e => {
      if (tok >= 0) { const [x, z] = toM(e); tokMoved = true; this.trip?.move(tok, x, z, false); return; }
      if (!this.big || !ptrs.has(e.pointerId)) return;
      const prev = ptrs.get(e.pointerId)!, z = here(), k = (this.cv.clientWidth || 1) / z.span;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {   // pinch: zoom by how far the fingers moved apart
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) setTo(z.x, z.y, z.span * pinch / d); pinch = d; dragged = true; return;
      }
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.5) { setTo(z.x - dx / k, z.y - dy / k, z.span); if (Math.hypot(e.clientX - prev.x, e.clientY - prev.y) > 0) dragged = dragged || Math.abs(dx) + Math.abs(dy) > 3; }
    });
    const lift = (e: PointerEvent) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; if (!ptrs.size) this.dragging = false; };
    this.cv.addEventListener('pointercancel', e => { if (tok >= 0) { const [x, z] = toM(e); this.trip?.move(tok, x, z, true); tok = -1; this.dragging = false; } lift(e); });
    this.cv.addEventListener('wheel', e => { if (!this.big) return; e.preventDefault(); const z = here(); setTo(z.x, z.y, z.span * (e.deltaY > 0 ? 1.2 : 1 / 1.2)); }, { passive: false });
    this.cv.addEventListener('pointerup', e => {
      if (tok >= 0) {   // a stop let go: moved there, or (a tap on it) taken off
        if (tokMoved) { const [x, z] = toM(e); this.trip?.move(tok, x, z, true); } else this.trip?.remove(tok);
        tok = -1; this.dragging = false; tapDone = lastTouch = performance.now(); return;
      }
      lift(e);
      if (dragged || ptrs.size) { if (!ptrs.size) dragged = false; lastTouch = performance.now(); return; }   // a drag or a pinch, not a tap (its last finger lifting zoomed the map back out)
      if (e.pointerType === 'mouse') return; lastTouch = performance.now(); e.preventDefault(); this.cv.dispatchEvent(new MouseEvent('click', { clientX: e.clientX, clientY: e.clientY })); lastTouch = performance.now();
    });
    this.cv.addEventListener('click', e => {
      if (e.isTrusted && performance.now() - lastTouch < 600) return;   // the browser's own click after a touch (or a drag) we already handled
      if (this.big && this.trip?.on()) {   // planning: a tap drops the next stop (onto a trail place if it is close)
        if (performance.now() - tapDone < 600) return;
        const [x, z] = toM(e); this.trip.add(x, z, 16 / this.xf.k * T); return;
      }
      if (this.big) {
        const r = this.cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
        let hit: typeof this.hits[0] | null = null, bd = 22;
        for (const h of this.hits) { const dd = Math.hypot(h.x - mx, h.y - my); if (dd < bd) { bd = dd; hit = h; } }
        if (hit) {   // a pin: zoom into it (a cluster: zoom in until it splits)
          const f = hit.ev[0], sp = this.zoom?.span ?? this.full();
          if (hit.ev.length > 1 && sp > 25) { this.zoomTo(f.x / T, f.z / T, Math.max(22, sp / 3)); return; }
          const pick = hit.ev.length > 1 ? hit.ev[(hit.ev.indexOf(this.picked!) + 1) % hit.ev.length] : f;
          this.picked = pick; this.zoomTo(pick.x / T, pick.z / T, 22); this.onPick(pick); return;
        }
        if (this.onWaypoint && !this.stayOpen) {   // empty ground: your waypoint there (a tap on it takes it off)
          const w = this.wp, onIt = w && Math.hypot(this.xf.ox + w[0] / T * this.xf.k - mx, this.xf.oy + w[1] / T * this.xf.k - my) < 24;
          this.onWaypoint(onIt ? null : toM(e)); return;
        }
        if (this.zoom) { this.unzoom(); this.onPick(null); return; }   // off the pins while zoomed: back out
        if (this.stayOpen) return;                                      // in What's on, only its ✕ closes the map
      }
      this.big = !this.big; this.cv.classList.toggle('big', this.big); this.zoom = this.view = null; this.picked = null;
      if (this.big) this.onOpen(); else this.onClose();
      if (!this.big) this.onPick(null);
    });
  }

  private full() { const W = this.cv.clientWidth || 1, H = this.cv.clientHeight || 1; return Math.max(this.d.W, this.d.H * W / H); }
  private zoomTo(x: number, y: number, span: number) { if (!this.view) this.view = { x: this.d.W / 2, y: this.d.H / 2, span: this.full() }; this.zoom = { x, y, span }; }
  /** Back out to the whole map. */
  unzoom() { this.picked = null; if (this.view) this.zoom = { x: this.d.W / 2, y: this.d.H / 2, span: this.full() }; }
  /** Shut the big map. */
  close() { const was = this.big; this.big = false; this.cv.classList.remove('big'); this.zoom = this.view = null; this.picked = null; this.onPick(null); if (was) this.onClose(); }
  /** The big map opened (from a tap on the minimap) / closed. */
  onOpen: () => void = () => {};
  /** The town the child is in (drawn on the big map's corner), and how far around them the town is loaded (metres). */
  town = ''; loadedR = 0;
  /** The neighbouring pieces' blocks loaded round the child, each painted like this piece's map (neighbours.ts): lx, ly, w, h in this piece's tiles. */
  blocks: () => { pic: HTMLCanvasElement; lx: number; ly: number; w: number; h: number }[] = () => [];
  /** Goa's towns, villages and neighbourhoods (OpenStreetMap place points, never a business): [name, rank, x, y] in this
   *  piece's tiles; rank 0 city ... 4 hamlet. Drawn by how far the map is zoomed: the big places first. */
  names: [string, number, number, number][] = [];
  /** Names on the map: the biggest places first, none overlapping another, fewer as the map pulls out. */
  /** The labels drawn this frame (screen boxes), so no two overlap: the places' names, then the churches' and temples'. */
  private boxes: [number, number, number, number][] = [];
  private drawNames(c: CanvasRenderingContext2D, ox: number, oy: number, k: number, W: number, H: number) {
    if (!this.names.length) return;
    const maxRank = k >= 2.2 ? 4 : k >= 0.9 ? 3 : k >= 0.5 ? 2 : 1, boxes = this.boxes;   // (villages from a moderate zoom: it was hard to tell where you were)
    const sc = this.cv.width / Math.max(1, this.cv.clientWidth);   // (sizes in screen pixels: the small map's canvas has about two to each)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const [n, rank, x, y] of this.names) {   // (sorted biggest first)
      if (rank > maxRank) continue;
      const px = ox + x * k; let py = oy + y * k; if (px < -60 || py < -20 || px > W + 60 || py > H + 20) continue;
      const size = (rank === 0 ? 14 : rank === 1 ? 13 : rank === 2 ? 12 : 11) * sc;
      c.font = `${rank <= 1 ? 800 : 700} ${size}px Mukta, sans-serif`;
      const w0 = c.measureText(n).width; if (!this.big && Math.abs(px - W / 2) < w0 / 2 + 6 * sc && Math.abs(py - H / 2) < size) py = H / 2 - size * 1.4;   // never over you on the small map: just above
      const w = w0 + 6 * sc, b: [number, number, number, number] = [px - w / 2, py - size / 2 - 2 * sc, px + w / 2, py + size / 2 + 2 * sc];
      if (boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
      boxes.push(b);
      c.lineWidth = 3.5 * sc; c.strokeStyle = 'rgba(10,16,32,.85)'; c.strokeText(n, px, py);
      c.fillStyle = rank <= 1 ? '#ffe08a' : rank === 2 ? '#fff4d8' : '#ece4cf'; c.fillText(n, px, py);
    }
    c.textAlign = 'start'; c.textBaseline = 'alphabetic';
  }
  /** A small label at (x, y) if it overlaps no label already drawn this frame. */
  private label(c: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, col: string) {
    const sc = this.big ? 1 : this.cv.width / Math.max(1, this.cv.clientWidth) / Math.min(2, window.devicePixelRatio || 1);
    const fs = size * sc; let txt = t.length > 26 ? t.slice(0, 24) + '…' : t;
    c.font = `700 ${fs}px Mukta, sans-serif`;
    const cw = this.cv.clientWidth || 9999, ch = this.cv.clientHeight || 9999;
    // the room across the map at this height: all of it on the big map; on the small, round one only the circle's width
    // there (a long name near the top or bottom had both its ends cut off by the round edge)
    let lo = 2, hi = cw - 2;
    if (!this.big) { const R = Math.min(cw, ch) / 2 - 3, dy = Math.abs(y - ch / 2) + fs / 2, half = Math.sqrt(Math.max(0, R * R - dy * dy)); lo = cw / 2 - half; hi = cw / 2 + half; }
    let w = c.measureText(txt).width + 6;
    while (w > hi - lo && txt.length > 6) { txt = txt.replace(/…$/, '').slice(0, -2).trimEnd() + '…'; w = c.measureText(txt).width + 6; }   // too long for there: shortened
    if (w > hi - lo) return false;
    x = Math.max(lo + w / 2, Math.min(hi - w / 2, x));   // whole on the map
    const b: [number, number, number, number] = [x - w / 2, y - fs / 2 - 1, x + w / 2, y + fs / 2 + 1];
    if (this.boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return false;
    this.boxes.push(b);
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = 3; c.strokeStyle = 'rgba(10,16,32,.85)'; c.strokeText(txt, x, y); c.fillStyle = col; c.fillText(txt, x, y);
    c.restore(); return true;
  }
  /** The small map: the churches, temples and other places round you as little icons, named where there is room. */
  private drawSmallMarks(c: CanvasRenderingContext2D, ox: number, oy: number, k: number, W: number, H: number) {
    const R = Math.min(W, H) / 2 - 4;
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    const near = [...this.live, ...this.activities, ...this.worship].map(a => ({ a, x: ox + (a.x / T) * k, y: oy + (a.z / T) * k })).filter(q => Math.hypot(q.x - W / 2, q.y - H / 2) < R - 6)
      .sort((p, q) => Math.hypot(p.x - W / 2, p.y - H / 2) - Math.hypot(q.x - W / 2, q.y - H / 2)).slice(0, 8);
    for (const q of near) {
      c.fillStyle = 'rgba(255,248,232,.92)'; c.beginPath(); c.arc(q.x, q.y, 7, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#0a1020'; c.lineWidth = 1; c.stroke();
      c.font = '9px sans-serif'; c.fillStyle = '#000'; c.fillText(q.a.icon, q.x, q.y + 0.5);
    }
    c.restore();
    for (const q of near) this.label(c, q.a.name, q.x, q.y + 13, 10, '#fff4d8');
    if (near.length >= 2) return;
    // none close by: the nearest named places past the edge, as pointers on the rim with the name and how far
    const cx = W / 2, cy = H / 2, me = { x: (cx - ox) / k * T, z: (cy - oy) / k * T };
    const far = [...this.activities, ...this.worship].map(a => ({ a, d: Math.hypot(a.x - me.x, a.z - me.z) })).filter(q => q.d < 3000)
      .sort((p, q) => p.d - q.d).slice(0, 2 - near.length);
    for (const q of far) {
      const ang = Math.atan2(q.a.z - me.z, q.a.x - me.x), x = cx + Math.cos(ang) * (R - 8), y = cy + Math.sin(ang) * (R - 8);
      c.save(); c.fillStyle = 'rgba(255,248,232,.92)'; c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#0a1020'; c.lineWidth = 1; c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '9px sans-serif'; c.fillStyle = '#000'; c.fillText(q.a.icon, x, y + 0.5); c.restore();
      const lx = cx + Math.cos(ang) * (R - 30), ly = cy + Math.sin(ang) * (R - 30) + (Math.sin(ang) > 0 ? -2 : 4);
      this.label(c, `${q.a.name} · ${q.d < 1000 ? Math.round(q.d / 10) * 10 + ' m' : (q.d / 1000).toFixed(1) + ' km'}`, lx, ly, 9, '#fff4d8');
    }
  }
  /** The guide's way to its target (world points), drawn as a line. */
  route: [number, number][] = [];
  /** Things to do, as icons on the big map (the jet ski, stuck cars on the beach, the churches...). */
  activities: { x: number; z: number; icon: string; name: string }[] = [];
  /** Every other named church, chapel, temple and mosque (OpenStreetMap): small marks, named where there is room. */
  worship: { x: number; z: number; icon: string; name: string }[] = [];
  /** What is going on right now (systems/happenings.ts): a catch landing, a wedding, fireworks... drawn above the rest. */
  live: { x: number; z: number; icon: string; name: string }[] = [];
  /** While What's on is open, a tap on empty map does not close it. */
  stayOpen = false;
  onClose: () => void = () => {};
  /** Open the big map (if shut) and glide to a spot in world metres. */
  focus(x: number, z: number, span = 30) { if (!this.big) { this.big = true; this.cv.classList.add('big'); } this.picked = null; this.zoomTo(x / T, z / T, span); }
  /** Open the big map showing everything (the whole map). */
  open() { if (!this.big) { this.big = true; this.cv.classList.add('big'); } this.zoom = this.view = null; this.picked = null; }
  get isBig() { return this.big; }
  /** Open the big map zoomed to fit everything that is on (the What's on button). */
  openEvents() {
    if (!this.events.length) return false;
    if (!this.big) { this.big = true; this.cv.classList.add('big'); }
    const xs = this.events.map(e => e.x / T), ys = this.events.map(e => e.z / T);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = this.cv.clientWidth || 1, H = this.cv.clientHeight || 1;
    this.picked = null; this.zoomTo((x0 + x1) / 2, (y0 + y1) / 2, Math.max(40, (x1 - x0) * 1.5, (y1 - y0) * 1.5 * W / H));
    return true;
  }
  /** Open the big map on a pin (from outside, e.g. a button). */
  openOn(e: GoaEvent) { if (!this.big) { this.big = true; this.cv.classList.add('big'); } this.picked = e; this.zoomTo(e.x / T, e.z / T, 22); }

  /** The map seen so far, for saving (run-length coded), and back from a save. */
  exportFog() { return packFog(this.fog); }
  importFog(s: string) { unpackFog(s, this.fog); this.dirty = true; }

  /** Clear the fog for `r` tiles around the child. */
  reveal(cx: number, cz: number, r: number) {
    const tx = Math.floor(cx / T), ty = Math.floor(cz / T);
    for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
      if (x < 0 || y < 0 || x >= this.d.W || y >= this.d.H || (x - tx) ** 2 + (y - ty) ** 2 > r * r) continue;
      const i = y * this.d.W + x; if (!this.fog[i]) { this.fog[i] = 1; const b = this.fogBox; if (b) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } else this.fogBox = [x, y, x, y]; }
    }
  }

  draw(cx: number, cz: number, yaw: number, pins: Spot[], night: boolean) {
    if (this.dirty) {
      const a = this.fogImg.data;
      for (let i = 0; i < this.fog.length; i++) { a[i * 4] = 8; a[i * 4 + 1] = 12; a[i * 4 + 2] = 24; a[i * 4 + 3] = this.fog[i] ? 0 : 150; }   // not seen yet: dimmed, still readable
      this.fogCan.getContext('2d')!.putImageData(this.fogImg, 0, 0); this.dirty = false; this.fogBox = null;
    } else if (this.fogBox) {
      const [x0, y0, x1, y1] = this.fogBox, a = this.fogImg.data, W = this.d.W;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; a[i * 4 + 3] = this.fog[i] ? 0 : 150; }
      this.fogCan.getContext('2d')!.putImageData(this.fogImg, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1); this.fogBox = null;
    }
    const cv = this.cv, W = cv.clientWidth, H = cv.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);   // sharp on phones and retina screens
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // small: 30 tiles across around the child; big: the whole of Panjim
    let span = this.big ? Math.max(this.d.W, this.d.H * W / H) : 30, fx = this.d.W / 2, fy = this.d.H / 2;
    if (this.big && this.view && this.zoom) {   // ease towards the zoom
      const v = this.view, z = this.zoom, a = 0.18; v.x += (z.x - v.x) * a; v.y += (z.y - v.y) * a; v.span += (z.span - v.span) * a;
      if (Math.abs(v.span - span) < 0.5 && Math.abs(z.span - span) < 0.5 && Math.abs(z.x - fx) < 0.5 && Math.abs(z.y - fy) < 0.5 && Math.abs(v.x - fx) < 0.5 && Math.abs(v.y - fy) < 0.5) this.view = this.zoom = null; else { span = v.span; fx = v.x; fy = v.y; }
    }
    const k = W / span;
    const ox = this.big ? W / 2 - fx * k : W / 2 - (cx / T) * k, oy = this.big ? H / 2 - fy * k : H / 2 - (cz / T) * k;
    this.xf = { ox, oy, k };
    c.fillStyle = '#0a1020'; c.fillRect(0, 0, W, H);
    c.imageSmoothingEnabled = true;
    const g = this.goa;
    if (g) c.drawImage(g.img, ox + g.lx * k, oy + g.ly * k, g.tw * k, g.th * k);   // the rest of Goa round this piece
    this.sharpen(cx, cz);
    for (const n of this.near) if (n.img) c.drawImage(n.img, ox + n.lx * k, oy + n.ly * k, n.w * k, n.h * k);   // the pieces close by, sharp
    for (const b of this.blocks()) c.drawImage(b.pic, ox + b.lx * k, oy + b.ly * k, b.w * k, b.h * k);       // and the blocks loaded round you, sharper still
    c.drawImage(this.base, ox, oy, this.d.W * k, this.d.H * k);
    if (this.big && k > 2.5) {   // zoomed in: water, houses and roads as shapes, crisp instead of the blocky picture
      c.save(); c.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
      const v = this.shapes(); c.fillStyle = '#2b6a8a'; c.fill(v.water);
      c.fillStyle = '#c9b89a'; c.fill(v.bld); c.strokeStyle = 'rgba(90,70,50,.55)'; c.lineWidth = 1 / k; c.stroke(v.bld);
      c.lineCap = c.lineJoin = 'round';
      c.strokeStyle = '#8a8478'; for (const [lw, p2] of v.roads) { c.lineWidth = lw + 2 / k; c.stroke(p2); }
      c.strokeStyle = '#ece4cf'; for (const [lw, p2] of v.roads) { c.lineWidth = Math.max(lw, 1.2 / k); c.stroke(p2); }
      c.restore();
    }
    if (night) { c.fillStyle = 'rgba(10,16,40,.45)'; c.fillRect(0, 0, W, H); }
    c.imageSmoothingEnabled = true;
    c.globalAlpha = this.big ? 0.3 : 1; c.drawImage(this.fogCan, ox, oy, this.d.W * k, this.d.H * k); c.globalAlpha = 1;   // the big map: only a light veil over what is not seen yet
    if (this.big && k < 1.2 && this.pieceNames.length) {   // pulled out past this piece: the other parts of Goa by name, and this one outlined
      c.strokeStyle = 'rgba(255,210,122,.9)'; c.lineWidth = 2; c.strokeRect(ox, oy, this.d.W * k, this.d.H * k);
      c.font = '700 12px Mukta, sans-serif'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(10,16,32,.85)'; c.fillStyle = '#fff4d8';
      if (!this.names.length) for (const [n, x, y] of this.pieceNames) { const px = ox + x * k, py = oy + y * k; if (px < -40 || py < -10 || px > W + 40 || py > H + 10) continue; c.strokeText(n, px, py); c.fillText(n, px, py); }
      c.textAlign = 'start';
    }
    // shops, once that part of the city is seen: small dots, and the famous places to eat as gold ones
    for (const [, , x, y, f] of this.d.shops ?? []) {
      if (!this.fog[Math.floor(y) * this.d.W + Math.floor(x)]) continue;
      c.fillStyle = f ? '#f2c230' : '#e8d8c0'; c.beginPath(); c.arc(ox + x * k, oy + y * k, f ? 3 : 1.6, 0, Math.PI * 2); c.fill();
    }
    if (!this.names.length && this.big) {   // (until the place names load)
      c.font = '600 11px Mukta, sans-serif'; c.fillStyle = '#ece4cf'; c.textAlign = 'center';
      if (k > 1.6) for (const [n, x, y] of this.d.places) if (this.fog[Math.floor(y) * this.d.W + Math.floor(x)]) c.fillText(n, ox + x * k, oy + y * k);
    }
    this.boxes = [];
    this.drawNames(c, ox, oy, k, W, H);   // the towns and villages, on the minimap and the big map
    if (!this.big) this.drawSmallMarks(c, ox, oy, k, W, H);   // and the churches and temples near you on the small map
    // what's on: pins grouped when they sit close together on screen
    this.hits = [];
    const wide = this.big && k < 0.6;   // pulled out over all of Goa: this piece's pins would be one blot
    for (const e of wide ? [] : this.events) {
      const x = ox + (e.x / T) * k, y = oy + (e.z / T) * k, h = this.hits.find(q => Math.hypot(q.x - x, q.y - y) < (this.big ? 18 : 6));
      if (h) h.ev.push(e); else this.hits.push({ x, y, ev: [e] });
    }
    for (const h of this.hits) {
      const e = h.ev[0], ad = h.ev.every(q => q.type === 'ad'), story = h.ev.every(q => q.type === 'story'), biz = h.ev.every(q => q.type === 'business'), R = this.big ? 9 : 3.5, sel = h.ev.includes(this.picked!);
      if (this.big && e.on && !ad && !story && !biz) { c.fillStyle = 'rgba(255,95,162,.25)'; c.beginPath(); c.arc(h.x, h.y, R + 5 + Math.sin(performance.now() / 250) * 2, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = biz ? '#ff9a3d' : ad ? '#f2c230' : story ? '#5fd8c8' : '#ff5fa2'; c.beginPath(); c.arc(h.x, h.y, sel ? R + 3 : R, 0, Math.PI * 2); c.fill();
      c.strokeStyle = sel ? '#fff' : '#0a1020'; c.lineWidth = 2; c.stroke();
      if (!this.big) continue;
      c.fillStyle = '#0a1020'; c.font = '700 11px Mukta, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(h.ev.length > 1 ? String(h.ev.length) : biz ? '🏪' : ad ? '₹' : story ? '✎' : '★', h.x, h.y + 0.5);
      c.textBaseline = 'alphabetic';
      if (k > 3 || (sel && h.ev.length === 1)) {   // a label once zoomed in (or the picked pin): they piled up on the whole map
        const t = h.ev.length > 1 ? `${h.ev.length} things on here` : e.title.length > 34 ? e.title.slice(0, 32) + '…' : e.title;
        c.font = '700 12px Mukta, sans-serif'; const w = c.measureText(t).width + 10;
        const lx = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, h.x));   // whole on the map
        c.fillStyle = 'rgba(10,16,32,.85)'; c.fillRect(lx - w / 2, h.y - R - 22, w, 17); c.fillStyle = biz ? '#ffc79a' : ad ? '#f2c230' : story ? '#a8f0e6' : '#ffb0d0'; c.fillText(t, lx, h.y - R - 9);
      }
    }
    if (this.route.length > 1) {   // the guide's way, along the streets
      c.save(); c.lineCap = c.lineJoin = 'round';
      for (const [col, w] of [['rgba(10,16,32,.7)', this.big ? 6 : 5], ['#7cf0c8', this.big ? 3.5 : 3]] as [string, number][]) {
        c.strokeStyle = col; c.lineWidth = w; c.beginPath(); this.route.forEach(([x, z], i) => { const X = ox + (x / T) * k, Y = oy + (z / T) * k; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.stroke();
      }
      c.restore();
    }
    for (const p of pins) {
      let x = ox + (p.x / T) * k, y = oy + (p.z / T) * k;
      const R = Math.min(W, H) / 2 - 9, dx = x - W / 2, dy = y - H / 2, dd = Math.hypot(dx, dy);
      if (!this.big && dd > R) {   // off the small map: a pointer on its rim, towards it
        x = W / 2 + dx / dd * R; y = H / 2 + dy / dd * R; const a = Math.atan2(dy, dx);
        c.fillStyle = '#f2b441'; c.strokeStyle = '#0a1020'; c.lineWidth = 1.5; c.beginPath();
        c.moveTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); c.lineTo(x + Math.cos(a + 2.4) * 6, y + Math.sin(a + 2.4) * 6); c.lineTo(x + Math.cos(a - 2.4) * 6, y + Math.sin(a - 2.4) * 6); c.closePath(); c.fill(); c.stroke();
        continue;
      }
      c.fillStyle = '#f2b441'; c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#0a1020'; c.lineWidth = 1.5; c.stroke();
    }
    // the area loaded around the child (what is drawn in detail), and the town's name
    if (this.big && this.loadedR > 0) {
      c.save(); c.setLineDash([6, 5]); c.strokeStyle = 'rgba(159,232,214,.75)'; c.lineWidth = 2;
      c.beginPath(); c.arc(ox + (cx / T) * k, oy + (cz / T) * k, this.loadedR / T * k, 0, Math.PI * 2); c.stroke(); c.restore();
    }
    if (this.big) {
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const a of wide ? [] : this.activities) {
        const x = ox + (a.x / T) * k, y = oy + (a.z / T) * k; if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
        const ar = k > 1.2 ? 13 : 9;   // smaller on the whole map, where they crowd
        c.fillStyle = 'rgba(255,248,232,.92)'; c.beginPath(); c.arc(x, y, ar, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#0a1020'; c.lineWidth = 1.5; c.stroke();
        c.font = `${ar + 2}px sans-serif`; c.fillStyle = '#000'; c.fillText(a.icon, x, y + 1);
        if (k > 0.9) this.label(c, a.name, x, y + ar + 9, 11, '#fff4d8');   // its name under it (where it fits)
      }
      for (const a of this.live) {   // what is on now: a pulsing gold ring round its sign, always named
        const x = ox + (a.x / T) * k, y = oy + (a.z / T) * k; if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
        const pr = 15 + Math.sin(performance.now() / 300) * 3;
        c.fillStyle = 'rgba(242,194,48,.35)'; c.beginPath(); c.arc(x, y, pr, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,248,232,.95)'; c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#f2c230'; c.lineWidth = 2.5; c.stroke();
        c.font = '14px sans-serif'; c.fillStyle = '#000'; c.fillText(a.icon, x, y + 1);
        this.label(c, a.name, x, y + 24, 11, '#ffe08a');
      }
      if (k > 1.1) for (const a of this.worship) {   // the smaller churches, chapels and temples, once zoomed in a little
        const x = ox + (a.x / T) * k, y = oy + (a.z / T) * k; if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
        const ar = k > 2.5 ? 8 : 6;
        c.fillStyle = 'rgba(255,248,232,.85)'; c.beginPath(); c.arc(x, y, ar, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(10,16,32,.8)'; c.lineWidth = 1; c.stroke();
        c.font = `${ar + 1}px sans-serif`; c.fillStyle = '#000'; c.fillText(a.icon, x, y + 0.5);
        if (k > 1.8) this.label(c, a.name, x, y + ar + 7, 10, '#ece4cf');
      }
      c.textBaseline = 'alphabetic';
    }
    if (this.big && this.town) { c.font = '700 16px Mukta, sans-serif'; const w = c.measureText(this.town).width; c.fillStyle = 'rgba(10,16,32,.8)'; c.fillRect(10, 10, w + 18, 26); c.fillStyle = '#f2c230'; c.textAlign = 'left'; c.fillText(this.town, 19, 29); }
    // the child, and which way the view looks (the camera looks along -(cos yaw, sin yaw))
    const x = ox + (cx / T) * k, y = oy + (cz / T) * k, a = Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
    c.fillStyle = 'rgba(242,180,65,.3)'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 22, a - 0.5, a + 0.5); c.fill();
    c.fillStyle = '#f2c230'; c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#0a1020'; c.stroke();
    const tripStops = this.big ? this.trip?.stops() ?? [] : [];
    if (tripStops.length) {   // the trip: its legs (along the streets solid, straight across dashed) and the numbered stops
      c.save(); c.lineCap = c.lineJoin = 'round';
      const legs = this.dragging ? tripStops.slice(1).map((p, i) => ({ road: false, line: [tripStops[i], p] })) : this.trip!.legs();
      for (const l of legs) {
        c.setLineDash(l.road ? [] : [9, 7]);
        for (const [col, w] of [['rgba(10,16,32,.75)', 6], [l.road ? '#ffb02e' : '#fff4d8', 3]] as [string, number][]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); l.line.forEach(([x, z], i) => { const X = ox + (x / T) * k, Y = oy + (z / T) * k; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.stroke(); }
      }
      c.setLineDash([]); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 13px Mukta, sans-serif';
      tripStops.forEach(([x, z], i) => { const X = ox + (x / T) * k, Y = oy + (z / T) * k; c.fillStyle = '#f2c230'; c.beginPath(); c.arc(X, Y, 12, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#0a1020'; c.lineWidth = 2.5; c.stroke(); c.fillStyle = '#0a1020'; c.fillText(String(i + 1), X, Y + 1); });
      c.restore(); c.textBaseline = 'alphabetic';
    }
  }
}
