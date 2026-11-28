import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// MLOS_DESKTOP=1 → build per l'exe (Electron): niente service worker, output in dist-desktop/
const desktop = process.env.MLOS_DESKTOP === '1';

// base './' => deployabile in qualsiasi sottocartella (GitHub Pages, Netlify, NAS).
export default defineConfig({
  base: './',
  // ~165 KB gzip, tutto in cache offline: soglia alzata consapevolmente
  build: { chunkSizeWarningLimit: 700, outDir: desktop ? 'dist-desktop' : 'dist' },
  plugins: [
    react(),
    VitePWA({
      disable: desktop,
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.svg'],
      manifest: {
        name: 'Medical Learning OS',
        short_name: 'MedLearn',
        description: 'Formazione continua per MMG: skill tree, active recall, diario clinico.',
        lang: 'it',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0f1115',
        theme_color: '#0f1115',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
});
