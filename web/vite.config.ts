import { defineConfig } from 'vite';

// base './' so the built game runs from any folder (GitHub Pages, a phone app wrapper, a plain file server)
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
  // on the test server, the live planes come straight from the feed (on the site, functions/api/planes.js relays them)
  server: { proxy: { '/api/planes': { target: 'https://api.adsb.lol', changeOrigin: true, rewrite: () => '/v2/lat/15.45/lon/73.95/dist/160' } } },
});
