#!/usr/bin/env node
// Copia para dentro do app o que vem do projeto principal: CLI, catálogo, feed de anúncios e fontes.
// Rode antes de abrir ou empacotar o app (os scripts do package.json já fazem isso).
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = join(APP, '..', '..')
const CORE = join(APP, 'core')

rmSync(CORE, { recursive: true, force: true })
mkdirSync(join(CORE, 'catalog'), { recursive: true })
cpSync(join(ROOT, 'packages', 'cli', 'src'), join(CORE, 'cli'), { recursive: true, filter: (p) => !p.endsWith('main.mjs') })
cpSync(join(ROOT, 'catalog', 'catalog.json'), join(CORE, 'catalog', 'catalog.json'))
writeFileSync(join(CORE, 'package.json'), JSON.stringify({ type: 'module', private: true }, null, 2) + '\n')

// Feed de anúncios e patrocínios: o do site, se o build já gerou; senão, um feed vazio.
const feed = join(ROOT, 'site', 'app.json')
if (existsSync(feed)) cpSync(feed, join(CORE, 'app.json'))
else {
  const cfg = JSON.parse(readFileSync(join(ROOT, 'data', 'config.json'), 'utf8'))
  writeFileSync(join(CORE, 'app.json'), JSON.stringify({ versao: 1, geradoEm: new Date(0).toISOString(), app: cfg.app || {}, patrocinios: [], afiliados: {}, pro: {}, apoio: {}, anuncieEmail: '' }, null, 2) + '\n')
}

const fonts = join(ROOT, 'site', 'fonts')
const dest = join(APP, 'src', 'renderer', 'fonts')
rmSync(dest, { recursive: true, force: true })
cpSync(fonts, dest, { recursive: true })

const icon = join(APP, 'build', 'icon.png')
if (existsSync(icon)) cpSync(icon, join(APP, 'src', 'renderer', 'icon.png'))
console.log('App preparado: CLI, catálogo, feed e fontes copiados.')
