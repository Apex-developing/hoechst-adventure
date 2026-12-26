import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['icons/app-icon.svg'],
      manifest: {
        name: 'Höchst adventure — помічник ДМ',
        short_name: 'Höchst: ДМ',
        description: 'Офлайн-панель ведучого для містичної пригоди у Frankfurt-Höchst.',
        lang: 'uk',
        start_url: '.',
        display: 'standalone',
        background_color: '#101916',
        theme_color: '#18221f',
        icons: [
          {
            src: 'icons/app-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,json,geojson,txt,webp,png,jpg,jpeg,woff,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
});
