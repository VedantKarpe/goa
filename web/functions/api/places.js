// GET /api/places?theme=museums[&taluka=Bardez]  -> the theme file's shape: { theme, title, icon, credit, places: [...] }
// GET /api/places[?taluka=Bardez]                -> { places: [...] }, every theme, each place with its theme and taluka
//   (taluka: one of Goa's 12, worked out from the place's point; a place's own `where` is the game's label for it)
// GET /api/places?themes=1                       -> [{ theme, title, icon, credit, count }]
import { serve } from './_public.js';
import { reads } from '../_lib/records.js';

export const onRequest = serve(async (db, url) => {
  const theme = url.searchParams.get('theme'), taluka = url.searchParams.get('taluka');
  if (url.searchParams.has('themes')) return reads.themes(db);
  return theme ? reads.theme(db, theme, taluka) : reads.places(db, taluka);
});
