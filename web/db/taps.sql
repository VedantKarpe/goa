-- How often each place is opened and its buttons tapped (functions/api/tap.js): one total per place, action and day.
-- That is all there is: no IP, no visitor or device id, no time of day, no order of taps. Kept apart from schema.sql on
-- purpose, like reports.sql: reloading the places never touches it. Safe to run again:
--   npx wrangler@4 d1 execute goa-public --remote --file db/taps.sql
CREATE TABLE IF NOT EXISTS taps (
  day    TEXT NOT NULL,      -- the day in Goa, 2026-12-24
  place  TEXT NOT NULL,      -- a place, event, story or pin on the map; '*' for the row that keeps the daily limit
  action TEXT NOT NULL,      -- open | info | walk | fly | share | link | call; with '*': rows (written that day)
  n      INTEGER NOT NULL,
  PRIMARY KEY (day, place, action)
) WITHOUT ROWID;
