// The two joysticks on a touch screen: the right thumb steers (most people's better hand), the left one sets the speed (up to go, how far
// up is how fast; down to brake). They stay where they are drawn, so a thumb always knows where the middle is.
import { isSoundOn } from '../systems/sfx';

const R = 62, REACH = 42;   // half a stick's size, and how far its knob goes, in pixels
const CSS = `.stick{position:fixed;bottom:18px;width:${R * 2}px;height:${R * 2}px;box-sizing:border-box;border-radius:50%;background:#0d1218a6;border:2px solid #ffffff80;z-index:4;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;color:#fff;font:700 12px system-ui}
.stick::before{content:'';position:absolute;inset:-18px}.stick b{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px;border-radius:50%;background:#fff;box-shadow:0 2px 8px #0009;opacity:.9;pointer-events:none}.stick.held b{background:#f2c230;opacity:1}
.stick i{position:absolute;font-style:normal;pointer-events:none;text-shadow:0 1px 3px #000}#steer{right:18px}#speed{left:18px}#steer i{top:50%;transform:translateY(-50%);font-size:17px}#speed i{left:0;right:0;text-align:center}
@media (pointer:coarse){#rideDial{bottom:${R * 2 + 30}px!important}#rideSign{bottom:${R * 2 + 72}px!important}#rideSlip{bottom:${R * 2 + 130}px!important}}
@media (pointer:coarse) and (orientation:landscape){#rideNote{top:112px!important;font-size:18px!important}#rideSlip{left:170px!important;bottom:70px!important}}`;

export class Sticks {
  /** -1 left to 1 right; -1 full brake to 1 full speed. */ steer = 0; speed = 0; private held = new Map<string, number>();
  get on() { return this.held.size > 0; }
  constructor() {
    const s = document.createElement('style'); s.textContent = CSS; document.head.append(s);
    this.make('steer', 'Steer', '<i style="left:7px">◀</i><i style="right:7px">▶</i>', (x, _y) => { this.steer = x; });
    this.make('speed', 'Speed', '<i style="top:5px">GO</i><i style="bottom:5px">BRAKE</i>', (_x, y) => { this.speed = -y; });
  }
  private make(id: string, label: string, inner: string, set: (x: number, y: number) => void) {
    const el = document.createElement('div'), knob = document.createElement('b'); el.id = id; el.className = 'stick'; el.setAttribute('aria-label', label); el.innerHTML = inner; el.append(knob); document.body.append(el);
    const at = (e: PointerEvent) => { const r = el.getBoundingClientRect(), k = (v: number) => Math.max(-1, Math.min(1, v / REACH)), x = id === 'steer' ? k(e.clientX - r.x - R) : 0, y = id === 'speed' ? k(e.clientY - r.y - R) : 0; knob.style.transform = `translate(${x * REACH}px,${y * REACH}px)`; const soft = (v: number) => { const a = Math.max(0, (Math.abs(v) - 0.08) / 0.92); return Math.sign(v) * (id === 'steer' ? Math.pow(a, 1.5) : a); }; set(soft(x), soft(y)); };
    const drop = (e: PointerEvent) => { if (this.held.get(id) !== e.pointerId) return; this.held.delete(id); el.classList.remove('held'); knob.style.transform = ''; set(0, 0); };
    el.addEventListener('pointerdown', e => { if (this.held.has(id)) return; e.preventDefault(); this.held.set(id, e.pointerId); el.classList.add('held'); el.setPointerCapture(e.pointerId); at(e); });
    el.addEventListener('pointermove', e => { if (this.held.get(id) === e.pointerId) at(e); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(k, drop); el.addEventListener('contextmenu', e => e.preventDefault());
  }
  /** What to do with the throttle and the brake to have the speed asked for, at `v` m/s with `top` the most there is. */
  drive(v: number, top: number) { const s = this.speed; if (s < 0) return { go: 0, brake: -s, steer: this.steer }; const want = s * top; return { go: s > 0 ? Math.max(0, Math.min(1, (want - v) * 0.6)) : 0, brake: s > 0 && v > want + 2 ? Math.min(0.35, (v - want - 2) * 0.08) : 0, steer: this.steer }; }
}
/** On the button: whether you can hear it, as it really is just now. */
export const soundWord = (state: string) => !isSoundOn() ? 'Sound off' : state === 'running' ? 'Sound on' : 'Tap for sound';
