# Plants

One folder per kind of plant modelled in Blender, instead of drawn in code (`web/src/world/trees.ts`).

```
assets/plants/<name>/
  build.py   builds every variant at three detail levels and exports them (the source of truth)
```

Each build writes `web/public/models/<name>_v<k>_l<lod>.glb`: lod 2 is used up close, 1 some way off, 0 far away.
`web/src/world/models.ts` (`PLANTS`) loads them at start. If the models don't load, the version drawn in code stands in.

One model per plant is the rule: the game turns, sizes, tints and leans every copy, so a belt doesn't repeat, and one
model is one draw per map square. Fine foliage (needles, fronds) is cards cut out of a texture: a material named
`<x>_needles` is exported without its image, and the game loads `web/public/models/<x>_needles.webp` once for all the
detail levels.

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python assets/plants/<name>/build.py -- --export
```

| Plant | Model | Where in the game |
|---|---|---|
| Casuarina (`casuarina/`) | 1 (needle cards from `needles.py`) | the belt behind every beach (refs: `assets/structures/betalbatim-beach/refs`) |
