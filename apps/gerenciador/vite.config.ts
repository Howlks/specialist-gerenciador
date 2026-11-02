// A janela do gerenciador: React gerado em dist/interface. Quem serve é o agente, em 127.0.0.1,
// e o navegador pode instalar como app (manifesto e service worker em src/interface/public).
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
