// GET /api/businesses -> businesses.json's shape: shacks, cafés and small shops with a listing, and their public contacts
import { serve } from './_public.js';
import { reads } from '../_lib/records.js';

export const onRequest = serve((db) => reads.businesses(db));
