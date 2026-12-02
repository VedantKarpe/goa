// Photo mode: everything on screen hides but a slim camera bar (turn, zoom, the shutter, you in the picture or not).
// The shutter makes a postcard: the shot in a cream border, "Greetings from <town>!", a Goa stamp and the game's
// address, to save or share (on a phone the share sheet goes straight to Instagram, WhatsApp...).
export interface PhotoHooks {
  canvas: HTMLCanvasElement;
  /** Draw one frame now (so the canvas holds the picture). */
  render: () => void;
  /** Where we are (the town's name, for the postcard). */
  town: () => string;
  turn: (dir: number) => void; zoom: (steps: number) => void;
  /** Show or hide the child (and the plane). */
  me: (on: boolean) => void;
  onShot: () => void;
}

export class PhotoMode {
  private bar = document.createElement('div');
  private view = document.createElement('div');
  private meOn = true;
  private held = 0;
  constructor(private h: PhotoHooks) {
    this.bar.id = 'photoBar';
    this.bar.innerHTML = `<button data-p="x" aria-label="Close the camera">✕</button><button data-p="l" aria-label="Turn left">↺</button><button data-p="o" aria-label="Zoom out">−</button>
      <button data-p="shot" class="shot" aria-label="Take the picture"><i></i></button><button data-p="i" aria-label="Zoom in">+</button><button data-p="r" aria-label="Turn right">↻</button><button data-p="me" aria-label="You in the picture">🙂</button>`;
    this.view.id = 'photoView';
    document.body.append(this.bar, this.view);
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
  close() { document.body.classList.remove('photo'); this.view.classList.remove('open'); if (!this.meOn) { this.meOn = true; this.h.me(true); } }
  /** Each frame while open: keep turning while ↺ ↻ is held. */
  update(dt: number) { if (this.on && this.held) this.h.turn(this.held * dt * 0.9); }

  private shoot() {
    this.h.render();
    const src = this.h.canvas, flash = document.createElement('div'); flash.className = 'flash'; document.body.appendChild(flash); setTimeout(() => flash.remove(), 400);
    const img = new Image();
    img.onload = () => this.postcard(img);
    img.src = src.toDataURL('image/jpeg', 0.94);
  }

  private postcard(img: HTMLImageElement) {
    // landscape shots stay landscape, phone shots stay tall; 1080 px on the long side
    // landscape stays as shot; a tall phone shot is cropped to 4:5 (what an Instagram post shows), from the middle
    const land = img.width >= img.height, sh = land ? img.height : Math.min(img.height, Math.round(img.width * 5 / 4)), sy0 = Math.round((img.height - sh) / 2);
    const long = 1080, W = land ? long : Math.round(long * 4 / 5), H0 = land ? Math.round(long * img.height / img.width) : long;
    const pad = Math.round(Math.min(W, H0) * 0.045), foot = Math.round(Math.min(W, H0) * 0.13), cw = W + pad * 2, ch = H0 + pad + foot;
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const c = cv.getContext('2d')!;
    c.fillStyle = '#fbf3e0'; c.fillRect(0, 0, cw, ch);
    c.drawImage(img, 0, sy0, img.width, sh, pad, pad, W, H0);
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
    cv.toBlob(blob => { if (blob) this.preview(blob, town); }, 'image/jpeg', 0.92);
    this.h.onShot();
  }

  private preview(blob: Blob, town: string) {
    const url = URL.createObjectURL(blob), name = `virtual-goa-${town.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
    const file = new File([blob], name, { type: 'image/jpeg' });
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    const canShare = !!nav.canShare && nav.canShare({ files: [file] });
    this.view.innerHTML = `<div class="pv"><img alt="Your postcard from ${town}" src="${url}"><div class="pa">
      <a class="pbtn" href="${url}" download="${name}">⬇ Save</a>${canShare ? '<button class="pbtn share">↗ Share</button>' : ''}<button class="pbtn again">Retake</button></div></div>`;
    this.view.classList.add('open');
    this.view.querySelector('.again')!.addEventListener('click', () => { this.view.classList.remove('open'); URL.revokeObjectURL(url); });
    this.view.querySelector('.share')?.addEventListener('click', () => { navigator.share({ files: [file], text: `Greetings from ${town}! Walk, drive and fly all of Goa: virtual-goa.pages.dev` }).catch(() => {}); });
  }
}
