// GET /api/businesses -> businesses.json's shape: shacks, cafés and small shops with a listing, and their public contacts
import { serve, contact } from './_public.js';

export const onRequest = serve(async (db) => (await db.prepare("SELECT * FROM contacts WHERE kind = 'business' ORDER BY sort").all()).results.map(contact));
