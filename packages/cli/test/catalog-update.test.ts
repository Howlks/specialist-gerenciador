// --update and the site feed (core/catalog-validate-download.md R11, R23): from <site>/catalog.json the terminal also
// asks for <site>/app.json and keeps the catalog only when its sha256 matches; with SPECIALIST_CATALOG_URL it says the
// check is off. homedir() is a temp folder in this file, so the real ~/.specialist-agent is never written; fetch is a fake.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { removeTree, tempFolder } from './temp-folder.ts'

const state = vi.hoisted(() => ({ home: '' }))

vi.mock('node:os', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:os')>()
  const homedir = () => state.home
  return { ...real, default: { ...real, homedir }, homedir }
})

state.home = tempFolder('sa-cli-update-')
const { defaultBase, getCatalog } = await import('../src/context.ts')

const CATALOG_TEXT = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), 'utf8')
const SITE = (JSON.parse(CATALOG_TEXT) as { site: string }).site.replace(/\/+$/, '')
const CACHE = () => join(state.home, '.specialist-agent', 'catalog.json')
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex')

/** A fake site: the catalog text at catalog.json and `feed` at app.json; records each address asked for. */
function site(feed: unknown) {
  const asked: string[] = []
  const fetch = vi.fn(async (url: string) => {
    asked.push(String(url))
    return new Response(String(url).endsWith('/app.json') ? JSON.stringify(feed) : CATALOG_TEXT, { status: 200 })
  })
  vi.stubGlobal('fetch', fetch)
  return asked
}

async function update() {
  const log: string[] = []
  const res = await getCatalog({ update: true }, (line) => void log.push(line))
  return { res, log: log.join('\n') }
}

beforeAll(() => {
  // The guard for every test below: the terminal's home is the temp folder, or nothing here may run.
  if (defaultBase() !== join(state.home, 'SpecialistAgent')) throw new Error('homedir() is not the temp folder: the test would write the real cache')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  // Each test starts with no downloaded copy (the folder is the temp one, checked above).
  removeTree(CACHE())
})

describe('--update checks the catalog against the site feed (R11, R23)', () => {
  it('a catalog that does not match app.json is not kept, and the message says why', async () => {
    // Blank is not set: the address is the site's, so the check runs.
    vi.stubEnv('SPECIALIST_CATALOG_URL', '  ')
    for (const feed of [{ catalogo: { sha256: 'a'.repeat(64) } }, { versao: 1 }]) {
      const asked = site(feed)
      const { res, log } = await update()
      expect(asked).toEqual([`${SITE}/catalog.json`, `${SITE}/app.json`])
      expect(res.source).not.toBe('cache')
      expect(log).toContain('Não consegui atualizar o catálogo')
      expect(log).toMatch(/não bate com o sha256 do app\.json do site|não traz o sha256 do catálogo/)
      expect(log).toContain('O site pode estar no meio de uma publicação: tente de novo em 15 minutos.')
      expect(existsSync(CACHE())).toBe(false)
    }
  })

  it('a catalog that matches is saved, with no warning line', async () => {
    vi.stubEnv('SPECIALIST_CATALOG_URL', '')
    const asked = site({ catalogo: { sha256: sha256(CATALOG_TEXT) } })
    const { res, log } = await update()
    expect(asked).toEqual([`${SITE}/catalog.json`, `${SITE}/app.json`])
    expect(res.source).toBe('cache')
    expect(log).toContain('Catálogo atualizado')
    expect(log).not.toContain('SPECIALIST_CATALOG_URL')
    expect(readFileSync(CACHE(), 'utf8')).toBe(CATALOG_TEXT)
  })

  it('from the site, a catalog that points to another site is refused before the feed is asked for', async () => {
    vi.stubEnv('SPECIALIST_CATALOG_URL', '')
    const other = JSON.stringify({ ...JSON.parse(CATALOG_TEXT), site: 'https://outro.example' })
    const asked: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (asked.push(String(url)), new Response(String(url).endsWith('/app.json') ? JSON.stringify({ catalogo: { sha256: sha256(other) } }) : other))))
    const { res, log } = await update()
    expect(asked).toEqual([`${SITE}/catalog.json`])
    expect(res.source).not.toBe('cache')
    expect(log).toContain('aponta para outro site')
    // Only a hash error says the site may be publishing.
    expect(log).not.toContain('tente de novo em 15 minutos')
    expect(existsSync(CACHE())).toBe(false)
  })

  it('with SPECIALIST_CATALOG_URL the feed is not asked for, and a line before the download says so', async () => {
    vi.stubEnv('SPECIALIST_CATALOG_URL', 'https://catalog.example.test/catalog.json')
    const asked = site({ catalogo: { sha256: 'a'.repeat(64) } })
    const { res, log } = await update()
    expect(asked).toEqual(['https://catalog.example.test/catalog.json'])
    expect(res.source).toBe('cache')
    const warning = log.indexOf('Com SPECIALIST_CATALOG_URL, o catálogo baixado não é conferido com o app.json do site.')
    expect(warning).toBeGreaterThanOrEqual(0)
    expect(warning).toBeLessThan(log.indexOf('Baixando o catálogo de'))
  })
})
