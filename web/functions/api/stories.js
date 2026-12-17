// GET /api/stories -> stories.json's shape: the places' and people's stories, pinned on the map
import { serve, story } from './_public.js';

export const onRequest = serve(async (db) => (await db.prepare('SELECT * FROM stories ORDER BY sort').all()).results.map(story));
