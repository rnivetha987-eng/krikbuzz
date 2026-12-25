import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `npm run build` writes the app into ../server/public, which the Node server serves.
export default defineConfig({
  plugins: [react()],
  build: { outDir: '../server/public', emptyOutDir: true },
  server: { proxy: { '/api': 'http://localhost:3000', '/ws': { target: 'ws://localhost:3000', ws: true } } },
});
