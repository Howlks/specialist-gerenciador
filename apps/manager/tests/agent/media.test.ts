// Creator videos in the manager: the content policy only allows the official player in a frame and the strict
// referrer that YouTube requires to play.
import { mkdirSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import catalogJson from '../../../../catalog/catalog.json'
import config from '../../../../data/config.json'
import { createEvents } from '../../src/agent/events'
import { createLog } from '../../src/agent/log'
import { THUMBNAIL_ORIGIN } from '@specialist-agent/core/media'
import { sanitizeFeed } from '../../src/agent/catalog'
import { CSP, SITE_ORIGIN, contentPolicy, createLocalServer } from '../../src/agent/server'
import { videoThumbnailsOn } from '../../src/shared/site'
import { tempFolder } from '../temp-folder'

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
  const ui = join(tempFolder('sa-midia-'), 'interface')
  mkdirSync(ui, { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>janela</title>')
  const server = createLocalServer({ port: 0, token: 'x'.repeat(43), version: '9.9.9', uiDir: ui, methods: new Set(), call: async () => null, events: createEvents(), log: createLog({ dir: null }) })
  let port = 0
  beforeAll(async () => {
    port = await server.start()
  })
  afterAll(() => server.stop())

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
    expect(new URL(config.brand.url).origin).toBe(SITE_ORIGIN)
    expect(new URL(catalogJson.site).origin).toBe(SITE_ORIGIN)
  })
})

describe('video thumbnails switch (drawer-and-media.md R27)', () => {
  const directives = (csp: string) => Object.fromEntries(csp.split('; ').map((x) => [x.split(' ')[0], x.split(' ').slice(1)]))
  const ui = join(tempFolder('sa-miniaturas-'), 'interface')
  mkdirSync(ui, { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>janela</title>')
  let on = false
  const server = createLocalServer({ port: 0, token: 'y'.repeat(43), version: '9.9.9', uiDir: ui, methods: new Set(), call: async () => null, events: createEvents(), log: createLog({ dir: null }), videoThumbnails: () => on })
  let port = 0
  beforeAll(async () => {
    port = await server.start()
  })
  afterAll(() => server.stop())

  test('off by default: i.ytimg.com is nowhere in the policy; on: only in img-src', () => {
    expect(CSP).toBe(contentPolicy(false))
    expect(CSP).not.toContain(THUMBNAIL_ORIGIN)
    const off = directives(contentPolicy(false))
    const wide = directives(contentPolicy(true))
    expect(wide['img-src']).toEqual([...off['img-src']!, THUMBNAIL_ORIGIN])
    for (const k of Object.keys(off)) if (k !== 'img-src') expect(wide[k], k).toEqual(off[k])
  })

  test('the window page follows the feed switch at each load', async () => {
    on = false
    expect((await headers(port, '/'))['content-security-policy']).toBe(contentPolicy(false))
    on = true
    expect((await headers(port, '/'))['content-security-policy']).toBe(contentPolicy(true))
    on = false
    expect((await headers(port, '/'))['content-security-policy']).not.toContain(THUMBNAIL_ORIGIN)
  })

  test('a server without the switch stays off; only true in the feed turns it on', () => {
    expect(videoThumbnailsOn(undefined)).toBe(false)
    expect(videoThumbnailsOn({})).toBe(false)
    for (const v of [false, 'true', 1, null]) expect(videoThumbnailsOn({ app: { videoThumbnails: v } }), String(v)).toBe(false)
    expect(videoThumbnailsOn({ app: { videoThumbnails: true } })).toBe(true)
    // The feed the agent keeps drops any other value, so the window and the policy read the same thing.
    expect(sanitizeFeed({ version: 1, app: { version: '3.4.0', videoThumbnails: 'sim' as unknown as boolean } }).app).toEqual({ version: '3.4.0' })
    expect(sanitizeFeed({ version: 1, app: { version: '3.4.0', videoThumbnails: true } }).app).toEqual({ version: '3.4.0', videoThumbnails: true })
  })
})
