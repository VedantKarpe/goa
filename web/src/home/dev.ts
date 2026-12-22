// The dev view of the map home (?dev, only in development and in the test version): every place on the trail by how far
// it is built, instead of by what it is. What is built comes from the game's own data (status.json, tools/build_status.py);
// where the map lets you zoom all the way in is town.ts's own rule. Nothing here is loaded, or shown, without ?dev.
import { LAYERS, type Spot } from './spots';
import { json } from './ui';

export const DEV_VIEW = new URLSearchParams(location.search).has('dev')   // (not ui.ts's q: the two files load each other)
  && (import.meta.env.DEV || import.meta.env.MODE === 'trial');
/** id, chip, icon, colour, what it means: from finished to not started. */
const LEVELS: [string, string, string, string, string][] = [
  ['dev-ready', 'Ready', '✅', '#5fe08a', 'Made by hand, and you can zoom right in from the map.'],
  ['dev-open', 'Opens, still basic', '🔍', '#4fc3f7', 'You can zoom right in, but nobody has worked on this place yet.'],
  ['dev-shut', "Built, can't zoom in", '🔒', '#ffb340', 'Made by hand, but only Walk in or Fly there reaches it.'],
  ['dev-todo', 'Not worked on yet', '🚧', '#ff6b6b', 'Nobody has worked on this place yet, and the map cannot zoom right in.'],
];
type Status = Record<string, { hand?: string; form?: string }>;

/** The same places, sorted by how far they are built: the chips, the pins' colours and what the cards say. `opens`: can the map zoom into this spot? */
export async function devView(spots: Spot[], opens: (s: Spot) => boolean): Promise<Spot[]> {
  const st = await json<Status>('data/status.json'), mine = spots.filter(s => st[s.id]);
  LAYERS.splice(0, LAYERS.length, ['all', 'All places', '🗺️', '#ece4cf'], ...LEVELS.map(([id, label, icon, col]) => [id, label, icon, col] as [string, string, string, string]));
  return mine.map(s => {
    const { hand, form } = st[s.id], open = opens(s), l = LEVELS[hand ? (open ? 0 : 2) : open ? 1 : 3];
    const row = (ok: boolean, yes: string, no: string) => `${ok ? '✅' : '❌'} ${ok ? yes : no}`;
    return { ...s, layer: l[0], colour: l[3], rank: s.rank + (hand ? 6 : 0), line: l[4], facts: [], url: undefined, icon: s.icon, status: [
      row(open, 'Zooming in from the map opens it', 'Zooming in from the map stops at the flat map'),
      row(!!hand, hand ?? '', 'Nothing made by hand here'),
      row(!!hand || !!form, form ? `Its ${form} has the right kind of shape` : 'Has its own scene', 'Only land, water, roads and plain houses'),
    ] };
  });
}
/** The sheet's words: how many of each. */
export const devSum = (spots: Spot[]) => LEVELS.map(([id, label, icon]) => `${icon} <b>${spots.filter(s => s.layer === id).length}</b> ${label.toLowerCase()}`).join('<br>');
