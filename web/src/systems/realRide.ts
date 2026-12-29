// On a scooter: the realistic ride (tiswadi.html, src/taluka) opens over the town at the very spot and hour,
// and getting off brings you back to where you rode. The town stands still behind it meanwhile; on a phone it also hands
// back its graphics memory until then, as there is not room for both.
import { hushSound } from './sfx';
import { areaAt } from '../taluka/areas';

export interface Spot { x: number; z: number; h: number; min: number; /** in the car, not on the scooter */ car?: boolean }
/** What the ride says to the town. */
export type FromRide = { vg: 'ride-ready' } | { vg: 'ride-off'; x: number; z: number; h: number; min: number; riding: boolean; car?: boolean } | { vg: 'ride-failed' };

const css = `#realRide{position:fixed;inset:0;z-index:60;background:#1d2126;opacity:0;transition:opacity .35s}#realRide.on{opacity:1}#realRide iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
#realRide p{position:absolute;inset:0;margin:0;display:grid;place-content:end center;justify-items:center;padding-bottom:calc(env(safe-area-inset-bottom) + 4px);font-size:0;transition:opacity .5s}#realRide.up p{opacity:0;pointer-events:none}
#realRide p button{font:500 15px system-ui;color:#fff;background:#fff2;border:0;border-radius:8px;padding:8px 16px;cursor:pointer}
#rideAsk{position:fixed;inset:0;z-index:55;display:grid;place-items:center;background:#0a102080;padding:16px}#rideAsk div{display:grid;gap:12px;width:min(420px,100%);box-sizing:border-box;padding:20px;border-radius:16px;background:#141c30;color:#fff4d8;font:600 18px Mukta,system-ui,sans-serif}
#rideAsk button{display:grid;gap:2px;text-align:left;padding:14px 18px;border-radius:12px;border:1px solid #fff3;background:#ffffff14;color:inherit;font:700 18px Mukta,system-ui,sans-serif;cursor:pointer}#rideAsk button:hover,#rideAsk button:focus-visible{border-color:#f2c230;outline:0}#rideAsk b{font:700 12px Mukta,system-ui,sans-serif;background:#f2c230;color:#1d2126;border-radius:6px;padding:2px 7px;margin-left:6px;vertical-align:2px}#rideAsk small{font-weight:400;font-size:14px;opacity:.8}`;
function styles() { if (document.getElementById('realRideCss')) return; const c = document.createElement('style'); c.id = 'realRideCss'; c.textContent = css; document.head.append(c); }

/** The realistic ride is still being made: open on the test link (--mode trial) and here, closed on the live site, where a scooter is ridden in the town
 *  as it is and tiswadi.html is not built at all (vite.config.ts). */
export const OPEN = import.meta.env.DEV || import.meta.env.MODE === 'trial';

export class RealRide {
  /** The town is behind the ride: it need not be drawn or moved. */
  on = false;
  private box: HTMLDivElement | null = null;
  constructor(private back: (s: Spot, riding: boolean) => void, private failed: () => void, private rest: (on: boolean) => void) {
    addEventListener('message', e => {
      const f = this.box?.querySelector('iframe'); const m = e.data as FromRide | { vg?: string };
      if (f && e.source === f.contentWindow && e.origin === location.origin) {
        if (m.vg === 'ride-ready') { this.box!.classList.add('up'); f.contentWindow!.focus(); }
        else if (m.vg === 'ride-off') { const o = m as Spot & { riding: boolean }; this.close(); this.back({ x: o.x, z: o.z, h: o.h, min: o.min, car: o.car }, o.riding); }
        else if (m.vg === 'ride-failed') { this.close(); this.failed(); }
      } else if (this.on && parent !== window && e.source === parent && m?.vg === 'back') this.close();   // (the map asks for the screen)
    });
  }
  /** Is this spot (the home map's metres) on the map ridden? */
  covers(x: number, z: number): boolean { return !!areaAt(x, z); }
  /** On the scooter: which way to ride? */
  ask(real: () => void, drive: () => void, stay: () => void) {
    if (!OPEN) { stay(); return; }
    styles(); document.getElementById('rideAsk')?.remove(); const b = document.createElement('div'); b.id = 'rideAsk'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'How do you want to ride?');
    b.innerHTML = '<div>How do you want to ride, patrao?<button type="button"><span>✨ Realistic <b>Beta</b></span><small>Close up, from the saddle. Takes a little while to load. Still being made, so some things will look odd.</small></button><button type="button"><span>🚗 Realistic, in a car <b>Beta</b></span><small>The same roads from behind the wheel.</small></button><button type="button">🛵 Stay in 3D<small>Ride in the town you see now.</small></button></div>';
    const [r, c, d] = b.querySelectorAll('button'), key = (e: KeyboardEvent) => { if (e.key === 'Escape') done(); e.stopPropagation(); }, done = (f?: () => void) => { b.remove(); removeEventListener('keydown', key, true); f?.(); };
    r.onclick = () => done(real); c.onclick = () => done(drive); d.onclick = () => done(stay); b.addEventListener('click', e => { if (e.target === b) done(); }); addEventListener('keydown', key, true); document.body.append(b); r.focus({ preventScroll: true });
  }
  open(s: Spot, weather: string) {
    if (!OPEN || this.on) return; this.on = true; hushSound(true);
    styles();
    const b = this.box = document.createElement('div'); b.id = 'realRide'; b.innerHTML = `<p><span role="status">Getting the ${s.car ? 'car' : 'scooter'} out, patrao…</span><button type="button">Stay here</button></p>`;
    b.querySelector('button')!.onclick = () => this.close();
    const f = document.createElement('iframe'), u = new URL('tiswadi.html', document.baseURI); f.title = 'Riding in Goa'; f.allow = 'autoplay; fullscreen';
    for (const [k, v] of Object.entries({ x: s.x.toFixed(1), z: s.z.toFixed(1), face: s.h.toFixed(3), hour: (s.min / 60 % 24).toFixed(2), weather, over: '1', ...(s.car ? { by: 'car' } : {}) })) u.searchParams.set(k, v);
    b.prepend(f); document.body.append(b); void f.offsetHeight; f.src = u.href; requestAnimationFrame(() => b.classList.add('on')); this.rest(true);   // (its size settled before the page in it asks)
  }
  close() {
    const b = this.box; if (!b) return; this.box = null; this.on = false; hushSound(false);
    b.querySelector('iframe')?.remove(); b.remove(); this.rest(false); window.focus();   // (the frame gone at once: its memory with it)
  }
}
