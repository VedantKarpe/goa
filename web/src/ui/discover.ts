// Discover, the Goa trail: themes of places to find all over Goa (waterfalls & lakes, beaches, forts, churches &
// mosques, temples, markets). Each theme lists every such place from OpenStreetMap with a line and a few facts. The ones on the
// current map stand as glowing markers in the theme's colour (and on the big map): walk up to one to find it, and its
// card opens. The rest are listed with a way to fly there. Found places are passport stamps, kept on this device.
import * as THREE from 'three';
import { publicData } from '../systems/publicData';
import type { PanjimData, Ground } from '../world/data';
import { T, pieceKey } from '../world/data';
import type { Reporter } from './report';
import type { Visit } from './visit';

export interface ThemePlace {
  id: string; name: string; kind: string; where: string; map: string | null;
  at: [number, number]; r: number; line: string; facts: string[];
  x: number; z: number; here: boolean; found: boolean; theme: Theme;
  /** At least 5 locals say it looks right and nobody has an open 👎 (set when the files are baked). */
  checked?: boolean;
  /** Official links and facts for a visit (ui/visitLine.ts shows them). */
  visit?: Visit;
}
export interface Theme { theme: string; title: string; icon: string; credit: string; places: ThemePlace[] }

/** The themes, in the order of the tabs, with each one's marker colour. */
export const THEMES: [string, number][] = [['water', 0x4fc3f7], ['beaches', 0xf2c230], ['forts', 0xc8643c], ['faith', 0xfff0c8], ['temples', 0xff9933], ['markets', 0xff8a3d], ['museums', 0xb36bff]];
const KIND: Record<string, [string, string]> = { fall: ['Waterfall', '🌊'], spring: ['Spring', '⛲'], lake: ['Lake', '💧'], beaches: ['Beach', '🏖️'], forts: ['Fort', '🏰'], faith: ['Church or mosque', '⛪'], temples: ['Temple', '🛕'], markets: ['Market', '🧺'], museums: ['Museum', '🏛️'] };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const isPiece = (k: string | null) => !!k && /^r-?\d+c-?\d+$/.test(k);

export class Discover {
  themes: Theme[] = [];
  /** The tab shown in the panel. */
  tab = 0;
  group = new THREE.Group();
  private panel = document.createElement('div');
  private card = document.createElement('div');
  private marks = new Map<string, THREE.Object3D>();
  /** The current map's key ('' = home). */
  mapKey = new URLSearchParams(location.search).get('map') ?? (pieceKey() ?? '');
  here: () => [number, number] = () => [0, 0];
  onGuide: (p: ThemePlace) => void = () => {};
  onGo: (p: ThemePlace) => void = () => {};
  onFound: (p: ThemePlace) => void = () => {};
  /** Add a place to the trip planner (null: no planner here, e.g. on a day trip). */
  onTrip: ((p: ThemePlace) => void) | null = null;
  /** "Does it look right?" on a found place's card (null: off). */
  reporter: Reporter | null = null;

  constructor(private d: PanjimData, private g: Ground) {
    this.panel.id = 'discover'; document.body.appendChild(this.panel);
    this.card.id = 'dcard'; document.body.appendChild(this.card);
    this.group.name = 'discover';
  }

  /** The passport stamp for a place (the waterfalls and lakes kept their first ids). */
  stampId(p: ThemePlace) { return (p.theme.theme === 'water' ? 'w:' : 't:') + p.id; }

  /** Load every theme (a few small files); the ones missing are skipped. */
  async loadAll(): Promise<Theme[]> {
    const [clat, clon] = this.d.centre, kx = 111320 * Math.cos((this.d.kxLat ?? clat) * Math.PI / 180), ky = 110540;
    const got = await Promise.all(THEMES.map(async ([name, col]) => {
      try {
        const th = await publicData<Theme>(`theme:${name}`, `data/themes/${name}.json`); if (!th) return null;
        for (const p of th.places) {
          p.theme = th; p.x = (p.at[1] - clon) * kx + this.d.W * T / 2; p.z = (clat - p.at[0]) * ky + this.d.H * T / 2;
          p.here = p.map === this.mapKey && p.x > 0 && p.z > 0 && p.x < this.d.W * T && p.z < this.d.H * T; p.found = false;
          if (p.here) this.mark(p, col);
        }
        return th;
      } catch { return null; }
    }));
    this.themes = got.filter((t): t is Theme => !!t);
    return this.themes;
  }

  private kind(p: ThemePlace): [string, string] { return KIND[p.kind] ?? [p.theme.title, p.theme.icon]; }
  private get all() { return this.themes.flatMap(t => t.places); }
  /** The places on this map (every theme). */
  get onMap() { return this.all.filter(p => p.here); }

  /** A glowing drop over the place in its theme's colour, turning slowly, with a faint beam: easy to spot from far. */
  private mark(p: ThemePlace, col: number) {
    const m = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: col });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 12), mat);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(2.95, 5.6, 16).translate(0, 4, 0), mat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.5, 8, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfffbe8, transparent: true, opacity: 0.7 }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 140, 12, 1, true).translate(0, 74, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.name = 'beam'; ring.name = 'ring'; m.add(ball, tip, ring, beam);
    const y = Math.max(this.g.groundAt(p.x, p.z), 0.5);
    m.position.set(p.x, y + 24, p.z); m.userData.y = y + 24;   // above the palms
    this.marks.set(p.id, m); this.group.add(m);
  }

  private markFound(p: ThemePlace) { const m = this.marks.get(p.id); if (m) { m.scale.setScalar(0.55); m.userData.y -= 8; m.getObjectByName('beam')!.visible = false; } }

  /** Each frame: bob the markers; find a place when the child is close. */
  update(px: number, pz: number, t: number, visit = true): ThemePlace | null {
    let fresh: ThemePlace | null = null;
    for (const p of this.onMap) {
      const m = this.marks.get(p.id)!;
      m.rotation.y = t * 0.8; m.position.y = m.userData.y + Math.sin(t * 2 + p.x) * 0.8;
      if (this.g.glen) m.visible = !(p.found && Math.hypot(p.x - this.g.glen.x, p.z - this.g.glen.z) < 60 && Math.hypot(p.x - px, p.z - pz) < 250);   // (found, it would only hang in front of the falls)
      const ring = m.getObjectByName('ring')!; ring.scale.setScalar(1 + (t * 0.6 % 1) * 0.6);
      if (visit && !p.found && (Math.hypot(p.x - px, p.z - pz) < p.r || this.g.glen?.seen(p.x, p.z, px, pz))) { p.found = true; fresh = p; this.markFound(p); }
    }
    if (fresh) { this.onFound(fresh); if (!this.g.glen?.seen(fresh.x, fresh.z, px, pz)) this.show(fresh);   // (at the foot of the Tambdi Surla falls the card would open right over them; it is in the trail's list)
      if (this.isOpen) this.render(); }
    return fresh;
  }

  /** Found on an earlier visit (from the saved progress). */
  restore(id: string) { const p = this.all.find(q => q.id === id); if (!p || p.found) return; p.found = true; this.markFound(p); }
  /** Every place found so far. */
  get foundIds() { return this.all.filter(p => p.found).map(p => p.id); }

  get isOpen() { return this.panel.classList.contains('open'); }
  close() { this.panel.classList.remove('open'); }
  toggle() { if (this.panel.classList.toggle('open')) this.render(); else this.hideCard(); }

  private far(p: ThemePlace) {
    const [hx, hz] = this.here(), m = Math.hypot(p.x - hx, p.z - hz);
    return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
  }

  private status(p: ThemePlace) {
    if (p.here) return p.found ? '✓ Found' : this.far(p) + ' away';
    if (p.found) return '✓ Found';
    if (p.map === '') return 'On the Panjim map · fly there';
    if (isPiece(p.map)) return 'Elsewhere in Goa · fly there';
    if (p.map) return 'On a day trip';
    return 'Just past the border';
  }

  render() {
    if (!this.themes.length) { this.panel.innerHTML = ''; return; }
    const th = this.themes[Math.min(this.tab, this.themes.length - 1)];
    const on = th.places.filter(p => p.here), got = on.filter(p => p.found).length, all = th.places.filter(p => p.found).length;
    const [hx, hz] = this.here();
    const near = [...on].sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz));
    const elsewhere = th.places.filter(p => !p.here);
    const row = (p: ThemePlace) => `<button class="drow${p.found ? ' got' : ''}${p.here ? '' : ' away'}" data-id="${p.id}"><i>${p.here && !p.found ? '?' : this.kind(p)[1]}</i><span><b>${esc(p.name)}</b><em>${this.kind(p)[0]} · ${esc(p.where)} · ${this.status(p)}</em></span></button>`;
    const tabs = this.themes.map((t, i) => { const n = t.places.filter(p => p.found).length; return `<button class="dtab${i === this.tab ? ' on' : ''}" data-tab="${i}" title="${esc(t.title)}">${t.icon}<small>${n}/${t.places.length}</small></button>`; }).join('');
    this.panel.innerHTML = `<div class="ph"><h2>🧭 The Goa trail</h2><div class="dtabs">${tabs}</div><span><b>${th.icon} ${esc(th.title)}</b> · ${all} of ${th.places.length} found${on.length ? ` · ${got} of ${on.length} here: walk up to a glowing drop` : ''}</span><button class="x" aria-label="Close">✕</button></div>
      <div class="pl">${on.length ? `<div class="sec">Here</div>${near.map(row).join('')}` : ''}
      <div class="sec">Elsewhere in Goa · ${elsewhere.length}</div>${elsewhere.map(row).join('')}
      <div class="cr">${esc(th.credit)}</div></div>`;
    this.panel.querySelector('.x')!.addEventListener('click', () => { this.close(); this.hideCard(); });
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-tab]').forEach(b => b.addEventListener('click', () => { this.tab = +b.dataset.tab!; this.render(); }));
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-id]').forEach(b => b.addEventListener('click', () => this.show(th.places.find(p => p.id === b.dataset.id)!)));
  }

  /** A place's card: what it is, a line, the facts (once found, or for places not on this map), and the ways to get there. */
  show(p: ThemePlace) {
    const open = !p.here || p.found, [kname, kicon] = this.kind(p);
    const acts = p.here
      ? (p.found ? '' : `<button data-a="guide">Guide me</button><button data-a="go" class="go">Go ›</button>`)
      : p.map !== null && p.map !== this.mapKey ? `<button data-a="fly" class="go">✈ Fly there</button>` : '';
    const trip = this.onTrip ? '<button data-a="trip">＋ My trip</button>' : '';
    this.card.innerHTML = `<div class="dh"><i>${kicon}</i><div><b>${esc(p.name)}</b><em>${kname} · ${esc(p.where)}</em></div><button class="x" aria-label="Close">✕</button></div>
      ${p.found ? '<div class="new">✓ Found!</div>' : ''}${p.checked ? '<div class="chk">✓ Checked by locals</div>' : ''}${p.found && p.here && this.reporter ? this.reporter.askRow(this.target(p)) : ''}<p class="line">${esc(p.line)}</p>
      ${open && p.facts.length ? `<ul>${p.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : !open ? '<p class="lock">Find it to read its facts.</p>' : ''}
      ${!p.here && p.map === null ? '<p class="lock">Just outside Goa, past the border.</p>' : ''}
      ${acts || trip ? `<div class="da">${trip}${acts}</div>` : ''}`;
    this.card.classList.add('open');
    if (p.found && p.here) this.reporter?.wire(this.card, this.target(p));
    this.card.querySelector('.x')!.addEventListener('click', () => this.hideCard());
    this.card.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.a;
      if (a === 'trip') { this.onTrip?.(p); b.disabled = true; b.textContent = '✓ On my trip'; return; }   // the card stays: add a few, one after another
      this.hideCard(); this.close();
      if (a === 'guide') this.onGuide(p);
      else if (a === 'go') this.onGo(p);
      else if (a === 'fly') { const u = new URL(location.href); for (const k of ['map', 'piece', 'at', 'h', 't', 'pts', 'fly', 'alt']) u.searchParams.delete(k); if (isPiece(p.map)) u.searchParams.set('piece', p.map!); else if (p.map) u.searchParams.set('map', p.map); else u.searchParams.set('play', ''); location.href = u.toString(); }
    }));
  }
  /** A place as a report is about it. */
  target(p: ThemePlace) { return { place_id: p.id, label: p.name, x: Math.round(p.x), z: Math.round(p.z), lat: p.at[0], lon: p.at[1] }; }
  hideCard() { this.card.classList.remove('open'); }
}
