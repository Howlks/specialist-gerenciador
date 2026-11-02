// Testes do app: processo principal em Node e componentes da janela em jsdom.
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@repo': resolve(import.meta.dirname, '../..') } },
  define: { __SA_DEMO__: 'true', __SA_GOOGLE_CLIENT_ID__: '""', __SA_GOOGLE_SECRET__: '""', __SA_FEED__: 'null' },
  test: {
    root: resolve(import.meta.dirname),
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
})
