// "Add your pin, free": the invitation to anyone with a business, a story or a place in Goa. It opens over the map and
// leaves the map, and a card that is open on it, as they were. No form, and nothing is kept: they message us on
// Instagram (a plain link, which opens only when tapped), and we look at every pin before it goes on.
import { CONTACT, CONTACT_NAME } from './partners';

const HTML = `<button class="ix" type="button" aria-label="Close">✕</button>
  <h2 id="hinvite-t" tabindex="-1">Do you want to share your business or add a pin to the Goa map?</h2>
  <p>Businesses, stories and places are all welcome. <b>It's free.</b></p>
  <h3>Send us</h3>
  <ul>
    <li>The name</li>
    <li>A line or two about it</li>
    <li>Where it is, as a dropped location pin</li>
    <li>Its official page or Instagram, if it has one</li>
    <li>A clear yes that we can show it on the map</li>
    <li>Photos, if you like: only ones you own</li>
  </ul>
  <a class="hgo" href="${CONTACT}" target="_blank" rel="noopener"><span>Message @${CONTACT_NAME}<small>Opens Instagram</small></span></a>
  <p class="inote">We check every pin before it goes on the map. Everyone can see the map, so please leave out anything private.</p>`;

let box: HTMLDialogElement | null = null;
export function invite() {
  if (!box) {
    const el = box = document.createElement('dialog'); el.id = 'hinvite'; el.setAttribute('aria-labelledby', 'hinvite-t'); el.innerHTML = HTML;
    el.querySelector('.ix')!.addEventListener('click', () => el.close());
    el.addEventListener('click', e => { if (e.target === el) { const r = el.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) el.close(); } });   // (a tap beside it)
    el.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });   // (closes this, not the card under it as well)
    document.getElementById('home')!.append(el);
  }
  if (!box.open) { box.showModal(); box.scrollTop = 0; box.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true }); }
}
