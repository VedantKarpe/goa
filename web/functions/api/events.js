// GET /api/events        -> events.json's shape, only those not yet over (in Goa's time): past ones drop out by themselves
// GET /api/events?all=1  -> every event, past ones too
import { serve, event, goaToday } from './_public.js';

export const onRequest = serve(async (db, url) => {
  const all = url.searchParams.has('all');
  const q = all ? db.prepare('SELECT * FROM events ORDER BY sort') : db.prepare('SELECT * FROM events WHERE date_to >= ? ORDER BY sort').bind(goaToday());
  return (await q.all()).results.map(event);
});
