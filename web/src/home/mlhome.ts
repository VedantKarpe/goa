// The map home drawn with MapLibre GL JS alone (?home=maplibre): a trial next to our own WebGL one (home.ts), to compare
// the look and the load. The map itself is mlmap.ts; the chips, cards and links are ui.ts. The button on top switches
// between our game map and the street map (&ml=street opens on it).
import { HomeUI, page, loadGrid, q } from './ui';
import { createMlMap } from './mlmap';

const timing: Record<string, number> = { start: Math.round(performance.now()) };
const { root, chips: chipsEl, sheet } = page('<div id="hml"></div><button id="hstyle" type="button"></button>');
const styleBtn = root.querySelector<HTMLButtonElement>('#hstyle')!;

(async () => {
  const grid = await loadGrid();
  const ui = new HomeUI(chipsEl, sheet, grid);
  const ml = await createMlMap({ container: root.querySelector<HTMLElement>('#hml')!, root, ui, grid, street: q.get('ml') === 'street', timing });
  (window as unknown as { vgHome: unknown }).vgHome = { timing, map: ml.map, settle: () => ml.settle() };
  ui.map = ml.side;

  const label = () => { styleBtn.textContent = ml.street ? '🎨 Game map' : '🗺️ Street map'; styleBtn.setAttribute('aria-label', ml.street ? 'Show the game map' : 'Show the street map'); };
  label();
  styleBtn.addEventListener('click', async () => {
    const u = new URL(location.href); if (!ml.street) u.searchParams.set('ml', 'street'); else u.searchParams.delete('ml'); history.replaceState(null, '', u);
    await ml.setStreet(!ml.street); label();
  });

  await ui.load();
  timing.spots = Math.round(performance.now());
  await ml.ready;
  ml.side.redraw(); ui.begin();
  if (!q.get('place') || !ui.picked) ml.map.flyTo({ ...ml.overviewCam(), duration: 2600, essential: true });   // the opening: from a turned, high view, settling over Goa
})();
