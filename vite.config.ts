import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  // The supplied assets folder is named "Public"; reference it exactly so it also works on case-sensitive hosts.
  publicDir: 'Public',
  server: {
    port: 5173,
    // Forward API calls to the VIENTO API so the browser sees one origin: the refresh-token cookie stays
    // first-party (SameSite=Strict works) and no CORS preflight is needed in development.
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY_TARGET ?? 'https://localhost:7139', changeOrigin: true, secure: false },
      '/files': { target: process.env.VITE_API_PROXY_TARGET ?? 'https://localhost:7139', changeOrigin: true, secure: false },
    },
  },
})
