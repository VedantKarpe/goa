// GET /api/stories -> stories.json's shape: the places' and people's stories, pinned on the map
import { serve } from './_public.js';
import { reads } from '../_lib/records.js';

export const onRequest = serve((db) => reads.stories(db));
