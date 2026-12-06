# Satellite ground colours and railways

Satellite (Copernicus Sentinel-2 L2A true colour, 10 m; credit "Contains modified Copernicus Sentinel data"):

1. Find a clear dry-season date for the four tiles 43PCS, 43PCT, 43PDS, 43PDT (Earth Search STAC,
   `https://earth-search.aws.element84.com/v1/search`, collection `sentinel-2-l2a`, `eo:cloud_cover < 3`), save the
   items as `s2_items.json`, and set the date in `sat_mosaic.py` (`_20260207_`).
2. `python tools/sat_mosaic.py s2_items.json goa_s2.jpg` (reads only the Goa windows of the images; needs rasterio, pyproj)
3. `python tools/sat_pieces.py goa_s2.jpg web/public/data web/public/data/sat`

Railways (OpenStreetMap, ODbL): download `way[railway~"^(rail|narrow_gauge)$"]` and `node[railway~"^(station|halt)$"]`
over Goa with `out geom tags` (osm_rail.json), and station areas with `out center tags` (st2.json), then
`python tools/make_railways.py osm_rail.json st2.json web/public/data/railways.json`.
