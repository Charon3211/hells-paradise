import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Base path: the repo name for GitHub Pages project sites.
 * CI passes PUBLIC_BASE=/&lt;repo-name&gt;; locally it defaults to /hells-paradise/.
 * Because the app uses HashRouter, any base works — only asset URLs are affected.
 */
const rawBase = process.env.PUBLIC_BASE ?? '/hells-paradise/';
const base = rawBase.startsWith('/') ? rawBase : `/${rawBase}`;
const withSlash = base.endsWith('/') ? base : `${base}/`;

export default defineConfig({
  base: withSlash,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['404.html', 'icons/apple-touch-icon.png', 'icons/splash-1290x2796.png', 'icons/splash-750x1334.png', 'icons/favicon.svg'],
      manifest: {
        name: "HELL'S PARADISE",
        short_name: "HELL'S",
        description: "V-TAPER TERMINAL — offline-first gym tracking. Log splits, chase PRs, rest like a villain.",
        id: '/hells-paradise/',
        start_url: withSlash,
        scope: withSlash,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: `${withSlash}icons/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: `${withSlash}icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: `${withSlash}icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/404\.html$/],
        cleanupOutdatedCaches: true,
        // Splash PNGs can be a few hundred KB; allow up to 4 MB per precached asset.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom', 'framer-motion', 'zustand'],
          'three-vendor': ['three', '@react-three/fiber', '@react-three/drei'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    css: false,
    restoreMocks: true,
  },
});
