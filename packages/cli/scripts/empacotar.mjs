#!/usr/bin/env node
// Gera o pacote do npm: um único arquivo em dist/ (com o núcleo dentro) e o catálogo ao lado.
import { build } from 'esbuild'
import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const RAIZ = join(PKG, '..', '..')
const DIST = join(PKG, 'dist')

rmSync(DIST, { recursive: true, force: true })
mkdirSync(DIST, { recursive: true })
await build({
  entryPoints: [join(PKG, 'src', 'main.ts')],
  outfile: join(DIST, 'specialist-agent.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  legalComments: 'none',
  logLevel: 'warning',
})
copyFileSync(join(RAIZ, 'catalog', 'catalog.json'), join(DIST, 'catalog.json'))
copyFileSync(join(RAIZ, 'LICENSE'), join(PKG, 'LICENSE'))
console.log('Pacote pronto em packages/cli/dist.')
