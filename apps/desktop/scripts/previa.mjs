#!/usr/bin/env node
// Gera uma página única (dist-previa/app-previa.html) com a janela do app em modo demonstração:
// dados de exemplo, código, estilos e fontes dentro do próprio HTML, para abrir em qualquer navegador.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(APP, 'dist-previa')
const BUILD = join(OUT, 'build')

await build({ configFile: join(APP, 'vite.demo.config.ts'), mode: 'previa', logLevel: 'warn' })

const assets = join(BUILD, 'assets')
const read = (ext) => readdirSync(assets).filter((f) => f.endsWith(ext)).map((f) => readFileSync(join(assets, f), 'utf8'))
const js = read('.js').join('\n').replace(/<\/script/gi, '<\\/script')
const css = read('.css').join('\n')
const html = readFileSync(join(BUILD, 'index.html'), 'utf8')
  .replace(/<script type="module"[^>]*src="[^"]*"[^>]*><\/script>/, () => `<script type="module">\n${js}\n</script>`)
  .replace(/<link rel="stylesheet"[^>]*href="[^"]*"[^>]*>/, () => `<style>\n${css}\n</style>`)
  .replace('<title>Specialist Agent</title>', '<title>Specialist Agent App</title>')

const file = join(OUT, 'app-previa.html')
writeFileSync(file, html)
rmSync(BUILD, { recursive: true, force: true })
console.log(`Prévia do app: ${file} (${Math.round(html.length / 1024)} KB)`)
