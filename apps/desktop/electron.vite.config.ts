// Build do app: processo principal (com as threads de PC e de uso), preload e janela em React.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { montarFeedApp } from '../../scripts/feed-app.mjs'
import { cspPlugin } from './vite.shared'

const raiz = resolve(import.meta.dirname, '../..')
const config = JSON.parse(readFileSync(resolve(raiz, 'data/config.json'), 'utf8'))

// Login com Google: o client ID vem do data/config.json; o segredo, só da variável de ambiente do build.
const contaDefine = {
  __SA_GOOGLE_CLIENT_ID__: JSON.stringify(String(config.conta?.googleClientIdDesktop || '')),
  __SA_GOOGLE_SECRET__: JSON.stringify(String(process.env.SA_GOOGLE_DESKTOP_SECRET || '')),
  // Feed de patrocínios e downloads que vai junto com o app, para o primeiro uso sem internet.
  __SA_FEED__: JSON.stringify(montarFeedApp({ config })),
}

export default defineConfig({
  main: {
    define: contaDefine,
    build: {
      externalizeDeps: false,
      rolldownOptions: {
        input: {
          index: resolve(import.meta.dirname, 'src/main/index.ts'),
          'hw-worker': resolve(import.meta.dirname, 'src/main/workers/hw-worker.ts'),
          'usage-worker': resolve(import.meta.dirname, 'src/main/workers/usage-worker.ts'),
        },
      },
    },
  },
  preload: {
    build: {
      externalizeDeps: false,
      rolldownOptions: {
        input: { index: resolve(import.meta.dirname, 'src/preload/index.ts') },
        // Preload com sandbox só aceita CommonJS.
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    plugins: [react(), cspPlugin()],
    define: { __SA_DEMO__: 'false' },
    build: { modulePreload: { polyfill: false } },
  },
})
