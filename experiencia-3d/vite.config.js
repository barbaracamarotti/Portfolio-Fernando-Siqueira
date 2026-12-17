import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// a página inicial e uma por projeto
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        solar: resolve(import.meta.dirname, 'solar.html'),
        apto505: resolve(import.meta.dirname, '505.html'),
        dormitorio: resolve(import.meta.dirname, 'dormitorio.html'),
      },
    },
  },
});
