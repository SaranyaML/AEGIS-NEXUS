import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration for the AEGIS NEXUS frontend.
// CesiumJS static assets are copied to public/cesium by scripts/copy-cesium.js
// and located via window.CESIUM_BASE_URL (set in index.html).
export default defineConfig({
  plugins: [react()],
  build: {
    // The CesiumJS chunk (~4 MB) is lazy-loaded only on the 3D Earth page.
    chunkSizeWarningLimit: 5000,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
