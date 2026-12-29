// The loading screen: a bright Goan beach town (sun, sea, palms, a church on the hill, a row of Portuguese-style
// houses) with the gang standing on the sand. One of them reads out a Goan tip while the progress bar fills as the
// map downloads and the town is built. Everything is CSS and small inline SVG: no images to wait for.
import './loader.css';
import { tellLoad } from '../systems/save';

// Each line is said by the one it suits: 0 the poder (bread man), 1 the nustekann (fish seller), 2 the uncle.
// Plain and true to the game: no brands, no handles, nothing a visitor could take the wrong way.
const TIPS: [number, string][] = [
  [0, 'Pom-pom! That is my horn. Fresh poi every morning, patrao.'],
  [1, 'Tap the little map to see what is on in Goa today.'],
  [2, 'Susegad, patrao. Goa is not going anywhere.'],
  [0, 'Stand by a street dog and talk: three biscuits and it walks with you all day.'],
  [1, 'Lost? Open the big map and tap to set a waypoint.'],
  [2, 'See someone with a ! over their head? Go and talk to them.'],
  [0, 'Old Goa is far from here. Take a car, or fly.'],
  [1, 'Walk up to any parked car and press Drive.'],
  [2, 'Take a photo and send your friends a postcard from Goa.'],
];

/** The real caricatures, when we have them: one image per character slot (poder, nustekann, uncle), each a small
 *  transparent WebP/PNG in web/public/loader/ (about 300 px tall, under 60 KB). An empty slot keeps the drawn one. */
const CARICATURES: (string | undefined)[] = [];

// ---- the drawings ----
const svgUrl = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
const WAVE = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="22"><path d="M0 12 Q30 2 60 12 T120 12 T180 12 T240 12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`;

/** One tile of five Fontainhas-style houses: lime-washed colours, white trims, terracotta roofs, shuttered windows. */
function townTile() {
  const G = 240, ROOF = '#c4472d', TRIM = '#fffaf0';
  const houses: [number, number, number, string, boolean][] = [
    // x, width, wall height, colour, balcão (front porch)
    [6, 118, 150, '#f4c430', false], [130, 104, 118, '#3f7fd0', true], [240, 128, 162, '#4caf6a', false],
    [374, 100, 124, '#e86a92', true], [480, 114, 146, '#ee8b34', false],
  ];
  let s = '';
  for (const [x, w, h, c, porch] of houses) {
    const top = G - h, floors = h > 135 ? 2 : 1, n = Math.max(2, Math.floor(w / 36));
    s += `<polygon points="${x - 7},${top + 2} ${x + w + 7},${top + 2} ${x + w - 16},${top - 30} ${x + 16},${top - 30}" fill="${ROOF}"/>`;
    s += `<polygon points="${x - 7},${top + 2} ${x + w + 7},${top + 2} ${x + w + 3},${top - 5} ${x - 3},${top - 5}" fill="#9c3320"/>`;
    s += `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="${c}"/>`;
    s += `<rect x="${x - 3}" y="${top}" width="${w + 6}" height="8" fill="${TRIM}"/>`;
    s += `<rect x="${x}" y="${top}" width="7" height="${h}" fill="${TRIM}"/><rect x="${x + w - 7}" y="${top}" width="7" height="${h}" fill="${TRIM}"/>`;
    s += `<rect x="${x}" y="${G - 12}" width="${w}" height="12" fill="#e9dcc3"/>`;
    for (let f = 0; f < floors; f++) {
      const wy = top + 22 + f * 64;
      if (f === floors - 1) continue; // ground floor gets its own row below
      for (let i = 0; i < n; i++) {
        const wx = x + 12 + (i + .5) * ((w - 24) / n) - 9;
        s += `<rect x="${wx - 3}" y="${wy - 3}" width="24" height="36" rx="10" fill="${TRIM}"/><rect x="${wx}" y="${wy}" width="18" height="30" rx="8" fill="#2c6e7f"/><line x1="${wx + 9}" y1="${wy}" x2="${wx + 9}" y2="${wy + 30}" stroke="${TRIM}" stroke-width="2"/>`;
      }
      s += `<rect x="${x}" y="${wy + 44}" width="${w}" height="5" fill="${TRIM}"/>`;
    }
    // ground floor: door in the middle, windows either side
    const gy = G - 60, dx = x + w / 2 - 12;
    s += `<rect x="${dx - 4}" y="${gy - 4}" width="32" height="52" rx="14" fill="${TRIM}"/><rect x="${dx}" y="${gy}" width="24" height="48" rx="11" fill="#7a3e1f"/>`;
    for (const wx of [x + 14, x + w - 34]) s += `<rect x="${wx - 3}" y="${gy + 1}" width="26" height="34" rx="10" fill="${TRIM}"/><rect x="${wx}" y="${gy + 4}" width="20" height="28" rx="8" fill="#2c6e7f"/>`;
    if (porch) s += `<rect x="${x + 4}" y="${G - 22}" width="${w - 8}" height="12" fill="${TRIM}"/><rect x="${x + 8}" y="${G - 40}" width="5" height="18" fill="${TRIM}"/><rect x="${x + w - 13}" y="${G - 40}" width="5" height="18" fill="${TRIM}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -40 600 280" width="600" height="280">${s}</svg>`;
}

// The headland: a lighthouse above a laterite fort wall (Goa is churches and temples both, so the skyline stays neutral).
const HILL = `<svg viewBox="0 -40 300 170" xmlns="http://www.w3.org/2000/svg"><path d="M0 130 Q60 70 150 62 Q240 70 300 130Z" fill="#4f9a4a"/><path d="M0 130 Q90 92 190 100 Q260 108 300 130Z" fill="#3f8a3e"/>
<path d="M8 130 L22 112 H278 L292 130Z" fill="#a8482a"/><path d="M22 112 V100 H278 V112Z" fill="#c2603a"/>
<path d="M22 100 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h16 v8Z" fill="#c2603a"/>
<path d="M22 106 H278" stroke="#9c4426" stroke-width="2" stroke-dasharray="14 6"/>
<g class="ld-beam" fill="#fff6b0"><polygon points="150,-8 20,-30 20,8"/><polygon points="150,-8 280,-30 280,8"/></g>
<g transform="translate(150 66)"><path d="M-14 0 L-9 -60 H9 L14 0Z" fill="#fff"/><path d="M-12.3 -20 L-11.4 -32 H11.4 L12.3 -20Z M-10.6 -44 L-9.9 -54 H9.9 L10.6 -44Z" fill="#d23b3b"/>
<rect x="-13" y="-63" width="26" height="4" fill="#2b3a55"/><rect x="-8" y="-77" width="16" height="14" fill="#ffd93b" stroke="#2b3a55" stroke-width="2"/><path d="M-10 -77 Q0 -90 10 -77Z" fill="#d23b3b"/><rect x="-1" y="-93" width="2" height="7" fill="#2b3a55"/>
<path d="M-5 0 V-9 A5 5 0 0 1 5 -9 V0Z" fill="#2b3a55"/><rect x="-3" y="-42" width="6" height="7" rx="3" fill="#2b3a55"/></g></svg>`;

const BOAT = `<svg viewBox="0 0 130 60" xmlns="http://www.w3.org/2000/svg"><line x1="62" y1="6" x2="62" y2="38" stroke="#5a3a2a" stroke-width="3"/><path d="M64 8 L96 30 L64 32Z" fill="#fff6d6"/>
<path d="M6 36 Q65 30 124 36 Q112 54 70 54 Q24 54 6 36Z" fill="#d23b3b"/><path d="M12 40 Q65 36 118 40" stroke="#1b5fa8" stroke-width="4" fill="none"/><line x1="30" y1="44" x2="30" y2="58" stroke="#5a3a2a" stroke-width="2"/><rect x="18" y="56" width="70" height="3" rx="1.5" fill="#5a3a2a"/></svg>`;

const BIRDS = `<svg viewBox="0 0 70 30" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M2 12 Q8 5 14 12 Q20 5 26 12"/><path d="M34 22 Q39 16 44 22 Q49 16 54 22"/><path d="M48 6 Q52 2 56 6 Q60 2 64 6"/></svg>`;

function palm(flip: boolean) {
  const leaves = [-168, -140, -110, -75, -42, -12, 18].map((a, i) =>
    `<path transform="rotate(${a})" d="M0 0 C34 -30 82 -26 112 12 C80 -6 40 -6 0 0Z" fill="${i % 2 ? '#2e9e4f' : '#22803f'}"/>`).join('');
  return `<svg viewBox="0 0 220 440" xmlns="http://www.w3.org/2000/svg" style="${flip ? 'transform:scaleX(-1)' : ''}">
<path d="M70 440 Q78 250 128 92" stroke="#8a5a2b" stroke-width="18" fill="none" stroke-linecap="round"/><path d="M70 440 Q78 250 128 92" stroke="#6e4520" stroke-width="18" fill="none" stroke-dasharray="3 15"/>
<g transform="translate(128 88)">${leaves}<circle cx="-8" cy="10" r="9" fill="#7b5b1e"/><circle cx="8" cy="12" r="9" fill="#8b6b24"/><circle cx="0" cy="22" r="8" fill="#6e4f18"/></g></svg>`;
}

// The gang: big-headed caricatures. Each stands on y = 240 in a 160 x 244 box.
const eyes = (y: number) => `<circle cx="66" cy="${y}" r="7.5" fill="#fff"/><circle cx="94" cy="${y}" r="7.5" fill="#fff"/><circle cx="67.5" cy="${y + 1}" r="3.8" fill="#222"/><circle cx="95.5" cy="${y + 1}" r="3.8" fill="#222"/>`;
const SHADOW = `<ellipse cx="80" cy="238" rx="48" ry="6" fill="rgba(0,0,0,.18)"/>`;
const GANG: { name: string; svg: string }[] = [
  { name: 'Poder', svg: // the bread man: cap, moustache, basket of poi and his pom-pom horn
`<svg viewBox="0 0 160 244" xmlns="http://www.w3.org/2000/svg">${SHADOW}
<rect x="60" y="184" width="15" height="48" rx="5" fill="#3b4a6b"/><rect x="86" y="184" width="15" height="48" rx="5" fill="#3b4a6b"/><ellipse cx="66" cy="235" rx="13" ry="6" fill="#2a2a2a"/><ellipse cx="96" cy="235" rx="13" ry="6" fill="#2a2a2a"/>
<path d="M50 192 Q48 130 80 124 Q112 130 110 192Z" fill="#f6efe0"/><path d="M60 130 V190 M72 126 V192 M88 126 V192 M100 130 V190" stroke="#7aa6d8" stroke-width="3"/>
<path d="M108 136 Q124 150 122 168" stroke="#a8663a" stroke-width="11" fill="none" stroke-linecap="round"/>
<path d="M98 160 L150 160 L143 198 L104 198Z" fill="#c98b3c"/><path d="M102 172 H146 M104 184 H144" stroke="#a06a28" stroke-width="2.5"/><ellipse cx="111" cy="158" rx="10" ry="7.5" fill="#e3a24f" stroke="#b4742c" stroke-width="2"/><ellipse cx="125" cy="154" rx="10" ry="7.5" fill="#eab25f" stroke="#b4742c" stroke-width="2"/><ellipse cx="139" cy="158" rx="10" ry="7.5" fill="#e3a24f" stroke="#b4742c" stroke-width="2"/>
<path d="M54 138 Q38 128 34 108" stroke="#a8663a" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="30" cy="98" r="10" fill="#222"/><path d="M33 104 L20 80 L10 88Z" fill="#e6b422"/>
<circle cx="41" cy="86" r="8" fill="#9a5a30"/><circle cx="119" cy="86" r="8" fill="#9a5a30"/><circle cx="80" cy="84" r="40" fill="#a8663a"/>
<path d="M42 72 Q80 28 118 72Z" fill="#e03a3a"/><path d="M40 70 L126 72 Q124 80 40 77Z" fill="#b52a2a"/>
${eyes(86)}<ellipse cx="80" cy="99" rx="8" ry="10" fill="#93562e"/><path d="M56 110 Q70 101 80 107 Q90 101 104 110 Q93 118 80 112 Q67 118 56 110Z" fill="#222"/><path d="M68 119 Q80 128 92 119" stroke="#5a2a14" stroke-width="3" fill="none" stroke-linecap="round"/></svg>` },
  { name: 'Nustekann', svg: // the fisherwoman: green kashti sari, flowers in her hair, a basket of fish on her head
`<svg viewBox="0 0 160 244" xmlns="http://www.w3.org/2000/svg">${SHADOW}
<path d="M48 238 Q50 170 80 150 Q110 170 112 238Z" fill="#1f9e6e"/><path d="M50 228 Q80 234 110 228" stroke="#e8417a" stroke-width="8" fill="none"/><path d="M50 220 Q80 226 110 220" stroke="#ffd23f" stroke-width="2.5" fill="none"/>
<path d="M58 164 Q60 124 80 122 Q100 124 102 164Z" fill="#e8417a"/><path d="M58 132 L106 192 L98 198 L54 144Z" fill="#17845b"/><circle cx="72" cy="152" r="2" fill="#ffd23f"/><circle cx="84" cy="166" r="2" fill="#ffd23f"/><circle cx="94" cy="180" r="2" fill="#ffd23f"/>
<path d="M60 132 Q42 106 48 62" stroke="#8f5530" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M100 132 Q118 106 112 62" stroke="#8f5530" stroke-width="11" fill="none" stroke-linecap="round"/>
<circle cx="80" cy="66" r="31" fill="#1a1a1a"/><circle cx="80" cy="92" r="36" fill="#8f5530"/><path d="M45 86 Q48 56 80 54 Q112 56 115 86 Q104 66 80 66 Q56 66 45 86Z" fill="#1a1a1a"/>
<circle cx="112" cy="70" r="5" fill="#ff9a2e"/><circle cx="118" cy="78" r="5" fill="#fff"/><circle cx="113" cy="85" r="5" fill="#ff9a2e"/><circle cx="80" cy="74" r="3.5" fill="#d61f3a"/>
${eyes(90)}<path d="M80 96 Q75 106 80 108" stroke="#6e3e20" stroke-width="3" fill="none"/><circle cx="73" cy="104" r="2.4" fill="none" stroke="#e6b422" stroke-width="1.6"/>
<path d="M64 112 Q80 128 96 112Z" fill="#fff" stroke="#5a2a14" stroke-width="3" stroke-linejoin="round"/><circle cx="46" cy="102" r="3.5" fill="#e6b422"/><circle cx="114" cy="102" r="3.5" fill="#e6b422"/>
<ellipse cx="62" cy="30" rx="16" ry="6" fill="#a9c2cf" transform="rotate(-25 62 30)"/><path d="M47 38 L40 46 L44 32Z" fill="#a9c2cf"/><ellipse cx="96" cy="28" rx="16" ry="6" fill="#9fb8c8" transform="rotate(20 96 28)"/><path d="M110 36 L118 42 L115 28Z" fill="#9fb8c8"/><ellipse cx="80" cy="26" rx="15" ry="6" fill="#c0d3dd"/>
<path d="M38 56 L122 56 L113 32 L47 32Z" fill="#c98b3c"/><path d="M42 44 H118" stroke="#a06a28" stroke-width="2.5"/></svg>` },
  { name: 'Uncle', svg: // susegad uncle: straw hat, flowered shirt, guitar, grey moustache
`<svg viewBox="0 0 160 244" xmlns="http://www.w3.org/2000/svg">${SHADOW}
<rect x="60" y="206" width="13" height="26" rx="5" fill="#c58a5a"/><rect x="88" y="206" width="13" height="26" rx="5" fill="#c58a5a"/><ellipse cx="66" cy="235" rx="13" ry="5" fill="#3a6fb0"/><ellipse cx="95" cy="235" rx="13" ry="5" fill="#3a6fb0"/>
<path d="M52 182 L108 182 L110 212 L84 212 L80 198 L76 212 L50 212Z" fill="#c9a66b"/>
<path d="M46 190 Q42 128 80 122 Q118 128 114 190Z" fill="#ff7a3d"/><g fill="#fff4b0"><circle cx="58" cy="146" r="5"/><circle cx="100" cy="140" r="5"/><circle cx="72" cy="176" r="5"/><circle cx="104" cy="174" r="5"/><circle cx="86" cy="150" r="4"/></g><g fill="#e8417a"><circle cx="58" cy="146" r="2"/><circle cx="100" cy="140" r="2"/><circle cx="72" cy="176" r="2"/><circle cx="104" cy="174" r="2"/></g>
<g transform="rotate(-32 80 160)"><rect x="92" y="153" width="62" height="9" rx="3" fill="#6b3b14"/><rect x="148" y="150" width="14" height="15" rx="3" fill="#4a2a0e"/><circle cx="66" cy="158" r="24" fill="#b5651d"/><circle cx="90" cy="158" r="17" fill="#b5651d"/><circle cx="82" cy="158" r="7" fill="#4a2a0e"/><rect x="54" y="151" width="5" height="14" fill="#4a2a0e"/></g>
<path d="M50 140 Q48 170 70 172" stroke="#c58a5a" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M110 140 Q124 128 118 112" stroke="#c58a5a" stroke-width="11" fill="none" stroke-linecap="round"/>
<circle cx="42" cy="88" r="8" fill="#b97d4d"/><circle cx="118" cy="88" r="8" fill="#b97d4d"/><circle cx="80" cy="86" r="38" fill="#c58a5a"/>
<path d="M60 88 Q66 82 72 88 M88 88 Q94 82 100 88" stroke="#222" stroke-width="3.5" fill="none" stroke-linecap="round"/><ellipse cx="80" cy="98" rx="8" ry="9" fill="#b0764a"/>
<path d="M58 110 Q70 102 80 108 Q90 102 102 110 Q92 116 80 112 Q68 116 58 110Z" fill="#d9d9d9"/><path d="M66 116 Q80 132 94 116" stroke="#5a2a14" stroke-width="3" fill="#fff"/>
<ellipse cx="80" cy="58" rx="56" ry="11" fill="#e8c66a"/><path d="M54 58 Q56 22 80 22 Q104 22 106 58Z" fill="#f0d27a"/><path d="M55 50 Q80 56 105 50 L106 58 Q80 63 54 58Z" fill="#d23b3b"/></svg>` },
];

// ---- the screen ----
let bar: HTMLElement | null = null, label: HTMLElement | null = null, tipT = 0;

export function showLoader() {
  const el = document.getElementById('loading'); if (!el) return;
  el.style.background = '';
  // pictures of the realistic ride (public/data/goa/load); ?load=drawn is the drawn beach town from before
  if (new URLSearchParams(location.search).get('load') !== 'drawn') {
    el.className = 'ld shots';
    el.innerHTML = '<div id="tease"></div><div class="ld-low"><div class="ld-title">Virtual Goa</div><div id="ldLabel" class="ld-label">Fetching the map of Goa…</div><div class="ld-track"><i id="ldBar"></i></div><div id="ldTip"></div><a class="advert" href="https://www.instagram.com/goabuilder/" target="_blank" rel="noopener"><ad-h>Do you want to</ad-h><ad-l><ad-i>🏪</ad-i>advertise your business</ad-l><ad-l><ad-i>📖</ad-i>post a story or a message</ad-l><ad-l><ad-i>📍</ad-i>share a place of interest?</ad-l><ad-b>DM us at @goabuilder</ad-b><ad-f>Free</ad-f></a></div>';
    bar = document.getElementById('ldBar'); label = document.getElementById('ldLabel');
    const line = document.getElementById('ldTip')!; let n = Math.floor(Math.random() * TIPS.length);
    const turn = () => { line.textContent = TIPS[n++ % TIPS.length][1]; };
    turn(); tipT = window.setInterval(turn, 5000);
    if (parent === window) { const t = document.createElement('script'); t.async = true; t.src = '/data/goa/load/tease.js'; document.head.append(t); }   // (inside the map the town loads out of sight: no pictures fetched)
    return;
  }
  el.className = 'ld';
  const gang = GANG.map((g, i) => `<div>${CARICATURES[i] ? `<img src="${CARICATURES[i]}" alt="${g.name}" decoding="async">` : g.svg}</div>`).join('');
  el.innerHTML = `
    <div class="ld-sun"></div>
    <div class="ld-birds">${BIRDS}</div>
    <div class="ld-sea"><i></i><i></i><i></i></div>
    <div class="ld-hill">${HILL}</div>
    <div class="ld-boat">${BOAT}</div>
    <div class="ld-town"></div>
    <div class="ld-sand"></div>
    <div class="ld-palm l">${palm(false)}</div>
    <div class="ld-palm r">${palm(true)}</div>
    <div class="ld-top">
      <div class="ld-title">Virtual Goa</div>
      <div class="ld-sub">FROM PERNEM TO CANACONA</div>
      <div class="ld-panel"><div>
        <div class="ld-track"><i id="ldBar"></i></div>
        <div id="ldLabel" class="ld-label">Fetching the map of Goa…</div>
      </div></div>
    </div>
    <div class="ld-gang">${gang}</div>
    <div id="ldTip" class="ld-bubble"></div>`;
  const wave = svgUrl(WAVE);
  el.querySelectorAll<HTMLElement>('.ld-sea i').forEach(w => { w.style.backgroundImage = wave; });
  (el.querySelector('.ld-town') as HTMLElement).style.backgroundImage = svgUrl(townTile());
  bar = document.getElementById('ldBar'); label = document.getElementById('ldLabel');
  const tip = document.getElementById('ldTip')!, people = [...el.querySelectorAll<HTMLElement>('.ld-gang > div')];
  let i = Math.floor(Math.random() * TIPS.length);
  const next = () => {
    const [who, line] = TIPS[i++ % TIPS.length];
    people.forEach((p, k) => p.classList.toggle('talk', k === who));
    tip.style.setProperty('--tail', `${(who + .5) / GANG.length * 100}%`);
    tip.innerHTML = `<b>${GANG[who].name}:</b> `; tip.append(line);
  };
  next(); tipT = window.setInterval(next, 3500);
}

/** How long each loading step took (for tuning): [label, ms since the page started]. */
export const loadTimes: [string, number][] = [];
/** Move the bar (0 to 100) and say what is happening; gives the page a moment to draw it before the next heavy step. */
export async function loaderStep(pct: number, text?: string) {
  loadTimes.push([text ?? String(pct), Math.round(performance.now())]); (window as unknown as { loadTimes: unknown }).loadTimes = loadTimes;
  tellLoad(pct); if (bar) bar.style.width = `${Math.max(2, Math.min(100, pct))}%`;
  if (text && label) label.textContent = text;
  // a frame to draw the bar; but never wait on it (a tab in the background draws no frames, and would never load)
  await new Promise<void>(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 50); });
}

/** Just the bar (while downloading: no pause). */
export function loaderBar(pct: number) { tellLoad(pct); if (bar) bar.style.width = `${Math.max(2, Math.min(100, pct))}%`; }

export function hideLoader() {
  clearInterval(tipT);
  const el = document.getElementById('loading'); if (!el) return;
  el.style.transition = 'opacity .5s'; el.style.opacity = '0'; el.style.pointerEvents = 'none';
  setTimeout(() => el.remove(), 550);
}
