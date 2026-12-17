// GET /api/events        -> events.json's shape, only those not yet over (in Goa's time): past ones drop out by themselves
// GET /api/events?all=1  -> every event, past ones too
import { serve } from './_public.js';
import { reads } from '../_lib/records.js';

export const onRequest = serve((db, url) => reads.events(db, url.searchParams.has('all')));
