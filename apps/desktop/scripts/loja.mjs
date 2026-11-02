#!/usr/bin/env node
// Gera o pacote da Microsoft Store (.msix) com a identidade que o Partner Center dá ao reservar o nome.
// A identidade fica em data/config.json → app.loja. Sem ela, não faz nada e o app sai só com o instalador .exe.
// A loja assina o pacote depois da revisão: não precisa de certificado.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import builder from 'electron-builder'

const { build, Platform, Arch } = builder
const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const config = JSON.parse(readFileSync(join(APP, '..', '..', 'data', 'config.json'), 'utf8'))
const loja = (config.app && config.app.loja) || {}
const identidade = String(loja.identityName || '').trim()
const editor = String(loja.publisher || '').trim()
const nomeEditor = String(loja.publisherDisplayName || '').trim()

if (!identidade || !editor) {
  console.log('Microsoft Store ainda não configurada (data/config.json → app.loja). Nada a gerar.')
  process.exit(0)
}
if (!/^[A-Za-z0-9.-]{3,50}$/.test(identidade)) throw new Error('app.loja.identityName inválido: copie o "Package/Identity/Name" do Partner Center.')
if (!/^CN=/.test(editor)) throw new Error('app.loja.publisher inválido: copie o "Package/Identity/Publisher" do Partner Center (começa com CN=).')

await build({
  projectDir: APP,
  targets: Platform.WINDOWS.createTarget(['appx'], Arch.x64),
  publish: 'never',
  config: { appx: { identityName: identidade, publisher: editor, ...(nomeEditor ? { publisherDisplayName: nomeEditor } : {}) } },
})
console.log('Pacote da Microsoft Store pronto em apps/desktop/dist.')
