-- "Does this look right?" — players' accuracy reports (db/REPORTS.md). Kept apart from schema.sql on purpose:
-- schema.sql drops and rebuilds the public data from the files; this file never drops anything, so reloading the
-- places never loses players' reports. Safe to run again:
--   npx wrangler@4 d1 execute goa-public --remote --file db/reports.sql
--
-- Nothing about the sender is stored: no IP, no account, no cookie, no device id. `day_key` is a hash of a random
-- number the game keeps on the device and today's date, so it changes every day and can't follow anyone.
CREATE TABLE IF NOT EXISTS reports (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  grp      TEXT NOT NULL,                  -- what it's about: 'p:<place id>', or 's:<lat>:<lon>' for a ~25 m spot
  place_id TEXT,                           -- a Discover place's id (no link to places: a report outlives a reload)
  label    TEXT NOT NULL DEFAULT '',       -- the place's name, or "Near <somewhere>" for a spot
  piece    TEXT NOT NULL DEFAULT '',       -- the game map it was sent from: '' Panjim, 'r2c3' a piece, else a day trip
  x REAL, z REAL,                          -- where on that map (to fly there from the admin)
  lat REAL NOT NULL, lon REAL NOT NULL,
  verdict  TEXT NOT NULL,                  -- up | down
  reasons  TEXT NOT NULL DEFAULT '',       -- shape,height,style,name,place,missing,details,other
  note     TEXT NOT NULL DEFAULT '',       -- the player's words; emails, phone numbers and links stripped before saving
  local    INTEGER NOT NULL DEFAULT 0,     -- "I know this place well"
  look     TEXT NOT NULL DEFAULT '',       -- paint | real
  view     TEXT NOT NULL DEFAULT '',       -- street | top | fly
  status   TEXT NOT NULL,                  -- a 👍: ok · a 👎: new -> fixing -> fixed | dismissed
  day_key  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_grp ON reports(grp, verdict, status);
CREATE INDEX IF NOT EXISTS reports_status ON reports(status, id);
CREATE INDEX IF NOT EXISTS reports_day ON reports(day_key, grp);
