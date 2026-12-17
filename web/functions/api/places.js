// GET /api/places?theme=museums[&taluka=Bardez]  -> the theme file's shape: { theme, title, icon, credit, places: [...] }
// GET /api/places[?taluka=Bardez]                -> { places: [...] }, every theme, each place with its theme and taluka
//   (taluka: one of Goa's 12, worked out from the place's point; a place's own `where` is the game's label for it)
// GET /api/places?themes=1                       -> [{ theme, title, icon, credit, count }]
import { serve, place } from './_public.js';

export const onRequest = serve(async (db, url) => {
  const theme = url.searchParams.get('theme'), taluka = url.searchParams.get('taluka');
  if (url.searchParams.has('themes')) return (await db.prepare('SELECT t.theme, t.title, t.icon, t.credit, COUNT(p.id) AS count FROM themes t LEFT JOIN places p ON p.theme = t.theme GROUP BY t.theme ORDER BY t.sort').all()).results;
  const where = [], args = [];
  if (theme) { where.push('theme = ?'); args.push(theme); }
  if (taluka) { where.push('taluka = ? COLLATE NOCASE'); args.push(taluka); }
  const rows = (await db.prepare(`SELECT * FROM places ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY theme, sort`).bind(...args).all()).results;
  if (!theme) return { places: rows.map(r => ({ ...place(r), theme: r.theme, taluka: r.taluka })) };
  const t = await db.prepare('SELECT theme, title, icon, credit FROM themes WHERE theme = ?').bind(theme).first();
  if (!t) throw new Error('no such theme');
  return { theme: t.theme, title: t.title, icon: t.icon, credit: t.credit, places: rows.map(place) };
});
