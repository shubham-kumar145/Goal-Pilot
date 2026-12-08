import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// In dev, /api and /socket.io are proxied to the API on :4000 (same-origin cookies).
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@shared': path.resolve(__dirname, '../shared'), '@': path.resolve(__dirname, 'src') } },
  server: {
    port: 5173,
    fs: { allow: ['..'] },
    proxy: {
      // API_PROXY lets a second copy of the app (e.g. for end-to-end tests) talk to another API port.
      '/api': process.env.API_PROXY || 'http://localhost:4000',
      '/socket.io': { target: process.env.API_PROXY || 'http://localhost:4000', ws: true },
    },
  },
  build: { chunkSizeWarningLimit: 1200 },
});
