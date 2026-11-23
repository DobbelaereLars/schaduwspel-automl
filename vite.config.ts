import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev:https` start met een zelfgetekend certificaat, zodat je de camera
// ook op je gsm kan testen via het lokale netwerk (de camera vereist HTTPS).
export default defineConfig(({ mode }) => ({
  // Voor GitHub Pages: BASE_PATH=/schaduwspel-automl/ npm run build
  base: process.env.BASE_PATH ?? '/',
  build: {
    // TensorFlow.js + Teachable Machine (~900 kB) is een apart stuk dat pas laadt
    // als er een echt model in public/model/ staat.
    chunkSizeWarningLimit: 1000,
  },
  plugins: [
    ...(mode === 'https' ? [basicSsl()] : []),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon.svg', 'icons/logo.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Schaduwspel AutoML',
        short_name: 'Schaduwspel',
        description: 'Maak schaduwfiguren met je handen; je gsm herkent ze met een zelf getraind model.',
        lang: 'nl',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#14110f',
        theme_color: '#14110f',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Ook het model (model.json, metadata.json, weights.bin) wordt gecachet,
        // zodat het spel offline werkt nadat je het één keer geopend hebt.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json,bin}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
      },
    }),
  ],
}));
