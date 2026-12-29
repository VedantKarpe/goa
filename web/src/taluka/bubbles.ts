// What someone says (over the head) and what the rider thinks (a cloud up in the sky), with small English under the Konkani.
// Both keep above the horizon: the road is never covered.
import * as THREE from 'three';

type Spot = () => [number, number, number];
export class Bubbles {
  private cloud = document.createElement('div'); private talk = document.createElement('div'); private left = 0; private leftTalk = 0; private at: Spot | null = null; private v = new THREE.Vector3(); /** What was last shown, for the tests. */ last = '';
  constructor() {
    const css = document.createElement('style'); css.textContent = '.vgb{position:fixed;pointer-events:none;z-index:4;background:#fffdf6;color:#23201c;font:700 21px/1.2 system-ui;text-align:center;padding:11px 20px;opacity:0;transition:opacity .22s;box-shadow:0 3px 14px #0006}.vgb small{display:block;font:500 13.5px/1.3 system-ui;color:#5b554c;margin-top:2px}.vgb.on{opacity:1}.vgb.think{border-radius:32px;left:50%;top:52px;transform:translateX(-50%);white-space:nowrap}.vgb.think:before,.vgb.think:after{content:"";position:absolute;background:#fffdf6;border-radius:50%;left:50%}.vgb.think:before{width:17px;height:17px;bottom:-21px;margin-left:-4px}.vgb.think:after{width:9px;height:9px;bottom:-36px;margin-left:3px}@media(max-height:520px),(max-width:520px){.vgb{font-size:17px;padding:7px 16px}.vgb small{font-size:12.5px}}@media(orientation:portrait){.vgb.think{top:232px}}@media(orientation:landscape) and (max-height:520px){.vgb.think{left:58%;top:40px}}.vgb.talk{border-radius:14px;left:0;top:0;white-space:nowrap}.vgb.talk:after{content:"";position:absolute;left:50%;bottom:-11px;margin-left:-10px;border:10px solid transparent;border-top:12px solid #fffdf6;border-bottom:0}@media (prefers-reduced-motion:reduce){.vgb{transition:none}}'; document.head.append(css);
    this.cloud.className = 'vgb think'; this.talk.className = 'vgb talk'; this.cloud.setAttribute('role', 'status'); this.talk.setAttribute('role', 'status'); document.body.append(this.cloud, this.talk);
  }
  private fill(o: HTMLElement, a: string, b: string) { o.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; o.append(s); } o.classList.add('on'); this.last = a; }
  think(a: string, b = '', d = 3) { this.fill(this.cloud, a, b); this.left = d; }
  speak(at: Spot, a: string, b = '', d = 3) { this.fill(this.talk, a, b); this.at = at; this.leftTalk = d; }
  clear() { this.left = this.leftTalk = 0; this.cloud.classList.remove('on'); this.talk.classList.remove('on'); this.at = null; }
  update(dt: number, cam: THREE.PerspectiveCamera, ox: number, oz: number) {
    if (this.left > 0 && (this.left -= dt) <= 0) this.cloud.classList.remove('on'); if (this.leftTalk <= 0 || !this.at) return; if ((this.leftTalk -= dt) <= 0) { this.talk.classList.remove('on'); return; }
    const p = this.at(), v = this.v.set(p[0] - ox, p[1], p[2] - oz).project(cam), w = this.talk.offsetWidth, h = this.talk.offsetHeight, back = v.z > 1; let x = (v.x * 0.5 + 0.5) * innerWidth, y = (0.5 - v.y * 0.5) * innerHeight; if (back) { x = innerWidth - x; y = 90 + h; } x = Math.max(w / 2 + 10, Math.min(innerWidth - w / 2 - 10, x)); y = Math.max(h + 50, Math.min(Math.max(h + 50, innerHeight * (innerWidth < innerHeight ? 0.42 : 0.34)), y)); this.talk.style.transform = `translate(${x - w / 2}px,${y - h - 12}px)`;
  }
}
