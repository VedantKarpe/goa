# Mahadev temple, Tambdi Surla

A Kadamba temple of dark carved stone in the forest of the Bhagwan Mahavir sanctuary (Dharbandora), Goa's oldest temple
still standing. In the game it is on piece `r-1c2`. Model: `tambdisurla`, written by `build.py` (about 36,600 triangles,
1.6 MB, about 400 KB as it is sent: `tools`' `.glbz` copy, made when the site is built).

## What the boards at the temple say
The Archaeological Survey's boards give the 13th century, a tower of two tiers, a temple facing east with entrances on the
east, north and south, four carved pillars in the hall and a lotus in its ceiling.

**The stone is not settled:** one board says basalt, another chloritic schist. The game's words say only "dark stone".

## Measured
- **Where:** OpenStreetMap way 1209242185 gives the outline. Its centre, 15.439049 N, 74.252560 E, is the model's origin.
- **Axis:** 21.9° north of east, from the long sides of the outline.
- **Compound:** the lawn inside the railing is way 1209242187, the gate node 11203929335.
- **The way in:** the map's road from where the cars stop, over the stream and past the gate (`TS_WAY`).

## Estimated from the photographs (no survey is published)
| Part | Model |
|---|---|
| Sanctum | stepped plan, about 4.6 m deep, walls to 3.4 m |
| Tower | two tiers of uneven slab courses and a worn crown, 8.6 m to the top; carved panel in a niche on each side; sukanasa over the vestibule |
| Hall | 6.2 × 7 m, open, with a low carved seat wall; 12 turned columns on the seat, 4 big ones inside; lotus ceiling; Nandi |
| Hall roof | heavy overhanging roof of long uneven slabs, fanning at the corners |
| Entrances | steps on the east, north and south |
| Paving | pinkish slabs round the temple, inside the hedges |

## Round the temple
- `web/src/areas/tambdisurla.ts`: loads the model; the lawn, clipped hedges with openings, bed along the wall with round
  bushes, grey granite posts and dark railing, gate, the round bed of hero stones, crotons, people. The stone's grain,
  lichen and stains are drawn in its shader.
- `web/src/areas/tambdiPath.ts`: the cobbled way in, about 250 m: rounded tan and grey stones, a strip of red earth and a
  low laterite wall each side, weeping ashoka trees towards the gate, undergrowth.
- `web/src/areas/tambdiStream.ts`: the shallow stony stream.
- `web/src/areas/tambdiSurlaSpot.ts`: where it all stands; keeps the map's plain block away, and turns roads within 230 m
  into footpaths (the cars stop up the hill).
- `web/src/world/glen.ts`: the forest and its soft light, shared with the Tambdi Surla waterfall.

## Still differs from the photos
- The figures in the carved panels are suggested, not copied.
- Guesses someone on site should confirm: the tower's height, the sanctum's width, whether the north and south entrances
  are in the middle of the hall, and the width of the path (4.7 m of stones here).

## References
Photographs from Wikimedia Commons and from the user (Dec 2026), used to model from only; they are not in this repository.
Wikipedia: https://en.wikipedia.org/wiki/Mahadev_Temple,_Tambdi_Surla

The hills behind: the real ground is drawn 1.8 km out from the temple's lawn, forest painted on it past the last trees
(`HILL_FOREST` in `web/src/world/canopy.ts`), and cloud lies along the slopes (`web/src/areas/tambdiMist.ts`).
