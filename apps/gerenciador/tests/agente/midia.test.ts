// Vídeos de criadores no gerenciador: a política de conteúdo deixa só o player oficial em frame e a referência
// estrita que o YouTube pede para tocar.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { criarEventos } from '../../src/agente/eventos'
import { criarLog } from '../../src/agente/log'
import { CSP, ORIGEM_SITE, criarServidor } from '../../src/agente/servidor'

function cabecalhos(porta: number, caminho: string): Promise<Record<string, string | string[] | undefined>> {
  return new Promise((ok, falha) => {
    const req = request({ host: '127.0.0.1', port: porta, path: caminho, headers: { host: `127.0.0.1:${porta}` } }, (res) => {
      res.resume()
      res.on('end', () => ok(res.headers))
    })
    req.on('error', falha)
    req.end()
  })
}

describe('política de conteúdo do gerenciador', () => {
  const ui = join(mkdtempSync(join(tmpdir(), 'sa-midia-')), 'interface')
  mkdirSync(ui, { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>janela</title>')
  const servidor = criarServidor({ porta: 0, token: 'x'.repeat(43), versao: '9.9.9', uiDir: ui, metodos: new Set(), chamar: async () => null, eventos: criarEventos(), log: criarLog({ dir: null }) })
  let porta = 0
  beforeAll(async () => {
    porta = await servidor.iniciar()
  })
  afterAll(() => servidor.parar())

  test('frames só do youtube-nocookie e do Instagram; a prévia vem do site', () => {
    const d = Object.fromEntries(CSP.split('; ').map((x) => [x.split(' ')[0], x.split(' ').slice(1)]))
    expect(d['frame-src']).toEqual(['https://www.youtube-nocookie.com', 'https://www.instagram.com'])
    expect(d['frame-ancestors']).toEqual(["'none'"])
    expect(d['img-src']).toContain(ORIGEM_SITE)
    expect(d['media-src']).toEqual(["'self'", ORIGEM_SITE])
    expect(d['script-src']).toEqual(["'self'"])
  })

  test('a janela manda só a origem como referência, e o YouTube consegue tocar', async () => {
    const h = await cabecalhos(porta, '/')
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(h['content-security-policy']).toBe(CSP)
    expect(h['x-frame-options']).toBe('DENY')
  })
})
