// GET /api/contacts[?place=<place id>] -> public contacts: only what a place or business publishes itself
// (official phone, WhatsApp, email, website, Instagram, opening hours)
import { serve } from './_public.js';
import { reads } from '../_lib/records.js';

export const onRequest = serve((db, url) => reads.contacts(db, url.searchParams.get('place')));
