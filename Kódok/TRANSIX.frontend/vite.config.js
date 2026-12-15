import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// A /api hívásokat a proxy továbbítja az Azure API-ra (CORS-gondok nélkül)
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': { target: 'https://transix-gaaucxdbehdzepdv.westus3-01.azurewebsites.net', changeOrigin: true, secure: true } } },
});
