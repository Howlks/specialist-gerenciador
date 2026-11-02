// Comando app: feed do site, onde o app fica, conferência do sha512 e download.
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { appCandidates, baixar, downloadDir, findInstalledApp, hashEsperado, instaladorPara, lerFeed, linkLoja, sha512DoYml, urlConfiavel } from '../src/app/manager.ts'

const REL = 'https://github.com/HerbertJulio/specialist-agent/releases/download/app-v1.0.0/'
const resposta = (corpo: string | Uint8Array, init: ResponseInit & { url?: string } = {}) => {
  const r = new Response(corpo, init)
  Object.defineProperty(r, 'url', { value: init.url || '' })
  return r
}

describe('app gerenciador', () => {
  it('só aceita instaladores das Releases do GitHub', () => {
    expect(urlConfiavel(REL + 'Specialist-Agent-Setup-1.0.0.exe')).toBe(true)
    expect(urlConfiavel('http://github.com/x/y/releases/download/a/b.exe')).toBe(false)
    expect(urlConfiavel('https://evil.example/releases/download/a/b.exe')).toBe(false)
    expect(urlConfiavel('https://github.com/x/y/archive/main.zip')).toBe(false)
  })

  it('lê o feed e descarta links estranhos', async () => {
    const f = (async () => resposta(JSON.stringify({ app: { versao: '1.0.0', downloads: { win: REL + 'a.exe', mac: 'https://evil.example/x.dmg', linux: '' }, loja: { windows: 'nada' } } }))) as unknown as typeof fetch
    expect(await lerFeed('https://site/app.json', f)).toEqual({ versao: '1.0.0', downloads: { win: REL + 'a.exe' }, lojaWindows: '' })
  })

  it('Windows pela Microsoft Store e Mac pelo tipo de chip', async () => {
    const corpo = { app: { versao: '3.1.0', downloads: { win: REL + 's.exe', mac: REL + 'm-arm64.dmg', macIntel: REL + 'm-x64.dmg' }, loja: { windows: '9nblggh4r315' } } }
    const feed = await lerFeed('https://site/app.json', (async () => resposta(JSON.stringify(corpo))) as unknown as typeof fetch)
    expect(feed.lojaWindows).toBe('9NBLGGH4R315')
    expect(linkLoja(feed.lojaWindows).app).toBe('ms-windows-store://pdp/?productid=9NBLGGH4R315')
    expect(instaladorPara(feed, 'mac', 'arm64')).toBe(REL + 'm-arm64.dmg')
    expect(instaladorPara(feed, 'mac', 'x64')).toBe(REL + 'm-x64.dmg')
    expect(instaladorPara(feed, 'win', 'x64')).toBe(REL + 's.exe')
  })

  it('acha o app instalado em cada sistema', () => {
    const fs = (existe: string[], lista: string[] = []) => ({ existsSync: (p: string) => existe.includes(p), readdirSync: () => lista }) as never
    const win = appCandidates('win', { LOCALAPPDATA: 'C:\\L' }, 'C:\\U')[0]!
    expect(findInstalledApp('win', { LOCALAPPDATA: 'C:\\L' }, 'C:\\U', fs([win]))).toBe(win)
    expect(findInstalledApp('mac', {}, '/Users/ana', fs(['/Applications/Specialist Agent.app']))).toBe('/Applications/Specialist Agent.app')
    const pasta = join('/home/ana', 'Applications')
    expect(findInstalledApp('linux', {}, '/home/ana', fs([pasta], ['outro.AppImage', 'Specialist-Agent-1.0.0-x86_64.AppImage', 'Specialist-Agent-1.1.0-x86_64.AppImage']))).toBe(join(pasta, 'Specialist-Agent-1.1.0-x86_64.AppImage'))
    expect(findInstalledApp('linux', {}, '/home/ana', fs([]))).toBeNull()
    expect(downloadDir('linux', '/home/ana', '/tmp')).toBe(join('/home/ana', 'Applications'))
    expect(downloadDir('win', 'C:\\U', 'C:\\T', () => false)).toBe('C:\\T')
  })

  it('lê o sha512 do latest.yml do electron-builder', async () => {
    const yml = `version: 1.0.0\nfiles:\n  - url: Specialist-Agent-Setup-1.0.0.exe\n    sha512: QUJD+/==\n    size: 3\npath: Specialist-Agent-Setup-1.0.0.exe\nsha512: QUJD+/==\nreleaseDate: '2026-11-02T00:00:00.000Z'\n`
    expect(sha512DoYml(yml, 'Specialist-Agent-Setup-1.0.0.exe')).toBe('QUJD+/==')
    expect(sha512DoYml(yml, 'outro.exe')).toBeNull()
    let pedido = ''
    const f = (async (u: string) => {
      pedido = u
      return resposta(yml)
    }) as unknown as typeof fetch
    expect(await hashEsperado(REL + 'Specialist-Agent-Setup-1.0.0.exe', 'win', f)).toBe('QUJD+/==')
    expect(pedido).toBe(REL + 'latest.yml')
  })

  it('baixa por https, confere o tamanho e calcula o sha512', async () => {
    const dados = new TextEncoder().encode('instalador de teste')
    const pasta = mkdtempSync(join(tmpdir(), 'sa-app-'))
    const destino = join(pasta, 'setup.exe')
    const ok = (async () => resposta(dados, { headers: { 'content-length': String(dados.length) }, url: REL + 'setup.exe' })) as unknown as typeof fetch
    const b = await baixar(REL + 'setup.exe', destino, { fetch: ok })
    expect(readFileSync(destino, 'utf8')).toBe('instalador de teste')
    expect(b.sha512).toBe(createHash('sha512').update(dados).digest('base64'))
    const cortado = (async () => resposta(dados, { headers: { 'content-length': '999' }, url: REL + 'x' })) as unknown as typeof fetch
    await expect(baixar(REL + 'x', join(pasta, 'x.exe'), { fetch: cortado })).rejects.toThrow('incompleto')
    expect(existsSync(join(pasta, 'x.exe.part'))).toBe(false)
    const http = (async () => resposta(dados, { url: 'http://mirror/x' })) as unknown as typeof fetch
    await expect(baixar(REL + 'x', join(pasta, 'y.exe'), { fetch: http })).rejects.toThrow('https')
  })
})
