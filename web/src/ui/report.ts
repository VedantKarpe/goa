// "Does this look right?" (db/REPORTS.md): players tell us when a place or a spot doesn't match the real Goa. A 👍 is
// one tap; a 👎 opens a small card (what's off, an optional note, "I know this place"). Reports go to /api/report and
// become the Fix list in the admin. Nothing about the player is sent: a random number kept on this device (the server
// keeps only a hash of it with today's date), and a Cloudflare Turnstile token against spam. No points, no rewards.
// Turnstile's script loads only when a report is about to be sent, never at game start.

// (the same rule as REAL in world/look.ts, which would bring the whole 3D engine to the map home)
const Q = location.search, REAL = !Q.includes('look=old') && (!Q.includes('look=paint') || Q.includes('look=painted'));

/** Turnstile's public site key for the live site (Cloudflare dashboard → Turnstile). Empty: reports stay hidden there. */
const SITE_KEY = '0x4AAAAAAGzuoOrhtvrK0fUk';
const LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname);
const KEY = LOCAL ? '1x00000000000000000000BB' : SITE_KEY;   // on this machine: Turnstile's invisible always-pass test key

const REASONS: [string, string][] = [['shape', 'Shape'], ['height', 'Height'], ['style', 'Colour or style'], ['name', 'Name'], ['place', 'Not here'], ['missing', 'Something missing'], ['details', 'Visit details or a link'], ['other', 'Other']];
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** What a report is about: a Discover place (place_id) or the spot the player stands at. */
export interface Target { place_id?: string; label: string; x: number; z: number; lat: number; lon: number }

declare global { interface Window { turnstile?: { render(el: HTMLElement, o: object): string; reset(id: string): void; remove(id: string): void } } }

function store<T>(k: string, f: () => T): T { try { const v = localStorage.getItem(k); if (v) return JSON.parse(v); } catch { /* private mode */ } const v = f(); try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } return v; }

export class Reporter {
  /** Off where the live site has no Turnstile key yet. */
  readonly on = !!KEY && !/^town[.-]/.test(location.hostname);   // (not in the map's own frame of the town: it has no server side)
  /** The current map ('' Panjim, 'r2c3' a piece, else a day trip) and how the game is being looked at. */
  piece = '';
  view: () => string = () => 'street';
  private card = document.createElement('div');
  private ts = document.createElement('div');
  private dev = store('rk-dev', () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''));
  private rated = new Set<string>(store<string[]>('rk-rated', () => []));
  private script: Promise<void> | null = null;
  private wid = '';
  private token: string | null = null;
  private waiting: ((t: string | null) => void)[] = [];

  constructor() {
    this.card.id = 'rcard'; this.card.setAttribute('role', 'dialog'); this.card.setAttribute('aria-label', 'Tell us what is wrong'); document.body.appendChild(this.card);
    this.ts.id = 'rts'; document.body.appendChild(this.ts);   // Turnstile's box: empty and hidden unless it needs a tap
  }

  /** Asked already on this device (once per place). */
  asked(id: string) { return this.rated.has(id); }
  private remember(id: string) { this.rated.add(id); try { localStorage.setItem('rk-rated', JSON.stringify([...this.rated].slice(-2000))); } catch { /* private */ } }

  /** Turnstile, loaded the first time it's needed. */
  prepare() {
    if (!this.on || this.script) return;
    this.script = new Promise<void>((ok, bad) => {
      const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
      s.onload = () => ok(); s.onerror = () => { this.script = null; bad(new Error('no Turnstile')); }; document.head.appendChild(s);
    }).then(() => {
      this.wid = window.turnstile!.render(this.ts, {
        sitekey: KEY, appearance: 'interaction-only', theme: 'light',
        callback: (t: string) => { this.ts.classList.remove('ask'); const w = this.waiting.shift(); if (w) w(t); else this.token = t; },   // a token is used once
        'before-interactive-callback': () => this.ts.classList.add('ask'),
        'expired-callback': () => { this.token = null; },
        'error-callback': () => { for (const w of this.waiting.splice(0)) w(null); },
      });
    });
  }

  private async getToken(): Promise<string | null> {
    this.prepare(); await this.script?.catch(() => null); if (!window.turnstile) return null;
    if (this.token) { const t = this.token; this.token = null; return t; }
    return new Promise(res => { this.waiting.push(res); setTimeout(() => { const i = this.waiting.indexOf(res); if (i >= 0) { this.waiting.splice(i, 1); res(null); } }, this.ts.classList.contains('ask') ? 120000 : 30000); });   // more time when it asks for a tick
  }

  /** Send one report; the words to show the player. */
  async send(t: Target, verdict: 'up' | 'down', reasons: string[] = [], note = '', local = false): Promise<[boolean, string]> {
    const token = await this.getToken();
    if (window.turnstile && this.wid) window.turnstile.reset(this.wid);   // a token is good for one report
    if (!token) return [false, "Couldn't check you're a person. Try again in a bit."];
    try {
      const r = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ verdict, reasons, note, local, ...t, piece: this.piece, look: REAL ? 'real' : 'paint', view: this.view(), dev: this.dev, token }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return [false, j.error ? String(j.error).replace(/^./, (c: string) => c.toUpperCase()) : "Couldn't send it just now. Try again later."];
      if (t.place_id) this.remember(t.place_id);
      return [true, verdict === 'up' ? 'Dev borem korum, patrao!' : "Thanks, patrao. We'll take a look."];
    } catch { return [false, "Couldn't send it just now. Try again later."]; }
  }

  /** The small 👍 / 👎 row for a place's card (empty once asked, or when reports are off). */
  askRow(t: Target) {
    if (!this.on || !t.place_id || this.asked(t.place_id)) return '';
    this.prepare();
    let first = false; try { first = !localStorage.getItem('rk-hint'); localStorage.setItem('rk-hint', '1'); } catch { /* private mode */ }   // the hint: once per device
    return `<div class="rk"><span>Does it look like the real place?</span><button data-rk="up" aria-label="Looks right">👍</button><button data-rk="down" aria-label="Something's off">👎</button></div>`
      + (first ? `<p class="rkh">You know Goa best, patrao. If something here doesn't match the real place, tap 👎 and tell us. We fix it.</p>` : '');
  }
  /** Wire the row inside `root` (after the card's HTML is set). */
  wire(root: HTMLElement, t: Target) {
    const row = root.querySelector<HTMLElement>('.rk'); if (!row) return;
    const hint = root.querySelector('.rkh'); row.addEventListener('click', () => hint?.remove());
    row.querySelector('[data-rk="up"]')!.addEventListener('click', async () => { row.innerHTML = '<span>…</span>'; const [, msg] = await this.send(t, 'up'); row.innerHTML = `<span>${esc(msg)}</span>`; });
    row.querySelector('[data-rk="down"]')!.addEventListener('click', () => { row.remove(); root.classList.remove('open'); this.open(t); });   // the report card takes the place card's spot
  }

  get isOpen() { return this.card.classList.contains('open'); }
  close() { this.card.classList.remove('open'); this.onClose(); }
  onClose: () => void = () => {};

  /** The report card for a place or the spot the player is at (`picked`: the reasons already on). */
  open(t: Target, picked: string[] = []) {
    this.prepare();
    const osm = `https://www.openstreetmap.org/edit#map=19/${t.lat.toFixed(5)}/${t.lon.toFixed(5)}`;
    this.card.innerHTML = `<button class="x" aria-label="Close">✕</button>
      <b>What's off${t.place_id ? '' : ' here'}?</b><em>${esc(t.label)}</em>
      <div class="rr">${REASONS.map(([k, l]) => `<button data-r="${k}" aria-pressed="${picked.includes(k)}">${l}</button>`).join('')}</div>
      <label class="rn">Tell us more (optional)<input maxlength="200" placeholder="${picked.includes('details') ? 'The phone number has changed' : 'It has a dome, not a flat roof'}"></label>
      <label class="rl"><input type="checkbox"> I live nearby or know this place well</label>
      <div class="re" role="alert"></div>
      <div class="rs"><button class="go">Send</button><a href="${osm}" target="_blank" rel="noopener">Know OpenStreetMap? Fix it there too ↗</a></div>`;
    this.card.classList.add('open'); this.card.querySelector<HTMLElement>('.x')!.focus({ preventScroll: true });
    const err = this.card.querySelector<HTMLElement>('.re')!;
    this.card.querySelector('.x')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-r]').forEach(b => b.addEventListener('click', () => { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); err.textContent = ''; }));
    const go = this.card.querySelector<HTMLButtonElement>('.go')!;
    go.addEventListener('click', async () => {
      const reasons = [...this.card.querySelectorAll<HTMLButtonElement>('[data-r][aria-pressed="true"]')].map(b => b.dataset.r!);
      if (!reasons.length) { err.textContent = 'Pick what looks off first.'; return; }
      go.disabled = true; go.textContent = 'Sending…';
      const [ok, msg] = await this.send(t, 'down', reasons, this.card.querySelector<HTMLInputElement>('.rn input')!.value, this.card.querySelector<HTMLInputElement>('.rl input')!.checked);
      if (!ok) { err.textContent = msg; go.disabled = false; go.textContent = 'Send'; return; }
      this.card.innerHTML = `<button class="x" aria-label="Close">✕</button><b>${esc(msg)}</b><em>${esc(t.label)}</em>`;
      this.card.querySelector('.x')!.addEventListener('click', () => this.close());
      setTimeout(() => { if (this.isOpen) this.close(); }, 3500);
    });
  }
}
