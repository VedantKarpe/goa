// The two joysticks on a touch screen: the right thumb steers (most people's better hand), the left one sets the speed (up to go, how far
// up is how fast; down to brake). They stay where they are drawn, so a thumb always knows where the middle is.
import { isSoundOn } from '../systems/sfx';

const R = 62, REACH = 42;   // half a stick's size, and how far its knob goes, in pixels
const CSS = `.stick{position:fixed;bottom:18px;width:${R * 2}px;height:${R * 2}px;box-sizing:border-box;border-radius:50%;background:#0d1218a6;border:2px solid #ffffff80;z-index:4;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;color:#fff;font:700 12px system-ui}
.stick::before{content:'';position:absolute;inset:-18px}.stick b{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px;border-radius:50%;background:#fff;box-shadow:0 2px 8px #0009;opacity:.9;pointer-events:none}.stick.held b{background:#f2c230;opacity:1}
.stick i{position:absolute;font-style:normal;pointer-events:none;text-shadow:0 1px 3px #000}#steer{right:18px}#speed{left:18px}#steer i{top:50%;transform:translateY(-50%);font-size:17px}#speed i{left:0;right:0;text-align:center}
@media (pointer:coarse){#rideDial{bottom:${R * 2 + 30}px!important}#rideSign{bottom:${R * 2 + 72}px!important}#rideSlip{left:12px!important;top:120px!important;bottom:auto!important;width:auto!important;max-width:min(196px,calc(100vw - 194px));padding:6px 10px!important;font-size:12.5px!important;line-height:1.3!important;border-top-width:3px!important}}
@media (pointer:coarse) and (orientation:landscape){#rideNote{top:112px!important;font-size:18px!important}#rideSlip{left:140px!important;top:12px!important}}`;

export class Sticks {
  /** -1 left to 1 right; -1 full brake to 1 full speed. */ steer = 0; speed = 0; private held = new Map<string, number>();
  get on() { return this.held.size > 0 || this.keeping; } private get keeping() { return this.keep > performance.now() && !this.held.has('speed'); }
  constructor() {
    const s = document.createElement('style'); s.textContent = CSS; document.head.append(s);
    this.make('steer', 'Steer', '<i style="left:7px">◀</i><i style="right:7px">▶</i>', (x, _y) => { this.steer = x; });
    this.make('speed', 'Speed', '<i style="top:5px">GO</i><i style="bottom:5px">BRAKE</i>', (_x, y) => { this.speed = -y; });
  }
  private make(id: string, label: string, inner: string, set: (x: number, y: number) => void) {
    const el = document.createElement('div'), knob = document.createElement('b'); el.id = id; el.className = 'stick'; el.setAttribute('aria-label', label); el.innerHTML = inner; el.append(knob); document.body.append(el);
    const at = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(), k = (v: number) => Math.max(-1, Math.min(1, v / REACH)), x = id === 'steer' ? k(e.clientX - r.x - R) : 0, y = id === 'speed' ? k(e.clientY - r.y - R) : 0; knob.style.transform = `translate(${x * REACH}px,${y * REACH}px)`; const soft = (v: number) => { const a = Math.max(0, (Math.abs(v) - 0.08) / 0.92); return Math.sign(v) * (id === 'steer' ? Math.pow(a, 1.5) : a); }; set(soft(x), soft(y)); };
    const take = (n: number) => { this.held.set(id, n); el.classList.add('held'); if (id === 'speed') this.keep = 0; }, drop = () => { if (!this.held.delete(id)) return; el.classList.remove('held'); knob.style.transform = ''; if (id === 'speed') { this.last = this.speed; this.let = performance.now(); } set(0, 0); };
    // a finger, by its own events: the phone may call off a pointer when a second finger comes down (it might be a pinch), but not one that is told here to do nothing else
    const mine = (e: TouchEvent) => { e.preventDefault(); const t = e.targetTouches[0]; if (!t) return drop(); if (!this.held.has(id)) take(t.identifier); at(t); };
    if ('ontouchstart' in window) for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) el.addEventListener(n, mine, { passive: false });
    el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && 'ontouchstart' in window) return; if (this.held.has(id)) return; e.preventDefault(); take(e.pointerId); el.setPointerCapture(e.pointerId); at(e); });
    const same = (e: PointerEvent) => e.pointerType !== 'touch' || !('ontouchstart' in window) ? this.held.get(id) === e.pointerId : false; el.addEventListener('pointermove', e => { if (same(e)) at(e); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(k, e => { if (same(e)) drop(); }); el.addEventListener('contextmenu', e => e.preventDefault());
  }
  /** The horn, pressed with the thumb that was on the speed: the speed stays as it was till that thumb is back, or a second after the horn. */
  private last = 0; private let = -1e9; private keep = 0;
  horn(on: boolean) { const t = performance.now(); if (on) { if (!this.held.has('speed') && this.last > 0 && t - this.let < 900) this.keep = t + 8000; } else if (this.keep) this.keep = t + 1000; }
  /** What to do with the throttle and the brake to have the speed asked for, at `v` m/s with `top` the most there is. */
  drive(v: number, top: number) { const s = this.keeping ? this.last : this.speed; if (s < 0) return { go: 0, brake: -s, steer: this.steer }; const want = s * top; return { go: s > 0 ? Math.max(0, Math.min(1, (want - v) * 0.6)) : 0, brake: s > 0 && v > want + 2 ? Math.min(0.35, (v - want - 2) * 0.08) : 0, steer: this.steer }; }
}
/** On the button: whether you can hear it, as it really is just now. */
export const soundWord = (state: string) => !isSoundOn() ? 'Sound off' : state === 'running' ? 'Sound on' : 'Tap for sound';
