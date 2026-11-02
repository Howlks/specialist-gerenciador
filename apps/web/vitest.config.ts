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
    // O idioma sai do fuso e do idioma do sistema: os testes rodam como no Brasil em qualquer máquina.
    env: { TZ: 'America/Sao_Paulo', LANG: 'pt_BR.UTF-8' },
  },
})
