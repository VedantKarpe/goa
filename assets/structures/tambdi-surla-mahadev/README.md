# Mahadev temple, Tambdi Surla

A 12th–13th century Kadamba temple of basalt in the Bhagwan Mahavir sanctuary (Sanguem/Dharbandora). It is Goa's
oldest temple still standing. Model: `tambdisurla` (about 12.5k triangles, 10 flat colours). In the game it is on
piece `r-1c2`.

## Measured
- **Where:** OpenStreetMap way 1209242185 gives the temple's outline. Its centre, 15.439049 N, 74.252560 E, is the
  model's origin.
- **Axis:** 21.9° north of east, from the long sides of the outline. The entrance is at the east end; the temple
  faces the rising sun.
- **Length:** about 13 m on the outline. The outline is rough: it gives the hall 5.9 m along the axis, but the photos
  show it about 1.5 times the sanctum's length, so the model's hall is 7.6 m.
- **Compound:** the lawn inside the railing comes from way 1209242187, and the gate from node 11203929335.

## Estimated from the photographs (no survey is published)
| Part | Model |
|---|---|
| Sanctum (garbhagriha) | 4.8 m square, plinth 1.0 m, walls to 3.4 m, cornice to 3.8 m |
| Tower (shikhara) | three tiers of slab courses with miniature shrines; top unfinished; 8.4 m to the top |
| Vestibule (antarala) | 1.7 m long, 3.5 m wide; the tower's front (sukanasa) above it with a niche and a face |
| Hall (mandapa) | 7.6 × 7.0 m, floor 0.92 m up; seat-back parapet; 6 columns down each side, 4 big ones inside; Nandi |
| Hall roof | low hipped slab roof, eaves out 0.55 m, ridge 1.05 m above the eaves, running back to the vestibule |
| Entrances | steps on the east, north and south |

The scale comes from a man sitting on the hall's ledge in the north-side photo. The columns are about as tall as the
plinth and parapet together.

## Stone colour
The stone has no texture. Its colour is painted onto each face in `build.py` (`paint()`) and exported as vertex
colours, which the game keeps (`web/src/world/models.ts`). The painting gives:
- each block its own shade
- pale lichen patches, more of them higher up and on the tops of the courses
- the monsoon's dark stain low on the plinth
- darker undersides

## Getting there
The motor road stops up the hill by the cold drink stall, about 230 m from the temple. From there you walk down to
the gate (the user's top view, Dec 2026). `walkOnly()` turns every road within 230 m into a footpath.

The map had a band of open grass through the site. `forestAround()` makes it forest within 300 m, as the top view
shows, and the lawn inside the railing is cleared again.

## Still differs from the photos
- **No carving:** the reliefs, the elephant-and-chain columns and the lotus ceiling are only blocks.
- **Tower:** the miniature shrines are now a little irregular (some worn, some tops gone), but they still follow
  a regular plan.
- **Hall roof:** the cracked, uneven slabs are suggested by darker patches only.
- **Check with a visitor:** these are guesses that someone on site should confirm.
  - the real height of the tower (8.4 m here)
  - the width of the sanctum
  - whether the north and south entrances sit in the middle of the hall

## In the game
- `web/src/areas/tambdisurla.ts`:
  - The model, loaded only near the temple.
  - The lawn, the white-posted railing, the hedges round the apron, and the three hero stones in their red bed.
  - Four people: Mr. Velip the caretaker, Savita with kokum sherbet at the gate, Anant the waterfall-trail guide,
    and Dr. Menezes the birdwatcher.
- `web/src/areas/tambdiSurlaSpot.ts`: where the temple stands. It keeps the map's plain block and the forest off
  the lawn.

## References
- **Photos:** the user's photos (Dec 2026) are an aerial from the south-east, the south side, a drone shot of the
  compound, a close-up of the tower, and the hall from the north in the monsoon. Put copies in `refs/`.
- **Wikipedia:** https://en.wikipedia.org/wiki/Mahadev_Temple,_Tambdi_Surla
- **Sahapedia:** https://map.sahapedia.org/article/Tambdi-Surla-Temple/1850
