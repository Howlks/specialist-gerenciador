// A profile that keeps on only some tools of a connector (per-tool-profile.md), in a fake home. The files of the AIs are
// compared byte by byte after applying and going back, with the person's own rules, comments and layout in them.
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fullMcpCost, mcpNamesCost, measurementKey, measurementsToDisk, toolCost, type McpConfig, type McpTool } from 'specialist-context'
import { createContextController } from '../src/node/context-controller.ts'
import { addDeny, applyEdit, denyRule, isAmbiguousConnector, removeDeny, restoreEnabledTools, setEnabledTools, undoEdit } from '../src/node/tool-filter-text.ts'
import { createFakeHome, snapshot, write } from './fake-home.ts'

const tool = (name: string): McpTool => ({ name, description: `Does ${name} in the browser, with every detail a model needs.`, inputSchema: { type: 'object', properties: { target: { type: 'string', description: 'What to act on' } } } })
const BROWSER = ['browser_navigate', 'browser_click', 'browser_pdf_save'].map(tool)
const SCENE = ['get_scene', 'run_code', 'render'].map(tool)
const PLAYWRIGHT: McpConfig = { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] }
const BLENDER: McpConfig = { command: 'uvx', args: ['blender-mcp'] }

type Home = ReturnType<typeof createFakeHome>
type Tools = Record<string, string[]>

function setUp({ tools = { playwright: ['browser_navigate', 'browser_click'], blender: ['get_scene'] }, measured = true, extra = {}, profiles = {} }: { tools?: Tools; measured?: boolean; extra?: object; profiles?: object } = {}) {
  const h = createFakeHome()
  const root = join(h.home, '.specialist-agent')
  write(join(root, 'profiles.json'), { version: 1, ...extra, profiles: { shots: { name: 'Shots', keywords: ['zzz'], tools }, plain: { name: 'Plain', keywords: ['zzz'] }, ...profiles } })
  if (measured)
    write(
      join(root, 'mcp-measurements.json'),
      measurementsToDisk({
        [measurementKey(PLAYWRIGHT)]: { at: '2026-12-25T00:00:00.000Z', tools: BROWSER },
        [measurementKey(BLENDER)]: { at: '2026-12-25T00:00:00.000Z', tools: SCENE },
      }) as object,
    )
  const ctl = (env: Record<string, string | undefined> = {}) => createContextController({ home: h.home, project: h.project, env, os: 'linux', catalog: null })
  return { h, root, ctl, settings: join(h.home, '.claude', 'settings.json'), config: join(h.home, '.codex', 'config.toml') }
}

const read = (f: string) => readFileSync(f, 'utf8')
const deny = (f: string) => (JSON.parse(read(f)) as { permissions?: { deny?: string[] } }).permissions?.deny
/** No plugins: the library stashes one by writing in settings.json, and these tests look at what the filter writes there. */
const withoutPlugins = (h: Home) => rmSync(join(h.home, '.claude', 'plugins'), { recursive: true })
/** Everything in the home but the manager's own folder and the .sa-bak copies. */
const photo = (h: Home) => snapshot(h.root, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
const connector = (ctl: ReturnType<typeof createContextController>, ai: 'claude' | 'codex' | 'cursor', name: string) => ctl.items(ai).find((i) => i.kind === 'mcp' && i.name === name)!

describe('the text of each file (R5, R6)', () => {
  const RULES = ['mcp__p__a', 'mcp__p__b']
  const cases: Record<string, string> = {
    'no permissions': '{\n  "theme": "dark"\n}\n',
    'no deny': '{\n\t"permissions": {\n\t\t"allow": ["Bash(ls *)"]\n\t},\n\t"theme": "dark"\n}',
    'a deny in lines': '{\r\n    "permissions": {\r\n        "deny": [\r\n            "Read(./.env)",\r\n            "WebFetch"\r\n        ]\r\n    }\r\n}\r\n',
    'a deny on one line, spaced by hand': '{ "permissions" : { "deny":[ "Read(./.env)" , "Bash(rm *)" ],\n  "ask": [] }, "z": 1 }\n\n',
    'an empty deny': '{\n  "permissions": {\n    "deny": [ ]\n  }\n}\n',
    'one line': '{"permissions":{"allow":["x"]},"a":"} ] , \\" {"}',
    'a byte order mark': '\uFEFF{\n  "a": 1\n}\n',
    empty: '{}',
  }
  for (const [name, text] of Object.entries(cases)) {
    it(`permissions.deny: ${name}`, () => {
      const { base, edit } = addDeny(text, RULES)
      const next = applyEdit(base, edit)
      const before = JSON.parse(text.replace('\uFEFF', '')) as { permissions?: { deny?: string[] } }
      const after = JSON.parse(next.replace('\uFEFF', '')) as { permissions: { deny: string[] } }
      expect(after.permissions.deny).toEqual([...(before.permissions?.deny ?? []), ...RULES])
      expect(after).toEqual({ ...before, permissions: { ...before.permissions, deny: after.permissions.deny } })
      expect(undoEdit(next, edit)).toBe(text)
      // Without the exact way back, the value is still the same as before.
      const again = removeDeny(next, RULES, { permissions: !before.permissions, deny: !before.permissions?.deny })
      expect(JSON.parse(again.replace('\uFEFF', ''))).toEqual(before)
    })
  }

  it('the names follow the rules of Claude Code, and a name it would split is told apart', () => {
    expect(denyRule('my.server', 'a')).toBe('mcp__my_server__a')
    expect(isAmbiguousConnector('reports__v2')).toBe(true)
    expect(isAmbiguousConnector('reports.')).toBe(true)
    expect(isAmbiguousConnector('chrome-devtools')).toBe(false)
  })

  const table = (body: string, eol = '\n') => ['model = "x"', '', '[mcp_servers.a]', ...body.split('\n'), '', '[mcp_servers."b.c"] # mine', 'command = "z"'].join(eol)
  it('enabled_tools: only its line changes, and it comes back', () => {
    for (const eol of ['\n', '\r\n']) {
      for (const [body, previous] of [['command = "n"', null], ['command = "n"\n  enabled_tools   = ["q", "#w"]   # by hand', '  enabled_tools   = ["q", "#w"]   # by hand'], ['args = [\n  "[mcp_servers.a]", # no table\n  "enabled_tools = 1",\n]', null]] as const) {
        const text = table(body, eol)
        const e = setEnabledTools(text, 'a', ['one', 'two'])
        if ('reason' in e) throw new Error(e.reason)
        expect(e.previous).toBe(previous)
        const next = applyEdit(text, e.edit)
        expect(next.split(eol)).toContain('enabled_tools = ["one", "two"]')
        expect(undoEdit(next, e.edit)).toBe(text)
        expect(restoreEnabledTools(next, 'a', e.line, e.previous)).toBe(text)
        // Changed by hand after the profile: it is the person's now.
        const theirs = next.replace('"two"', '"three"')
        expect(restoreEnabledTools(theirs, 'a', e.line, e.previous)).toBe(theirs)
      }
    }
  })

  it('enabled_tools: a table at the end of the file with no line break, a value in several lines and a missing table', () => {
    const e = setEnabledTools('[mcp_servers.a]', 'a', ['x'])
    if ('reason' in e) throw new Error(e.reason)
    expect(applyEdit('[mcp_servers.a]', e.edit)).toBe('[mcp_servers.a]\nenabled_tools = ["x"]')
    expect(setEnabledTools(table('enabled_tools = [\n  "q",\n]'), 'a', ['x'])).toEqual({ reason: 'multiline-value' })
    expect(setEnabledTools(table('command = "n"'), 'nope', ['x'])).toEqual({ reason: 'no-table' })
    expect(applyEdit(table(''), (setEnabledTools(table(''), 'b.c', ['x']) as { edit: Parameters<typeof applyEdit>[1] }).edit)).toContain('# mine\nenabled_tools = ["x"]\ncommand')
  })
})

describe('applying a profile with tools (R2 to R12)', { timeout: 60000 }, () => {
  it('Claude Code gets the rules after the ones of the person, and going back gives the same bytes', () => {
    const { h, ctl, settings } = setUp()
    const own = '{\n\t"enabledPlugins": {\n\t\t"vid@mkt": true,\n\t\t"hooky@mkt": true\n\t},\n\t"permissions": {\n\t\t"allow": [\n\t\t\t"Bash(ls *)"\n\t\t],\n\t\t"deny": [\n\t\t\t"Read(./.env)",\n\t\t\t"mcp__playwright__browser_pdf_save",\n\t\t\t"mcp__postgres"\n\t\t]\n\t},\n\t"theme": "dark"\n}'
    write(settings, own)
    const before = photo(h)
    const r = ctl().applyProfile('shots', 'claude')
    expect(r.errors).toEqual([])
    // The one the person already denies is not repeated: nothing to add, and nothing of theirs leaves on the way back.
    expect(deny(settings)).toEqual(['Read(./.env)', 'mcp__playwright__browser_pdf_save', 'mcp__postgres'])
    expect(ctl().restore('claude')!.errors).toEqual([])
    expect(photo(h)).toEqual(before)

    write(settings, own.replace('\t\t\t"mcp__playwright__browser_pdf_save",\n', ''))
    const second = photo(h)
    ctl().applyProfile('shots', 'claude')
    expect(deny(settings)).toEqual(['Read(./.env)', 'mcp__postgres', 'mcp__playwright__browser_pdf_save'])
    expect(existsSync(join(h.home, '.specialist-agent', 'tool-filters.json'))).toBe(true)
    ctl().restore('claude')
    expect(photo(h)).toEqual(second)
    expect(existsSync(join(h.home, '.specialist-agent', 'tool-filters.json'))).toBe(false)
  })

  it('the note keeps only what the profile added, never the rest of the settings', () => {
    const { root, ctl, settings } = setUp()
    write(settings, { env: { MY_TOKEN: 'not-for-the-note' }, permissions: { deny: ['Read(./private)'] } })
    ctl().applyProfile('shots', 'claude')
    const note = read(join(root, 'tool-filters.json'))
    expect(note).toContain('mcp__playwright__browser_pdf_save')
    expect(note).not.toMatch(/not-for-the-note|MY_TOKEN|private/)
  })

  it('a settings.json that did not exist leaves again', () => {
    const { h, ctl, settings } = setUp()
    withoutPlugins(h)
    rmSync(settings)
    const before = photo(h)
    ctl().applyProfile('shots', 'claude')
    expect(deny(settings)).toEqual(['mcp__playwright__browser_pdf_save'])
    ctl().restore('claude')
    expect(existsSync(settings)).toBe(false)
    expect(photo(h)).toEqual(before)
  })

  it('CLAUDE_CONFIG_DIR and CODEX_HOME: the filter goes to the files of that folder', () => {
    const { h, ctl, settings, config } = setUp()
    const other = join(h.root, 'other')
    write(join(other, 'claude', '.claude.json'), { mcpServers: { playwright: PLAYWRIGHT } })
    write(join(other, 'codex', 'config.toml'), '[mcp_servers.blender]\ncommand = "uvx"\nargs = ["blender-mcp"]\n')
    const before = photo(h)
    const env = { CLAUDE_CONFIG_DIR: join(other, 'claude'), CODEX_HOME: join(other, 'codex') }
    ctl(env).applyProfile('shots', 'claude')
    ctl(env).applyProfile('shots', 'codex')
    expect(deny(join(other, 'claude', 'settings.json'))).toEqual(['mcp__playwright__browser_pdf_save'])
    expect(read(join(other, 'codex', 'config.toml'))).toContain('enabled_tools = ["get_scene"]')
    expect(read(settings)).toBe(before['home/.claude/settings.json'])
    expect(read(config)).toBe(before['home/.codex/config.toml'])
    ctl(env).restore('claude')
    ctl(env).restore('codex')
    expect(photo(h)).toEqual(before)
  })

  it('Codex gets the allowlist in the order of the measurement, and a line of the person comes back as it was', () => {
    for (const own of ['', 'enabled_tools = ["render", "run_code"]   # mine\r\n']) {
      const { h, ctl, config } = setUp({ tools: { Blender: ['render', 'get_scene'] } })
      write(config, `model = "gpt-5"\r\n\r\n[mcp_servers.blender]\r\ncommand = "uvx"\r\nargs = ["blender-mcp"]\r\n${own}disabled_tools = ["render"]\r\n\r\n# end\r\n`)
      const before = photo(h)
      const r = ctl().applyProfile('shots', 'codex')
      expect(r.errors).toEqual([])
      expect(read(config)).toContain('enabled_tools = ["get_scene", "render"]\r\n')
      // `disabled_tools` of the person goes on.
      expect(connector(ctl(), 'codex', 'blender')).toMatchObject({ enabledTools: ['get_scene'] })
      ctl().restore('codex')
      expect(photo(h)).toEqual(before)
    }
  })

  it('stays whole, with the reason: pinned, not measured, no known tool, several lines, no filter in the AI, a name that may be another', () => {
    const reasons = (s: ReturnType<typeof setUp>, ai: 'claude' | 'codex' | 'cursor') => s.ctl().applyProfile('shots', ai).toolFilters!.whole.map((x) => [x.connector, x.reason])
    expect(reasons(setUp({ extra: { pinned: ['playwright'] } }), 'claude')).toEqual([['playwright', 'pinned']])
    expect(reasons(setUp({ measured: false }), 'claude')).toEqual([['playwright', 'not-measured']])
    expect(reasons(setUp({ tools: { playwright: ['nope'] } }), 'claude')).toEqual([['playwright', 'no-known-tools']])
    expect(reasons(setUp({ tools: { figma: ['x'] } }), 'cursor')).toEqual([['figma', 'no-filter-in-ai']])
    const lines = setUp()
    write(lines.config, '[mcp_servers.blender]\ncommand = "uvx"\nargs = ["blender-mcp"]\nenabled_tools = [\n  "render",\n]\n')
    const text = read(lines.config)
    expect(reasons(lines, 'codex')).toEqual([['blender', 'multiline-value']])
    expect(read(lines.config).startsWith(text)).toBe(true)
    const twin = setUp({ tools: { 'my.web': ['browser_click'] } })
    write(join(twin.h.home, '.claude.json'), { mcpServers: { 'my.web': PLAYWRIGHT, my_web: PLAYWRIGHT } })
    expect(reasons(twin, 'claude')).toEqual([['my.web', 'ambiguous-name']])
    for (const s of [twin]) expect(deny(s.settings)).toBeUndefined()
  })

  it('a connector in tools stays with the profile even when nothing else brings it; exclude wins; a name the connector does not have is told', () => {
    const { ctl, settings } = setUp({ tools: { playwright: ['browser_click', 'gone'] } })
    const r = ctl().applyProfile('shots', 'claude')
    expect(r.store.map((i) => i.name)).toContain('postgres')
    expect(r.store.map((i) => i.name)).not.toContain('playwright')
    expect(r.toolFilters!.unknown).toEqual([{ connector: 'playwright', tools: ['gone'] }])
    expect(deny(settings)).toEqual(['mcp__playwright__browser_navigate', 'mcp__playwright__browser_pdf_save'])
    expect(ctl().library.read().profiles.claude?.active).toBe('shots')

    const out = setUp({ profiles: { shots: { name: 'Shots', keywords: ['zzz'], exclude: ['Playwright'], tools: { playwright: ['browser_click'] } } } })
    const e = out.ctl().applyProfile('shots', 'claude')
    expect(e.store.map((i) => i.name)).toContain('playwright')
    expect(e.toolFilters).toMatchObject({ filtered: [], whole: [] })
    expect(deny(out.settings)).toBeUndefined()
  })

  it('a connector that was in the library comes back filtered, and going back stores it again', () => {
    for (const ai of ['claude', 'codex'] as const) {
      const name = ai === 'claude' ? 'playwright' : 'blender'
      const { h, ctl } = setUp()
      ctl().store([name], { ai })
      const before = photo(h)
      const dry = ctl().applyProfile('shots', ai, { simulate: true })
      expect(photo(h)).toEqual(before)
      const r = ctl().applyProfile('shots', ai)
      expect(r.errors).toEqual([])
      expect(r.enable.map((i) => i.name)).toEqual([name])
      expect(r.toolFilters!.filtered.map((x) => x.connector)).toEqual([name])
      expect(dry.toolFilters).toEqual(r.toolFilters)
      expect(connector(ctl(), ai, name)).toMatchObject({ enabled: true, enabledTools: r.toolFilters!.filtered[0]!.enabled })
      ctl().restore(ai)
      expect(photo(h)).toEqual(before)
    }
  })

  it('profile over profile: the last filter leaves, the new one comes, and going back gives the first state', () => {
    for (const ai of ['claude', 'codex'] as const) {
      const { h, ctl } = setUp({ profiles: { other: { name: 'Other', keywords: ['zzz'], tools: { playwright: ['browser_pdf_save'], blender: ['render'] } } } })
      const before = photo(h)
      ctl().applyProfile('shots', ai)
      ctl().applyProfile('other', ai)
      expect(connector(ctl(), ai, ai === 'claude' ? 'playwright' : 'blender')).toMatchObject({ enabledTools: [ai === 'claude' ? 'browser_pdf_save' : 'render'] })
      const r = ctl().applyProfile('plain', ai)
      expect(r.toolFilters!.released).toEqual([ai === 'claude' ? 'playwright' : 'blender'])
      expect(existsSync(join(h.home, '.specialist-agent', 'tool-filters.json'))).toBe(false)
      ctl().applyProfile('shots', ai)
      expect(ctl().restore(ai)!.toolFilters!.released).toHaveLength(1)
      expect(photo(h)).toEqual(before)
    }
  })

  it('a file changed after the profile keeps the change: only what the profile added leaves', () => {
    const { ctl, settings, config } = setUp()
    ctl().applyProfile('shots', 'claude')
    ctl().applyProfile('shots', 'codex')
    const s = JSON.parse(read(settings)) as { permissions: { deny: string[] }; theme: string }
    write(settings, { ...s, theme: 'light', permissions: { deny: [...s.permissions.deny, 'WebFetch'] } })
    write(config, read(config).replace('"gpt-5"', '"gpt-6"'))
    ctl().restore('claude')
    ctl().restore('codex')
    expect(JSON.parse(read(settings))).toMatchObject({ theme: 'light', permissions: { deny: ['WebFetch'] } })
    expect(read(config)).toContain('model = "gpt-6"')
    expect(read(config)).not.toContain('enabled_tools')
  })

  it('a settings.json with an error is not touched: the profile says so and the rest of it applies', () => {
    const { h, ctl, settings, root } = setUp()
    withoutPlugins(h)
    write(settings, { permissions: ['not', 'an', 'object'] })
    const text = read(settings)
    const r = ctl().applyProfile('shots', 'claude')
    expect(r.errors.map((e) => e.error).join()).toContain('settings.json')
    expect(r.toolFilters!.filtered).toEqual([])
    expect(read(settings)).toBe(text)
    expect(existsSync(join(root, 'tool-filters.json'))).toBe(false)
  })

  it('a filter file that breaks after the profile stops the way back before anything changes', () => {
    const { h, ctl, settings } = setUp()
    ctl().applyProfile('shots', 'claude')
    write(settings, '{ "permissions": ')
    const before = photo(h)
    expect(() => ctl().restore('claude')).toThrow(/settings\.json/)
    expect(photo(h)).toEqual(before)
    expect(ctl().library.read().profiles.claude?.active).toBe('shots')
  })

  it('a note of another version stops the change', () => {
    const { h, root, ctl } = setUp()
    write(join(root, 'tool-filters.json'), { version: 2, filters: {} })
    const before = photo(h)
    expect(() => ctl().applyProfile('shots', 'claude')).toThrow(/tool-filters\.json/)
    expect(photo(h)).toEqual(before)
  })

  it('a simulation writes nothing, with and without a filter on', () => {
    const { h, root, ctl } = setUp()
    const all = () => snapshot(h.root)
    const before = all()
    ctl().applyProfile('shots', 'claude', { simulate: true })
    ctl().explainProfile('shots', 'codex')
    expect(all()).toEqual(before)
    ctl().applyProfile('shots', 'claude')
    const on = all()
    ctl().applyProfile('plain', 'claude', { simulate: true })
    ctl().restore('claude', { simulate: true })
    expect(all()).toEqual(on)
    expect(existsSync(join(root, 'tool-filters.json'))).toBe(true)
  })
})

describe('the cost (R13, R14, R16)', { timeout: 120000 }, () => {
  it('rules and lists written by hand count, in the user and project files', () => {
    const { h, ctl, settings, config } = setUp()
    write(settings, { permissions: { deny: ['mcp__playwright__browser_click'] } })
    mkdirSync(join(h.project, '.claude'), { recursive: true })
    write(join(h.project, '.claude', 'settings.local.json'), { permissions: { deny: ['mcp__playwright__browser_pdf_save', 'mcp__playwright__browser_navigate(url:x)'] } })
    expect(connector(ctl(), 'claude', 'playwright')).toMatchObject({
      enabledTools: ['browser_navigate'],
      tokens: mcpNamesCost('playwright', BROWSER.slice(0, 1)),
      fullTokens: fullMcpCost(BROWSER),
      costPerTool: { browser_click: mcpNamesCost('playwright', [BROWSER[1]!]) },
    })
    expect(connector(ctl({ ENABLE_TOOL_SEARCH: 'false' }), 'claude', 'playwright')).toMatchObject({ tokens: toolCost(BROWSER[0]!), fullTokens: fullMcpCost(BROWSER) })
    write(config, '[mcp_servers.blender]\ncommand = "uvx"\nargs = ["blender-mcp"]\nenabled_tools = ["get_scene", "render"]\ndisabled_tools = ["render"]\n')
    expect(connector(ctl(), 'codex', 'blender')).toMatchObject({ enabledTools: ['get_scene'], tokens: toolCost(SCENE[0]!) })
    // Not measured: as before.
    expect(connector(ctl(), 'claude', 'postgres')).not.toHaveProperty('enabledTools')
  })

  it('the savings are the difference the inventory shows, simulated and real, also over another filter', () => {
    for (const env of [{}, { ENABLE_TOOL_SEARCH: 'false' }]) {
      const { ctl } = setUp({ profiles: { other: { name: 'Other', keywords: ['zzz'], tools: { playwright: ['browser_pdf_save'], blender: ['render'] } } } })
      const total = (ai: 'claude' | 'codex') => ctl(env).items(ai).filter((i) => i.enabled && !i.inLibrary && !/specialist/.test(i.name)).reduce((n, i) => n + i.tokens, 0)
      for (const ai of ['claude', 'codex'] as const) {
        for (const step of ['shots', 'other', 'plain', 'shots', null]) {
          const change = (simulate: boolean) => (step ? ctl(env).applyProfile(step, ai, { simulate }) : ctl(env).restore(ai, { simulate })!)
          const before = total(ai)
          const dry = change(true)
          const real = change(false)
          expect(real.savings).toBe(before - total(ai))
          expect(dry.savings).toBe(real.savings)
        }
      }
    }
  })

  it('the tools of a connector by its name, and the errors', () => {
    const { ctl, settings } = setUp()
    write(settings, { permissions: { deny: ['mcp__playwright__browser_click'] } })
    const [x] = ctl().connectorTools('Playwright')
    expect(x!.tools!.map((t) => t.on)).toEqual([true, false, true])
    expect(ctl().connectorTools('postgres')[0]).not.toHaveProperty('tools')
    expect(() => ctl().connectorTools('nope')).toThrow(/nope/)
  })

  it('the editor gets every measured tool, of a stashed connector too, and nothing from an AI with no filter', () => {
    const { ctl, settings } = setUp()
    write(settings, { permissions: { deny: ['mcp__playwright__browser_click'] } })
    const id = connector(ctl(), 'claude', 'playwright').id
    const before = ctl().profileTools('claude')!
    expect(before[id]!.tools.map((t) => t.on)).toEqual([true, false, true])
    expect(before[id]!.tools.every((t) => t.tokens > 0)).toBe(true)
    expect(Object.keys(before).some((x) => x.includes('postgres'))).toBe(false)
    ctl().store([id], { ai: 'claude' })
    expect(ctl().profileTools('claude')![id]!.tools.map((t) => t.name)).toEqual(before[id]!.tools.map((t) => t.name))
    ctl().items('cursor')
    expect(ctl().profileTools('cursor')).toBeNull()
  })
})