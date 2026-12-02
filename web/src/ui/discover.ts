// Discover: themes of things to find around Goa (the first is Waterfalls & lakes). Each theme lists every such place in
// Goa from OpenStreetMap, with a line and a few facts about it. The ones on the current map stand as glowing markers
// (and on the big map): walk up to one to find it, and its card opens with what's worth knowing. The rest are listed
// too, marked as on a day trip's map or not on the map yet. Found places are stamps in the passport, for this visit only.
import * as THREE from 'three';
import type { PanjimData, Ground } from '../world/data';
import { T, pieceKey } from '../world/data';

export interface ThemePlace {
  id: string; name: string; kind: 'fall' | 'spring' | 'lake'; where: string; map: string | null;
  at: [number, number]; r: number; line: string; facts: string[];
  x: number; z: number; here: boolean; found: boolean;
}
interface Theme { theme: string; title: string; icon: string; credit: string; places: ThemePlace[] }

const KIND = { fall: ['Waterfall', '🌊'], spring: ['Spring', '⛲'], lake: ['Lake', '💧'] } as const;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export class Discover {
  theme: Theme | null = null;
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

  constructor(private d: PanjimData, private g: Ground) {
    this.panel.id = 'discover'; document.body.appendChild(this.panel);
    this.card.id = 'dcard'; document.body.appendChild(this.card);
    this.group.name = 'discover';
  }

  async load(name = 'water'): Promise<Theme | null> {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}data/themes/${name}.json`, { cache: 'no-cache' }); if (!r.ok) return null;
      const th = await r.json() as Theme;
      const [clat, clon] = this.d.centre, kx = 111320 * Math.cos(clat * Math.PI / 180), ky = 110540;
      for (const p of th.places) {
        p.x = (p.at[1] - clon) * kx + this.d.W * T / 2; p.z = (clat - p.at[0]) * ky + this.d.H * T / 2;
        p.here = p.map === this.mapKey && p.x > 0 && p.z > 0 && p.x < this.d.W * T && p.z < this.d.H * T; p.found = false;
        if (p.here) this.mark(p);
      }
      this.theme = th; return th;
    } catch { return null; }
  }

  /** The places on this map. */
  get onMap() { return this.theme?.places.filter(p => p.here) ?? []; }

  /** A glowing water drop over the place, turning slowly: easy to spot from far. */
  private mark(p: ThemePlace) {
    const m = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x4fc3f7 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 12), mat);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(2.95, 5.6, 16).translate(0, 4, 0), mat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.5, 8, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.7 }));
    // and a faint beam of light rising from it, seen over the forest from far away (gone once found)
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 140, 12, 1, true).translate(0, 74, 0), new THREE.MeshBasicMaterial({ color: 0x7fd6ff, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.name = 'beam'; ring.name = 'ring'; m.add(ball, tip, ring, beam);
    const y = Math.max(this.g.groundAt(p.x, p.z), 0.5);
    m.position.set(p.x, y + 24, p.z); m.userData.y = y + 24;   // above the palms
    this.marks.set(p.id, m); this.group.add(m);
  }

  /** Each frame: bob the markers; find a place when the child is close. */
  update(px: number, pz: number, t: number, visit = true): ThemePlace | null {
    let fresh: ThemePlace | null = null;
    for (const p of this.onMap) {
      const m = this.marks.get(p.id)!;
      m.rotation.y = t * 0.8; m.position.y = m.userData.y + Math.sin(t * 2 + p.x) * 0.8;
      const ring = m.getObjectByName('ring')!; ring.scale.setScalar(1 + (t * 0.6 % 1) * 0.6);
      if (visit && !p.found && Math.hypot(p.x - px, p.z - pz) < p.r) { p.found = true; fresh = p; m.scale.setScalar(0.55); m.userData.y -= 8; m.getObjectByName('beam')!.visible = false; }
    }
    if (fresh) { this.onFound(fresh); this.show(fresh); if (this.isOpen) this.render(); }
    return fresh;
  }

  /** Found on an earlier visit (from the saved progress). */
  restore(id: string) {
    const p = this.theme?.places.find(q => q.id === id); if (!p || p.found) return; p.found = true;
    const m = this.marks.get(p.id); if (m) { m.scale.setScalar(0.55); m.userData.y -= 8; m.getObjectByName('beam')!.visible = false; }
  }
  /** Every place found so far. */
  get foundIds() { return this.theme?.places.filter(p => p.found).map(p => p.id) ?? []; }

  get isOpen() { return this.panel.classList.contains('open'); }
  close() { this.panel.classList.remove('open'); }
  toggle() { if (this.panel.classList.toggle('open')) this.render(); else this.hideCard(); }

  private far(p: ThemePlace) {
    const [hx, hz] = this.here(), m = Math.hypot(p.x - hx, p.z - hz);
    return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
  }

  private status(p: ThemePlace) {
    if (p.here) return p.found ? '✓ Found' : this.far(p) + ' away';
    if (p.map === '') return 'On the Panjim map';
    if (p.map && /^r-?\d+c-?\d+$/.test(p.map)) return 'Elsewhere in Goa · fly there';
    if (p.map) return 'On a day trip';
    return 'Not on the map yet';
  }

  render() {
    const th = this.theme; if (!th) { this.panel.innerHTML = ''; return; }
    const on = this.onMap, got = on.filter(p => p.found).length;
    const [hx, hz] = this.here();
    const near = [...on].sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz));
    const elsewhere = th.places.filter(p => !p.here);
    const row = (p: ThemePlace) => `<button class="drow${p.found ? ' got' : ''}${p.here ? '' : ' away'}" data-id="${p.id}"><i>${p.here && !p.found ? '?' : KIND[p.kind][1]}</i><span><b>${esc(p.name)}</b><em>${KIND[p.kind][0]} · ${esc(p.where)} · ${this.status(p)}</em></span></button>`;
    this.panel.innerHTML = `<div class="ph"><h2>${th.icon} ${esc(th.title)}</h2><span>${on.length ? `${got} of ${on.length} found on this map · walk up to a blue drop to find it` : 'None on this map: try the other one'}</span><button class="x" aria-label="Close">✕</button></div>
      <div class="pl">${on.length ? `<div class="sec">On this map</div>${near.map(row).join('')}` : ''}
      <div class="sec">Elsewhere in Goa · ${elsewhere.length}</div>${elsewhere.map(row).join('')}
      <div class="cr">${esc(th.credit)}</div></div>`;
    this.panel.querySelector('.x')!.addEventListener('click', () => { this.close(); this.hideCard(); });
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-id]').forEach(b => b.addEventListener('click', () => this.show(th.places.find(p => p.id === b.dataset.id)!)));
  }

  /** A place's card: what it is, a line, the facts (once found, or for places not on this map), and the ways to get there. */
  show(p: ThemePlace) {
    const open = !p.here || p.found;
    const acts = p.here
      ? (p.found ? '' : `<button data-a="guide">Guide me</button><button data-a="go" class="go">Go ›</button>`)
      : p.map !== null && p.map !== this.mapKey ? `<button data-a="fly" class="go">✈ Fly there</button>` : '';
    this.card.innerHTML = `<div class="dh"><i>${KIND[p.kind][1]}</i><div><b>${esc(p.name)}</b><em>${KIND[p.kind][0]} · ${esc(p.where)}</em></div><button class="x" aria-label="Close">✕</button></div>
      ${p.found ? '<div class="new">✓ Found!</div>' : ''}<p class="line">${esc(p.line)}</p>
      ${open ? `<ul>${p.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : '<p class="lock">Find it to read its facts.</p>'}
      ${!p.here && p.map === null ? '<p class="lock">Just outside Goa, past the border.</p>' : ''}
      ${acts ? `<div class="da">${acts}</div>` : ''}`;
    this.card.classList.add('open');
    this.card.querySelector('.x')!.addEventListener('click', () => this.hideCard());
    this.card.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.a; this.hideCard(); this.close();
      if (a === 'guide') this.onGuide(p);
      else if (a === 'go') this.onGo(p);
      else if (a === 'fly') { const u = new URL(location.href); for (const k of ['map', 'piece', 'at', 'h', 't', 'pts', 'fly', 'alt']) u.searchParams.delete(k); if (p.map && /^r-?\d+c-?\d+$/.test(p.map)) u.searchParams.set('piece', p.map); else if (p.map) u.searchParams.set('map', p.map); location.href = u.toString(); }
    }));
  }
  hideCard() { this.card.classList.remove('open'); }
}
