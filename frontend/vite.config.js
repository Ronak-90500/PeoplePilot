
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: [
      'monsieur-haste-cheddar.ngrok-free.dev'
    ],
    proxy: {
      '/api': {
        target: loadEnv(mode, import.meta.dirname, 'VITE_').VITE_PROXY_TARGET || 'http://localhost:5050',
        changeOrigin: true,
      },
    },
  },
}));
