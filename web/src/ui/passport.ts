// The Goa passport: a stamp for every place visited and every good turn done (helping someone, befriending a dog,
// driving, the jet ski...). For this visit only (the game keeps no saved progress). New stamps pop up as they come.
import { askFresh, inFrame } from '../systems/save';
export interface Stamp { id: string; name: string; icon: string; kind: 'place' | 'deed' | 'theme'; got: boolean; sec?: string }

const DEEDS: [string, string, string][] = [
  ['help1', 'Helped someone', '🤝'], ['help3', 'Helped three people', '🏅'], ['dog', 'Made a dog friend', '🐕'],
  ['drive', 'Drove a car', '🚗'], ['auto', 'Took an auto drive', '🗺️'], ['beach', 'Pushed a car out of the sand', '🏖️'],
  ['jetski', 'Rode a jet ski', '🛥️'], ['fly', 'Flew over Goa', '✈️'], ['night', 'Out at night', '🌙'], ['assistant', 'Met a sales assistant', '₹'], ['story', 'Read a story', '✎'], ['photo', 'Sent a postcard', '📷'], ['ferry', 'Took a ferry', '⛴️'],
];

export class Passport {
  stamps: Stamp[] = [];
  private panel = document.createElement('div');
  private toastEl = document.createElement('div');
  onNew: (s: Stamp) => void = () => {};

  constructor(places: string[]) {
    for (const p of places) this.stamps.push({ id: 'p:' + p, name: p, icon: '📍', kind: 'place', got: false });
    for (const [id, name, icon] of DEEDS) this.stamps.push({ id, name, icon, kind: 'deed', got: false });
    this.panel.id = 'passport'; document.body.appendChild(this.panel);
    this.toastEl.id = 'stampToast'; document.body.appendChild(this.toastEl);
  }

  /** A theme's finds (waterfalls and lakes...), in a section of their own. */
  addTheme(sec: string, items: { id: string; name: string; icon: string }[]) {
    for (const it of items) if (!this.stamps.some(s => s.id === it.id)) this.stamps.push({ ...it, kind: 'theme', got: false, sec });
  }

  get count() { return this.stamps.filter(s => s.got).length; }

  /** Earn a stamp (once). */
  give(id: string) {
    const s = this.stamps.find(q => q.id === id); if (!s || s.got) return;
    s.got = true;
    this.toastEl.innerHTML = `<i>${s.icon}</i><span><b>New stamp!</b>${s.name}</span>`;
    this.toastEl.classList.remove('on'); void this.toastEl.offsetWidth; this.toastEl.classList.add('on');
    this.onNew(s);
    if (this.panel.classList.contains('open')) this.render();
  }

  /** Earned on an earlier visit (from the saved progress): no toast, no sound. */
  restore(id: string) { const s = this.stamps.find(q => q.id === id); if (s) s.got = true; }
  /** The stamps earned so far (saved on the device). */
  get earned() { return this.stamps.filter(s => s.got).map(s => s.id); }
  /** "Start fresh" was pressed (and confirmed). */
  onReset: () => void = () => {};

  toggle() { if (this.panel.classList.toggle('open')) this.render(); }
  close() { this.panel.classList.remove('open'); }

  private render() {
    const cell = (s: Stamp) => `<div class="st${s.got ? ' got' : ''}" title="${s.name}"><i>${s.got ? s.icon : '?'}</i><span>${s.name}</span></div>`;
    const deeds = this.stamps.filter(s => s.kind === 'deed'), places = this.stamps.filter(s => s.kind === 'place');
    this.panel.innerHTML = `<div class="ph"><h2>🛂 My Goa passport</h2><span>${this.count} of ${this.stamps.length} stamps · this visit</span><button class="x" aria-label="Close">✕</button></div><div class="keep">Your progress is saved in this browser only. Clearing site data or a private window resets it. <button class="fresh">Start fresh</button></div>
      <div class="pl"><div class="sec">Good turns · ${deeds.filter(s => s.got).length}/${deeds.length}</div><div class="grid">${deeds.map(cell).join('')}</div>
      <div class="sec">Places visited · ${places.filter(s => s.got).length}/${places.length}</div><div class="grid">${places.map(cell).join('')}</div>`
      + [...new Set(this.stamps.filter(s => s.kind === 'theme').map(s => s.sec!))].map(sec => { const th = this.stamps.filter(s => s.sec === sec); return `<div class="sec">${sec} · ${th.filter(s => s.got).length}/${th.length}</div><div class="grid">${th.map(cell).join('')}</div>`; }).join('') + `</div>`;
    this.panel.querySelector('.x')!.addEventListener('click', () => this.close());
    this.panel.querySelector('.fresh')!.addEventListener('click', () => { if (inFrame) askFresh(); else if (confirm('Start fresh? Your stamps, finds and the map you have seen on this device will be cleared.')) this.onReset(); });
  }
}
