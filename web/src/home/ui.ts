// What every map home shares, whichever map draws Goa (home.ts: our own WebGL relief, then MapLibre in mlmap.ts): the page,
// the filter chips, the sheet at the bottom (carry on / start, or a place's card with Walk in and Fly there), the game
// links and the ?place= deep links. The map only has to show the places and move to one.
import './home.css';
import { Grid, type MapInfo, type PieceInfo } from './geo';
import { loadSpots, loadTowns, LAYERS, type Spot } from './spots';
import { CONTACT } from './partners';
import { DEV_VIEW, devSum, devView } from './dev';
import { PIECE, TOWN } from './town';
import { loadSave } from '../systems/save';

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
      <nav class="hchips" aria-label="Show on the map"></nav></header>
    <section id="hsheet" aria-live="polite"></section>`;
  document.body.appendChild(root); root.classList.toggle('real', REAL);
  window.setTimeout(uncover, 8000);   // (whatever happens, never left waiting behind it)
  return { root, chips: root.querySelector<HTMLElement>('.hchips')!, sheet: root.querySelector<HTMLElement>('#hsheet')! };
}

/** The grid of Goa's pieces (for Walk in and Fly there). */
export async function loadGrid() {
  const [m, idx] = await Promise.all([json<MapInfo>('data/goa/map.json'), json<PieceInfo[]>('data/goa/index.json')]);
  return new Grid(idx, m);
}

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
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.picked) this.home(); });
  }

  /** The places and towns (both maps need them). */
  async load() {
    void loadTowns().then(t => { this.towns = t; this.map?.redraw(); });
    this.spots = await loadSpots();
    if (DEV_VIEW) this.spots = await devView(this.spots, s => TOWN && this.grid.piece(s.lat, s.lon)?.p.key === PIECE);
    if (!this.spots.some(s => s.layer === 'now')) this.layer = 'all';
  }

  /** Show the chips, then a ?place= link's card or the home's own sheet. */
  begin() {
    this.chips();
    const want = q.get('place'), deep = want ? this.spots.find(s => s.id === want) : null;
    if (deep) this.pick(deep, true); else this.home(false);
  }

  /** The places shown for the chip that is on. */
  shown() { return this.spots.filter(s => this.shows(s)); }
  /** (the partners' examples stand beside What's on, on the first screen) */
  shows(s: Spot) { return this.layer === 'all' || s.layer === this.layer || (this.layer === 'now' && s.layer === 'partners'); }

  chips() {
    const count = (id: string) => id === 'all' ? this.spots.filter(s => s.layer !== 'partners').length : this.spots.filter(s => s.layer === id).length;
    this.chipsEl.innerHTML = LAYERS.filter(([id]) => count(id) > 0).map(([id, label, icon, col]) => {
      const n = id === 'now' ? this.spots.filter(s => s.layer === 'now' && s.on).length : count(id);
      return `<button data-l="${id}" style="--c:${col}" class="${id === this.layer ? 'on' : ''}" aria-pressed="${id === this.layer}">${icon} ${label}${id === 'now' ? ` <small>${n} today</small>` : id === 'partners' ? '' : ` <small>${n}</small>`}</button>`;
    }).join('');
    this.chipsEl.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.addEventListener('click', () => {
      this.layer = b.dataset.l!; this.chips(); this.map?.redraw();
      if (this.picked && !this.shows(this.picked)) this.home();
    }));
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
    this.picked = null; this.map?.redraw(); history.replaceState(null, '', this.withPlace(null));
    if (move) this.map?.overview();
    const { saved, grid, sheet } = this;
    const on = this.spots.filter(s => s.layer === 'now' && s.on).length, n = this.spots.filter(s => s.layer !== 'now' && s.layer !== 'partners').length;
    let carry = '';
    if (saved?.at) {
      const key = saved.at.piece || 'r0c0', p = grid.idx.find(i => i.key === key);
      if (p) {
        const [la, lo] = grid.latlon(p.c * grid.W + saved.at.x / 20, -p.r * grid.H + saved.at.z / 20);
        carry = `<button class="hgo carry" data-a="carry">▶ Carry on <small>Day ${saved.day + 1}, near ${esc(this.nearestTown(la, lo) || p.name)}</small></button>`;
      }
    }
    sheet.className = 'home';
    sheet.innerHTML = `<p class="hsum">${DEV_VIEW ? devSum(this.spots) : on ? `<b>${on}</b> on today · ` : ''}${DEV_VIEW ? '' : `<b>${n}</b> places to find across Goa. Tap one, then walk in or fly there.`}</p>
      <div class="hbtns">${carry}<button class="hgo ${carry ? 'alt' : ''}" data-a="panjim">${carry ? 'Start in Panjim' : '▶ Start in Panjim'}</button></div>
      <p class="going-note" hidden>Off you go, patrao…</p>`;
    sheet.querySelector('[data-a="carry"]')?.addEventListener('click', () => { const a = saved!.at!; this.go(this.gameUrl(a.piece || 'r0c0', a.x, a.z, { h: a.h, t: saved!.min })); });
    sheet.querySelector('[data-a="panjim"]')!.addEventListener('click', () => {
      const u = new URL(base, location.href); u.searchParams.set('play', ''); for (const k of ['look', 'detail', 'lite', 'api']) { const v = q.get(k); if (v !== null) u.searchParams.set(k, v); }
      this.go(saved?.at ? this.gameUrl('r0c0', 474 * 20, 320 * 20) : u.toString());   // (a fresh start in Panjim, without the save's "carry on" jump)
    });
  }

  /** A place's card. */
  pick(s: Spot, deep = false) {
    this.picked = s; this.onPick?.(s); history.replaceState(null, '', this.withPlace(s.id));
    if (!this.shows(s)) { this.layer = s.layer; this.chips(); }
    this.map?.redraw(); this.map?.focus(s, deep);
    const at = this.grid.nearestPiece(s.lat, s.lon), sheet = this.sheet;
    const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const dates = s.from ? (s.from === s.to ? fmt(s.from) : `${fmt(s.from)} – ${fmt(s.to!)}`) : '';
    sheet.className = 'card';
    sheet.innerHTML = `<button class="hx" aria-label="Back to the map">✕</button>
      <div class="hk" style="--c:${s.colour}">${s.gives ? '<b class="hex">Example</b> ' : ''}<i>${s.icon}</i> ${esc(s.kind)}${s.where ? ` · ${esc(s.where)}` : ''}${this.found.has(s.id) ? ' · <b class="hf">✓ Found</b>' : ''}</div>
      <h2>${esc(s.name)}</h2>${dates ? `<p class="hd">${dates}</p>` : ''}
      <p class="hl">${esc(s.line)}</p>${s.facts[0] ? `<p class="hfact">${esc(s.facts[0])}</p>` : ''}
      ${s.status ? `<ul class="hgives hstat">${s.status.map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
      ${s.gives ? `<ul class="hgives">${s.gives.map(g => `<li>${esc(g)}</li>`).join('')}</ul>${CONTACT ? `<p class="hwant"><a class="hgo" href="${esc(CONTACT)}" target="_blank" rel="noopener"><span>I want this pin<small>Message us on Instagram</small></span></a></p>` : ''}` : ''}
      ${s.url ? `<p class="hurl"><a href="${esc(s.url)}" target="_blank" rel="noopener">More about it ↗</a></p>` : ''}
      <div class="hbtns">${at ? `<button class="hgo${s.gives && CONTACT ? ' alt' : ''}" data-a="walk">🚶 Walk in</button><button class="hgo alt" data-a="fly">✈ Fly there</button>` : '<p class="hl">Out past the built map, patrao. Nothing to walk to here yet.</p>'}
        <button class="hshare" data-a="share" aria-label="Copy a link to this place">🔗</button></div>
      <p class="going-note" hidden>${at ? `Off to ${esc(at.p.name)}, patrao…` : ''}</p>`;
    sheet.querySelector('.hx')!.addEventListener('click', () => this.home());
    if (at) {
      sheet.querySelector('[data-a="walk"]')!.addEventListener('click', () => this.go(this.gameUrl(at.p.key, at.x, at.z)));
      // in the air a little south of it, facing it (h: the plane's heading, -π/2 is north): you see it come up ahead
      sheet.querySelector('[data-a="fly"]')!.addEventListener('click', () => this.go(this.gameUrl(at.p.key, at.x, Math.min(at.p.H * 20 - 200, at.z + 700), { fly: true, h: -1.57 })));
    }
    sheet.querySelector('[data-a="share"]')!.addEventListener('click', async e => {
      const u = new URL(base, location.href); u.searchParams.set('place', s.id); const b = e.currentTarget as HTMLElement;
      try { if (navigator.share && PHONE) await navigator.share({ title: `${s.name} · Virtual Goa`, url: u.toString() }); else { await navigator.clipboard.writeText(u.toString()); b.textContent = '✓'; setTimeout(() => { b.textContent = '🔗'; }, 1500); } } catch { /* cancelled */ }
    });
  }
}
