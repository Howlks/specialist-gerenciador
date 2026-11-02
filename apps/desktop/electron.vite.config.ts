// Build do app: processo principal (com as threads de PC e de uso), preload e janela em React.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { montarFeedApp } from '../../scripts/feed-app.mjs'
import { cspPlugin } from './vite.shared'

// No monorepo o Electron fica em apps/desktop/node_modules; o electron-vite (na raiz) não o acharia sozinho.
const require = createRequire(import.meta.url)
process.env.ELECTRON_MAJOR_VER ||= String(require('electron/package.json').version).split('.')[0]
try {
  process.env.ELECTRON_EXEC_PATH ||= String(require('electron'))
} catch {
  // Sem o binário (CI com ELECTRON_SKIP_BINARY_DOWNLOAD): o build não precisa dele, só o dev e o preview.
}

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
        // .mjs: as threads rodam fora do .asar, longe do package.json que diz "type": "module".
        output: { entryFileNames: '[name].mjs', chunkFileNames: 'chunks/[name]-[hash].mjs' },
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
    build: { minify: true, modulePreload: { polyfill: false } },
  },
})
