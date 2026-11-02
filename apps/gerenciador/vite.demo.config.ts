// A janela do gerenciador com dados de exemplo, sem agente (prévia, capturas de tela e testes).
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  root: resolve(import.meta.dirname, 'src/interface'),
  publicDir: false,
  base: './',
  plugins: [react()],
  resolve: { alias: { '@repo': resolve(import.meta.dirname, '../..') } },
  define: { __SA_DEMO__: 'true' },
  server: { port: 5199, strictPort: true },
  preview: { port: 5199, strictPort: true },
  build: {
    outDir: resolve(import.meta.dirname, mode === 'previa' ? 'dist-previa/build' : 'dist-demo'),
    emptyOutDir: true,
    // A prévia vira um arquivo só: fontes e código ficam dentro do HTML.
    ...(mode === 'previa' ? { assetsInlineLimit: () => true, cssCodeSplit: false, chunkSizeWarningLimit: 2000, rolldownOptions: { output: { inlineDynamicImports: true } } } : {}),
  },
}))
