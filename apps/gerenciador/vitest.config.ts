// Testes do app: processo principal em Node e componentes da janela em jsdom.
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@repo': resolve(import.meta.dirname, '../..') } },
  define: { __SA_DEMO__: 'true', __SA_GOOGLE_CLIENT_ID__: '""', __SA_GOOGLE_SECRET__: '""', __SA_FEED__: 'null' },
  test: {
    name: '@specialist-agent/gerenciador',
    root: resolve(import.meta.dirname),
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
    // O idioma sai do fuso e do idioma do sistema: os testes rodam como no Brasil em qualquer máquina.
    env: { TZ: 'America/Sao_Paulo', LANG: 'pt_BR.UTF-8' },
    // As telas em jsdom demoram mais numa máquina ocupada: o limite padrão de 5 s derruba testes que passam.
    testTimeout: 30000,
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
})
