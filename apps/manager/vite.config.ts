// The manager window: React built into dist/interface. The agent serves it, on 127.0.0.1,
// and the browser can install it as an app (manifest and service worker in src/interface/public).
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: resolve(import.meta.dirname, 'src/interface'),
  publicDir: resolve(import.meta.dirname, 'src/interface/public'),
  base: '/',
  plugins: [react()],
  resolve: { alias: { '@repo': resolve(import.meta.dirname, '../..') } },
  define: { __SA_DEMO__: 'false' },
  build: {
    outDir: resolve(import.meta.dirname, 'dist/interface'),
    emptyOutDir: true,
    minify: true,
    modulePreload: { polyfill: false },
  },
})
