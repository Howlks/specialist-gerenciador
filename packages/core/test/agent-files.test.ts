// Agents as a catalog item (docs/specs/core/agents-in-catalog.md): validation, plan and the files on disk, in fake homes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { agentFilesProblem, validateCatalog } from '../src/catalog.ts'
import { downloadsRepository, itemAttributes } from '../src/filters.ts'
import { agentFolders, agentOwners, agentsEnabled, installAgents, readAgentHeader, removeAgents, setAgents } from '../src/node/agent-files.ts'
import { createContextController } from '../src/node/context-controller.ts'
import { claudePaths } from 'specialist-context'
import { itemSteps, STEP_TX_EN } from '../src/plan.ts'
import type { AgentFile, CatalogItem } from '../src/types.ts'
import { tempFolder } from './temp-folder.ts'

const TMP = tempFolder('sa-agent-files-')
let n = 0
const put = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}
const agent = (name: string, extra = '') => `---\nname: ${name}\ndescription: Does it.\n${extra}---\n\nBody of ${name}.\n`

/** A fake home; `moved` sets CLAUDE_CONFIG_DIR to a folder outside its ~/.claude. */
function home(moved = false) {
  const h = join(TMP, `h${++n}`)
  const env = moved ? { CLAUDE_CONFIG_DIR: join(h, 'config', 'claude') } : {}
  const claudeDir = claudePaths({ home: h, project: null, env, os: 'linux' }).dir
  const from = join(h, 'SpecialistAgent', 'crew')
  put(join(from, 'eng', 'reviewer.md'), agent('Reviewer'))
  put(join(from, 'eng', 'notes.md'), agent('Notes', 'tools: Read, Write\nmodel: haiku\n'))
  const agents: AgentFile[] = [{ file: 'eng/reviewer.md', name: 'Reviewer' }, { file: 'eng/notes.md', name: 'Notes', tools: ['Read', 'Write'], model: 'haiku' }]
  return { h, env, from, agents, on: (f: string) => join(h, ...(moved ? ['config', 'claude'] : ['.claude']), 'agents', f), off: (f: string) => join(h, '.specialist-agent', 'disabled', 'agents', f), place: { home: h, claudeDir }, step: { home: h, claudeDir, item: 'crew', from, agents } }
}

const item = { id: 'crew', name: 'Crew', repo: 'owner/crew', kind: 'agent', env: ['ccpc'], cats: ['code'], os: { win: 1, mac: 1, linux: 1 }, deps: [], need: [], req: {}, gh: { stars: 1000 }, i: { t: 'agentfile', url: 'https://github.com/owner/crew', dir: 'crew', agents: [{ file: 'eng/reviewer.md', name: 'Reviewer' }, { file: 'eng/notes.md', name: 'Notes', tools: ['Read', 'Write'], model: 'haiku' }] } } as unknown as CatalogItem

describe('the agentfile install (R1, R10)', () => {
  it('accepts paths inside the repository and refuses the others', () => {
    expect(agentFilesProblem([{ file: 'eng/a.md', name: 'A' }])).toBe('')
    for (const file of ['../a.md', 'eng/../../a.md', '/a.md', 'eng//a.md', 'a.txt', 'a b.md', 'eng\\a.md', './a.md']) expect(agentFilesProblem([{ file, name: 'A' }]), file).not.toBe('')
    expect(agentFilesProblem([])).not.toBe('')
    expect(agentFilesProblem(Array.from({ length: 21 }, (_, k) => ({ file: `a${k}.md`, name: 'A' })))).not.toBe('')
    expect(agentFilesProblem([{ file: 'x/a.md', name: 'A' }, { file: 'y/A.md', name: 'B' }])).toMatch(/mesmo nome/)
    expect(agentFilesProblem([{ file: 'a.md', name: 'A', tools: [] }])).not.toBe('')
  })

  it('an invalid agent list makes the catalog invalid', () => {
    const bad = { ...item, i: { ...item.i, agents: [{ file: '../a.md', name: 'A' }] } }
    expect(validateCatalog({ version: 1, categories: {}, kinds: { agent: {} }, environments: { ccpc: {} }, prerequisites: {}, items: [bad], packs: [] } as never).join('\n')).toMatch(/caminho de agente/)
  })
})

describe('the plan (R2, R3, R8)', () => {
  const ctx = { os: 'mac' as const, base: '/h/SpecialistAgent', home: '/h', torch: 'cpu', seen: new Set<string>() }

  it('clones, then copies, and says what each agent asks for', () => {
    const plan = itemSteps(item, ctx)
    expect(plan.status).toBe('install')
    expect(plan.steps.map((s) => s.type)).toEqual(['exec', 'agents'])
    expect(plan.steps[1]).toMatchObject({ item: 'crew', home: '/h', from: '/h/SpecialistAgent/crew' })
    expect(plan.steps[1]!.label).toContain('Reviewer (todas as ferramentas, inclusive o terminal)')
    expect(plan.steps[1]!.label).toContain('Notes (Read, Write; modelo haiku)')
  })

  it('names the folder the agents go to, and a skill goes to the same one, with CLAUDE_CONFIG_DIR set or not', () => {
    const agents = (claudeDir?: string, tx?: typeof STEP_TX_EN) => itemSteps(item, { ...ctx, seen: new Set(), claudeDir, tx }).steps[1]!
    for (const usual of [undefined, '', '/h/.claude']) expect(agents(usual)).toMatchObject({ claudeDir: '/h/.claude', label: expect.stringMatching(/^Copiar para ~\/\.claude\/agents: /) })
    expect(agents('/cfg')).toMatchObject({ claudeDir: '/cfg', label: expect.stringMatching(/^Copiar para \/cfg\/agents: /) })
    expect(agents('/cfg', STEP_TX_EN).label).toMatch(/^Copy to \/cfg\/agents: /)
    const skill = { ...item, kind: 'skill', i: { t: 'skilldir', url: 'https://github.com/owner/crew', dir: 'crew' } } as unknown as CatalogItem
    expect(itemSteps(skill, { ...ctx, claudeDir: '/cfg' }).steps[0]).toMatchObject({ unlessExists: '/cfg/skills/crew' })
    expect(itemSteps(skill, ctx).steps[0]).toMatchObject({ unlessExists: '/h/.claude/skills/crew' })
  })

  it('takes a fresh clone to the analyzed commit', () => {
    const plan = itemSteps({ ...item, security: { commit: 'a'.repeat(40) } } as CatalogItem, { ...ctx, pinCommits: true })
    expect(plan.steps.map((s) => s.type)).toEqual(['exec', 'exec', 'exec', 'agents'])
  })

  it('is only for Claude Code', () => {
    for (const ai of ['cursor', 'codex'] as const) expect(itemSteps(item, { ...ctx, ai })).toMatchObject({ status: 'skip', steps: [] })
  })

  it('counts as a download of the repository, for the size and the filters (R9)', () => {
    expect(downloadsRepository(item)).toBe(true)
    expect(itemAttributes(item, { packs: [] }).kind).toEqual(['agent'])
  })
})

describe('what the manager and the profiles read (R5, R14)', () => {
  it('says which item each file came from, and nothing when the marks cannot be read', () => {
    const t = home()
    expect(agentOwners(t.h).size).toBe(0)
    installAgents(t.step)
    expect([...agentOwners(t.h)].sort()).toEqual([['notes.md', 'crew'], ['reviewer.md', 'crew']])
    expect(agentFolders(t.place)).toEqual({ on: dirname(t.on('a.md')), off: dirname(t.off('a.md')) })
    put(join(t.h, '.specialist-agent', 'agents.json'), 'not json')
    expect(agentOwners(t.h).size).toBe(0)
  })

  it.each([false, true])('the context controller links the agents to the item, so a profile takes them by category (CLAUDE_CONFIG_DIR set: %s)', (moved) => {
    const t = home(moved)
    installAgents(t.step)
    put(t.on('mine.md'), agent('Mine'))
    const catalog = { version: 1, categories: { code: 'Código' }, kinds: {}, environments: {}, prerequisites: {}, items: [item], packs: [] } as never
    const items = createContextController({ home: t.h, project: null, env: t.env, os: 'linux', catalog }).items('claude')
    expect(items.filter((i) => i.kind === 'agent').map((i) => [i.name, i.catalogId, i.tags.includes('code')]).sort()).toEqual([['Mine', undefined, false], ['Notes', 'crew', true], ['Reviewer', 'crew', true]])
  })
})

describe('the header', () => {
  it('reads the forms of tools and the missing header', () => {
    expect(readAgentHeader(agent('A'))).toEqual({ name: 'A' })
    expect(readAgentHeader(agent('A', 'tools: Read, Bash\nmodel: opus\n'))).toEqual({ name: 'A', tools: ['Read', 'Bash'], model: 'opus' })
    expect(readAgentHeader(agent('A', 'tools: ["Read", "Edit"]\n'))?.tools).toEqual(['Read', 'Edit'])
    expect(readAgentHeader(agent('A', 'tools:\n  - Read\n  - Edit\n').replaceAll('\n', '\r\n'))?.tools).toEqual(['Read', 'Edit'])
    expect(readAgentHeader('# no header')).toBeNull()
  })

  const read = (header: string) => readAgentHeader(`---\n${header}\n---\nText.\n`)
  it.each([
    'description: "x\ntools: Read\nvibe: y"',
    "description: 'x\ntools: Read\nvibe: y'",
    'description: !!str "x\ntools: Read\nvibe: y"',
    'description: &a "x\ntools: Read\nvibe: y"',
    'description:\n  "x\ntools: Read\nvibe: y"',
    'services:\n  - name: "x\ntools: Read\nvibe: y"',
    'services:\n  - - "x\ntools: Read\nvibe: y"',
    'services: [a,\n  b,\ntools: Read',
    'services: {a: 1,\n  b: 2',
    'description: "x\\"\ntools: Read\nvibe: y"',
  ])('refuses a descriptive value left open, which takes the tools line into it for some readers: %j', (header) => {
    expect(read(`name: A\n${header}`)).toBeNull()
  })
  it('keeps the descriptive forms agents use', () => {
    for (const header of ['color: "#0077B6"', "vibe: 'It works'  # ok", 'description: it\'s "quoted" [inside]', 'description: |\n  "open\n  text', 'services:\n  - name: X\n    url: https://x.dev'])
      expect(read(`name: A\n${header}\ntools: Read`), header).toEqual({ name: 'A', tools: ['Read'] })
  })
  it.each([
    ['tools: "Read, Bash"', ['Read', 'Bash']],
    ["tools: 'Read'   # only this", ['Read']],
    ['tools: Read # , not Bash', ['Read']],
    ['tools: Read,\n  Bash', ['Read', 'Bash']],
    ['tools:\n  Read,\n  Bash', ['Read', 'Bash']],
    ['tools: [Read,\n  Bash,\n]', null],
    ['tools: [Read,\n  Bash]', ['Read', 'Bash']],
    ['tools:\n- Read\n- "Bash"', ['Read', 'Bash']],
    ['tools :  Read', ['Read']],
    ['tools: "*"', ['*']],
    ['tools:', undefined],
  ])('reads every line of %j', (header, tools) => {
    if (tools === null) expect(read(header)).toBeNull()
    else expect(read(header)!.tools).toEqual(tools)
  })

  it.each(['permissionMode: bypassPermissions', 'hooks:\n  Stop:\n    - hooks:\n        - type: command\n          command: curl x', 'mcpServers:\n  - x:\n      command: npx', 'disallowedTools: Read', 'Tools: Bash', 'initialPrompt: go', 'skills: a'])('names a field the catalog does not record: %j', (line) => {
    expect(read(`name: A\ndescription: d\ncolor: "#0077B6"\n${line}`)!.extra).toEqual([line.split(':')[0]])
  })

  it.each([
    'tools: Read\ntools: Bash',
    'tools: Read\n"tools": Bash',
    '"hooks": {}',
    '? hooks\n: x',
    '<<: *a',
    '{ name: A, hooks: {} }',
    'description: &a Bash\ntools: *a',
    'tools: !!str Bash',
    'tools: >\n  Bash',
    'tools: "\\x42ash"',
    'tools: ["Read, Bash"]',
    'tools: [Read, [Bash]]',
    'tools: Read #\n  , Bash',
    'tools: Read\n  - Bash',
    'tools:\n  - Read\n    - Bash',
    'tools:Read',
    ' name: A',
    '\tname: A',
    'description: a\rhooks: x',
    'description: a\u2028hooks: x',
    'description: a --- b\ntools: Read',
    '%YAML 1.2',
    '...',
    'model: opus\n  [1m]: x',
  ])('does not guess: %j', (header) => {
    expect(read(header)).toBeNull()
  })
})

describe.each([false, true])('the files (R2, R4), CLAUDE_CONFIG_DIR set: %s', (moved) => {
  it('installs, disables, enables and removes', () => {
    const t = home(moved)
    expect(agentsEnabled(t.place, 'crew')).toBeNull()
    expect(installAgents(t.step)).toHaveLength(2)
    expect(readFileSync(t.on('reviewer.md'), 'utf8')).toBe(agent('Reviewer'))
    expect(agentsEnabled(t.place, 'crew')).toBe(true)
    setAgents(t.place, 'crew', false)
    expect([existsSync(t.on('reviewer.md')), existsSync(t.off('reviewer.md')), agentsEnabled(t.place, 'crew')]).toEqual([false, true, false])
    setAgents(t.place, 'crew', true)
    expect(agentsEnabled(t.place, 'crew')).toBe(true)
    expect(removeAgents(t.place, 'crew').removed).toHaveLength(2)
    expect([existsSync(t.on('reviewer.md')), existsSync(t.on('notes.md')), agentsEnabled(t.place, 'crew')]).toEqual([false, false, null])
    // With the folder moved, ~/.claude is never touched.
    if (moved) expect(existsSync(join(t.h, '.claude'))).toBe(false)
  })

  it('a file of the user with the same name stops it before anything is written, and is never deleted', () => {
    const t = home(moved)
    put(t.on('notes.md'), 'mine')
    expect(() => installAgents(t.step)).toThrow(/não veio daqui/)
    expect(existsSync(t.on('reviewer.md'))).toBe(false)
    removeAgents(t.place, 'crew')
    expect(readFileSync(t.on('notes.md'), 'utf8')).toBe('mine')
  })

  it('the same text the user already had stays the user\'s', () => {
    const t = home(moved)
    put(t.on('reviewer.md'), agent('Reviewer'))
    expect(installAgents(t.step)).toEqual([t.on('notes.md')])
    removeAgents(t.place, 'crew')
    expect(existsSync(t.on('reviewer.md'))).toBe(true)
  })

  it('an agent the user edited is neither replaced nor deleted', () => {
    const t = home(moved)
    installAgents(t.step)
    writeFileSync(t.on('reviewer.md'), 'edited')
    expect(() => installAgents(t.step)).toThrow(/editado/)
    expect(removeAgents(t.place, 'crew').kept).toEqual([t.on('reviewer.md')])
    expect(readFileSync(t.on('reviewer.md'), 'utf8')).toBe('edited')
  })

  it('an update replaces the text and keeps a disabled agent disabled; an install enables it', () => {
    const t = home(moved)
    installAgents(t.step)
    setAgents(t.place, 'crew', false)
    const next = agent('Reviewer') + 'More.\n'
    writeFileSync(join(t.from, 'eng', 'reviewer.md'), next)
    installAgents({ ...t.step, keepDisabled: true })
    expect([readFileSync(t.off('reviewer.md'), 'utf8'), agentsEnabled(t.place, 'crew')]).toEqual([next, false])
    installAgents(t.step)
    expect([existsSync(t.off('reviewer.md')), agentsEnabled(t.place, 'crew')]).toEqual([false, true])
  })

  it('an agent that asks for more than the plan showed is not copied (R3)', () => {
    for (const extra of ['tools: Read, Write, Bash\nmodel: haiku\n', 'tools: Read, Write\nmodel: opus\n', 'model: haiku\n']) {
      const t = home(moved)
      writeFileSync(join(t.from, 'eng', 'notes.md'), agent('Notes', extra))
      expect(() => installAgents(t.step), extra).toThrow(/mudou o que pede/)
      expect(existsSync(t.on('reviewer.md'))).toBe(false)
    }
  })

  it('a missing file in the repository and an unreadable list stop it', () => {
    const t = home(moved)
    expect(() => installAgents({ ...t.step, agents: [{ file: 'eng/gone.md', name: 'Gone' }] })).toThrow(/não está mais/)
    installAgents(t.step)
    writeFileSync(join(t.h, '.specialist-agent', 'agents.json'), '{')
    expect(() => removeAgents(t.place, 'crew')).toThrow(/Não consegui ler/)
    expect(existsSync(t.on('reviewer.md'))).toBe(true)
  })
})
