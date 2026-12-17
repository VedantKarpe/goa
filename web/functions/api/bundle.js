// GET /api/bundle -> everything the game reads, in one answer (one request per game start, not ten):
//   { v, day, themes: { <theme>: <the theme file's shape> }, events, stories, businesses }
import { serve } from './_public.js';
import { reads } from '../_lib/records.js';

export const onRequest = serve((db) => reads.bundle(db));
