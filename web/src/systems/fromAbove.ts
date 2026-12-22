// The living town seen from above, straight from the map home (home/town.ts opens the game in a frame behind the map with
// &over=1, then fades across at the very same view; the frame has an address of its own, so the browser runs it apart and
// the map stays smooth while the town is built: the two talk by messages). While `on`, nobody is walking: the view slides over the town with a
// finger, closer in it comes down to the street and the game begins, and further out it hands back to the map.
import * as THREE from 'three';
import { figures } from '../world/crowd';
import type { CameraRig } from './cameraRig';

/** A view of the town: the ground in the middle of the screen (the piece's metres), metres a screen pixel there, the
 *  camera's angle above the ground and its compass bearing (radians). */
export interface TownView { x: number; z: number; mpp: number; tilt: number; bearing: number }
/** What the map says to the town, and the town to the map. */
export type ToTown = { vg: 'show'; v: TownView; frames: number; n: number } | { vg: 'sleep' } | { vg: 'settle' } | { vg: 'back' };
export type FromTown = { vg: 'ready' } | { vg: 'shown'; n: number } | { vg: 'leave'; v: TownView } | { vg: 'walk'; on: boolean };

const OUT = 0.72;            // metres a pixel: further out than this is the map's
const STREET = 80;           // metres across: closer than this, down on the street
const TILT = 0.92;           // the angle it settles at from above
const TALL = 15;             // pixels: how tall a person looks from above, at least (up to 3.5 times life size)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class FromAbove {
  static readonly asked = new URLSearchParams(location.search).get('over') === '1' && parent !== window;
  on = FromAbove.asked; asleep = false;
  /** Called on the way up from the street, still at the spot walked to (the game saves). */
  rising: () => void = () => {};
  /** The middle of the view. */
  x = 0; z = 0; private snap = false; private settling = 0; private asked = 0; private left = false;
  private fingers = new Map<number, [number, number]>(); private spread = 0; private pressed = false; private hintT = 0;

  constructor(private rig: CameraRig, private el: HTMLElement, private land: (x: number, z: number) => void) {
    if (!FromAbove.asked) return;
    document.body.classList.add('over'); rig.aim(680, 0.7, Math.PI / 2, true); this.snap = true;   // (built looking down from the start)
    const css = document.createElement('style'); css.textContent = 'body.over > *:not(#app) { visibility: hidden !important; } body.over #app > *:not(canvas) { visibility: hidden !important; } body.over #bIn, body.over #bOut { visibility: visible !important; } '
      + '@media (max-width: 700px) { #bIn { order: 1; } #bOut { order: 2; } } #bIn, #bOut { position: relative; } #bIn::before, #bOut::before { content: attr(data-hint); position: absolute; right: calc(100% + 8px); top: 50%; transform: translateY(-50%); white-space: nowrap; pointer-events: none; padding: 7px 12px; border-radius: 999px; background: rgba(12,16,30,.88); color: #fff4d8; font: 600 14px/1.2 Mukta, sans-serif; opacity: 0; transition: opacity .5s; } '
      + 'body.zhint #bIn[data-hint]::before, body.zhint #bOut[data-hint]::before { opacity: 1; } @media (min-width: 701px) { #bIn::before, #bOut::before { right: 0; top: auto; bottom: calc(100% + 8px); transform: none; } #bOut::before { bottom: calc(100% + 46px); right: -52px; content: "\u2212  " attr(data-hint); } #bIn::before { content: "+  " attr(data-hint); } }'; document.head.appendChild(css);
    (window as unknown as { vgTown: FromAbove }).vgTown = this;   // (for tests)
    addEventListener('message', e => {
      if (e.source !== parent) return; const m = e.data as ToTown;
      if (m?.vg === 'show') { this.asked = m.n; this.show(m.v, m.frames); } else if (m?.vg === 'sleep') this.asleep = true; else if (m?.vg === 'settle') this.settle(); else if (m?.vg === 'back') this.leave();
    });
    const o = { capture: true, passive: false };
    addEventListener('wheel', e => { if (!this.on) return; e.preventDefault(); e.stopPropagation(); this.zoom(Math.exp(clamp(e.deltaY, -240, 240) * 0.0018)); }, o);
    addEventListener('pointerdown', e => {
      this.pressed = false; if (!this.on) return; e.stopPropagation(); const b = (e.target as Element | null)?.closest?.('#bIn, #bOut');
      if (b) { this.pressed = true; this.zoom(b.id === 'bIn' ? 0.62 : 1.6); return; }   // (+ and − work from above as well)
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]); this.spread = 0; }, o);
    addEventListener('pointermove', e => {
      if (!this.on) return; e.stopPropagation(); const f = this.fingers.get(e.pointerId); if (!f) return;
      const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY;
      if (this.fingers.size === 1) { if (e.buttons & 2) rig.turn(dx * 0.006); else this.slide(dx, dy); return; }
      const [a, b] = [...this.fingers.values()], s = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (this.spread) this.zoom(this.spread / Math.max(20, s)); this.spread = s; this.slide(dx / 2, dy / 2);
    }, o);
    for (const ev of ['pointerup', 'pointercancel'] as const) addEventListener(ev, e => { this.fingers.delete(e.pointerId); this.spread = 0; if (this.on) e.stopPropagation(); }, o);
    addEventListener('click', e => { if (this.pressed) { this.pressed = false; e.stopPropagation(); e.preventDefault(); } }, o);
    addEventListener('contextmenu', e => { if (this.on) e.preventDefault(); }, o);
    addEventListener('keydown', e => { if (!this.on) return; const k = e.key; if (k === '+' || k === '=') this.zoom(0.8); else if (k === '-') this.zoom(1.25); e.stopPropagation(); }, o);
  }

  /** A word beside + and − for a while: where each one takes you from here. */
  private hint() {
    const set = (id: string, t: string) => document.getElementById(id)?.setAttribute('data-hint', t);
    set('bIn', this.on ? 'Down to the street' : 'Closer'); set('bOut', this.on ? 'Back to the map' : 'See it from above');
    document.body.classList.add('zhint'); clearTimeout(this.hintT); this.hintT = window.setTimeout(() => document.body.classList.remove('zhint'), 9000);
  }
  /** High enough that kerbs, wires and name plates are only specks. */
  get high() { return this.on && this.rig.span / this.W > 0.2; }
  private get W() { return Math.max(1, this.el.clientWidth); }
  private slide(dx: number, dy: number) {
    const mpp = this.rig.span / this.W, w = this.rig.screenToGround(dx, dy / Math.max(0.35, Math.sin(this.rig.tilt)));
    this.x -= w.x * mpp; this.z -= w.z * mpp;
  }
  private zoom(k: number) {
    const s = this.rig.wanted * k;
    if (s > OUT * this.W * 1.02) { this.leave(); return; }
    if (s < STREET) { this.walk(); return; }
    this.rig.aim(s, null, null);
  }
  private leave() { if (this.left) return; this.left = true; this.tell({ vg: 'leave', v: this.view() }); }
  private tell(m: FromTown) { if (FromAbove.asked) parent.postMessage(m, '*'); }
  /** The town is built and can be shown. */
  open() { this.tell({ vg: 'ready' }); }
  private walk() {
    this.on = false; document.body.classList.remove('over'); this.fingers.clear();
    this.rig.maxSpan = 600; this.rig.reset(); this.land(this.x, this.z); this.tell({ vg: 'walk', on: true }); this.hint();
  }

  private show(v: TownView, frames: number) { this.on = true; this.left = false; this.asleep = false; document.body.classList.add('over'); this.x = v.x; this.z = v.z; this.rig.aim(v.mpp * this.W, v.tilt, v.bearing + Math.PI / 2, true); this.snap = true; this.settling = frames; }
  /** Ease up to look down on the town (once the map has faded away). */
  private settle() { this.rig.aim(this.rig.wanted, TILT, null); this.hint(); }
  view(): TownView { return { x: this.x, z: this.z, mpp: this.rig.span / this.W, tilt: this.rig.tilt, bearing: this.rig.yaw - Math.PI / 2 }; }

  /** Each frame, before the view moves: the middle of the view while looking down; on the street, zoomed far out, back up. */
  tick(px: number, pz: number, busy: boolean): [number, number] {
    figures.scale = this.on ? clamp(TALL * this.rig.span / this.W / 1.9, 1, 3.5) : 1;
    if (this.on) return [this.x, this.z];
    if (FromAbove.asked && !busy && this.rig.wanted > Math.min(260, 0.36 * this.W)) {
      this.rising(); this.on = true; this.left = false; document.body.classList.add('over'); this.x = px; this.z = pz; this.settle(); this.tell({ vg: 'walk', on: false });
      this.rig.aim(this.rig.wanted, null, Math.PI / 2 + 2 * Math.PI * Math.round((this.rig.yaw - Math.PI / 2) / (2 * Math.PI)));   // north up again, as on the map
    }
    return [px, pz];
  }
  /** After each frame is drawn: once a new view has been on screen for a few, the map may fade away. */
  drawn() { if (this.settling && !--this.settling) this.tell({ vg: 'shown', n: this.asked }); }
  /** The view jumped (not eased) this frame. */
  jumped(at: THREE.Vector3) { if (this.snap) { this.snap = false; this.rig.jump(at); } }
}
