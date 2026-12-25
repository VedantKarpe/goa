// My Goa trip: plan your own itinerary on the big map. Tap to drop a numbered stop, drag one to move it, tap it again
// to take it off; the trail's places (temples, churches, beaches, forts, markets...) go in from their cards too. The list
// shows the trip in order, each leg's kilometres and the total: along the streets when both ends are on this piece of
// Goa, straight across the map otherwise. Kept on this device with the rest of the progress, and shared as a link or a
// postcard. Stops are kept in metres on the one grid all of Goa shares (the home piece's frame), so a trip is the same
// trip from every piece.
import './itinerary.css';
import { T, type PanjimData } from '../world/data';
import type { Network } from '../world/network';
import type { Minimap } from './minimap';
import type { ThemePlace } from './discover';
import { MAP_CREDIT } from './mapCredit';

/** A stop: where (metres on the all-Goa grid) and its name. */
export interface Stop { x: number; z: number; n: string }
interface Leg { m: number; road: boolean; line: [number, number][] }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const km = (m: number) => `${(m / 1000).toFixed(m < 100_000 ? 1 : 0)} km`;
const MAX = 20;

export class Itinerary {
  stops: Stop[] = [];
  /** Off on a day trip (not on the Goa grid): no planner. */
  readonly ok: boolean;
  /** This piece's corner on the all-Goa grid (metres): grid = local + off. */
  private ox = 0; private oz = 0;
  private panel = document.createElement('div');
  private view = document.createElement('div');
  private legs = new Map<string, Leg>();
  private pieces: { name: string; x: number; z: number }[] = [];
  private on = false;
  /** The trail's places (every theme), for names and for snapping a tap onto one. */
  trail: () => ThemePlace[] = () => [];
  /** A line on screen ("Okay patrao..."). */
  say: (s: string) => void = () => {};
  /** About to open: shut whatever else is open. */
  onOpen: () => void = () => {};
  /** The stops changed (save soon). */
  onChange: () => void = () => {};

  constructor(private d: PanjimData, private net: Network, private map: Minimap) {
    const away = !!(d as { away?: string }).away || !!new URLSearchParams(location.search).get('map');
    this.ok = !away;
    const pc = d.piece ?? { r: 0, c: 0 };
    this.ox = pc.c * d.W * T; this.oz = -pc.r * d.H * T;
    this.panel.id = 'trip'; this.view.id = 'tripView'; document.body.append(this.panel, this.view);
    if (this.ok) void fetch(`${import.meta.env.BASE_URL}data/goa/index.json`).then(r => r.json()).then((idx: { name: string; r: number; c: number; W: number; H: number }[]) => {
      this.pieces = idx.map(p => ({ name: p.name, x: (p.c * p.W + p.W / 2) * T - this.ox, z: (-p.r * p.H + p.H / 2) * T - this.oz }));
    }).catch(() => {});
    // the big map draws the stops and asks us what a tap does
    map.trip = {
      on: () => this.on,
      stops: () => this.stops.map(s => this.local(s)),
      legs: () => this.stops.slice(1).map((_, i) => this.leg(i)),
      add: (x, z, tol) => this.add(x, z, undefined, tol),
      move: (i, x, z, done) => { const s = this.stops[i]; if (!s) return; s.x = x + this.ox; s.z = z + this.oz; if (done) { s.n = this.nameAt(x, z, 0)[2]; this.changed(); } },
      remove: i => { this.stops.splice(i, 1); this.changed(); },
    };
    const prevClose = map.onClose; map.onClose = () => { prevClose(); this.close(); };
  }

  /** A stop in this piece's metres. */
  local(s: Stop): [number, number] { return [s.x - this.ox, s.z - this.oz]; }
  private inPiece(x: number, z: number) { return x >= 0 && z >= 0 && x < this.d.W * T && z < this.d.H * T; }

  /** The best name for a spot: a trail place on it, else the town or village nearest, else the part of Goa. Snaps
   *  onto a trail place within `tol` metres (a tap near its icon). Returns where and what. */
  private nameAt(x: number, z: number, tol: number): [number, number, string] {
    let best: ThemePlace | null = null, bd = Math.max(tol, 250);
    for (const p of this.trail()) { const dd = Math.hypot(p.x - x, p.z - z); if (dd < bd) { bd = dd; best = p; } }
    if (best) return tol > 0 ? [best.x, best.z, best.name] : [x, z, best.name];
    if (this.inPiece(x, z)) {
      let pn = '', pd = 2500;
      for (const [n, tx, ty] of this.d.places) { const dd = Math.hypot(tx * T - x, ty * T - z); if (dd < pd) { pd = dd; pn = n; } }
      if (pn) return [x, z, pd < 600 ? pn : `Near ${pn}`];
    }
    let qn = 'Somewhere in Goa', qd = 1e18;
    for (const p of this.pieces) { const dd = Math.hypot(p.x - x, p.z - z); if (dd < qd) { qd = dd; qn = `Near ${p.name}`; } }
    return [x, z, qn];
  }

  /** Add a stop at (x, z) in this piece's metres (a name if it is known, e.g. from a trail card). */
  add(x: number, z: number, name?: string, tol = 0) {
    if (this.stops.length >= MAX) { this.say(`That's ${MAX} stops already, patrao. Take one off first.`); return false; }
    let at: [number, number, string] = [x, z, name ?? ''];
    if (!name) at = this.nameAt(x, z, tol);
    this.stops.push({ x: Math.round(at[0] + this.ox), z: Math.round(at[1] + this.oz), n: at[2] });
    this.changed(); return true;
  }

  /** A trail place from its card. */
  addPlace(p: ThemePlace) {
    if (this.stops.some(s => s.n === p.name && Math.hypot(s.x - this.ox - p.x, s.z - this.oz - p.z) < 50)) { this.say(`${p.name} is already on your trip, patrao.`); return; }
    if (this.add(p.x, p.z, p.name)) this.say(`${p.name} is stop ${this.stops.length} on your trip. ${this.stops.length > 1 ? `That's ${km(this.total())} so far, patrao.` : 'Open 🗺️ Trip to add more, patrao.'}`);
  }

  /** Leg i: stop i to stop i+1. Along the streets when both ends are on this piece and the streets join; else straight. */
  leg(i: number): Leg {
    const [ax, az] = this.local(this.stops[i]), [bx, bz] = this.local(this.stops[i + 1]);
    const key = `${ax},${az}|${bx},${bz}`, had = this.legs.get(key); if (had) return had;
    const straight: Leg = { m: Math.hypot(bx - ax, bz - az), road: false, line: [[ax, az], [bx, bz]] };
    let out = straight;
    if (this.inPiece(ax, az) && this.inPiece(bx, bz) && this.net.nodes.length) {
      const n = this.net, na = n.nearestNode(ax, az), nb = n.nearestNode(bx, bz), A = n.nodes[na], B = n.nodes[nb];
      const offA = Math.hypot(A.x - ax, A.z - az), offB = Math.hypot(B.x - bx, B.z - bz);
      const edges = na === nb ? [] : n.route(na, nb, true);
      if (edges.length && offA < 1500 && offB < 1500) {
        const line: [number, number][] = [[ax, az]]; let m = offA + offB;
        for (const e of edges) { const E = n.edge(e); m += E.len; const l = e < 0 ? [...E.line].reverse() : E.line; for (const p of l) line.push(p); }
        line.push([bx, bz]);
        if (m < straight.m * 6) out = { m, road: true, line };   // not a way round half of Goa because two street webs do not join
      }
    }
    if (this.legs.size > 200) this.legs.clear();
    this.legs.set(key, out); return out;
  }
  total() { let m = 0; for (let i = 0; i + 1 < this.stops.length; i++) m += this.leg(i).m; return m; }

  private changed() { this.onChange(); if (this.on) this.render(); }

  get isOpen() { return this.on; }
  /** Open the planner: the big map over the trip (or round the child, for a new one), and the list. */
  open(hx: number, hz: number) {
    if (!this.ok) return;
    this.onOpen();
    this.on = true; document.body.classList.add('trip'); this.panel.classList.add('open');
    this.map.stayOpen = true; this.map.open();
    requestAnimationFrame(() => this.fit(hx, hz));
    this.render();
  }
  /** Fit the big map round the stops. */
  private fit(hx: number, hz: number) {
    const ps = this.stops.length ? this.stops.map(s => this.local(s)) : [[hx, hz] as [number, number]];
    const xs = ps.map(p => p[0] / T), ys = ps.map(p => p[1] / T), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const cv = document.getElementById('map')!, W = cv.clientWidth || 1, H = cv.clientHeight || 1;
    const span = Math.max(this.stops.length > 1 ? 60 : 260, (x1 - x0) * 1.4, (y1 - y0) * 1.4 * W / H);
    this.map.focus((x0 + x1) / 2 * T, (y0 + y1) / 2 * T, span);
  }
  close() {
    if (!this.on) return;
    this.on = false; document.body.classList.remove('trip'); this.panel.classList.remove('open'); this.map.stayOpen = false;
    if (this.map.isBig) this.map.close();
  }

  render() {
    const n = this.stops.length;
    let list = '';
    this.stops.forEach((s, i) => {
      if (i) { const l = this.leg(i - 1); list += `<li class="leg${l.road ? ' road' : ''}">${l.road ? '🚗' : '📏'} ${km(l.m)} ${l.road ? 'by road' : 'straight across'}</li>`; }
      list += `<li class="st"><i>${i + 1}</i><b>${esc(s.n)}</b>${i ? `<button data-up="${i}" aria-label="Move ${esc(s.n)} up">↑</button>` : ''}<button data-rm="${i}" aria-label="Take ${esc(s.n)} off">✕</button></li>`;
    });
    if (!n) list = '<li class="none">No stops yet. Tap the map where you want to start, patrao, then the next place, and the next. Or add places from 🧭 Trail.</li>';
    else if (n === 1) list += '<li class="none">Now tap the next place.</li>';
    const tot = this.total(), straightLegs = this.stops.slice(1).filter((_, i) => !this.leg(i).road).length;
    this.panel.innerHTML = `<div class="th"><h2>🗺️ My Goa trip</h2><span>Tap the map to drop a stop · drag one to move it · tap it again to take it off</span><button class="x" aria-label="Close the trip planner">✕</button></div>
      <ol class="tl">${list}</ol>
      ${n > 1 ? `<div class="tt">Total <b>${km(tot)}</b> · ${n} stops${straightLegs ? ` <small>(${straightLegs === n - 1 ? 'straight across the map' : `${straightLegs} leg${straightLegs > 1 ? 's' : ''} straight across, the roads will be a bit more`})</small>` : ''}</div>` : ''}
      <div class="ta"><button data-a="link" class="go" ${n > 1 ? '' : 'disabled'}>🔗 Share link</button><button data-a="card" ${n > 1 ? '' : 'disabled'}>🖼 Postcard</button><button data-a="clear" ${n ? '' : 'disabled'}>Clear</button></div>`;
    this.panel.querySelector('.x')!.addEventListener('click', () => this.close());
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-rm]').forEach(b => b.addEventListener('click', () => { this.stops.splice(+b.dataset.rm!, 1); this.changed(); }));
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-up]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.up!; [this.stops[i - 1], this.stops[i]] = [this.stops[i], this.stops[i - 1]]; this.changed(); }));
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.a;
      if (a === 'clear') { this.stops = []; this.changed(); }
      else if (a === 'link') void this.shareLink();
      else if (a === 'card') this.postcard();
    }));
  }

  // ---- kept on this device, and as a link ----
  save(): Stop[] { return this.stops.map(s => ({ ...s })); }
  load(st: Stop[] | undefined) { if (Array.isArray(st)) this.stops = st.filter(s => Number.isFinite(s?.x) && Number.isFinite(s?.z)).slice(0, MAX).map(s => ({ x: s.x, z: s.z, n: String(s.n ?? '').slice(0, 60) })); }

  /** The trip in a link: each stop as x.z (tens of metres, base 36) and its name, joined by ~. */
  link() {
    const t = this.stops.map(s => `${Math.round(s.x / 10).toString(36)}.${Math.round(s.z / 10).toString(36)}.${s.n.replace(/~/g, '-')}`).join('~');
    const u = new URL(location.origin + location.pathname); u.searchParams.set('trip', t); return u.toString();
  }
  /** A trip from a shared link (?trip=...): replaces the one here. */
  fromLink(): boolean {
    const t = new URLSearchParams(location.search).get('trip'); if (!t) return false;
    const st: Stop[] = [];
    for (const part of t.split('~')) { const [a, b, ...n] = part.split('.'); const x = parseInt(a, 36) * 10, z = parseInt(b, 36) * 10; if (Number.isFinite(x) && Number.isFinite(z)) st.push({ x, z, n: n.join('.') || 'A stop' }); }
    const u = new URL(location.href); u.searchParams.delete('trip'); history.replaceState(null, '', u.toString());
    if (!st.length) return false;
    this.load(st); this.onChange(); return true;
  }
  private async shareLink() {
    const url = this.link(), text = `My Goa trip: ${this.stops.map(s => s.n).join(' → ')}, ${km(this.total())}. Plan yours in Virtual Goa:`;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share && matchMedia('(pointer: coarse)').matches) { try { await nav.share({ title: 'My Goa trip', text, url }); return; } catch { /* closed: copy instead */ } }
    try { await navigator.clipboard.writeText(url); const b = this.panel.querySelector('[data-a="link"]'); if (b) b.textContent = '✓ Copied, send it!'; this.say('Link copied, patrao. Send it to the gang!'); }
    catch { prompt('Copy your trip link:', url); }
  }

  // ---- the postcard: the map of the trip, the stops and the kilometres ----
  postcard() {
    const n = this.stops.length; if (n < 2) return;
    const W = 1080, pad = 44, mapH = 700, rowH = 46, listH = 40 + Math.ceil(n / 2) * rowH + 70, H = pad + mapH + listH + 60 + 30;   // (the last 30: the small print)
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d')!;
    c.fillStyle = '#fbf3e0'; c.fillRect(0, 0, W, H);
    // the map: round the stops, a little room at the sides
    const ps = this.stops.map(s => this.local(s)), lines = this.stops.slice(1).map((_, i) => this.leg(i));
    const xs = ps.map(p => p[0] / T), ys = ps.map(p => p[1] / T), mw = W - pad * 2;
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(60, (Math.max(...xs) - Math.min(...xs)) * 1.35, (Math.max(...ys) - Math.min(...ys)) * 1.35 * mw / mapH), k = mw / span;
    const ox = pad + mw / 2 - cx * k, oy = pad + mapH / 2 - cy * k;
    c.save(); c.beginPath(); c.rect(pad, pad, mw, mapH); c.clip();
    c.fillStyle = '#2b6a8a'; c.fillRect(pad, pad, mw, mapH);
    const g = this.map.goaPic; if (g) c.drawImage(g.img, ox + g.lx * k, oy + g.ly * k, g.tw * k, g.th * k);
    c.drawImage(this.map.base, ox, oy, this.d.W * k, this.d.H * k);
    c.lineCap = c.lineJoin = 'round';
    for (const l of lines) {
      c.setLineDash(l.road ? [] : [14, 10]);
      for (const [col, w] of [['rgba(10,16,32,.75)', 9], [l.road ? '#ffb02e' : '#fff4d8', 5]] as [string, number][]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); l.line.forEach(([x, z], i) => { const X = ox + x / T * k, Y = oy + z / T * k; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.stroke(); }
    }
    c.setLineDash([]);
    ps.forEach(([x, z], i) => this.token(c, ox + x / T * k, oy + z / T * k, i + 1, 19));
    c.restore();
    c.strokeStyle = 'rgba(80,60,30,.3)'; c.lineWidth = 2; c.strokeRect(pad, pad, mw, mapH);
    // the stamp, top right
    const s = 130, sx = W - pad - s - 22, sy = pad + 22;
    c.save(); c.fillStyle = '#fffaf0'; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8; c.fillRect(sx, sy, s, s * 1.2); c.restore();
    c.fillStyle = '#1f8fc4'; c.fillRect(sx + 10, sy + 10, s - 20, s * 0.75);
    c.font = `${Math.round(s * 0.42)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🛺', sx + s / 2, sy + s * 0.48);
    c.fillStyle = '#b8402a'; c.font = `700 ${Math.round(s * 0.2)}px Georgia, serif`; c.fillText('GOA', sx + s / 2, sy + s * 1.02);
    // the trip in words
    let y = pad + mapH + 46;
    c.textAlign = 'left'; c.fillStyle = '#3a2a18'; c.font = 'italic 700 40px Georgia, serif'; c.fillText('My Goa trip', pad, y);
    c.textAlign = 'right'; c.fillStyle = '#b8402a'; c.font = '700 40px Georgia, serif'; c.fillText(km(this.total()), W - pad, y);
    y += 50; c.textAlign = 'left';
    const colW = (W - pad * 2) / 2;
    this.stops.forEach((st, i) => {
      const col = i < Math.ceil(n / 2) ? 0 : 1, row = col ? i - Math.ceil(n / 2) : i, X = pad + col * colW, Y = y + row * rowH;
      this.token(c, X + 16, Y, i + 1, 15);
      c.fillStyle = '#3a2a18'; c.font = '600 24px Georgia, serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
      let name = st.n; while (c.measureText(name).width > colW - 150 && name.length > 4) name = name.slice(0, -2);
      if (name !== st.n) name += '…';
      c.fillText(name, X + 42, Y);
      if (i + 1 < n) { const l = this.leg(i); c.fillStyle = '#7a5a38'; c.font = '20px Georgia, serif'; c.textAlign = 'right'; c.fillText(`→ ${km(l.m)}`, X + colW - 14, Y); }
    });
    c.textAlign = 'left'; c.fillStyle = '#7a5a38'; c.font = '20px Georgia, serif'; c.textBaseline = 'middle';
    c.fillText(`Virtual Goa · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, pad, H - 64);
    c.textAlign = 'right'; c.fillStyle = '#1f6a86'; c.font = '700 22px Georgia, serif'; c.fillText('virtual-goa.pages.dev', W - pad, H - 64);
    c.textAlign = 'left'; c.fillStyle = '#7a5a38'; c.font = '17px Georgia, serif'; c.fillText(MAP_CREDIT, pad, H - 29);
    cv.toBlob(b => { if (b) this.preview(b); }, 'image/jpeg', 0.92);
  }
  /** A numbered stop. */
  private token(c: CanvasRenderingContext2D, x: number, y: number, n: number, r: number) {
    c.fillStyle = '#f2c230'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#0a1020'; c.lineWidth = Math.max(2, r / 6); c.stroke();
    c.fillStyle = '#0a1020'; c.font = `800 ${Math.round(r * 1.1)}px Mukta, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), x, y + 1);
  }
  private preview(blob: Blob) {
    const url = URL.createObjectURL(blob), name = 'virtual-goa-my-trip.jpg', file = new File([blob], name, { type: 'image/jpeg' });
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    const canShare = !!nav.canShare && nav.canShare({ files: [file] });
    this.view.innerHTML = `<div class="pv"><img alt="Your Goa trip postcard" src="${url}"><div class="pa">
      <a class="pbtn" href="${url}" download="${name}">⬇ Save</a>${canShare ? '<button class="pbtn share">↗ Share</button>' : ''}<button class="pbtn back">Back</button></div></div>`;
    this.view.classList.add('open');
    this.view.querySelector('.back')!.addEventListener('click', () => { this.view.classList.remove('open'); URL.revokeObjectURL(url); });
    this.view.querySelector('.share')?.addEventListener('click', () => { navigator.share({ files: [file], text: `My Goa trip, ${km(this.total())}. Plan yours: ${this.link()}` }).catch(() => {}); });
  }
}
