// Creator videos in the manager: the content policy only allows the official player in a frame and the strict
// referrer that YouTube requires to play.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import catalogJson from '../../../../catalog/catalog.json'
import config from '../../../../data/config.json'
import { createEvents } from '../../src/agent/events'
import { createLog } from '../../src/agent/log'
import { CSP, SITE_ORIGIN, createLocalServer } from '../../src/agent/server'

function headers(port: number, route: string): Promise<Record<string, string | string[] | undefined>> {
  return new Promise((ok, failure) => {
    const req = request({ host: '127.0.0.1', port: port, path: route, headers: { host: `127.0.0.1:${port}` } }, (res) => {
      res.resume()
      res.on('end', () => ok(res.headers))
    })
    req.on('error', failure)
    req.end()
  })
}

describe('manager content policy', () => {
  const ui = join(mkdtempSync(join(tmpdir(), 'sa-midia-')), 'interface')
  mkdirSync(ui, { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>janela</title>')
  const server = createLocalServer({ porta: 0, token: 'x'.repeat(43), versao: '9.9.9', uiDir: ui, metodos: new Set(), chamar: async () => null, eventos: createEvents(), log: createLog({ dir: null }) })
  let port = 0
  beforeAll(async () => {
    port = await server.iniciar()
  })
  afterAll(() => server.parar())

  test('frames only from youtube-nocookie and Instagram; the preview comes from the site', () => {
    const d = Object.fromEntries(CSP.split('; ').map((x) => [x.split(' ')[0], x.split(' ').slice(1)]))
    expect(d['frame-src']).toEqual(['https://www.youtube-nocookie.com', 'https://www.instagram.com'])
    expect(d['frame-ancestors']).toEqual(["'none'"])
    expect(d['img-src']).toContain(SITE_ORIGIN)
    expect(d['media-src']).toEqual(["'self'", SITE_ORIGIN])
    expect(d['script-src']).toEqual(["'self'"])
  })

  test('the window sends only the origin as the referrer, and YouTube can play', async () => {
    const h = await headers(port, '/')
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(h['content-security-policy']).toBe(CSP)
    expect(h['x-frame-options']).toBe('DENY')
  })

  test('the content policy origin is the site of the catalog the agent ships (a domain change must move SITE_ORIGIN too)', () => {
    expect(new URL(config.marca.url).origin).toBe(SITE_ORIGIN)
    expect(new URL(catalogJson.site).origin).toBe(SITE_ORIGIN)
  })
})
