// Which places are opened on the map, sent as anonymous daily totals (functions/api/tap.js, db/taps.sql): the place and
// what was tapped, nothing about who. Each place and button counts once per page load, a few go together in one message
// (when the page is put away, or 12 are waiting), and the first refusal or failure ends it for this page: nothing here
// waits for an answer, tries again or shows an error. What visitors are told is in public/privacy/index.html.
export type Tap = 'open' | 'info' | 'walk' | 'fly' | 'share' | 'link' | 'call';

let off = /^town[.-]/.test(location.hostname);   // (the copies on `town.` have no server side)
const seen = new Set<string>();
let waiting: [string, Tap][] = [];

function send() {
  if (off || !waiting.length) return;
  const body = JSON.stringify(waiting.splice(0, 20));
  try {
    fetch('/api/tap', { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'content-type': 'application/json' }, body })
      .then(r => { if (!r.ok) stop(); }, stop);
  } catch { stop(); }
}
function stop() { off = true; waiting = []; }

export function tap(place: string, what: Tap) {
  const k = `${place} ${what}`; if (off || seen.has(k)) return;
  seen.add(k); waiting.push([place, what]); if (waiting.length >= 12) send();
}

/** Count the taps on a card's links: the place's own links and phone numbers (an emergency number is nobody's business). */
export function tapLinks(card: HTMLElement, place: () => string | undefined) {
  card.addEventListener('click', e => {
    const a = (e.target as Element).closest?.('a'), id = place(), to = a?.getAttribute('href') ?? ''; if (!a || !id) return;
    if (to.startsWith('tel:')) { if (!/^tel:(101|112)$/.test(to)) tap(id, 'call'); } else if (a.closest('.v-links, .hurl, .hwant')) tap(id, 'link');
  });
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send(); });
addEventListener('pagehide', send);
