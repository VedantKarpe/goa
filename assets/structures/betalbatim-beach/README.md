# Betalbatim beach

South Goa, between Majorda and Colva. In the game it is on piece `r-2c0`; the beach point (from
`web/src/areas/beachSpot.ts`) is 15.2932 N, 73.9077 E. Today the game builds it with the generic beach module
(`web/src/areas/beach.ts`): shacks, umbrellas, canoes.

## From the reference photos (Dec 2026, kept outside the repo)
- **The sand:** about 100 m of open sand from the water to a low dune. The map's own sand is only 20-80 m wide here,
  so `web/src/world/beachSand.ts` (`widenBeaches`) widens every sandy sea coast to 110 m before the ground is made
  (open sea only: the creek behind the beach is left alone).
- **The dune:** a low bank of beach creeper along the back of the sand (`duneGeo` in `trees.ts`).
- **The casuarinas:** one belt behind the dune, at least 120 m from the water. The tree is
  `assets/plants/casuarina` (one model, needle cards).
- **On the sand:** plain red and blue umbrellas over low blue wooden sunbeds, and white fibreglass boats drawn up
  among the dark wooden canoes (`areas/beach.ts`, the beaches in `B0`).

## To do
- Pull the OpenStreetMap features here (the beach road and parking, the shacks, the chapel) and decide which
  structures get their own model.
- Record the place's own people and a quest for it.
## Related
[[tambdi-surla-mahadev]]
