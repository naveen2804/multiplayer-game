import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Listen on all interfaces so other devices on the same network can
    // open the app via this machine's LAN IP (e.g. http://192.168.1.20:5173).
    host: true,
    // Accept requests from tunnel hostnames (ngrok, cloudflared) in dev.
    allowedHosts: true,
  },
});
