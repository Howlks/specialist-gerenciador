#!/usr/bin/env node
// Builds the specialist-agent package (npm and GitHub Release): the terminal and the local agent in a single file,
// the agent threads, the manager window (apps/gerenciador), the icons and the catalog.
//
//   dist/specialist-agent.mjs   terminal, MCP connector and the agent
//   dist/hw-worker.mjs          thread that reads the GPU
//   dist/usage-worker.mjs       thread that counts skill usage
//   dist/interface/             the window (React), served by the agent on 127.0.0.1
//   dist/icones/                shortcut icons
//   dist/catalog.json           the bundled catalog
//   dist/licencas/              the bundled licenses: OFL for the fonts, MIT for the window's React, CC BY for the catalog and the brand note
import { build } from 'esbuild'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build as viteBuild } from 'vite'
import { montarFeedApp } from '../../../scripts/feed-app.mjs'
import { proOwner } from '../src/pro/owner.ts'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = join(PKG, '..', '..')
const MANAGER = join(ROOT, 'apps', 'gerenciador')
const DIST = join(PKG, 'dist')
const config = JSON.parse(readFileSync(join(ROOT, 'data', 'config.json'), 'utf8'))

rmSync(DIST, { recursive: true, force: true })
mkdirSync(DIST, { recursive: true })

// The manager window.
await viteBuild({ configFile: join(MANAGER, 'vite.config.ts'), logLevel: 'warn', build: { outDir: join(DIST, 'interface'), emptyOutDir: true } })

// The terminal and the agent. Sign in with Google: the client ID comes from the config; the secret, only from the build environment variable.
await build({
  entryPoints: {
    'specialist-agent': join(PKG, 'src', 'main.ts'),
    'hw-worker': join(MANAGER, 'src', 'agente', 'workers', 'hw-worker.ts'),
    'usage-worker': join(MANAGER, 'src', 'agente', 'workers', 'usage-worker.ts'),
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
    // Pro only opens with pro.ligado = true; its repository lives in the sponsored account (apoio.githubSponsors).
    // Filling in Sponsors only to receive donations does not turn Pro on.
    __SA_SPONSORS__: JSON.stringify(proOwner(config)),
    // Affiliates, support and courses for the first use without internet (the agent downloads the new feed later).
    __SA_FEED__: JSON.stringify(montarFeedApp({ config })),
  },
})

mkdirSync(join(DIST, 'icones'), { recursive: true })
for (const n of ['icone.png', 'icone.ico']) copyFileSync(join(MANAGER, 'build', n), join(DIST, 'icones', n))
copyFileSync(join(ROOT, 'catalog', 'catalog.json'), join(DIST, 'catalog.json'))
copyFileSync(join(ROOT, 'LICENSE'), join(PKG, 'LICENSE'))
// The window carries the brand fonts (SIL OFL 1.1), which require the license text alongside; the catalog is CC BY 4.0.
const LICENSES = join(DIST, 'licencas')
const SOURCES = join(ROOT, 'packages', 'brand', 'fonts')
mkdirSync(LICENSES, { recursive: true })
const ofl = readdirSync(SOURCES).filter((n) => /^OFL-.+\.txt$/.test(n))
if (!ofl.length) throw new Error('faltam os arquivos OFL-*.txt das fontes em packages/brand/fonts')
for (const n of ofl) copyFileSync(join(SOURCES, n), join(LICENSES, n))
for (const n of ['LICENSE-CONTENT.md', 'BRAND.md']) copyFileSync(join(ROOT, n), join(LICENSES, n))
// The window carries the bundled React without the license comments: its MIT texts go in TERCEIROS.txt.
const THIRD_PARTY = ['react', 'react-dom', 'scheduler'].map((name) => {
  const folder = join(ROOT, 'node_modules', name)
  const version = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).version
  return `${name} ${version}\n\n${readFileSync(join(folder, 'LICENSE'), 'utf8').trim()}\n`
})
writeFileSync(join(LICENSES, 'TERCEIROS.txt'), 'Bibliotecas de terceiros empacotadas na janela do gerenciador (dist/interface).\n\n' + THIRD_PARTY.join('\n---\n\n'))
console.log('Pacote pronto em packages/cli/dist.')
