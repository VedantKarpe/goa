// GET /api/contacts[?place=<place id>] -> public contacts: only what a place or business publishes itself
// (official phone, WhatsApp, email, website, Instagram, opening hours)
import { serve, contact } from './_public.js';

export const onRequest = serve(async (db, url) => {
  const p = url.searchParams.get('place');
  const q = p ? db.prepare('SELECT * FROM contacts WHERE place_id = ? ORDER BY sort').bind(p) : db.prepare('SELECT * FROM contacts ORDER BY kind, sort');
  return (await q.all()).results.map(contact);
});
