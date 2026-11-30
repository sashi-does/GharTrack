import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'GharTrack – Speak Your Dream Home into Reality',
        short_name: 'GharTrack',
        description: 'Voice-first home design and construction tracking in English, Hindi, Telugu, Tamil and Kannada.',
        start_url: '/app',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#fafafa',
        theme_color: '#09090b',
        lang: 'en-IN',
        categories: ['productivity', 'lifestyle', 'utilities'],
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Log a site update', url: '/app/timeline', icons: [{ src: '/pwa-192.png', sizes: '192x192' }] },
          { name: 'Design Studio', url: '/app/design', icons: [{ src: '/pwa-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/api/photos/'), handler: 'CacheFirst', options: { cacheName: 'site-photos', expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 60 } } },
          { urlPattern: ({ url }) => url.pathname.startsWith('/api/projects') && !url.pathname.includes('/entries'), method: 'GET', handler: 'NetworkFirst', options: { cacheName: 'projects', networkTimeoutSeconds: 4 } },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    port: 5173,
    host: true,
    proxy: { '/api': { target: process.env.API_URL || 'http://localhost:8787', changeOrigin: true } },
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: { three: ['three'], react: ['react', 'react-dom', 'react-router-dom'] } } },
  },
});
