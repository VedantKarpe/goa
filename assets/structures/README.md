# 3D structures

One folder per real structure that gets its own model in the game (instead of a plain block from the map).

```
assets/structures/<slug>/
  build.py      the Blender script that builds the model from scratch (the source of truth: edit this, not the .blend)
  <name>.blend  the last build, saved by build.py (to open and look at; regenerated on every export)
  README.md     where it is, what is measured and what is estimated, what still differs from the photos
  refs/         reference photos, on this computer only (git ignores the folder: this repo is public, the photos are not ours)
  renders/      the model next to the photos, and in the game, after each change
```

Build and export (writes `web/public/models/<name>.glb`):

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python assets/structures/<slug>/build.py -- --export
```

In the game, each structure is loaded only near it: the area module (`web/src/areas/<name>.ts`) calls
`loadModel('<name>')` from `web/src/world/models.ts`. A small `<name>Spot.ts` file tells `main.ts` where it stands,
so the map's plain block and the trees are kept off it.

The older Panjim landmarks (church, secretariat, Mahalaxmi ...) still live in `tools/blender_*.py`. They can move here
when each one is next reworked.

| Structure | Folder | In the game |
|---|---|---|
| Mahadev temple, Tambdi Surla | `tambdi-surla-mahadev/` | `?piece=r-1c2`, area `areas/tambdisurla.ts` |
