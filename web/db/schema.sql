-- Virtual Goa's public data: places, events, stories and public contacts. PUBLIC DATA ONLY.
-- Nothing about players is ever stored here: no accounts, no progress, no names, no positions. Player progress
-- stays in each player's own browser (localStorage). The game only reads this database (functions/api/*), never writes;
-- only the owner (the admin page) and the agents they allow (a service token) write, through functions/api/admin, behind
-- Cloudflare Access.
--
-- Each table keeps the fields the API filters or sorts on as columns; anything else a record carries goes in
-- `extra` (JSON), so a record comes back out exactly as it went in (the game's files and the API give the same shape).

-- Players' accuracy reports live in reports.sql, which is never dropped here: reloading this never loses them.
-- (children first, so a re-run never trips over the links between tables)
DROP TABLE IF EXISTS changes;
DROP TABLE IF EXISTS contacts;
DROP TABLE IF EXISTS stories;
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS places;
DROP TABLE IF EXISTS themes;

CREATE TABLE themes (
  theme   TEXT PRIMARY KEY,          -- beaches, faith, forts, markets, museums, temples, water
  title   TEXT NOT NULL,
  icon    TEXT NOT NULL DEFAULT '',
  credit  TEXT NOT NULL DEFAULT '',  -- data credit shown with the theme (e.g. OpenStreetMap contributors)
  sort    INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  deleted_at TEXT                    -- soft delete: set = hidden from the game; clear it to bring the record back
);

CREATE TABLE places (
  id      TEXT PRIMARY KEY,
  theme   TEXT NOT NULL REFERENCES themes(theme),
  name    TEXT NOT NULL,             -- the name the game shows (a plain "museum of ..." until the museum agrees)
  kind    TEXT NOT NULL DEFAULT '',
  taluka  TEXT NOT NULL DEFAULT '',  -- one of Goa's 12, from the point and the taluka boundaries (the game's own "where" label is in extra)
  map     TEXT DEFAULT '',           -- the game piece it stands in ('' or NULL: none of the pieces)
  lat     REAL NOT NULL,
  lon     REAL NOT NULL,
  r       REAL NOT NULL DEFAULT 40,  -- metres: how near counts as "found"
  line    TEXT NOT NULL DEFAULT '',
  facts   TEXT NOT NULL DEFAULT '[]', -- JSON array of strings
  -- partners (museums first): once a place agrees to be named, partner = 1 and its own name and credit show
  partner      INTEGER NOT NULL DEFAULT 0,
  partner_name TEXT NOT NULL DEFAULT '',
  credit       TEXT NOT NULL DEFAULT '',
  sort    INTEGER NOT NULL DEFAULT 0,
  extra   TEXT NOT NULL DEFAULT '{}',
  changed INTEGER NOT NULL DEFAULT 0,   -- 1: edited in the admin since the static files were last baked (the game gets it from the API)
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  deleted_at TEXT                    -- soft delete: set = hidden from the game; clear it to bring the record back
);
CREATE INDEX places_theme ON places(theme, sort);
CREATE INDEX places_taluka ON places(taluka);
CREATE INDEX places_changed ON places(changed);   -- (the game's bundle reads only the edited places: a few rows, not all of them)

CREATE TABLE events (
  id        TEXT PRIMARY KEY,
  type      TEXT NOT NULL DEFAULT 'event',
  title     TEXT NOT NULL,
  date_from TEXT NOT NULL,           -- YYYY-MM-DD
  date_to   TEXT NOT NULL,           -- YYYY-MM-DD: after this day it drops out of "What's on"
  lat       REAL,
  lon       REAL,
  sort      INTEGER NOT NULL DEFAULT 0,
  extra     TEXT NOT NULL DEFAULT '{}',   -- where, place, blurb, url, sample ...
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  deleted_at TEXT                    -- soft delete: set = hidden from the game; clear it to bring the record back
);
CREATE INDEX events_to ON events(date_to);

CREATE TABLE stories (
  id      TEXT PRIMARY KEY,
  title   TEXT NOT NULL,
  place   TEXT NOT NULL DEFAULT '',
  lat     REAL,
  lon     REAL,
  sort    INTEGER NOT NULL DEFAULT 0,
  extra   TEXT NOT NULL DEFAULT '{}',     -- where, by, blurb, text ...
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  deleted_at TEXT                    -- soft delete: set = hidden from the game; clear it to bring the record back
);

-- Public contacts: only what a business or place publishes itself (official phone, WhatsApp, email, website,
-- Instagram, opening hours). Business listings (shacks, cafés, small shops) live here; so can a museum's or a
-- place's official contact, linked by place_id.
CREATE TABLE contacts (
  id        TEXT PRIMARY KEY,
  kind      TEXT NOT NULL DEFAULT 'business',   -- business | place
  place_id  TEXT REFERENCES places(id),          -- for a place's official contact
  title     TEXT NOT NULL,
  phone     TEXT,
  whatsapp  TEXT,
  email     TEXT,
  website   TEXT,
  instagram TEXT,
  hours     TEXT,
  sort      INTEGER NOT NULL DEFAULT 0,
  extra     TEXT NOT NULL DEFAULT '{}',           -- where, beach, blurb, speciality, pitch, price, photos ...
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  deleted_at TEXT                    -- soft delete: set = hidden from the game; clear it to bring the record back
);
CREATE INDEX contacts_kind ON contacts(kind, sort);

-- Every change made through the admin page or the admin API: who (an admin's email, or an agent's service token
-- name), what, when, and the record before and after, so any change, an agent's included, can be undone. Never deleted.
CREATE TABLE changes (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  who     TEXT NOT NULL,
  action  TEXT NOT NULL,                 -- create | update | delete | restore | undo
  tbl     TEXT NOT NULL,
  rid     TEXT NOT NULL,
  before  TEXT,                          -- the whole row as it was (JSON), null when created
  after   TEXT,                          -- the whole row as it is now (JSON)
  note    TEXT NOT NULL DEFAULT ''
);
CREATE INDEX changes_rec ON changes(tbl, rid, id);
