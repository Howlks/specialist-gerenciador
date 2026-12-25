// App tests: main process in Node and window components in jsdom.
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@repo': resolve(import.meta.dirname, '../..') } },
  define: { __SA_DEMO__: 'true', __SA_GOOGLE_CLIENT_ID__: '""', __SA_GOOGLE_SECRET__: '""', __SA_FEED__: 'null' },
  test: {
    name: '@specialist-agent/manager',
    root: resolve(import.meta.dirname),
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
    globalSetup: ['../../packages/core/test/no-real-ai.ts'],
    // The language comes from the system time zone and language: the tests run as in Brazil on any machine.
    env: { TZ: 'America/Sao_Paulo', LANG: 'pt_BR.UTF-8' },
    // The jsdom screens take longer on a busy machine: the default 5 s limit fails tests that pass.
    testTimeout: 30000,
    // global.css?raw keeps its text: a test checks the reduced motion rules (installed-screen.md R26). Other CSS stays empty.
    css: { include: [/styles\/global\.css\?raw$/], modules: { classNameStrategy: 'non-scoped' } },
  },
})
