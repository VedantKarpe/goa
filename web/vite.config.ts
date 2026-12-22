import { defineConfig } from 'vite';

// base './' so the built game runs from any folder (GitHub Pages, a phone app wrapper, a plain file server)
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
  // keep a ||= b as it is (every es2020 browser we target has it): lowering it broke MapLibre's minified code (the map home trial)
  esbuild: { supported: { 'logical-assignment': true } },
});
