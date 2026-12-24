// Photo mode: everything on screen hides but a slim camera bar (turn, zoom, the shutter, you in the picture or not).
// The shutter makes a postcard: the shot in a cream border, "Greetings from <town>!", a Goa stamp and the game's
// address, to save or share (on a phone the share sheet goes straight to Instagram, WhatsApp...).
import { MAP_CREDIT } from './mapCredit';
export interface PhotoHooks {
  canvas: HTMLCanvasElement;
  /** Draw one frame now (so the canvas holds the picture). */
  render: () => void;
  /** Draw at high detail for the shot (true), then back (false). */
  hiRes?: (on: boolean) => void;
  /** Where we are (the town's name, for the postcard). */
  town: () => string;
  turn: (dir: number) => void; zoom: (steps: number) => void;
  /** Show or hide the child (and the plane). */
  me: (on: boolean) => void;
  onShot: () => void;
  /** The live tilt-shift (on / off), and whether it is on (then the postcard is not blurred a second time). */
  tilt?: (on: boolean) => void; tiltOn?: () => boolean;
  /** Golden hour: the low evening sun, held while the camera is open (false: the day's own time back). */
  golden?: (on: boolean) => void;
  /** The flyover: a high, angled view (true) or back (false); `turn` circles it. */
  aerial?: (on: boolean) => void;
}

export class PhotoMode {
  private bar = document.createElement('div');
  private view = document.createElement('div');
  private meOn = true;
  private held = 0;
  private modes = document.createElement('div');
  private fly = false; private gold = false;
  constructor(private h: PhotoHooks) {
    this.bar.id = 'photoBar';
    this.bar.innerHTML = `<button data-p="x" aria-label="Close the camera">✕</button><button data-p="l" aria-label="Turn left">↺</button><button data-p="o" aria-label="Zoom out">−</button>
      <button data-p="shot" class="shot" aria-label="Take the picture"><i></i></button><button data-p="i" aria-label="Zoom in">+</button><button data-p="r" aria-label="Turn right">↻</button><button data-p="me" aria-label="You in the picture">🙂</button>`;
    this.view.id = 'photoView';
    // the looks: a row of chips over the bar (a phone has no room for more round buttons)
    this.modes.id = 'photoModes';
    this.modes.innerHTML = `<button data-m="tilt" aria-pressed="false">◫ Tilt-shift</button><button data-m="gold" aria-pressed="false">🌅 Golden hour</button><button data-m="fly" aria-pressed="false">🎬 Flyover</button>`;
    document.body.append(this.bar, this.modes, this.view);
    for (const b of this.modes.querySelectorAll<HTMLButtonElement>('button')) b.addEventListener('click', e => {
      e.stopPropagation(); const m = b.dataset.m;
      if (m === 'tilt') this.setTilt(!(this.h.tiltOn?.() ?? false));
      else if (m === 'gold') this.setGold(!this.gold);
      else if (m === 'fly') this.setFly(!this.fly);
    });
    const hold = (dir: number) => { this.held = dir; };
    for (const b of this.bar.querySelectorAll<HTMLButtonElement>('button')) {
      const p = b.dataset.p!;
      if (p === 'l' || p === 'r') {   // turning: for as long as it is held
        b.addEventListener('pointerdown', e => { e.preventDefault(); hold(p === 'l' ? -1 : 1); b.setPointerCapture(e.pointerId); });
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => hold(0));
        continue;
      }
      b.addEventListener('click', e => {
        e.stopPropagation();
        if (p === 'x') this.close();
        else if (p === 'o') this.h.zoom(-1.5);
        else if (p === 'i') this.h.zoom(1.5);
        else if (p === 'me') { this.meOn = !this.meOn; b.style.opacity = this.meOn ? '1' : '.45'; this.h.me(this.meOn); }
        else if (p === 'shot') this.shoot();
      });
    }
  }

  get on() { return document.body.classList.contains('photo'); }
  open() { document.body.classList.add('photo'); }
  close() {
    document.body.classList.remove('photo'); this.view.classList.remove('open'); if (!this.meOn) { this.meOn = true; this.h.me(true); }
    this.setFly(false); this.setGold(false); this.setTilt(false);   // the game's own view, time and look back
  }
  private chip(m: string, on: boolean) { this.modes.querySelector(`[data-m="${m}"]`)?.setAttribute('aria-pressed', String(on)); }
  private setTilt(on: boolean) { this.h.tilt?.(on); this.chip('tilt', on); }
  private setGold(on: boolean) { if (on === this.gold) return; this.gold = on; this.h.golden?.(on); this.chip('gold', on); }
  /** The flyover: up high and angled, circling slowly round you, with the tilt-shift on (✕, or 🎬 again, ends it). */
  private setFly(on: boolean) {
    if (on === this.fly) return; this.fly = on; this.h.aerial?.(on); this.chip('fly', on);
    if (on) this.setTilt(true);
  }
  /** Each frame while open: keep turning while ↺ ↻ is held; the flyover circles on its own. */
  update(dt: number) { if (!this.on) return; if (this.held) this.h.turn(this.held * dt * 0.9); else if (this.fly) this.h.turn(dt * 0.1); }

  private shoot() {
    this.h.hiRes?.(true); this.h.render();
    const src = this.h.canvas, flash = document.createElement('div'); flash.className = 'flash'; document.body.appendChild(flash); setTimeout(() => flash.remove(), 400);
    const data = src.toDataURL('image/jpeg', 0.95);
    this.h.hiRes?.(false); this.h.render();
    const img = new Image();
    img.onload = () => this.postcard(img);
    img.src = data;
  }

  /** The 3D look: a tilt-shift, as if Goa were a model on a table. The band through the middle stays sharp and the top
   *  and bottom melt into a soft blur, with the corners a little darker. */
  private diorama(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    const blur = (src: CanvasImageSource, k: number) => {   // shrink and grow back: a soft blur that works on every phone
      const sm = document.createElement('canvas'); sm.width = Math.max(1, Math.round(w / k)); sm.height = Math.max(1, Math.round(h / k));
      const sc = sm.getContext('2d')!; sc.imageSmoothingQuality = 'high'; sc.drawImage(src, x, y, w, h, 0, 0, sm.width, sm.height);
      const out = document.createElement('canvas'); out.width = w; out.height = h; const oc = out.getContext('2d')!;
      oc.imageSmoothingQuality = 'high'; oc.drawImage(sm, 0, 0, w, h); return out;
    };
    const soft = blur(c.canvas, 7), sc = soft.getContext('2d')!;
    const mid = 0.56, g = sc.createLinearGradient(0, 0, 0, h);   // sharp round 56% down (where the child or the plane is)
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(Math.max(0, mid - 0.3), 'rgba(0,0,0,0.85)'); g.addColorStop(mid - 0.12, 'rgba(0,0,0,0)');
    g.addColorStop(mid + 0.12, 'rgba(0,0,0,0)'); g.addColorStop(Math.min(1, mid + 0.32), 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    sc.globalCompositeOperation = 'destination-in'; sc.fillStyle = g; sc.fillRect(0, 0, w, h);
    c.drawImage(soft, x, y);
    const v = c.createRadialGradient(x + w / 2, y + h * mid, Math.min(w, h) * 0.35, x + w / 2, y + h * mid, Math.hypot(w, h) * 0.62);
    v.addColorStop(0, 'rgba(20,12,0,0)'); v.addColorStop(1, 'rgba(20,12,0,0.32)'); c.fillStyle = v; c.fillRect(x, y, w, h);
  }

  private postcard(img: HTMLImageElement) {
    // landscape shots stay landscape, phone shots stay tall; 1080 px on the long side
    // landscape stays as shot; a tall phone shot is cropped to 4:5 (what an Instagram post shows), from the middle
    const land = img.width >= img.height, sh = land ? img.height : Math.min(img.height, Math.round(img.width * 5 / 4)), sy0 = Math.round((img.height - sh) / 2);
    const long = 1080, W = land ? long : Math.round(long * 4 / 5), H0 = land ? Math.round(long * img.height / img.width) : long;
    const pad = Math.round(Math.min(W, H0) * 0.045), foot = Math.round(Math.min(W, H0) * 0.13), cw = W + pad * 2;
    const cr = Math.max(20, Math.round(Math.min(W, H0) * 0.035)), ch = H0 + pad + foot + cr;   // (cr: the small print, the map's credit)
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const c = cv.getContext('2d')!;
    c.fillStyle = '#fbf3e0'; c.fillRect(0, 0, cw, ch);
    c.drawImage(img, 0, sy0, img.width, sh, pad, pad, W, H0);
    if (!this.h.tiltOn?.()) this.diorama(c, pad, pad, W, H0);   // (the live tilt-shift is already in the shot)
    c.strokeStyle = 'rgba(80,60,30,.25)'; c.lineWidth = 2; c.strokeRect(pad, pad, W, H0);
    // the stamp, top right over the picture: a perforated square with a palm and "GOA"
    const s = Math.round(Math.min(W, H0) * 0.15), sx = cw - pad - s - Math.round(s * 0.2), sy = pad + Math.round(s * 0.2);
    c.save(); c.fillStyle = '#fffaf0'; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8; c.fillRect(sx, sy, s, s * 1.2); c.restore();
    c.fillStyle = '#fbf3e0'; const hole = s / 16; for (let k = 0; k <= 12; k++) { for (const [x, y] of [[sx + k * s / 12, sy], [sx + k * s / 12, sy + s * 1.2], [sx, sy + k * s * 1.2 / 12], [sx + s, sy + k * s * 1.2 / 12]]) { c.beginPath(); c.arc(x, y, hole, 0, 6.3); c.fill(); } }
    const ig = s * 0.08; c.fillStyle = '#1f8fc4'; c.fillRect(sx + ig, sy + ig, s - ig * 2, s * 0.75);
    c.fillStyle = '#f2c230'; c.beginPath(); c.arc(sx + s * 0.68, sy + s * 0.3, s * 0.12, 0, 6.3); c.fill();
    c.font = `${Math.round(s * 0.42)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🌴', sx + s * 0.4, sy + s * 0.5);
    c.fillStyle = '#b8402a'; c.font = `700 ${Math.round(s * 0.2)}px Georgia, serif`; c.fillText('GOA', sx + s / 2, sy + s * 1.02);
    // the words along the bottom
    const town = this.h.town() || 'Goa';
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#3a2a18';
    c.font = `italic 700 ${Math.round(foot * 0.36)}px Georgia, serif`; c.fillText(`Greetings from ${town}!`, pad, pad + H0 + foot * 0.42);
    c.font = `${Math.round(foot * 0.2)}px Georgia, serif`; c.fillStyle = '#7a5a38'; c.fillText(`Virtual Goa · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, pad, pad + H0 + foot * 0.78);
    c.textAlign = 'right'; c.fillStyle = '#1f6a86'; c.font = `700 ${Math.round(foot * 0.22)}px Georgia, serif`; c.fillText('virtual-goa.pages.dev', cw - pad, pad + H0 + foot * 0.78);
    c.textAlign = 'left'; c.fillStyle = '#7a5a38'; c.font = `${Math.max(14, Math.round(Math.min(W, H0) * 0.02))}px Georgia, serif`; c.fillText(MAP_CREDIT, pad, pad + H0 + foot + cr * 0.2);
    cv.toBlob(blob => { if (blob) this.preview(blob, town); }, 'image/jpeg', 0.92);
    this.h.onShot();
  }

  private preview(blob: Blob, town: string) {
    const url = URL.createObjectURL(blob), name = `virtual-goa-${town.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
    const file = new File([blob], name, { type: 'image/jpeg' });
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    const canShare = !!nav.canShare && nav.canShare({ files: [file] });
    this.view.innerHTML = `<button class="x" aria-label="Close the postcard">✕</button><div class="pv"><img alt="Your postcard from ${town}" src="${url}"><div class="pa">
      <a class="pbtn" href="${url}" download="${name}">⬇ Save</a>${canShare ? '<button class="pbtn share">↗ Share</button>' : ''}<button class="pbtn again">Retake</button></div></div>`;
    this.view.classList.add('open');
    this.view.querySelector('.again')!.addEventListener('click', () => { this.view.classList.remove('open'); URL.revokeObjectURL(url); });
    this.view.querySelector('.x')!.addEventListener('click', () => { URL.revokeObjectURL(url); this.close(); });   // done with the camera too
    this.view.querySelector('.share')?.addEventListener('click', () => { navigator.share({ files: [file], text: `Greetings from ${town}! Walk, drive and fly all of Goa: virtual-goa.pages.dev` }).catch(() => {}); });
  }
}
