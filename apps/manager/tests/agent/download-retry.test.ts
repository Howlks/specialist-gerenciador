// The downloads of the manager that ask again (docs/specs/core/download-retry.md R6 to R9), against a real server on this machine.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { drop, half, hiccupServer, ok, status, type Answer, type HiccupServer } from '@specialist-agent/core/test/hiccup-server'
import { EMPTY_TIPS } from '@specialist-agent/core/community-tips'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { sha256 } from '../../src/agent/agent-package'
import { refreshFeed } from '../../src/agent/catalog'
import { refreshCommunity } from '../../src/agent/community'
import { createLog } from '../../src/agent/log'
import { SignatureError } from '../../src/agent/signing'
import { refreshTips } from '../../src/agent/tips'
import { createSelfUpdate } from '../../src/agent/update'
import type { AppUpdateState } from '../../src/shared/types'
import { createTgz } from './tgz'

const noLog = createLog({ dir: null })
let dir = ''
let server: HiccupServer
const serve = async (answers: Answer[] | Record<string, Answer[]>) => (server = await hiccupServer(answers))
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sa-retry-'))
})
afterEach(async () => {
  await server.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('the files of the site', () => {
  const at = new Date(Date.now() - 60_000).toISOString()
  const site = 'https://example.com'
  const files = {
    'app.json': { body: { version: 1, generatedAt: at }, get: (f: typeof fetch) => refreshFeed({ feedCache: join(dir, 'c') }, site, f) },
    'tips.json': { body: { ...EMPTY_TIPS, generatedAt: at }, get: (f: typeof fetch) => refreshTips({ tipsCache: join(dir, 'c') }, site, f) },
    'community.json': { body: { version: 1, generatedAt: at, packs: [], profiles: [] }, get: (f: typeof fetch) => refreshCommunity({ communityCache: join(dir, 'c') }, site, f) },
  }

  test.each(Object.entries(files))('%s: a hiccup is asked again; a 404 or three failures keep what was there, without an error', async (_, { body, get }) => {
    const text = JSON.stringify(body)
    await serve([status(503), half(text), ok(text)])
    expect(await get(server.fetch)).toMatchObject({ generatedAt: at })
    expect(server.asked).toHaveLength(3)
    expect(readdirSync(dir)).toEqual(['c'])
    rmSync(join(dir, 'c'))
    for (const [answers, asked] of [[[status(404), ok(text)], 1], [[status(503)], 3]] as const) {
      await server.close()
      await serve([...answers])
      expect(await get(server.fetch)).toBeNull()
      expect(server.asked).toHaveLength(asked)
      expect(readdirSync(dir)).toEqual([])
    }
  }, 20_000)
})

describe('the update', () => {
  const pkg = createTgz({ 'package/dist/specialist-agent.mjs': 'export {}', 'package/package.json': '{"version":"9.9.9"}' })
  const tgz = '/Howlks/specialist-gerenciador/releases/download/v9.9.9/specialist-agent-9.9.9.tgz'
  const feed = ok(JSON.stringify({ app: { version: '9.9.9', agent: { url: `https://github.com${tgz}`, sha256: sha256(pkg) } } }))
  /** One check and one download; the states the window got. */
  async function update(answers: Record<string, Answer[]>, signature: () => Promise<void> = async () => undefined) {
    await serve(answers)
    const states: AppUpdateState[] = []
    const u = createSelfUpdate({ version: '1.0.0', dir, auto: () => false, fetch: server.fetch, emit: (s) => states.push(s), log: noLog, restart: () => undefined, signature })
    await u.check()
    return { last: await u.download(), states, packages: server.asked.filter((a) => a.endsWith('.tgz')).length }
  }

  test('a hiccup in the feed and in the package does not stop it, and what a failed try read is dropped', async () => {
    const { last, states, packages } = await update({ '/app.json': [status(504), feed], [tgz]: [half(pkg), status(502), ok(pkg)] })
    expect(last).toMatchObject({ status: 'ready', version: '9.9.9' })
    expect(packages).toBe(3)
    expect(readFileSync(join(dir, 'versions', '9.9.9', 'dist', 'specialist-agent.mjs'), 'utf8')).toBe('export {}')
    // The bar goes back to the start with each try.
    expect(states.filter((s) => s.status === 'downloading' && s.percent === 0).length).toBeGreaterThanOrEqual(3)
  }, 20_000)

  test('no answer in the feed names no version; no answer in the package does, and leaves nothing on disk', async () => {
    expect((await update({ '/app.json': [drop] })).last).toMatchObject({ status: 'error', failure: 'no-answer', version: null })
    expect(server.asked).toHaveLength(3)
    await server.close()
    const { last, packages } = await update({ '/app.json': [feed], [tgz]: [status(503)] })
    expect(last).toMatchObject({ status: 'error', failure: 'no-answer', version: '9.9.9' })
    expect(packages).toBe(3)
    expect(existsSync(join(dir, 'versions', '9.9.9'))).toBe(false)
  }, 20_000)

  test('a wrong hash, a 403, a 404 and a signature that is refused are not asked again', async () => {
    const wrong = createTgz({ 'package/dist/specialist-agent.mjs': 'other' })
    for (const bad of [ok(wrong), status(403), status(404)]) {
      const { last, packages } = await update({ '/app.json': [feed], [tgz]: [bad, ok(pkg)] })
      expect(last).toMatchObject({ status: 'error', failure: 'download' })
      expect(packages).toBe(1)
      await server.close()
    }
    const { last, packages } = await update({ '/app.json': [feed], [tgz]: [status(503), ok(pkg)] }, async () => {
      throw new SignatureError('invalid', 'of another project')
    })
    expect(last).toMatchObject({ status: 'error', failure: 'signature' })
    expect(packages).toBe(2)
    expect(existsSync(join(dir, 'versions', '9.9.9'))).toBe(false)
  }, 20_000)
})
