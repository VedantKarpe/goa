# Plants

One folder per kind of plant modelled in Blender, instead of drawn in code (`web/src/world/trees.ts`).

```
assets/plants/<name>/
  build.py   builds every variant at three detail levels and exports them (the source of truth)
```

Each build writes `web/public/models/<name>_v<k>_l<lod>.glb`: lod 2 is used up close, 1 some way off, 0 far away.
`web/src/world/models.ts` (`PLANTS`) loads them at start. `trees.ts` plants each tree as one of the variants, chosen
by where it stands. If the models don't load, the version drawn in code stands in.

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python assets/plants/<name>/build.py -- --export
```

| Plant | Variants | Where in the game |
|---|---|---|
| Casuarina (`casuarina/`) | 3 | the belt behind every beach, leaning inland (refs: `assets/structures/betalbatim-beach/refs`) |
