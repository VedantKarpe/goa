# "Does this look right?" — accuracy reports from players (17 Dec 2026)

Status: **live since 17 Dec 2026** (Turnstile widget "Virtual Goa reports", Managed). Players tell us when a place or building in the game doesn't match real Goa; the
reports become a fix list in the admin. Same rules as the rest of the backend (README.md): public data only, nothing
about who sent it, static files first, free tier only. No points or rewards for reporting.

## 1. What the player sees

**A. On a found Discover place's card** (it opens by itself when they reach the place, and from the trail list),
a row at the bottom:

    Does it look right?                 [👍]  [👎]

- 👍 → "Dev borem korum, patrao!" One tap, nothing else.
- 👎 → the place card closes and the report card (C) takes its spot.
- Ignoring it is fine. Once answered on a device it is not asked again for that place.

**B. "📍 Something off?"** in the ⋯ menu (phone) / bottom bar (desktop). Reports the spot where the player stands (the
camera always looks at the player) — for any building, road, beach or bridge, not just Discover places. The card says
"Where you are, near <town or beach>" — an area name from the game's own town list, never a business's name.

**C. The report card** (one screen, all optional except one reason):

    What's off?            (tap any)
    [ Shape ]  [ Height ]  [ Colour / style ]  [ Name ]
    [ Not here / wrong place ]  [ Something missing ]  [ Visit details or a link ]  [ Other ]

    Tell us more (optional)  ______________________  (200 characters)
    [✓] I live nearby / I know this place well

    [ Send ]                     Know OpenStreetMap? Fix it there too ↗

- The OpenStreetMap link opens osm.org's editor at that spot. The game is built from OSM, so a fix there reaches the
  game (and every other map) on the next rebuild.
- After sending: "Thanks, patrao — we'll take a look." No points, no stamps.

## 2. What's stored (D1, `goa-public`)

One new table, `reports`:

| column | what |
|---|---|
| `id`, `at` | number, time (UTC) |
| `place_id` | the Discover place's id, or empty for a "Something off here?" spot |
| `piece`, `x`, `z`, `lat`, `lon` | where (the spot the camera looked at) |
| `verdict` | `up` or `down` |
| `reasons` | e.g. `shape,height` |
| `note` | the player's words, emails and phone numbers stripped out before saving |
| `local` | 1 if "I know this place" was ticked |
| `look`, `view` | painted/real, street/top — so we can see what they saw |
| `status` | `new` → `fixing` → `fixed` / `not a problem` |
| `day_key` | see "spam" below |

**Not stored:** IP address, device id, account, cookies, browser. Reports can't be tied to a person.

## 3. Spam and abuse

- **Cloudflare Turnstile** (free, usually invisible) on every send; the function checks the token before saving.
- **One vote per place per device per day, max 20 reports a day.** The game keeps a random number in localStorage;
  the server saves only `sha256(that number + today's date)`, so a device can't be followed from one day to the next.
- Body capped at 2 KB; notes are only ever shown in the admin, as plain text, never in the game — so nothing a
  stranger types is published, and there's nothing to moderate in public.

## 4. API

- `POST /api/report` — public; Turnstile token + the fields above. 201, or a plain-language refusal.
- `GET /api/admin/reports?status=new` — grouped: by place, and by ~25 m spot for the rest. Each group: 👍 / 👎 counts
  (locals counted separately), top reasons, notes, newest first.
- `PUT /api/admin/reports/<group>` — set status for the whole group (logged in `changes`, undoable like everything).

## 5. The admin "Fix list" tab

    Mahalaxmi Temple, Panjim        👎 7 (5 locals)  👍 2     shape ×5, height ×3
      "it has a dome, not a flat roof" · "taller than this"            [Fly there] [OSM] [Fixing] [Fixed] [Not a problem]
    Spot near Miramar circle        👎 3                             not here ×3
      ...

Sorted by locals' 👎 first. **Fly there** opens the game at that spot in a new tab. Marking **Fixed** hides the
group until new 👎 arrive after the fix date.

## 6. "Checked by locals" (the payoff in the game)

When a place has 5 or more local 👍 and no open 👎, the bake script (`tools/bake_public_data.py`) marks it
`checked: true` in the static file and the place card shows "✓ Checked by locals". It's a fact about the place, not a
reward to the player. Counts themselves are not shown in the game.

## 7. Cost (free tier)

Each report = 1 function call + 1–2 row writes; Turnstile checks are free and unlimited. 10,000 reports a day would
use 10% of the free writes. The admin reads only when you open the Fix list. Nothing extra on game start.

## 8. Needs the owner (not code)

- Create a **Turnstile widget** in the Cloudflare dashboard (free): hostname `virtual-goa.pages.dev`, "Managed",
  then give us the **site key** (public) — the **secret key** goes in as a Cloudflare secret
  (`npx wrangler@4 pages secret put TURNSTILE_SECRET --project-name virtual-goa`), never in the code.

## 9. Files

- `db/reports.sql` — the table (never dropped by `schema.sql`, so reloading the places keeps the reports)
- `functions/api/report.js` — `POST /api/report`; `functions/api/admin/[[path]].js` — the Fix list and "checked by locals" on export
- `src/ui/report.ts` — the row, the card, Turnstile; `src/ui/discover.ts` and `src/main.ts` wire it in
- `public/admin/` — the Fix list tab
- Typing in any text box no longer walks or flies the player (`src/systems/input.ts`)

## 10. Build order (done)

1. Table + `POST /api/report` + Turnstile check (testable locally with Turnstile's test keys).
2. Chip A on Discover finds, then the report card C.
3. Admin Fix list.
4. "Something off here?" (B) with the minimap pin.
5. "Checked by locals" in the bake script and the place card.

Before/after shots of the chip and card on phone and desktop before deploying, as always.
