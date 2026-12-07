import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  plugins: [react()],
  server: {
    port: 5173,
    // The API runs on its own port during development.
    proxy: { '/api': 'http://localhost:3000' },
    // shared/ lives outside web/.
    fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] },
  },
  // One bundle is fine for an internal dashboard; most of its size is the chart library.
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
