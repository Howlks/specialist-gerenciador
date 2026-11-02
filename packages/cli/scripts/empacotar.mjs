#!/usr/bin/env node
// Gera o pacote specialist-agent (npm e Release do GitHub): o terminal e o agente local num arquivo só,
// as threads do agente, a janela do gerenciador (apps/gerenciador), os ícones e o catálogo.
//
//   dist/specialist-agent.mjs   terminal, conector MCP e o agente
//   dist/hw-worker.mjs          thread que lê a placa de vídeo
//   dist/usage-worker.mjs       thread que conta o uso das skills
//   dist/interface/             a janela (React), servida pelo agente em 127.0.0.1
//   dist/icones/                ícones dos atalhos
//   dist/catalog.json           o catálogo que vem junto
import { build } from 'esbuild'
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build as viteBuild } from 'vite'
import { montarFeedApp } from '../../../scripts/feed-app.mjs'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const RAIZ = join(PKG, '..', '..')
const GER = join(RAIZ, 'apps', 'gerenciador')
const DIST = join(PKG, 'dist')
const config = JSON.parse(readFileSync(join(RAIZ, 'data', 'config.json'), 'utf8'))

rmSync(DIST, { recursive: true, force: true })
mkdirSync(DIST, { recursive: true })

// A janela do gerenciador.
await viteBuild({ configFile: join(GER, 'vite.config.ts'), logLevel: 'warn', build: { outDir: join(DIST, 'interface'), emptyOutDir: true } })

// O terminal e o agente. Login com Google: o client ID vem do config; o segredo, só da variável de ambiente do build.
await build({
  entryPoints: {
    'specialist-agent': join(PKG, 'src', 'main.ts'),
    'hw-worker': join(GER, 'src', 'agente', 'workers', 'hw-worker.ts'),
    'usage-worker': join(GER, 'src', 'agente', 'workers', 'usage-worker.ts'),
  },
  outdir: DIST,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  legalComments: 'none',
  logLevel: 'warning',
  define: {
    __SA_GOOGLE_CLIENT_ID__: JSON.stringify(String(config.conta?.googleClientIdDesktop || '')),
    __SA_GOOGLE_SECRET__: JSON.stringify(String(process.env.SA_GOOGLE_DESKTOP_SECRET || '')),
    // Patrocínios e afiliados para o primeiro uso sem internet (o agente baixa o feed novo depois).
    __SA_FEED__: JSON.stringify(montarFeedApp({ config })),
  },
})

mkdirSync(join(DIST, 'icones'), { recursive: true })
for (const n of ['icone.png', 'icone.ico']) copyFileSync(join(GER, 'build', n), join(DIST, 'icones', n))
copyFileSync(join(RAIZ, 'catalog', 'catalog.json'), join(DIST, 'catalog.json'))
copyFileSync(join(RAIZ, 'LICENSE'), join(PKG, 'LICENSE'))
console.log('Pacote pronto em packages/cli/dist.')
