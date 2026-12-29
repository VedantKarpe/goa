// What every map home shares, whichever map draws Goa (home.ts: our own WebGL relief, then MapLibre in mlmap.ts): the page,
// the filter chips, the sheet at the bottom (carry on / start, or a place's card with Walk in and Fly there), the game
// links and the ?place= deep links. The map only has to show the places and move to one.
import './home.css';
import { Grid, type MapInfo, type PieceInfo } from './geo';
import { loadSpots, loadTowns, LAYERS, type Spot } from './spots';
import { invite } from './invite';
import { about, callNow, loadListed } from './listed';
import { DEV_VIEW, devSum, devView } from './dev';
import { PIECE, TOWN } from './town';
import { STRIP, details, warning } from '../ui/visit';
import { loadSave } from '../systems/save';
import { tap, tapLinks } from '../systems/taps';

export const base = import.meta.env.BASE_URL, q = new URLSearchParams(location.search);
export const REAL = q.get('look') === 'real';
export const PHONE = matchMedia('(pointer: coarse)').matches;
export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const json = <T>(f: string) => fetch(base + f).then(r => { if (!r.ok) throw new Error(f); return r.json() as Promise<T>; });
export const img = (f: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = base + f; });

/** What the map does for the sheet and chips. */
export interface MapSide {
  /** Fly the view to a place (deep: arriving from a link, from high up). */
  focus(s: Spot, deep: boolean): void;
  /** The card opened or closed: keep the picked place in the part of the map that still shows. */
  room?(): void;
  /** Where a place is on the screen now. */
  at(s: Spot): [number, number] | null;
  /** Back out to all of Goa. */
  overview(): void;
  /** The chip or the picked place changed: draw the pins again. */
  redraw(): void;
}

/** The map is on the screen: the cover (index.html) goes. */
export function uncover() { const l = document.getElementById('loading'); if (!l || l.classList.contains('gone')) return; l.classList.add('gone'); setTimeout(() => l.remove(), 400); }

/** The page: the map's own part, the title and chips on top, the sheet at the bottom. */
export function page(mapHtml: string) {
  document.body.classList.add('maphome');
  const root = document.createElement('div'); root.id = 'home';
  root.innerHTML = `${mapHtml}
    <header class="htop"><div class="hname"><b>Virtual Goa</b><span>Where to, patrao?</span></div>
      <nav class="hchips" aria-label="Show on the map"></nav>
      <button id="hadd" type="button" aria-haspopup="dialog">📌 Add your pin, free</button></header>
    <section id="hsheet"></section>`;
  document.body.appendChild(root); root.classList.toggle('real', REAL);
  root.querySelector('#hadd')!.addEventListener('click', invite);
  window.setTimeout(uncover, 8000);   // (whatever happens, never left waiting behind it)
  return { root, chips: root.querySelector<HTMLElement>('.hchips')!, sheet: root.querySelector<HTMLElement>('#hsheet')! };
}

/** The grid of Goa's pieces (for Walk in and Fly there). */
export async function loadGrid() {
  const [m, idx] = await Promise.all([json<MapInfo>('data/goa/map.json'), json<PieceInfo[]>('data/goa/index.json')]);
  return new Grid(idx, m);
}

/** Reports have no server side in the test copies on `town.` (ui/report.ts says the same). */
const REPORTS = !/^town[.-]/.test(location.hostname);

export class HomeUI {
  layer = 'now';
  picked: Spot | null = null;
  onPick: ((s: Spot) => void) | null = null;   // (ahead.ts fetches its part of Goa)
  spots: Spot[] = [];
  towns: [string, number, number, number][] = [];
  saved = loadSave();
  readonly found = new Set(this.saved?.finds ?? []);
  map: MapSide | null = null;

  constructor(private chipsEl: HTMLElement, private sheet: HTMLElement, private grid: Grid) {
    new ResizeObserver(() => { this.box = null; this.stand(); }).observe(this.sheet);
    tapLinks(this.sheet, () => this.picked?.id);
    addEventListener('resize', () => { if (this.picked && !this.sheet.classList.contains('full')) this.pinned(true); });
    addEventListener('keydown', e => { if (e.key !== 'Escape' || !this.picked) return; if (this.reporter?.isOpen) this.reporter.close(); else if (this.sheet.classList.contains('full')) this.sheet.querySelector<HTMLElement>('[data-a="more"]')!.click(); else this.home(); });
  }

  /** The places and towns (both maps need them). */
  async load() {
    void loadTowns().then(t => { this.towns = t; this.map?.redraw(); });
    this.spots = await loadSpots();
    if (DEV_VIEW) this.spots = await devView(this.spots, s => TOWN && this.grid.piece(s.lat, s.lon)?.p.key === PIECE);
    if (!this.spots.some(s => s.layer === 'now')) this.layer = 'all';
  }

  /** The grey pins (listed.ts): once the map is up, or at once for a link to one of them. */
  private listing: Promise<void> | null = null;
  listed() {
    return this.listing ??= DEV_VIEW ? Promise.resolve() : loadListed().then(l => { this.spots.push(...l); this.chips(); this.map?.redraw(); }).catch(() => { this.listing = null; });
  }

  /** Show the chips, then a ?place= link's card or the home's own sheet. */
  async begin() {
    this.chips();
    const want = q.get('place'); if (want?.startsWith('osm-')) await this.listed();
    const deep = want ? this.spots.find(s => s.id === want) : null;
    if (deep) this.pick(deep, true); else this.home(false);
  }

  /** The places shown for the chip that is on. */
  shown() { return this.spots.filter(s => this.shows(s)); }
  /** (the partners' examples stand beside What's on, on the first screen) */
  shows(s: Spot) { return s.listed ? s.layer === this.layer : this.layer === 'all' || s.layer === this.layer || (this.layer === 'now' && s.layer === 'partners'); }

  /** With What's on or Everything, the grey pins come in from close up only (mlmap.ts). */
  get greys() { return this.layer === 'all' || this.layer === 'now'; }

  chips() {
    const had = this.chipsEl.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.l : null;
    const count = (id: string) => id === 'all' ? this.spots.filter(s => s.layer !== 'partners' && !s.listed).length : this.spots.filter(s => s.layer === id).length;
    this.chipsEl.innerHTML = LAYERS.filter(([id]) => count(id) > 0).map(([id, label, icon, col]) => {
      const n = id === 'now' ? this.spots.filter(s => s.layer === 'now' && s.on).length : count(id);
      return `<button data-l="${id}" style="--c:${col}" class="${id === this.layer ? 'on' : ''}" aria-pressed="${id === this.layer}">${icon} ${label}${id === 'now' ? ` <small>${n} today</small>` : id === 'partners' ? '' : ` <small>${n}</small>`}</button>`;
    }).join('');
    this.chipsEl.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.addEventListener('click', () => {
      this.layer = b.dataset.l!; this.chips(); this.map?.redraw();
      if (this.picked && !this.shows(this.picked)) this.home();
    }));
    if (had) this.chipsEl.querySelector<HTMLElement>(`[data-l="${had}"]`)?.focus({ preventScroll: true });
  }

  private nearestTown(lat: number, lon: number) {
    let best = '', bd = 1e9; const k = Math.cos(lat * Math.PI / 180);
    for (const t of this.towns) { if (t[1] > 2) continue; const d = Math.hypot(t[2] - lat, (t[3] - lon) * k); if (d < bd) { bd = d; best = t[0]; } }
    return best;
  }
  /** The game at a spot on a piece (its own metres), on foot or in the plane above it. */
  private gameUrl(key: string, x: number, z: number, o: { fly?: boolean; h?: number; t?: number } = {}) {
    const u = new URL(base, location.href);
    for (const k of ['look', 'detail', 'lite', 'api']) { const v = q.get(k); if (v !== null) u.searchParams.set(k, v); }   // (the look and test switches carry over)
    if (key && key !== 'r0c0') u.searchParams.set('piece', key);
    u.searchParams.set('at', `${Math.round(x)},${Math.round(z)}`); u.searchParams.set('h', String(o.h ?? 0));
    const goa = new Date(Date.now() + 330 * 60000);   // (Goa's time of day)
    u.searchParams.set('t', String(o.t ?? goa.getUTCHours() * 60 + goa.getUTCMinutes())); u.searchParams.set('pts', String(this.saved?.points ?? 0));
    if (o.fly) { u.searchParams.set('fly', '1'); u.searchParams.set('alt', '160'); }
    return u.toString();
  }
  private go(url: string) {
    try { sessionStorage.setItem('vg_started', '1'); } catch { /* private mode */ }
    this.sheet.classList.add('going'); const b = this.sheet.querySelector<HTMLElement>('.going-note'); if (b) b.hidden = false;
    location.href = url;
  }
  private withPlace(id: string | null) {
    const u = new URL(location.href); if (id) u.searchParams.set('place', id); else u.searchParams.delete('place');
    if (!u.searchParams.has('place') && !u.searchParams.has('home')) u.searchParams.set('home', 'map');
    return u.toString();
  }

  /** The home's own sheet: what there is, Carry on (a returning player), Start in Panjim. */
  home(move = true) {
    this.picked = null; this.reporter?.close(); this.sheet.classList.remove('at'); this.stand(); this.map?.redraw(); history.replaceState(null, '', this.withPlace(null));
    if (move) this.map?.overview();
    const { saved, grid, sheet } = this;
    const on = this.spots.filter(s => s.layer === 'now' && s.on).length, n = this.spots.filter(s => s.layer !== 'now' && s.layer !== 'partners' && !s.listed).length;
    let carry = '';
    if (saved?.at) {
      const key = saved.at.piece || 'r0c0', p = grid.idx.find(i => i.key === key);
      if (p) {
        const [la, lo] = grid.latlon(p.c * grid.W + saved.at.x / 20, -p.r * grid.H + saved.at.z / 20);
        carry = `<button class="hgo carry" data-a="carry">▶ Carry on <small>Day ${saved.day + 1}, near ${esc(this.nearestTown(la, lo) || p.name)}</small></button>`;
      }
    }
    sheet.className = 'home'; sheet.setAttribute('aria-label', 'Start');
    sheet.innerHTML = `<p class="hsum">${DEV_VIEW ? devSum(this.spots) : on ? `<b>${on}</b> on today · ` : ''}${DEV_VIEW ? '' : `<b>${n}</b> places to find across Goa. Tap one, then walk in or fly there.`}</p>
      <div class="hbtns">${carry}<button class="hgo ${carry ? 'alt' : ''}" data-a="panjim">${carry ? 'Start in Panjim' : '▶ Start in Panjim'}</button></div>
      <p class="going-note" hidden>Off you go, patrao…</p>
      <p class="hpriv">We count visits and which places are opened, so we know what to improve. No tracking cookies, and nothing that identifies you. <a href="${base}privacy/" target="_blank" rel="noopener">Privacy<span class="v-sr"> (opens in a new window)</span></a></p>`;
    sheet.querySelector('[data-a="carry"]')?.addEventListener('click', () => { const a = saved!.at!; this.go(this.gameUrl(a.piece || 'r0c0', a.x, a.z, { h: a.h, t: saved!.min })); });
    sheet.querySelector('[data-a="panjim"]')!.addEventListener('click', () => {
      const u = new URL(base, location.href); u.searchParams.set('play', ''); for (const k of ['look', 'detail', 'lite', 'api']) { const v = q.get(k); if (v !== null) u.searchParams.set(k, v); }
      this.go(saved?.at ? this.gameUrl('r0c0', 474 * 20, 320 * 20) : u.toString());   // (a fresh start in Panjim, without the save's "carry on" jump)
    });
  }

  /** The small card stands at its place on the map, as the pin: its point on the very spot, moving with the map. With no
   *  room above it, it hangs below; with the place off the screen, it waits at that edge, still in sight. The maps call
   *  this whenever the view moves. A card too tall to stand there (a phone on its side) stays docked. */
  stand() {
    const el = this.sheet, s = this.picked; if (!s || !el.classList.contains('at')) { if (el.style.transform) el.style.transform = ''; return; }
    const p = this.map?.at(s); if (!p || !Number.isFinite(p[0] + p[1])) return;
    this.box ??= { w: el.offsetWidth, h: el.offsetHeight, top: this.chipsEl.getBoundingClientRect().bottom + 4, zoom: document.getElementById('hzoom')?.getBoundingClientRect() };
    const { w, h, top, zoom } = this.box, low = innerHeight - 32, T = 14, below = p[1] - T - h < top && p[1] + T + h <= low;
    const y0 = below ? p[1] + T : p[1] - T - h, y = Math.max(top, Math.min(low - h, y0)), beside = zoom && zoom.width && y < zoom.bottom + 6 && y + h > zoom.top - 6 ? zoom.left - 8 : innerWidth - 8;   // (left of the + and - buttons)
    const x = Math.max(8, Math.min(beside - w, p[0] - w / 2)), tx = p[0] - x;
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; el.style.setProperty('--tx', `${Math.max(24, Math.min(w - 24, tx)).toFixed(1)}px`);
    el.classList.toggle('under', below); el.classList.toggle('adrift', Math.abs(y - y0) > 2 || tx < 10 || tx > w - 10);
  }
  private box: { w: number; h: number; top: number; zoom?: DOMRect } | null = null;   // (the card's size and what it keeps clear of, measured once per change)
  private pinned(on: boolean) {
    const el = this.sheet; this.box = null; el.classList.toggle('at', on);
    if (on && el.offsetHeight > innerHeight - this.chipsEl.getBoundingClientRect().bottom - 90) el.classList.remove('at');
    this.stand();
  }

  private reporter: import('../ui/report').Reporter | null = null;
  /** "Something wrong?": the report form the game has (its code comes with the first tap), about this place. */
  private async report(s: Spot, at: ReturnType<Grid['nearestPiece']>, from: HTMLElement) {
    if (!this.reporter) { const { Reporter } = await import('../ui/report'); this.reporter ??= new Reporter(); }
    if (this.picked !== s) return;
    const r = this.reporter; r.piece = !at || at.p.key === 'r0c0' ? '' : at.p.key; r.view = () => 'map'; r.onClose = () => from.isConnected && from.focus();
    r.open({ place_id: s.id, label: s.name, x: Math.round(at?.x ?? 0), z: Math.round(at?.z ?? 0), lat: s.lat, lon: s.lon }, ['details']);
  }

  /** The small card's button that opens the rest of it, and "Something wrong?" in there. */
  private opens(s: Spot, at: ReturnType<Grid['nearestPiece']>, open: string) {
    const sheet = this.sheet, btn = sheet.querySelector<HTMLButtonElement>('[data-a="more"]')!, body = sheet.querySelector<HTMLElement>('#hmore')!;
    btn.addEventListener('click', () => {
      const on = body.hidden; body.hidden = !on; sheet.classList.toggle('full', on); btn.setAttribute('aria-expanded', String(on)); btn.textContent = on ? 'Hide info' : open;
      this.pinned(!on); if (on) { body.scrollTop = 0; tap(s.id, 'info'); } this.map?.redraw(); this.map?.room?.();
    });
    sheet.querySelector('[data-v="report"]')?.addEventListener('click', e => void this.report(s, at, e.currentTarget as HTMLElement));
  }

  /** A place's card. */
  pick(s: Spot, deep = false) {
    this.picked = s; tap(s.id, 'open'); if (!s.listed) this.onPick?.(s); history.replaceState(null, '', this.withPlace(s.id));
    if (!this.shows(s) && !(s.listed && this.greys)) { this.layer = s.layer; this.chips(); }
    const at = this.grid.nearestPiece(s.lat, s.lon), sheet = this.sheet, v = s.visit; sheet.setAttribute('aria-label', s.name);
    const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const dates = s.from ? (s.from === s.to ? fmt(s.from) : `${fmt(s.from)} – ${fmt(s.to!)}`) : '';
    const kind = `<div class="hk" style="--c:${s.colour}">${s.gives ? '<b class="hex">Example</b> ' : ''}<i>${s.icon}</i> ${esc(s.kind)}${s.where ? ` · ${esc(s.where)}` : ''}${this.found.has(s.id) ? ' · <b class="hf">✓ Found</b>' : ''}</div>`;
    const x = '<button class="hx" aria-label="Back to the map">✕</button>', gone = `<p class="going-note" hidden>${at ? `Off to ${esc(at.p.name)}, patrao…` : ''}</p>`;
    const nowhere = '<p class="hl">Out past the built map, patrao. Nothing to walk to here yet.</p>', share = '<button class="hshare" data-a="share" aria-label="Copy a link to this place">🔗</button>';
    if (s.gives) {   // a partner's example pin: the whole pitch at once
      sheet.className = 'card';
      sheet.innerHTML = `${x}${kind}<h2 tabindex="-1">${esc(s.name)}</h2><p class="hl">${esc(s.line)}</p>
        <ul class="hgives">${s.gives.map(g => `<li>${esc(g)}</li>`).join('')}</ul><p class="hwant"><button class="hgo" data-a="want" aria-haspopup="dialog">I want this pin<small>It's free. See what to send</small></button></p>
        <div class="hbtns">${at ? `<button class="hgo alt" data-a="walk">🚶 Walk in</button><button class="hgo alt" data-a="fly">✈ Fly there</button>` : nowhere}${share}</div>${gone}`;
      sheet.querySelector('[data-a="want"]')!.addEventListener('click', () => { tap(s.id, 'info'); invite(); });
    } else if (s.listed) {   // a grey pin: what it is, where we have it from, and nothing we haven't got
      sheet.className = 'card mini listed';
      sheet.innerHTML = `<div class="hcov"><div class="hhead">${kind}<h2 tabindex="-1">${esc(s.name)}</h2></div>
          <p class="hl hline">${callNow(s.listed) || 'Listed only. No page or 3D for it yet.'}</p>
          <div class="hbtns"><button class="hgo alt" data-a="more" aria-expanded="false" aria-controls="hmore">About</button></div>${x}</div>
        ${STRIP}
        <div id="hmore" hidden>${warning(undefined, REPORTS)}${about(s.listed)}
          <p class="hsend"><button class="hgo alt" data-a="share">🔗 Copy a link to this place</button></p></div>`;
      this.opens(s, at, 'About');
    } else {
      // every other place: a small card that stays docked, and the rest behind one button. With visit details (ui/visit.ts):
      // the links and facts. Without: its line, and what else we know of it.
      const place = s.layer !== 'stories', more = [...(v ? [s.line] : []), ...s.facts], open = v ? 'Visit info' : s.layer === 'now' ? 'Details' : 'About';
      sheet.className = `card mini${v?.picture ? ' pic' : ''}`;
      sheet.innerHTML = `<div class="hcov"><div class="hhead">${kind}<h2 tabindex="-1">${esc(s.name)}</h2>${dates ? `<p class="hd">${dates}</p>` : ''}</div>
          ${v || !s.line ? '' : `<p class="hl hline">${esc(s.line)}</p>`}${s.status ? `<ul class="hgives hstat">${s.status.map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
          <div class="hbtns">${at ? '<button class="hgo" data-a="walk">🚶 Walk in</button><button class="hgo alt" data-a="fly">✈ Fly there</button>' : nowhere}
            <button class="hgo alt" data-a="more" aria-expanded="false" aria-controls="hmore">${open}</button></div>${x}${gone}</div>
        ${place ? STRIP : ''}
        <div id="hmore" hidden>${place ? warning(v, REPORTS) : ''}${v ? details(v) : ''}
          ${more.length ? `<section class="v-fact"><h3>About ${esc(s.name)}</h3>${more.map(f => `<p>${esc(f)}</p>`).join('')}</section>` : ''}
          ${s.url ? `<p class="hurl"><a href="${esc(s.url)}" target="_blank" rel="noopener">More about it ↗<span class="v-sr"> (opens in a new window)</span></a></p>` : ''}
          <p class="hsend"><button class="hgo alt" data-a="share">🔗 Copy a link to this place</button></p></div>`;
      if (v?.picture) sheet.querySelector<HTMLElement>('.hcov')!.style.setProperty('--pic', `url("${new URL(base + v.picture, location.href).href.replace(/["\\]/g, encodeURIComponent)}")`);
      this.opens(s, at, open);
    }
    this.pinned(true); this.map?.redraw(); this.map?.focus(s, deep);
    if (!deep) sheet.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true });   // (a screen reader reads the card, the keyboard goes on from it)
    sheet.querySelector('.hx')!.addEventListener('click', () => this.home());
    if (at && !s.listed) {
      sheet.querySelector('[data-a="walk"]')!.addEventListener('click', () => { tap(s.id, 'walk'); this.go(this.gameUrl(at.p.key, at.x, at.z)); });
      // in the air a little south of it, facing it (h: the plane's heading, -π/2 is north): you see it come up ahead
      sheet.querySelector('[data-a="fly"]')!.addEventListener('click', () => { tap(s.id, 'fly'); this.go(this.gameUrl(at.p.key, at.x, Math.min(at.p.H * 20 - 200, at.z + 700), { fly: true, h: -1.57 })); });
    }
    const word = sheet.querySelector('[data-a="share"]')!.textContent;
    sheet.querySelector('[data-a="share"]')!.addEventListener('click', async e => {
      const u = new URL(base, location.href); u.searchParams.set('place', s.id); const b = e.currentTarget as HTMLElement; tap(s.id, 'share');
      try { if (navigator.share && PHONE) await navigator.share({ title: `${s.name} · Virtual Goa`, url: u.toString() }); else { await navigator.clipboard.writeText(u.toString()); b.textContent = s.gives ? '✓' : '✓ Link copied'; setTimeout(() => { b.textContent = word; }, 1500); } } catch { /* cancelled */ }
    });
  }
}
