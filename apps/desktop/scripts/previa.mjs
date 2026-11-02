#!/usr/bin/env node
// Gera uma página única com a janela do app em modo demonstração, para a prévia no Claude.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const R = join(APP, 'src', 'renderer')
const read = (f) => readFileSync(join(R, f), 'utf8')
const safe = (s) => s.replace(/<\/script/gi, '<\\/script')
const catalog = readFileSync(join(APP, 'core', 'catalog', 'catalog.json'), 'utf8')
const json = JSON.stringify(JSON.parse(catalog)).replace(/</g, '\\u003c')

let html = read('index.html')
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '')
// A prévia é publicada como artifact: o Claude põe o esqueleto (doctype, head, body). Tira o nosso.
html = html.replace(/<!doctype html>\s*/i, '').replace(/<html[^>]*>\s*/i, '').replace(/<\/html>\s*/i, '').replace(/<head>\s*/i, '').replace(/<\/head>\s*/i, '').replace(/<body>\s*/i, '').replace(/<\/body>\s*/i, '')
html = html.replace(/<meta charset="utf-8">\s*/i, '').replace(/<meta name="viewport"[^>]*>\s*/i, '')
html = html.replace('<link rel="stylesheet" href="fonts/fonts.css">', '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Unbounded:wght@500;600;700&display=swap">')
html = html.replace('<link rel="stylesheet" href="app.css">', `<style>\n${read('app.css')}\n</style>`)
html = html.replace('<script src="i18n.js"></script>', `<script>\n${safe(read('i18n.js'))}\n</script>`)
html = html.replace('<script src="demo.js"></script>', `<script>\nwindow.SA_CATALOG = ${json};\n${safe(read('demo.js'))}\n</script>`)
html = html.replace('<script src="app.js"></script>', `<script>\n${safe(read('app.js'))}\n</script>`)
html = html.replace('<title>Specialist Agent</title>', '<title>Specialist Agent App</title>')
const out = join(APP, 'dist-previa', 'app-previa.html')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, html)
console.log('Prévia do app: ' + out + ' (' + Math.round(html.length / 1024) + ' KB)')
