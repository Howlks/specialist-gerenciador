// Install from the site without the manager (site/install-with-ai.md): the AI values, the list order, the R4 table rows,
// the plugin field, the offer and the generated marketplace, and the module stays pure (no node: imports).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { pluginProblem, pluginProblems } from '../src/catalog.ts'
import {
  HOUSE_MARKETPLACE,
  MARKETPLACE_ADD,
  WEB_AIS,
  aiChoices,
  buildMarketplace,
  effectiveAI,
  isOfferable,
  marketplaceText,
  readAI,
  webPath,
  webPlan,
  type WebInstallItem,
  type WebInstallPack,
} from '../src/web-install.ts'

const item = (over: Partial<WebInstallItem>): WebInstallItem => ({ id: 'x', kind: 'plugin', env: ['ccpc'], i: { t: 'cmd', c: ['claude plugin install x@y'] }, ...over })

describe('the ia value (R1, R3)', () => {
  it('only the five AIs are read; anything else becomes empty', () => {
    expect(WEB_AIS).toEqual(['gerenciador', 'claude', 'claude-web', 'cursor', 'vscode'])
    for (const a of WEB_AIS) expect(readAI(a)).toBe(a)
    for (const x of ['', 'codex', 'Claude', ' claude', null, undefined, 1, {}, ['claude']]) expect(readAI(x)).toBe('')
  })

  it('gerenciador is offered only with a published agent, and then first', () => {
    expect(aiChoices(true)).toEqual(['gerenciador', 'claude', 'claude-web', 'cursor', 'vscode'])
    expect(aiChoices(false)).toEqual(['claude', 'claude-web', 'cursor', 'vscode'])
    expect(effectiveAI('gerenciador', false)).toBe('')
    expect(effectiveAI('gerenciador', true)).toBe('gerenciador')
    expect(effectiveAI('claude', false)).toBe('claude')
    expect(effectiveAI('', true)).toBe('')
  })
})

describe('one path per AI (R4)', () => {
  it('gerenciador: the manager button for any item', () => {
    expect(webPath('gerenciador', item({ kind: 'app', env: ['app'], i: { t: 'pip' } }))).toEqual({ kind: 'manager' })
  })

  it('claude: plugin, mod, skill or mcp in ccpc with cmd gives the i.c commands, in order', () => {
    const c = ['claude plugin marketplace add a/b', 'claude plugin install p@b']
    for (const kind of ['plugin', 'mod', 'skill', 'mcp']) expect(webPath('claude', item({ kind, i: { t: 'cmd', c } }))).toEqual({ kind: 'commands', commands: c })
  })

  it('claude: no ccpc, another install type, another kind or no command falls to no path', () => {
    expect(webPath('claude', item({ env: ['chat', 'ccweb'] })).kind).toBe('none')
    expect(webPath('claude', item({ i: { t: 'skilldir' } })).kind).toBe('none')
    for (const kind of ['app', 'lib', 'cli']) expect(webPath('claude', item({ kind })).kind).toBe('none')
    expect(webPath('claude', item({ i: { t: 'cmd', c: [] } })).kind).toBe('none')
    expect(webPath('claude', item({ i: { t: 'cmd' } })).kind).toBe('none')
  })

  it('claude-web: chat builtin is already in Claude; the rest has no path', () => {
    expect(webPath('claude-web', item({ chat: 'builtin' }))).toEqual({ kind: 'builtin' })
    expect(webPath('claude-web', item({})).kind).toBe('none')
    // builtin only counts in the chat: Claude Code still gets the commands.
    expect(webPath('claude', item({ chat: 'builtin' })).kind).toBe('commands')
  })

  it('cursor and vscode: no path in this slice', () => {
    for (const ai of ['cursor', 'vscode'] as const) {
      expect(webPath(ai, item({ kind: 'mcp' })).kind).toBe('none')
      expect(webPath(ai, item({ chat: 'builtin' })).kind).toBe('none')
    }
  })
})

describe('a pack or My setup (R5)', () => {
  it('item by item, in order, with the items with no path apart', () => {
    const a = item({ id: 'a' })
    const b = item({ id: 'b', kind: 'app', env: ['app'] })
    const c = item({ id: 'c', kind: 'skill', i: { t: 'cmd', c: ['npx skills add c'] } })
    const plan = webPlan('claude', [a, b, c])
    expect(plan.paths.map((p) => p.item.id)).toEqual(['a', 'c'])
    expect(plan.none.map((m) => m.id)).toEqual(['b'])
  })
})

const SHA = 'a'.repeat(40)
const offer = (over: Partial<WebInstallItem> = {}): WebInstallItem =>
  item({ id: 'p', plugin: { name: 'p', folder: '' }, seg: { commit: SHA, nivel: 'ok' }, ...over })
const PACKS: WebInstallPack[] = [{ id: 'regular', mods: ['p', 'both'] }, { id: 'adv', mods: ['only-adv', 'both'], avancado: 1 }]

describe('the offer (R8)', () => {
  it('a full commit, no risco, not blocked and not of advanced use', () => {
    expect(isOfferable(offer(), PACKS)).toBe(true)
    expect(isOfferable(offer({ seg: { commit: SHA, nivel: 'atencao' } }), PACKS)).toBe(true)
    expect(isOfferable(offer({ seg: { nivel: 'ok' } }), PACKS)).toBe(false)
    expect(isOfferable(offer({ seg: { commit: 'a'.repeat(12), nivel: 'ok' } }), PACKS)).toBe(false)
    expect(isOfferable(offer({ seg: { commit: SHA, nivel: 'risco' } }), PACKS)).toBe(false)
    // The curation review overrides the scan, both ways.
    expect(isOfferable(offer({ seg: { commit: SHA, nivel: 'ok', revisado: { nivel: 'risco' } } }), PACKS)).toBe(false)
    expect(isOfferable(offer({ seg: { commit: SHA, nivel: 'risco', revisado: { nivel: 'ok' } } }), PACKS)).toBe(true)
    expect(isOfferable(offer({ seg: { commit: SHA, nivel: 'ok', revisado: { bloqueado: true } } }), PACKS)).toBe(false)
    expect(isOfferable(offer({ avancado: 1 }), PACKS)).toBe(false)
    // Only in advanced use packs: advanced use with an ok seal; also in a regular pack: offerable.
    expect(isOfferable(offer({ id: 'only-adv' }), PACKS)).toBe(false)
    expect(isOfferable(offer({ id: 'both' }), PACKS)).toBe(true)
  })
})

describe('the marketplace row (R4, R11)', () => {
  const ctx = { marketplaceOpen: true, packs: PACKS }

  it('claude: an offerable item with plugin gets its install line, before the i.c commands', () => {
    expect(webPath('claude', offer(), ctx)).toEqual({ kind: 'marketplace', command: 'claude plugin install p@specialist-agent' })
    expect(webPath('claude', offer({ kind: 'app', env: ['app'], i: { t: 'open' } }), ctx).kind).toBe('marketplace')
  })

  it('off, out of the offer or without plugin falls to the next row; other AIs never get it', () => {
    expect(webPath('claude', offer(), { packs: PACKS }).kind).toBe('commands')
    expect(webPath('claude', offer(), { marketplaceOpen: 'true' as unknown as boolean, packs: PACKS }).kind).toBe('commands')
    expect(webPath('claude', offer({ seg: { commit: SHA, nivel: 'risco' } }), ctx).kind).toBe('commands')
    expect(webPath('claude', offer({ id: 'only-adv' }), ctx).kind).toBe('commands')
    expect(webPath('claude', offer({ plugin: undefined }), ctx).kind).toBe('commands')
    expect(webPath('claude', offer({ i: { t: 'info' } }), { packs: PACKS }).kind).toBe('none')
    for (const ai of ['claude-web', 'cursor', 'vscode'] as const) expect(webPath(ai, offer(), ctx).kind).not.toBe('marketplace')
  })

  it('a pack or My setup has the marketplace add once, only when some item takes the row', () => {
    const plan = webPlan('claude', [offer(), item({ id: 'c' }), offer({ id: 'both', plugin: { name: 'q', folder: 'x/y' } })], ctx)
    expect(plan.add).toBe(MARKETPLACE_ADD)
    expect(MARKETPLACE_ADD).toBe('claude plugin marketplace add Howlks/specialist-gerenciador')
    expect(plan.paths.map((p) => p.path.kind)).toEqual(['marketplace', 'commands', 'marketplace'])
    expect(webPlan('claude', [item({ id: 'c' })], ctx).add).toBeNull()
    expect(webPlan('claude', [offer()], { packs: PACKS }).add).toBeNull()
  })
})

describe('the plugin field (R7)', () => {
  it('name and folder, nothing else; a bad name, the house name, a bad folder or a repeated name is refused', () => {
    expect(pluginProblem({ name: 'frontend-design', folder: 'plugins/frontend-design' })).toBe('')
    expect(pluginProblem({ name: 'unity', folder: '' })).toBe('')
    for (const p of [null, 'x', [], { name: 'a' }, { name: 'a', folder: '', extra: 1 }, { name: 'A', folder: '' }, { name: '-a', folder: '' }, { name: 'a_b', folder: '' }, { name: 'specialist-agent', folder: '' }]) {
      expect(pluginProblem(p), JSON.stringify(p)).not.toBe('')
    }
    for (const folder of ['/a', 'a\\b', '../a', 'a/../b', 'a/', 'a//b', '.', 'a/./b', 1]) expect(pluginProblem({ name: 'a', folder }), String(folder)).not.toBe('')
    const where = (m: { id?: unknown }) => String(m.id)
    expect(pluginProblems([{ id: 'x', plugin: { name: 'a', folder: '' } }, { id: 'y' }, { id: 'z', plugin: { name: 'a', folder: 'b' } }], where)).toEqual(['z: "plugin.name" "a" is repeated in the catalog'])
  })
})

describe('the generated marketplace (R9)', () => {
  const items = [
    { ...offer({ id: 'zeta', plugin: { name: 'zeta', folder: 'plugins/zeta' }, seg: { commit: SHA, nivel: 'atencao' } }), repo: 'o/z', sub: 'Zeta' },
    { ...offer({ id: 'alpha', plugin: { name: 'alpha', folder: '' } }), repo: 'o/a', sub: 'Alpha' },
    { ...offer({ id: 'risky', plugin: { name: 'risky', folder: '' }, seg: { commit: SHA, nivel: 'risco' } }), repo: 'o/r', sub: 'R' },
    { ...offer({ id: 'only-adv', plugin: { name: 'adv', folder: '' } }), repo: 'o/v', sub: 'V' },
    { ...offer({ id: 'noplugin', plugin: undefined }), repo: 'o/n', sub: 'N' },
  ]

  it('the house plugin first, then the offerable items with plugin in id order, pinned to the commit', () => {
    const m = buildMarketplace({ items, packs: PACKS })
    expect(m.name).toBe('specialist-agent')
    expect(m.plugins[0]).toEqual(HOUSE_MARKETPLACE.house)
    expect(m.plugins.slice(1)).toEqual([
      { name: 'alpha', description: 'Alpha', source: { source: 'github', repo: 'o/a', sha: SHA } },
      { name: 'zeta', description: 'Zeta [Selo: atenção]', source: { source: 'git-subdir', url: 'https://github.com/o/z.git', path: 'plugins/zeta', sha: SHA } },
    ])
    expect(marketplaceText({ items, packs: PACKS })).toBe(marketplaceText({ items: [...items].reverse(), packs: PACKS }))
  })
})

describe('pure code (R2)', () => {
  it('web-install.ts imports nothing from node: or core/node', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'web-install.ts'), 'utf8')
    expect(src).not.toMatch(/from\s+['"]node:/)
    expect(src).not.toMatch(/import\(\s*['"]node:/)
    expect(src).not.toMatch(/from\s+['"][^'"]*\/node\//)
    expect(src).not.toMatch(/\brequire\(/)
  })
})
