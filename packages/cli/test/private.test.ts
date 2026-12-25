// specialist-agent private: the team's own Git repository, a real local one behind an https address (Git's insteadOf),
// in a fake home folder. Then what the terminal and the connector show, and what never leaves the computer.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { removeTree, tempFolder } from './temp-folder.ts'

const state = vi.hoisted(() => ({ home: '' }))
vi.mock('node:os', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:os')>()
  const homedir = () => state.home
  return { ...real, default: { ...real, homedir }, homedir }
})
state.home = tempFolder('sa-private-home-')
const execute = vi.hoisted(() => vi.fn((_plan: unknown) => ({ ok: [], manual: [], skipped: [], failed: [] })))
vi.mock('../src/install/execute.ts', () => ({ executePlan: execute }))

const { privateCatalog } = await import('../src/commands/private.ts')
const { USER_DIR, loadCliCatalog } = await import('../src/context.ts')
const { openController } = await import('../src/context-controller.ts')
const { run } = await import('../src/run.ts')
const { createTools } = await import('../src/mcp/tools.ts')
const { decodeCode } = await import('@specialist-agent/core/codes')
const { MAX_CATALOG_BYTES } = await import('@specialist-agent/core/catalog')

vi.setConfig({ testTimeout: 60_000 })
const URL_ = 'https://git.example.test/acme/catalog'
const DIR = () => join(USER_DIR, 'private-catalog')
const CLEAN = { GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.test', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.test' }
const PUBLIC = loadCliCatalog().publicCatalog.items.find((m) => m.kind === 'skill' && !m.deps.length)!.id
const GOOD = {
  version: 1,
  items: [{ id: 'acme-review', name: 'Acme review', repo: 'acme/review-skill', kind: 'skill', env: ['ccpc'], sub: 'Our rules', i: { t: 'skilldir', url: 'https://github.com/acme/review-skill', dir: 'acme-review' } }],
  packs: [{ id: 'acme-start', name: 'Acme start', mods: ['acme-review', PUBLIC] }, { id: 'acme-own', name: 'Acme own', mods: ['acme-review'] }],
}

let repo = ''
let out: string[] = []
const git = (...args: string[]) => {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env: { ...process.env, ...CLEAN } })
  if (r.status !== 0) throw new Error(r.stderr)
  return r.stdout.trim()
}
const commit = (content: unknown) => {
  writeFileSync(join(repo, 'catalog.json'), typeof content === 'string' ? content : JSON.stringify(content))
  git('add', '-A')
  git('commit', '-q', '-m', 'x', '--allow-empty')
}
/** Git reaches the local repository through the https address. */
const gitOptions = () => ({
  protocols: 'file',
  tempRoot: tempFolder('sa-private-tmp-'),
  env: { ...process.env, ...CLEAN, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.${pathToFileURL(repo).href}.insteadOf`, GIT_CONFIG_VALUE_0: URL_ },
})
const cmd = (args: string[], flags = {}, o = {}) => privateCatalog(args, flags, { git: gitOptions(), interactive: false, ...o })
const add = (flags = {}) => cmd(['add', URL_], { yes: true, ...flags })
const text = () => out.join('\n')

beforeAll(() => {
  if (!USER_DIR.startsWith(state.home)) throw new Error('homedir() is not the temp folder')
})
beforeEach(() => {
  vi.stubEnv('SA_LANG', 'en')
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network in this test'))))
  repo = tempFolder('sa-private-repo-')
  git('init', '-q')
  out = []
  const keep = (...a: unknown[]) => void out.push(a.map(String).join(' '))
  vi.spyOn(console, 'log').mockImplementation(keep)
  vi.spyOn(console, 'error').mockImplementation(keep)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  execute.mockClear()
  removeTree(DIR())
})

describe('private add', () => {
  it('refuses any other address before running Git', async () => {
    for (const u of ['http://h/a', 'ssh://h/a', 'git@h:a/b.git', 'https://u:p@h/a', 'https://h/a?token=1', 'https://h/a#x', '--upload-pack=calc']) {
      out = []
      expect(await privateCatalog(['add', u], { yes: true }, { git: { tempRoot: join(state.home, 'does-not-exist') } }), u).toBe(1)
      expect(text(), u).toMatch(/address/)
    }
    expect(existsSync(DIR())).toBe(false)
  })

  it('keeps only the checked file and its address, leaves no clone, and refuses a second one', async () => {
    writeFileSync(join(repo, 'run-me.sh'), 'echo bad')
    commit(GOOD)
    const o = gitOptions()
    expect(await privateCatalog(['add', URL_], { yes: true }, { git: o })).toBe(0)
    expect(text()).toContain('1 item and 2 packs')
    expect(readdirSync(DIR()).sort()).toEqual(['catalog.json', 'config.json'])
    expect(JSON.parse(readFileSync(join(DIR(), 'config.json'), 'utf8'))).toEqual({ version: 1, url: URL_, commit: git('rev-parse', 'HEAD'), connector: false })
    expect(readdirSync(o.tempRoot)).toEqual([])
    expect(existsSync(join(USER_DIR, 'catalog.json'))).toBe(false)
    expect(await add()).toBe(1)
  })

  it('needs a yes: no terminal is an error, any other answer saves nothing', async () => {
    commit(GOOD)
    expect(await cmd(['add', URL_])).toBe(1)
    expect(await cmd(['add', URL_], {}, { interactive: true, ask: async () => '' })).toBe(0)
    expect(existsSync(DIR())).toBe(false)
    expect(await cmd(['add', URL_], {}, { interactive: true, ask: async () => 'y' })).toBe(0)
    expect(existsSync(DIR())).toBe(true)
  })

  it('saves nothing from a repository with a bad file', async () => {
    const cases: [string, () => void, RegExp][] = [
      ['no catalog.json', () => (writeFileSync(join(repo, 'x'), '1'), git('add', '-A'), git('commit', '-q', '-m', 'x')), /no catalog\.json/],
      ['not JSON', () => commit('{'), /not valid JSON/],
      ['over 5 MB', () => commit(JSON.stringify({ ...GOOD, pad: 'x'.repeat(MAX_CATALOG_BYTES) })), /5 MB/],
      ['a public id', () => commit({ version: 1, items: [{ ...GOOD.items[0], id: PUBLIC }] }), /public catalog/],
      ['a link', () => {
        // The link as Git stores it, without needing the right to create one on Windows.
        writeFileSync(join(repo, 'target'), '../../../.ssh/id_rsa')
        const blob = git('hash-object', '-w', 'target')
        git('update-index', '--add', '--cacheinfo', `120000,${blob},catalog.json`)
        git('commit', '-q', '-m', 'link')
      }, /not a regular file/],
    ]
    for (const [what, prepare, about] of cases) {
      repo = tempFolder('sa-private-repo-')
      git('init', '-q')
      prepare()
      out = []
      expect(await add(), what).toBe(1)
      expect(text(), what).toMatch(about)
      expect(existsSync(DIR()), what).toBe(false)
    }
  })

  it('a folder named catalog.json is refused', async () => {
    mkdirSync(join(repo, 'catalog.json'))
    writeFileSync(join(repo, 'catalog.json', 'x'), '1')
    git('add', '-A')
    git('commit', '-q', '-m', 'x')
    expect(await add()).toBe(1)
    expect(text()).toMatch(/not a regular file/)
  })
})

describe('private update, remove and status', () => {
  it('update brings the new file; a bad one, or no access, keeps the copy', async () => {
    commit(GOOD)
    await add()
    commit({ ...GOOD, packs: [] })
    expect(await cmd(['update'])).toBe(0)
    const kept = readFileSync(join(DIR(), 'catalog.json'), 'utf8')
    expect(JSON.parse(kept).packs).toEqual([])
    commit({ version: 9 })
    expect(await cmd(['update'])).toBe(1)
    removeTree(repo)
    expect(await cmd(['update'])).toBe(0)
    expect(text()).toContain('stays in use')
    expect(readFileSync(join(DIR(), 'catalog.json'), 'utf8')).toBe(kept)
  })

  it('without one: status 0, update 1, remove 0; an unknown action is a usage error', async () => {
    expect(await cmd([])).toBe(0)
    expect(await cmd(['update'])).toBe(1)
    expect(await cmd(['remove'], { yes: true })).toBe(0)
    expect(await run(['private', 'nope'])).toBe(1)
    expect(await run(['private', 'update', '--connector'])).toBe(1)
  })

  it('remove forgets it', async () => {
    commit(GOOD)
    await add()
    expect(await cmd(['remove'])).toBe(1)
    expect(await cmd(['remove'], { yes: true })).toBe(0)
    expect(existsSync(DIR())).toBe(false)
  })
})

describe('the private items in the terminal and in the connector', () => {
  const tools = (catalog = loadCliCatalog().catalog) => createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), has: () => true, hasPrereq: () => true, policy: () => [], request: async () => { throw new Error('nothing may be sent') } })

  it('catalog, combos and install show them as private, with no seal', async () => {
    commit(GOOD)
    await add()
    out = []
    expect(await run(['catalog', 'acme'])).toBe(0)
    expect(text()).toMatch(/Acme review.*private/)
    out = []
    expect(await run(['catalog', 'acme-review'])).toBe(0)
    expect(text()).toContain('did not read or check its code')
    expect(text()).not.toMatch(/Analisado|estrelas/)
    out = []
    expect(await run(['install', 'acme-review', '--dry-run', '--os', process.platform === 'linux' ? 'mac' : 'linux'])).toBe(0)
    expect(text()).toMatch(/Acme review/)
    expect(text()).toMatch(/sem verificação do Specialist Agent|not checked by Specialist Agent/)
    expect(execute).not.toHaveBeenCalled()
  })

  it('the shared code carries only public ids', async () => {
    commit(GOOD)
    await add()
    out = []
    await run(['combos', 'acme-start'])
    expect(decodeCode(/SA-[\w-]+/.exec(text())![0])).toEqual([PUBLIC])
    out = []
    await run(['combos', 'acme-own'])
    expect(text()).not.toMatch(/SA-[\w-]+/)
  })

  it('a site link never reaches them, and open does not send them', async () => {
    commit(GOOD)
    await add()
    expect(await run(['link', 'specialist-agent://install?ids=acme-review'])).toBe(1)
    out = []
    expect(await run(['open', 'acme-review'])).toBe(1)
    expect(text()).toContain('install acme-review')
  })

  it('the connector marks them, and never sends them to the manager', async () => {
    commit(GOOD)
    await add()
    const t = tools()
    const found = (await t.search_catalog!({ query: 'acme review' })) as { items: object[] }
    expect(found.items).toMatchObject([{ id: 'acme-review', private: true, security: null, securityLabel: null }])
    expect(await t.get_item!({ id: 'acme-review' })).toMatchObject({ private: true, security: null })
    expect(((await t.list_packs!({})) as { packs: { id: string; private?: boolean }[] }).packs.filter((p) => p.private).map((p) => p.id)).toEqual(['acme-start', 'acme-own'])
    expect(await t.open_in_app!({ ids: ['acme-review'] })).toMatchObject({ sent: false, private: ['acme-review'] })
    expect(((await tools(loadCliCatalog().publicCatalog).search_catalog!({ query: 'acme review' })) as { items: object[] }).items).toEqual([])
  })

  it('the guide tools and recommend hide a private item without --connector, and mark it with it', async () => {
    commit(GOOD)
    await add()
    const { catalog, publicCatalog } = loadCliCatalog()
    const make = (shown: typeof catalog) => createTools({ catalog: shown, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), has: () => true, hasPrereq: () => true, policy: () => [], ai: () => 'claude' })
    const task = { task: 'acme review' }
    const hidden = make(publicCatalog)
    expect(await hidden.get_item!({ id: 'acme-review' })).toMatchObject({ error: expect.stringContaining('Unknown id') })
    expect(await hidden.install_plan!({ ids: ['acme-review', 'pack:acme-start'] })).toMatchObject({ error: expect.stringContaining('No known ids') })
    expect(JSON.stringify(await hidden.recommend!(task))).not.toMatch(/acme-review|Acme review/)
    const shown = make(catalog)
    expect(await shown.get_item!({ id: 'acme-review' })).toMatchObject({ private: true, guide: { analysis: { analyzed: false } } })
    expect(((await shown.recommend!(task)) as { install: object[] }).install).toMatchObject([{ id: 'acme-review', private: true, security: null, securityLabel: null }])
  })

  it('without --connector the controller of the connector does not know the private catalog either', async () => {
    commit(GOOD)
    await add()
    const skill = join(state.home, '.claude', 'skills', 'acme-review')
    mkdirSync(skill, { recursive: true })
    writeFileSync(join(skill, 'SKILL.md'), '---\nname: acme-review\ndescription: x\n---\n')
    const { catalog, publicCatalog } = loadCliCatalog()
    const linked = (c: typeof catalog) => openController(c).items('claude').find((i) => i.name === 'acme-review')!.catalogId
    expect([linked(catalog), linked(publicCatalog)]).toEqual(['acme-review', undefined])
    removeTree(join(state.home, '.claude'))
  })

  it('a copy that went bad is left out with a warning, and the public catalog works', async () => {
    commit(GOOD)
    await add()
    writeFileSync(join(DIR(), 'catalog.json'), '{')
    out = []
    expect(await run(['catalog', PUBLIC])).toBe(0)
    expect(text()).toContain('was left out')
    expect(loadCliCatalog().catalog.items.some((m) => m.private)).toBe(false)
  })
})
