import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    name: '@specialist-agent/web',
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/preparar.ts'],
    // The language comes from the system time zone and language: the tests run as in Brazil on any machine.
    env: { TZ: 'America/Sao_Paulo', LANG: 'pt_BR.UTF-8' },
    // Screens in jsdom take longer on a busy machine: the default 5 s limit kills tests that pass.
    testTimeout: 30000,
  },
})
