// The start screen: the game's name over the live town (the camera slowly circling), and Play, or Carry on with the
// day and place from the saved progress and Start fresh. Shown once a visit: travelling on to the next piece of Goa,
// or flying to a trail place, goes straight on.
const KEY = 'vg_started';

export function seenStart(): boolean { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } }

export function showStart(o: { carry: string | null; note?: string; onPlay: () => void; onFresh: () => void }) {
  const el = document.createElement('div'); el.id = 'start';
  el.innerHTML = `<div class="sc">
      <h1>Virtual Goa</h1>
      <p class="sub">Walk, drive and fly all of Goa</p>
      <button class="go">▶ ${o.carry ? 'Carry on' : 'Play'}</button>
      ${o.carry ? `<p class="carry">${o.carry}</p><button class="fresh">Start fresh</button>` : ''}
      ${o.note ? `<p class="note">${o.note}</p>` : ''}<p class="small">From Pernem to Canacona · real roads, real houses · people who talk like Goa</p>
      <p class="small save">🔒 Your progress is saved in this browser only, never sent anywhere. Clearing site data or playing in a private window resets it.</p>
    </div>`;
  document.body.appendChild(el);
  const done = () => { try { sessionStorage.setItem(KEY, '1'); } catch { /* private mode */ } el.classList.add('gone'); setTimeout(() => el.remove(), 500); };
  el.querySelector('.go')!.addEventListener('click', () => { done(); o.onPlay(); });
  el.querySelector('.fresh')?.addEventListener('click', () => { if (confirm('Start fresh? Your stamps, finds and the map you have seen on this device will be cleared.')) { done(); o.onFresh(); } });
}
