import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Reading receipts on the phone (src/lib/ocr.ts) needs Tesseract's worker, engine and English
// data. They're served from Monetra at /ocr/ rather than a CDN, copied from node_modules: in dev
// straight from there, in a build into dist/ocr/. Only downloaded by someone who uses it.
const OCR_FILES: Record<string, string> = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  // the engine in three builds; the phone fetches the one it supports
  'tesseract-core-relaxedsimd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
}
const ocrSource = (name: string) => path.resolve(import.meta.dirname, 'node_modules', OCR_FILES[name])

function ocrFiles(): Plugin {
  return {
    name: 'monetra-ocr-files',
    configureServer(server) {
      server.middlewares.use('/ocr/', (req, res, next) => {
        const name = (req.url ?? '').replace(/^\//, '').split('?')[0]
        if (!Object.hasOwn(OCR_FILES, name)) return next()
        res.setHeader('content-type', name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
        fs.createReadStream(ocrSource(name)).pipe(res)
      })
    },
    generateBundle() {
      for (const name of Object.keys(OCR_FILES)) {
        this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: fs.readFileSync(ocrSource(name)) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    ocrFiles(),
    // Service worker: keeps the app on the device (opens instantly, works offline) and keeps the
    // last-loaded copy of your data for when there is no signal. Not active in `npm run dev`.
    VitePWA({
      registerType: 'prompt', // a toast offers "Reload" when a new version is deployed
      injectRegister: false, // registered in src/lib/pwa.ts
      manifest: false, // we keep our own public/manifest.webmanifest
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,woff2}'],
        // the receipt-reading engine is ~7 MB and rarely needed: fetched only when used
        globIgnores: ['ocr/**'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        // shows bill and budget reminders and opens the app when one is tapped (src/lib/push.ts)
        importScripts: ['push-sw.js'],
        runtimeCaching: [
          {
            // Database reads: fresh from the network, the last copy when offline or very slow.
            // Sign-in (/auth/v1) is never cached, and the copy is deleted on sign-out (src/lib/pwa.ts).
            urlPattern: /^https:\/\/[a-z0-9-]+\.supabase\.co\/rest\/v1\//,
            method: 'GET',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'monetra-data',
              networkTimeoutSeconds: 6,
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
              matchOptions: { ignoreVary: true },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  build: {
    rolldownOptions: {
      output: {
        // Libraries that rarely change get their own files, so an app update only
        // re-downloads Monetra's own code; the browser keeps these cached
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/ },
            { name: 'vendor-supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'vendor-ui', test: /node_modules[\\/](radix-ui|@radix-ui|sonner|lucide-react|cn|class-variance-authority)[\\/]/ },
            {
              name: 'vendor-charts',
              test: /node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|@reduxjs|immer|reselect|react-redux|use-sync-external-store|decimal\.js-light|es-toolkit|eventemitter3|tiny-invariant)[\\/]/,
            },
          ],
        },
      },
    },
  },
})
