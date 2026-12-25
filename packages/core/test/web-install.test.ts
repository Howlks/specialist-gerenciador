// Install from the site without the manager (site/install-with-ai.md): the AI values, the list order, the R4 table rows,
// the plugin, mcp and skills fields, the offer, the generated marketplace and the skill .zip index, and the module stays
// pure (no node: imports).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { mcpProblem, mcpProblems, pluginProblem, pluginProblems, readMcpField, skillsProblem, skillsProblems } from '../src/catalog.ts'
import { AIS, AI_NAME } from 'specialist-context'
import { AI_LABEL, INSTALL_AIS, OTHER_AIS, aiLabel, aiSentence, aisNamedIn } from '../src/ais.ts'
import {
  HOUSE_MARKETPLACE,
  MARKETPLACE_ADD,
  WEB_AIS,
  ZIP_LICENSES,
  aiChoices,
  buildMarketplace,
  cursorLink,
  effectiveAI,
  isOfferable,
  noPathReasons,
  marketplaceText,
  readAI,
  readSkillIndex,
  skillZipFile,
  vscodeLink,
  webPath,
  webPlan,
  type WebInstallItem,
  type WebInstallPack,
} from '../src/web-install.ts'
import type { CatalogItem } from '../src/types.ts'

const item = (over: Partial<WebInstallItem>): WebInstallItem => ({ id: 'x', kind: 'plugin', env: ['ccpc'], i: { t: 'cmd', c: ['claude plugin install x@y'] }, ...over })

describe('the ia value (R1, R3)', () => {
  it('the list has every AI with an install recipe, the two chats and VS Code; anything else becomes empty', () => {
    for (const a of ['gerenciador', ...INSTALL_AIS, 'claude-web', 'chatgpt', 'vscode']) expect(WEB_AIS).toContain(a)
    expect(WEB_AIS).toContain('codex')
    expect(new Set(WEB_AIS).size).toBe(WEB_AIS.length)
    for (const a of WEB_AIS) expect(readAI(a)).toBe(a)
    for (const x of ['', 'some-ai', 'Claude', ' claude', null, undefined, 1, {}, ['claude']]) expect(readAI(x)).toBe('')
  })

  it('gerenciador is offered only with a published agent, and then first', () => {
    expect(aiChoices(true)).toEqual(WEB_AIS)
    expect(WEB_AIS[0]).toBe('gerenciador')
    expect(aiChoices(false)).toEqual(WEB_AIS.slice(1))
    expect(effectiveAI('gerenciador', false)).toBe('')
    expect(effectiveAI('gerenciador', true)).toBe('gerenciador')
    expect(effectiveAI('claude', false)).toBe('claude')
    expect(effectiveAI('', true)).toBe('')
  })
})

describe('why an item has no path (R4)', () => {
  const full = (over: Record<string, unknown>) => ({ ...item({}), cats: [], repo: 'a/b', ...over }) as unknown as CatalogItem
  const info = { t: 'info', msg: 'x' }

  it('works with the AI, only in Claude Code, or neither', () => {
    const works = full({ id: 'works', kind: 'mcp', i: info, targets: ['cursor'] })
    const claude = full({ id: 'claude' })
    const nowhere = full({ id: 'nowhere', kind: 'skill', i: info, env: ['ccpc'] })
    expect(noPathReasons('cursor', [works, claude])).toEqual({ works: [works], claudeOnly: true, today: false })
    // Nobody is sent to Claude Code when it has no path either.
    expect(noPathReasons('cursor', [claude, nowhere])).toEqual({ works: [], claudeOnly: false, today: true })
    expect(noPathReasons('claude', [nowhere])).toEqual({ works: [nowhere], claudeOnly: false, today: false })
    expect(noPathReasons('cursor', [works])).toEqual({ works: [works], claudeOnly: false, today: false })
  })

  it('a program, a risk, an advanced-use item or a blocked one stays with the manager', () => {
    for (const over of [{ kind: 'app' }, { security: { level: 'risk' } }, { advanced: 1 }, { security: { reviewed: { blocked: true } } }]) {
      expect(noPathReasons('cursor', [full({ kind: 'mcp', i: info, targets: ['cursor'], ...over })]), JSON.stringify(over)).toEqual({ works: [], claudeOnly: false, today: true })
    }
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

  it('every other AI: a skill or connector with a recipe gets the terminal command; a plugin has no path', () => {
    const skill = item({ kind: 'skill', i: { t: 'cmd', c: ['npx skills add a/b -g -a claude-code'] } })
    const server = item({ kind: 'mcp', i: { t: 'cmd', c: ['claude mcp add --scope user x -- npx -y x@1.0.0'] } })
    for (const ai of INSTALL_AIS.filter((a) => a !== 'claude')) {
      for (const m of [skill, server]) expect(webPath(ai, m), ai).toEqual({ kind: 'commands', commands: [`npx specialist-agent install x --ai ${ai}`] })
      expect(webPath(ai, item({})).kind).toBe('none')
      expect(webPath(ai, item({ kind: 'mcp' })).kind).toBe('none')
    }
  })

  it('the two chats: a remote connector gives its address (R17); a local one and an item out of the offer give none', () => {
    const remote = item({ kind: 'mcp', mcp: { url: 'https://mcp.example.com/mcp' }, security: { commit: 'b'.repeat(40), level: 'ok' } })
    const byCommand = { ...remote, mcp: undefined, i: { t: 'cmd', c: ['claude mcp add --scope user --transport http x https://a.example/mcp'] } }
    const local = { ...remote, mcp: undefined, i: { t: 'cmd', c: ['claude mcp add --scope user --transport sse x http://127.0.0.1:9876'] } }
    for (const ai of ['claude-web', 'chatgpt'] as const) {
      expect(webPath(ai, remote)).toEqual({ kind: 'address', url: 'https://mcp.example.com/mcp' })
      expect(webPath(ai, byCommand)).toEqual({ kind: 'address', url: 'https://a.example/mcp' })
      expect(webPath(ai, local).kind).toBe('none')
      expect(webPath(ai, { ...remote, security: { level: 'ok' } }).kind).toBe('none')
    }
  })
})

describe('the Cursor and VS Code links (R4, R13)', () => {
  const SHA40 = 'b'.repeat(40)
  const server = (over: Partial<WebInstallItem> = {}): WebInstallItem =>
    item({ id: 'pw', kind: 'mcp', mcp: { command: 'npx', args: ['-y', '@playwright/mcp@0.0.86'] }, security: { commit: SHA40, level: 'ok' }, ...over })
  const packs: WebInstallPack[] = [{ id: 'adv', mods: ['only-adv'], advanced: 1 }]

  it('cursor: name and the base64 JSON of the field', () => {
    const path = webPath('cursor', server(), { packs })
    expect(path).toEqual({ kind: 'link', link: cursorLink('pw', { command: 'npx', args: ['-y', '@playwright/mcp@0.0.86'] }), config: { command: 'npx', args: ['-y', '@playwright/mcp@0.0.86'] } })
    const link = new URL(path.kind === 'link' ? path.link : '')
    expect(`${link.protocol}//${link.host}${link.pathname}`).toBe('cursor://anysphere.cursor-deeplink/mcp/install')
    expect(link.searchParams.get('name')).toBe('pw')
    expect(JSON.parse(Buffer.from(link.searchParams.get('config')!, 'base64').toString('utf8'))).toEqual({ command: 'npx', args: ['-y', '@playwright/mcp@0.0.86'] })
  })

  it('vscode: one URL-encoded JSON with name equal to the id and the field', () => {
    const path = webPath('vscode', server({ mcp: { url: 'https://mcp.supabase.com/mcp' } }), { packs })
    expect(path.kind).toBe('link')
    const link = path.kind === 'link' ? path.link : ''
    expect(link.startsWith('vscode:mcp/install?')).toBe(true)
    expect(JSON.parse(decodeURIComponent(link.slice('vscode:mcp/install?'.length)))).toEqual({ name: 'pw', url: 'https://mcp.supabase.com/mcp' })
    expect(vscodeLink('a', { command: 'uvx', args: ['x@1'] })).toBe(`vscode:mcp/install?${encodeURIComponent('{"name":"a","command":"uvx","args":["x@1"]}')}`)
  })

  it('the switches of the command go in both links; one that cannot be read gives no link', () => {
    const line = (env: string) => server({ i: { t: 'cmd', c: [`claude mcp add --env ${env} --scope user pw -- npx -y @playwright/mcp@0.0.86`] } })
    const config = { command: 'npx', args: ['-y', '@playwright/mcp@0.0.86'], env: { A: '0' } }
    expect(webPath('cursor', line('A=0'), { packs })).toEqual({ kind: 'link', link: cursorLink('pw', config), config })
    expect(webPath('vscode', line('A=0'), { packs })).toEqual({ kind: 'link', link: vscodeLink('pw', config), config })
    for (const ai of ['cursor', 'vscode'] as const) expect(webPath(ai, line('KEY=abc'), { packs }).kind).toBe('none')
  })

  it('out of the offer, a bad field or another AI gives no link', () => {
    for (const ai of ['cursor', 'vscode'] as const) {
      expect(webPath(ai, server({ security: { level: 'ok' } }), { packs }).kind).toBe('none')
      expect(webPath(ai, server({ security: { commit: SHA40, level: 'risk' } }), { packs }).kind).toBe('none')
      expect(webPath(ai, server({ id: 'only-adv' }), { packs }).kind).toBe('none')
      expect(webPath(ai, server({ mcp: { command: 'npx', args: ['pkg@latest'] } }), { packs }).kind).toBe('none')
      expect(webPath(ai, server({ mcp: undefined }), { packs }).kind).toBe('none')
    }
    for (const ai of ['claude', 'claude-web'] as const) expect(webPath(ai, server({ i: { t: 'info' } }), { packs }).kind).toBe('none')
  })
})

describe('the mcp field (R12)', () => {
  it('{ command, args } or an https { url }, nothing else', () => {
    for (const ok of [
      { command: 'npx', args: ['-y', 'comfyui-mcp@0.52.206'] },
      { command: 'uvx', args: ['mcp-for-blender@2.3.3'] },
      { command: 'bunx', args: ['pkg@1.0.0'] },
      { command: 'r2pm', args: ['-r', 'r2mcp'] },
      { url: 'https://mcp.supabase.com/mcp' },
    ]) expect(mcpProblem(ok), JSON.stringify(ok)).toBe('')
    for (const bad of [
      null,
      'npx x',
      [],
      { command: 'npx' },
      { args: [] },
      { command: 'npx', args: ['x@1.0.0'], env: { KEY: 'v' } },
      { url: 'https://a.com', headers: {} },
      { url: 'http://a.com/mcp' },
      { url: 'https://user:pass@a.com/mcp' },
      { url: 'not a url' },
      { url: 1 },
      { command: '/usr/bin/npx', args: [] },
      { command: 'npx -y', args: [] },
      { command: 'npx', args: [1] },
      { command: 'npx', args: [''] },
      { command: 'npx', args: 'x@1.0.0' },
    ]) expect(mcpProblem(bad), JSON.stringify(bad)).not.toBe('')
  })

  it('npx, uvx and bunx need an exact version: @latest or none is refused', () => {
    for (const args of [['-y', 'comfyui-mcp@latest'], ['comfyui-mcp'], ['-y'], ['@scope/pkg']]) expect(mcpProblem({ command: 'npx', args }), args.join(' ')).toMatch(/exact version/)
    expect(mcpProblem({ command: 'uvx', args: ['mcp-for-blender'] })).toMatch(/exact version/)
    expect(mcpProblem({ command: 'bunx', args: ['pkg@latest'] })).toMatch(/exact version/)
    expect(mcpProblem({ command: 'cmd', args: ['/c', 'npx', 'pkg'] })).toMatch(/exact version/)
  })

  it('only an mcp item has it; readMcpField keeps only the field keys', () => {
    const where = (m: { id?: unknown }) => String(m.id)
    expect(mcpProblems([{ id: 'a', kind: 'mcp', mcp: { url: 'https://a.com' } }, { id: 'b', kind: 'skill', mcp: { url: 'https://a.com' } }, { id: 'c', kind: 'mcp', mcp: { url: 'http://a.com' } }, { id: 'd', kind: 'mcp' }], where)).toEqual([
      'b: "mcp" is only for kind "mcp"',
      'c: "mcp.url" must be an https address, with no user or password',
    ])
    expect(readMcpField({ url: 'https://a.com/mcp' })).toEqual({ url: 'https://a.com/mcp' })
    expect(readMcpField({ url: 'http://a.com/mcp' })).toBeNull()
    expect(readMcpField(undefined)).toBeNull()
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

describe('the names of the AIs, from one list', () => {
  it('the list has the AIs the context library reads, with the same names (R23)', () => {
    expect([...INSTALL_AIS]).toEqual([...AIS])
    expect(AI_LABEL).toEqual(AI_NAME)
  })

  it('a sentence names all of them, or the first ones and how many more', () => {
    for (const lang of ['pt', 'en'] as const) for (const id of ['claude', ...OTHER_AIS]) expect(aiSentence(lang)).toContain(aiLabel(id).replace(/ \(.*/, ''))
    expect(aiSentence('en', 1)).toBe(`Claude Code and ${OTHER_AIS.length} more`)
    expect(aiSentence('pt', 1)).toBe(`Claude Code e mais ${OTHER_AIS.length}`)
  })

  it('a search that names an AI is read as the AI, with or without a space', () => {
    expect(aisNamedIn('skills para o Cursor')).toEqual([{ id: 'cursor', words: ['cursor'] }])
    expect(aisNamedIn('VS Code').map((a) => a.id)).toEqual(['vscode'])
    expect(aisNamedIn('vscode').map((a) => a.id)).toEqual(['vscode'])
    expect(aisNamedIn('code review')).toEqual([])
    expect(aisNamedIn('precursor')).toEqual([])
  })
})

const SHA = 'a'.repeat(40)
const offer = (over: Partial<WebInstallItem> = {}): WebInstallItem =>
  item({ id: 'p', plugin: { name: 'p', folder: '' }, security: { commit: SHA, level: 'ok' }, ...over })
const PACKS: WebInstallPack[] = [{ id: 'regular', mods: ['p', 'both'] }, { id: 'adv', mods: ['only-adv', 'both'], advanced: 1 }]

describe('the offer (R8)', () => {
  it('a full commit, no risco, not blocked and not of advanced use', () => {
    expect(isOfferable(offer(), PACKS)).toBe(true)
    expect(isOfferable(offer({ security: { commit: SHA, level: 'warning' } }), PACKS)).toBe(true)
    expect(isOfferable(offer({ security: { level: 'ok' } }), PACKS)).toBe(false)
    expect(isOfferable(offer({ security: { commit: 'a'.repeat(12), level: 'ok' } }), PACKS)).toBe(false)
    expect(isOfferable(offer({ security: { commit: SHA, level: 'risk' } }), PACKS)).toBe(false)
    // The curation review overrides the scan, both ways.
    expect(isOfferable(offer({ security: { commit: SHA, level: 'ok', reviewed: { level: 'risk' } } }), PACKS)).toBe(false)
    expect(isOfferable(offer({ security: { commit: SHA, level: 'risk', reviewed: { level: 'ok' } } }), PACKS)).toBe(true)
    expect(isOfferable(offer({ security: { commit: SHA, level: 'ok', reviewed: { blocked: true } } }), PACKS)).toBe(false)
    expect(isOfferable(offer({ advanced: 1 }), PACKS)).toBe(false)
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
    expect(webPath('claude', offer({ security: { commit: SHA, level: 'risk' } }), ctx).kind).toBe('commands')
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

describe('the skills field (R14)', () => {
  it('a list of relative folders, only on skill or plugin, no path or last segment repeated', () => {
    expect(skillsProblem('skill', ['skills/a', 'skills/b'])).toBe('')
    expect(skillsProblem('plugin', ['.claude/skills/brand', 'plugins/x/skills/y'])).toBe('')
    for (const f of [undefined, null, 'skills/a', [], [''], ['/a'], ['a\\b'], ['../a'], ['a/../b'], ['a/'], ['a//b'], ['.'], ['a/./b'], [1]]) {
      expect(skillsProblem('skill', f), JSON.stringify(f)).not.toBe('')
    }
    expect(skillsProblem('skill', ['skills/a', 'skills/a'])).toMatch(/repeats the folder name "a"/)
    expect(skillsProblem('skill', ['skills/a', 'other/a'])).toMatch(/repeats the folder name "a"/)
    for (const kind of ['mcp', 'app', 'mod']) expect(skillsProblem(kind, ['skills/a'])).toMatch(/only for kind/)
    const where = (m: { id?: unknown }) => String(m.id)
    expect(skillsProblems([{ id: 'x', kind: 'skill', skills: ['a'] }, { id: 'y', kind: 'skill' }, { id: 'z', kind: 'mcp', skills: ['a'] }], where)).toEqual(['z: "skills" is only for kind "skill" or "plugin"'])
  })
})

describe('the skill .zip row and the index (R4, R15, R16)', () => {
  const zip = (id: string, skill: string, over: Record<string, unknown> = {}) => ({ id, skill, file: skillZipFile(id, skill, SHA), bytes: 10, license: 'MIT', ...over })
  const zips = readSkillIndex({ version: 1, skills: [zip('p', 'a'), zip('p', 'b'), zip('q', 'c')] })
  const chat = (over: Partial<WebInstallItem> = {}) => offer({ kind: 'skill', env: ['chat', 'ccpc'], ...over })

  it('the file name: the last segment and the first 12 hex of the commit, under skills/<id>/', () => {
    expect(skillZipFile('p', 'a', SHA)).toBe(`skills/p/a-${'a'.repeat(12)}.zip`)
    expect([...zips.get('p')!].map((z) => z.skill)).toEqual(['a', 'b'])
  })

  it('claude-web: an offerable item with chat and a .zip in the index gets its .zip files', () => {
    expect(webPath('claude-web', chat(), { packs: PACKS, zips })).toEqual({ kind: 'zip', zips: [zip('p', 'a'), zip('p', 'b')] })
    // Without the index, without chat, out of the offer or with chat builtin (first row), no .zip.
    expect(webPath('claude-web', chat(), { packs: PACKS }).kind).toBe('none')
    expect(webPath('claude-web', chat({ env: ['ccpc'] }), { packs: PACKS, zips }).kind).toBe('none')
    expect(webPath('claude-web', chat({ security: { commit: SHA, level: 'risk' } }), { packs: PACKS, zips }).kind).toBe('none')
    expect(webPath('claude-web', chat({ chat: 'builtin' }), { packs: PACKS, zips }).kind).toBe('builtin')
    for (const ai of ['claude', 'cursor', 'vscode'] as const) expect(webPath(ai, chat(), { packs: PACKS, zips }).kind).not.toBe('zip')
  })

  it('the index keeps only what the step writes; anything else is an empty one', () => {
    for (const x of [null, 'x', [], {}, { version: 2, skills: [zip('p', 'a')] }, { version: 1, skills: {} }]) expect(readSkillIndex(x).size, JSON.stringify(x)).toBe(0)
    const bad = [
      zip('p', 'a', { file: 'https://example.com/a.zip' }),
      zip('p', 'a', { file: `skills/q/a-${'a'.repeat(12)}.zip` }),
      zip('p', 'a', { file: `skills/p/a-${'a'.repeat(11)}.zip` }),
      zip('p', 'a', { file: `skills/p/../a-${'a'.repeat(12)}.zip` }),
      zip('p', '..'),
      zip('P', 'a'),
      zip('p', 'a', { bytes: 0 }),
      zip('p', 'a', { bytes: '10' }),
      zip('p', 'a', { license: 'GPL-3.0' }),
      null,
    ]
    expect(readSkillIndex({ version: 1, skills: [...bad, zip('p', 'ok')] }).get('p')).toEqual([zip('p', 'ok')])
    expect(ZIP_LICENSES).toEqual(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'CC-BY-4.0'])
  })
})

describe('the generated marketplace (R9)', () => {
  const items = [
    { ...offer({ id: 'zeta', plugin: { name: 'zeta', folder: 'plugins/zeta' }, security: { commit: SHA, level: 'warning' } }), repo: 'o/z', sub: 'Zeta' },
    { ...offer({ id: 'alpha', plugin: { name: 'alpha', folder: '' } }), repo: 'o/a', sub: 'Alpha' },
    { ...offer({ id: 'risky', plugin: { name: 'risky', folder: '' }, security: { commit: SHA, level: 'risk' } }), repo: 'o/r', sub: 'R' },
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
