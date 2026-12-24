// In the game: near a place with visit details (ui/visit.ts), one small line with its name. A tap opens the same links
// and facts as the map home's card, and closes them again. The line sits under the sound buttons, left of the small map:
// clear of the stick, the buttons and the messages, on phones too (visit.css).
import type { Discover, ThemePlace } from './discover';
import type { Reporter } from './report';
import { details, warning } from './visit';
import { tap, tapLinks } from '../systems/taps';

const NEAR = 2000, FAR = 2300;   // metres: it comes within the one and goes past the other
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export class VisitLine {
  private line = document.createElement('button');
  private card = document.createElement('section');
  private at: ThemePlace | null = null;
  private next = 0;
  private from: unknown = null; private list: ThemePlace[] = [];   // (this map's places with details, picked out once the themes are in)

  constructor(private disc: Discover, private reporter: Reporter) {
    this.line.id = 'vline'; this.line.type = 'button'; this.line.hidden = true; this.line.setAttribute('aria-expanded', 'false'); this.line.setAttribute('aria-controls', 'vcard');
    this.card.id = 'vcard'; this.card.hidden = true;
    document.body.append(this.line, this.card);
    this.line.addEventListener('click', () => this.open()); tapLinks(this.card, () => this.at?.id);
    // what is done on the card is not for the game behind it
    for (const k of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'wheel', 'touchstart', 'touchmove']) this.card.addEventListener(k, e => { if (k === 'keydown' && (e as KeyboardEvent).key === 'Escape') this.close(); e.stopPropagation(); }, { passive: true });
  }

  /** Every frame (it looks about once a second): the nearest place with details, if one is near. */
  update(px: number, pz: number) {
    const now = performance.now(); if (now < this.next) return; this.next = now + 900;
    if (this.from !== this.disc.themes) { this.from = this.disc.themes; this.list = this.disc.onMap.filter(p => p.visit); }
    let best: ThemePlace | null = null, bd = Infinity;
    for (const p of this.list) { const x = p.x - px, z = p.z - pz, d = x * x + z * z, r = p === this.at ? FAR : NEAR; if (d < r * r && d < bd) { bd = d; best = p; } }
    if (best === this.at || !this.card.hidden) return;   // (never swapped while it is being read)
    this.at = best; this.line.hidden = !best;
    if (best) this.line.innerHTML = `<b>${esc(best.name)}</b> <span>Visit info ›</span>`;
  }

  private open() {
    const p = this.at; if (!p?.visit) return;
    this.disc.hideCard(); this.disc.close();
    this.card.setAttribute('aria-label', p.name);
    this.card.innerHTML = `<header${p.visit.picture ? ' class="pic"' : ''}><h2 tabindex="-1">${esc(p.name)}</h2><button type="button" class="x" aria-label="Close">✕</button></header>
      <div class="vb">${warning(p.visit, this.reporter.on)}${details(p.visit)}</div>`;
    if (p.visit.picture) this.card.querySelector('header')!.style.setProperty('--pic', `url("${new URL(import.meta.env.BASE_URL + p.visit.picture, location.href).href.replace(/["\\]/g, encodeURIComponent)}")`);
    tap(p.id, 'info');
    this.card.hidden = false; this.line.setAttribute('aria-expanded', 'true');
    this.card.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true });
    this.card.querySelector('.x')!.addEventListener('click', () => this.close());
    this.card.querySelector('[data-v="report"]')?.addEventListener('click', () => { this.close(); this.reporter.open(this.disc.target(p), ['details']); });
  }

  private close() { this.card.hidden = true; this.line.setAttribute('aria-expanded', 'false'); this.line.focus({ preventScroll: true }); }
}
