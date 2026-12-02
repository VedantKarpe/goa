// The Places guide: Panjim's neighbourhoods and landmarks with a line about each. Pick one and it becomes your guide
// target: a pin on the minimap, a glowing beam over it in the city, and an arrow at the screen's edge pointing the way.
// A place counts as discovered once the child has been near it.
import * as THREE from 'three';
import { T, type PanjimData, type Ground } from '../world/data';
import { when, type GoaEvent } from './events';
import type { Network } from '../world/network';

export interface Place { name: string; x: number; z: number; note: string; seen: boolean }

const NOTES: Record<string, string> = {
  'Miramar': 'The beach, men! Evening walk, bhel-puri, and the sun going into the sea.',
  'Mandovi': 'The big river, men. Casino boats at night, ferries to Betim in the day.',
  'Panaji': 'Our capital city. Small only, but everybody knows everybody.',
  'Church Square': 'The garden in front of the big white church. Everybody meets here.',
  'Fontainhas': 'The old Latin quarter. Red, yellow, blue houses, and Portuguese still spoken here.',
  'São Tomé': 'Next to Fontainhas, the old post office side. Narrow lanes, careful on the cycle.',
  'Mala': 'Up from the creek, by the Maruti temple steps.',
  'Altinho': 'The hill. Big old houses, the Bishop\'s palace, and a nice breeze, patrao.',
  'Campal': 'Along the river, the gardens and the Kala Academy. Evening walks here.',
  'Santa Inez': 'Quiet side, the creek and the new buildings.',
  'Patto': 'Where the Kadamba buses come in. Rush rush always.',
  'Panjim Bazaar': 'The market! Fish, poee, vegetables. Go early or everything is finished.',
  'Neugi Nagar': 'Houses and houses, near the highway side.',
  'Ourém creek': 'The creek between Fontainhas and Patto. Mangroves, and crabs if you look.',
  'Atal Setu': 'The new cable bridge over the Mandovi. All lit up at night.',
  'Ponte de Linhares': 'The old long causeway, built by the Portuguese. Two hundred years old, men.',
  'church': 'Our Lady of the Immaculate Conception. Those zig-zag steps, every photo is here only.',
  'secretariat': 'The Old Secretariat, Adil Shah\'s palace once. Right on the riverfront.',
  'mahalaxmi': 'The Mahalaxmi temple. Go with your shoes off, no?',
  'atalsetu': 'Atal Setu pylons, tall and white.',
  'imb': 'Institute Menezes Braganza, the library and the azulejo tiles at the entrance.',
  'postoffice': 'The Head Post Office. Old red building, letters going since Portuguese time.',
  'maruti': 'The Maruti temple on Altinho, the saffron tower you can see from far.',
  'sebastian': 'St. Sebastian chapel in Fontainhas. The big crucifix inside has open eyes.',
  'donbosco': 'Don Bosco. The school and the shrine, boys playing football outside.',
  'kadamba': 'The Kadamba bus stand. Mapusa, Margao, Vasco, shouting conductors.',
};
const LM_NAMES: Record<string, string> = { church: 'Immaculate Conception Church', secretariat: 'Old Secretariat', mahalaxmi: 'Mahalaxmi Temple', atalsetu: 'Atal Setu', imb: 'Institute Menezes Braganza', postoffice: 'Head Post Office', maruti: 'Maruti Temple', sebastian: 'St. Sebastian Chapel', donbosco: 'Don Bosco', kadamba: 'Kadamba Bus Stand' };

export class Places {
  list: Place[];
  target: Place | null = null;
  private panel = document.getElementById('places')!;
  private arrow = document.getElementById('arrow')!;
  private beam: THREE.Mesh;
  /** Take a pilot to a place (set by the game). */
  onTravel: (p: Place) => void = () => {};
  /** What's on (events, stories, ads), listed above the places. */
  events: GoaEvent[] = [];
  /** Show one on the big map with its card. */
  onShow: (e: GoaEvent) => void = () => {};
  /** Where the child is (the list is sorted nearest first). */
  here: () => [number, number] = () => [0, 0];
  /** Glide the map to a place (the list sits under the map). */
  onFocus: (x: number, z: number) => void = () => {};
  /** The list was closed with its ✕. */
  onHide: () => void = () => {};
  /** Other map pieces a pilot flies you to (the page reloads with that map): name, map key ('' = home), a note. */
  trips: [string, string, string][] = [];
  get isOpen() { return this.panel.classList.contains('open'); }
  hide() { if (this.isOpen) { this.panel.classList.remove('open'); this.onHide(); } }
  show() { if (!this.isOpen) this.toggle(); }

  constructor(d: PanjimData, private g: Ground, scene: THREE.Scene, private onPick: (p: Place) => void) {
    this.list = [
      ...d.lm.map(l => ({ name: LM_NAMES[l.name] ?? l.name, x: l.at[0][0] * T, z: l.at[0][1] * T, note: NOTES[l.name] ?? '', seen: false })),
      ...d.places.map(([n, x, y]) => ({ name: n, x: x * T, z: y * T, note: NOTES[n] ?? '', seen: false })),
    ];
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 120, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fe8d6, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.beam.visible = false; scene.add(this.beam);

  }

  toggle() {
    const open = this.panel.classList.toggle('open');
    if (!open) return;
    const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const [hx, hz] = this.here(), far = (x: number, z: number) => { const m = Math.hypot(x - hx, z - hz); return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`; };
    const ICON = { event: '★', ad: '₹', story: '✎', business: '🏪' }, COL = { event: '#ff5fa2', ad: '#f2c230', story: '#5fd8c8', business: '#ff9a3d' };
    const evRow = (e: GoaEvent, i: number) => `<div class="prow" style="display:flex;gap:6px;align-items:stretch"><button data-ev="${i}" style="flex:1 1 auto"><b><span style="color:${COL[e.type]}">${ICON[e.type]}</span> ${esc(e.title)}</b><em>${esc(when(e))} · ${esc(e.where)} · ${far(e.x, e.z)}</em><span>${esc(e.blurb)}</span></button><div style="display:flex;flex-direction:column;gap:4px;flex:0 0 64px"><button data-evg="${i}" style="font-weight:700;text-align:center;padding:4px">Guide</button><button data-evt="${i}" style="font-weight:700;text-align:center;padding:4px;color:var(--lamp)">Go ›</button></div></div>`;
    const row = (p: Place, i: number) => `<div class="prow" style="display:flex;gap:6px;align-items:stretch"><button data-i="${i}" class="${p === this.target ? 'on' : ''}" style="flex:1 1 auto"><b>${p.name}</b><em>${far(p.x, p.z)}${p.seen ? '' : ' · not yet visited'}</em><span>${p.note}</span></button><div style="display:flex;flex-direction:column;gap:4px;flex:0 0 64px"><button data-pg="${i}" style="font-weight:700;text-align:center;padding:4px">Guide</button><button data-go="${i}" title="Take a pilot there" style="font-weight:700;text-align:center;padding:4px;color:var(--lamp)">Go ›</button></div></div>`;
    const order = this.list.map((p, i) => [Math.hypot(p.x - hx, p.z - hz), i] as [number, number]).sort((a, b) => a[0] - b[0]).map(q => q[1]);   // nearest first
    this.panel.innerHTML = `<div class="ph"><h2>What's on in Goa</h2><span>Tap one to see it on the map · Guide: follow the green light · Go: take a pilot</span><button class="x" aria-label="Close">✕</button></div>`
      + `<div class="pl">${this.events.length ? `<div class="sec">On now &amp; coming up</div>${this.events.map(evRow).join('')}` : ''}`
      + ((this.trips.length) ? `<div class="sec">Day trips</div>${this.trips.map(([n, key, note]) => `<div class="prow" style="display:flex;gap:6px;align-items:stretch"><button data-trip="${key}" style="flex:1 1 auto"><b>✈ ${esc(n)}</b><span>${esc(note)}</span></button><div style="display:flex;flex-direction:column;gap:4px;flex:0 0 64px"><button data-trip="${key}" style="font-weight:700;text-align:center;padding:4px;color:var(--lamp)">Go ›</button></div></div>`).join('')}` : '')
      + `<div class="sec">Places · ${this.list.filter(p => p.seen).length} of ${this.list.length} visited</div>${order.map(i => row(this.list[i], i)).join('')}</div>`;
    const close = () => this.hide();
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-ev]').forEach(b => b.addEventListener('click', () => { this.onShow(this.events[+b.dataset.ev!]); }));
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-evg]').forEach(b => b.addEventListener('click', () => { const e = this.events[+b.dataset.evg!]; close(); this.target = { name: e.title, x: e.x, z: e.z, note: '', seen: false }; this.onPick(this.target); }));
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-trip]').forEach(b => b.addEventListener('click', () => { const u = new URL(location.href); if (b.dataset.trip) u.searchParams.set('map', b.dataset.trip); else u.searchParams.delete('map'); location.href = u.toString(); }));
    this.panel.querySelectorAll<HTMLButtonElement>('button[data-evt]').forEach(b => b.addEventListener('click', () => { const e = this.events[+b.dataset.evt!]; close(); this.onTravel({ name: e.where, x: e.x, z: e.z, note: '', seen: false }); }));
    this.panel.querySelector('.x')!.addEventListener('click', () => this.hide());
    this.panel.querySelectorAll<HTMLButtonElement>('.pl button[data-go]').forEach(b => b.addEventListener('click', () => {
      this.hide(); this.onTravel(this.list[+b.dataset.go!]);
    }));
    // a place: tap it to see it on the map above; Guide to be led there; Go to take a pilot
    this.panel.querySelectorAll<HTMLButtonElement>('.pl button[data-i]').forEach(b => b.addEventListener('click', () => { const p = this.list[+b.dataset.i!]; this.onFocus(p.x, p.z); this.panel.querySelectorAll('.pl button.on').forEach(x => x.classList.remove('on')); b.classList.add('on'); }));
    this.panel.querySelectorAll<HTMLButtonElement>('.pl button[data-pg]').forEach(b => b.addEventListener('click', () => { const p = this.list[+b.dataset.pg!]; this.target = p; this.hide(); this.onPick(p); }));
  }

  /** The streets, to lead the way along them (set by the game), and the height to stand at (decks included). */
  net: Network | null = null;
  yAt: (x: number, z: number) => number = (x, z) => this.g.groundAt(x, z);
  /** The way to the target (world points, from the child), and when it was planned. */
  path: [number, number][] = [];
  private planned: Place | null = null; private planT = 0;
  private dots: THREE.InstancedMesh | null = null;

  /** Plan the way to the target along the streets (walking: one-way streets both ways). A straight line when there is
   *  no street way (or it would be a long detour, as across the river). */
  private plan(cx: number, cz: number) {
    const p = this.target!; this.planned = p; this.path = [[cx, cz], [p.x, p.z]];
    if (!this.net) return;
    const n = this.net, a = n.nearestNode(cx, cz), b = n.nearestNode(p.x, p.z);
    if (a === b) return;
    const route = n.route(a, b, true); if (!route.length) return;
    const pts: [number, number][] = [[cx, cz]];
    for (const e of route) { const E = n.edge(e), L = e < 0 ? [...E.line].reverse() : E.line; for (const q of L) pts.push(q); }
    pts.push([p.x, p.z]);
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (len < Math.hypot(p.x - cx, p.z - cz) * 3 + 400) this.path = pts;
  }

  /** Where the child is on the way: the nearest point on it (the segment it is on), and how far off it they are. */
  private onPath(cx: number, cz: number) {
    let best = { i: 1, x: cx, z: cz, d: Infinity };
    for (let i = 1; i < Math.min(this.path.length, 60); i++) {
      const [ax, az] = this.path[i - 1], [bx, bz] = this.path[i], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((cx - ax) * ex + (cz - az) * ez) / l2)), x = ax + ex * t, z = az + ez * t, d = Math.hypot(cx - x, cz - z);
      if (d < best.d) best = { i, x, z, d };
    }
    return best;
  }

  /** Mark places visited; lead the way to the target: a trail of dots along the streets, the beam over it and the arrow
   *  on the screen. `visit` is false in the air (a straight line, and nothing is found from up there). Returns a newly
   *  visited place, if any. */
  update(cx: number, cz: number, camera: THREE.Camera, t: number, visit = true): Place | null {
    let fresh: Place | null = null;
    for (const p of this.list) if (visit && !p.seen && Math.hypot(p.x - cx, p.z - cz) < 60) { p.seen = true; fresh = p; }
    const tg = this.target;
    if (visit && tg && Math.hypot(tg.x - cx, tg.z - cz) < 30) { this.target = null; fresh = fresh ?? tg; }
    this.beam.visible = !!this.target;
    if (!this.dots) {
      this.dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.3, 1.3, 0.12, 14), new THREE.MeshBasicMaterial({ color: 0x5ff0c0, transparent: true, opacity: 0.9, fog: false }), 60);
      this.dots.frustumCulled = false; this.dots.count = 0; this.beam.parent?.add(this.dots);
    }
    if (!this.target) { this.arrow.style.display = 'none'; this.path = []; this.planned = null; this.dots.count = 0; return fresh; }
    const p = this.target;
    // the way: planned when the target changes, and again when the child has wandered off it
    this.planT -= 1 / 60;
    if (this.planned !== p) this.plan(cx, cz);
    let at = this.onPath(cx, cz);
    if (visit && at.d > 40 && this.planT <= 0) { this.planT = 1.5; this.plan(cx, cz); at = this.onPath(cx, cz); }
    // what is left of the way, a point some way ahead along it (where the arrow points), and the trail of dots
    let left = Math.hypot(at.x - this.path[at.i][0], at.z - this.path[at.i][1]);
    for (let i = at.i + 1; i < this.path.length; i++) left += Math.hypot(this.path[i][0] - this.path[i - 1][0], this.path[i][1] - this.path[i - 1][1]);
    if (!visit) left = Math.hypot(p.x - cx, p.z - cz);
    const walk = (dist: number): [number, number] => {
      let x = at.x, z = at.z, rem = dist;
      for (let i = at.i; i < this.path.length; i++) { const [bx, bz] = this.path[i], l = Math.hypot(bx - x, bz - z); if (l >= rem) return [x + (bx - x) * rem / (l || 1), z + (bz - z) * rem / (l || 1)]; rem -= l; x = bx; z = bz; }
      return [x, z];
    };
    const m = new THREE.Matrix4(); let n = 0;
    if (visit) for (let s = 6, k = 0; s < Math.min(left - 4, 6 * 60); s += 6, k++) {
      const [x, z] = walk(s), pulse = 0.75 + 0.35 * Math.max(0, Math.sin(t * 5 - k * 0.6));
      m.makeScale(pulse, 1, pulse).setPosition(x, this.yAt(x, z) + 0.35, z); this.dots.setMatrixAt(n++, m);
    }
    this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true;
    // the beam over the place: tall, and wider the further it is, so it shows from across the town
    const far = Math.hypot(p.x - cx, p.z - cz), gy = this.g.groundAt(p.x, p.z);
    this.beam.scale.set(Math.max(1, far / 400), 4, Math.max(1, far / 400)); this.beam.position.set(p.x, gy + 240, p.z);
    (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(t * 3) * 0.08;
    // the arrow: towards a point along the way (in the air: the place itself), kept inside the screen's free middle
    const [ax, az] = visit && left > 60 ? walk(45) : [p.x, p.z];
    const wp = new THREE.Vector3(ax, this.g.groundAt(ax, az) + 4, az), v = wp.clone().project(camera);
    const W = innerWidth, H = innerHeight, phone = W < 700;
    const top = phone ? 120 : 90, bottom = phone ? 200 : 130, side = 70;   // clear of the banner, the buttons and the stick
    let px = (v.x * 0.5 + 0.5) * W, py = (-v.y * 0.5 + 0.5) * H;
    const on = v.z < 1 && px > side && px < W - side && py > top && py < H - bottom;
    let ang = 0;
    if (!on) {
      // off screen (or behind): along the ground bearing from the view, ahead = up, behind = down
      const c = wp.applyMatrix4(camera.matrixWorldInverse), L = Math.hypot(c.x, c.z) || 1, sx = c.x / L, sy = c.z / L;
      ang = Math.atan2(sy, sx);
      const hw = W / 2 - side, hh = (H - bottom - top) / 2, k = 1 / Math.max(Math.abs(sx) / hw, Math.abs(sy) / hh, 1e-6);
      px = W / 2 + sx * k; py = (top + H - bottom) / 2 + sy * k;
    }
    const km = left >= 1000 ? `${(left / 1000).toFixed(1)} km` : `${Math.round(left / 10) * 10} m`;
    this.arrow.style.display = 'block';
    this.arrow.innerHTML = `<i style="transform: rotate(${ang}rad); opacity:${on ? 0 : 1}">➤</i><span>${p.name} · ${km}</span>`;
    const lw = Math.min(W - 16, (this.arrow.querySelector('span') as HTMLElement).offsetWidth || 120);   // the label stays whole on screen
    px = Math.max(lw / 2 + 8, Math.min(W - lw / 2 - 8, px));
    this.arrow.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`;
    return fresh;
  }
}
