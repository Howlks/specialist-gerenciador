// A rule as a catalog item (docs/specs/core/rules-in-catalog.md): the format, the plan and the download of its text.
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { ruleFileProblem, ruleKindProblem, validateCatalog } from '../src/catalog.ts'
import { itemAttributes, securityLabel } from '../src/filters.ts'
import { itemTok } from '../src/node/catalog-tokens.ts'
import { downloadRule, ruleStop, ruleUrl } from '../src/node/rule-source.ts'
import { MAX_RULE_BYTES, parseRule } from '../src/node/rules-install.ts'
import { pinnedCommit } from '../src/pinning.ts'
import { itemSteps, ruleCommand, STEP_TX_EN } from '../src/plan.ts'
import type { CatalogItem } from '../src/types.ts'
import { webPath } from '../src/web-install.ts'

const COMMIT = 'a'.repeat(40)
const sha = (x: string | Uint8Array) => createHash('sha256').update(x).digest('hex')
const TEXT = '---\napplyTo: "**"\n---\n# Tone\n\nShort answers.\n'
const read = { level: 'ok', commit: COMMIT, reading: { coverage: 'full', read: 1 } }
const item = (over: object = {}, body: string | Uint8Array = TEXT) =>
  ({ id: 'rule-tone', name: 'Tone', repo: 'owner/rules', kind: 'rule', env: ['ccpc'], cats: ['code'], os: { win: 1, mac: 1, linux: 1 }, deps: [], need: [], req: {}, gh: { stars: 1000 }, i: { t: 'rulefile', file: 'rules/tone.md', commit: COMMIT, sha256: sha(body) }, security: read, ...over }) as unknown as CatalogItem

describe('the rulefile install (R1)', () => {
  it('accepts a file at a commit with its hash, and refuses the others', () => {
    const i = { ...item().i } as unknown as Record<string, unknown>
    expect(ruleFileProblem(i)).toBe('')
    expect(ruleFileProblem({ ...i, file: '.cursor/rules/a.mdc' })).toBe('')
    for (const file of ['../a.md', 'x/../../a.md', '/a.md', 'x//a.md', './a.md', 'a.txt', 'a b.md', 'x\\a.md', '', 1, undefined]) expect(ruleFileProblem({ ...i, file }), String(file)).not.toBe('')
    for (const commit of ['main', 'A'.repeat(40), 'a'.repeat(39), undefined]) expect(ruleFileProblem({ ...i, commit }), String(commit)).not.toBe('')
    for (const sha256 of ['a'.repeat(63), undefined]) expect(ruleFileProblem({ ...i, sha256 }), String(sha256)).not.toBe('')
    expect(ruleFileProblem({ ...i, url: 'https://example.test' })).not.toBe('')
  })

  it('the kind and the install go together, in the catalog too', () => {
    expect(ruleKindProblem(item() as never)).toBe('')
    expect(ruleKindProblem({ kind: 'skill', i: item().i })).not.toBe('')
    expect(ruleKindProblem({ kind: 'rule', i: { t: 'info', msg: 'x' } })).not.toBe('')
    const problems = (m: CatalogItem) => validateCatalog({ version: 1, categories: {}, kinds: { rule: 'Rule', skill: 'Skill' }, environments: { ccpc: {} }, prerequisites: {}, items: [m], packs: [] } as never, { lang: 'en' }).join('\n')
    expect(problems(item())).not.toMatch(/rule path|go together/)
    expect(problems(item({ kind: 'skill' }))).toMatch(/go together/)
    expect(problems(item({ i: { ...item().i, file: '../a.md' } }))).toMatch(/invalid rule path/)
  })
})

describe('the plan and the paths (R2, R3)', () => {
  const ctx = { os: 'mac' as const, base: '/b', home: '/h', torch: 'cpu', seen: new Set<string>() }

  it('is a manual step that says the command, and nothing touches the disk', () => {
    const plan = itemSteps(item(), ctx)
    expect(plan.status).toBe('manual')
    expect(plan.steps).toEqual([{ type: 'msg', text: expect.stringContaining('npx specialist-agent rules install rule-tone') }])
    expect(itemSteps(item(), { ...ctx, ai: 'cursor', tx: STEP_TX_EN }).steps[0]).toMatchObject({ text: expect.stringContaining('rules install rule-tone --ai cursor --project') })
    expect(ruleCommand('x', 'claude')).toBe('npx specialist-agent rules install x')
  })

  it('goes to every AI that has rule files, and to no chat', () => {
    expect(itemAttributes(item(), { packs: [] }).target).toEqual(expect.arrayContaining(['claude-code', 'cursor', 'codex']))
    expect(webPath('codex', item())).toEqual({ kind: 'commands', commands: ['npx specialist-agent rules install rule-tone --ai codex'] })
    expect(webPath('claude', item())).toEqual({ kind: 'commands', commands: ['npx specialist-agent rules install rule-tone'] })
    for (const ai of ['claude-web', 'chatgpt'] as const) expect(webPath(ai, item())).toEqual({ kind: 'none' })
  })

  it('is pinned to its own commit, and weighs what the scan counted (R7)', () => {
    expect(pinnedCommit(item())).toBe(COMMIT)
    expect(securityLabel(item())).toBe('pinned')
    const tokens = { skills: {}, plugins: {}, rules: { 'rules/tone.md': 12 } }
    expect(itemTok(item(), tokens)).toBe(12)
    expect(itemTok(item({ i: { ...item().i, file: 'rules/other.md' } }), tokens)).toBeUndefined()
    expect(itemTok(item(), { skills: {}, plugins: {} })).toBeUndefined()
  })
})

describe('when a rule always applies', () => {
  const field = (front: string) => () => parseRule('a', `---\n${front}\n---\ntext\n`)

  it('takes a pattern that is every file, and what Cursor always applies', () => {
    for (const front of ['applyTo: "**"', "applyTo: '*'", 'globs: "**/*"', 'paths: ["**/*"]', 'globs: "*.ts"\nalwaysApply: true']) expect(field(front)().text, front).toBe('text')
  })

  it('refuses the ones for some files only', () => {
    for (const front of ['applyTo: "**/*.ts"', 'globs: "src/**"', 'paths: ["a.md"]', 'globs: "**/*"\nalwaysApply: false', 'trigger: glob']) expect(field(front), front).toThrow(expect.objectContaining({ code: 'scoped' }))
  })
})

describe('the download (R4)', () => {
  const answer = (body: ConstructorParameters<typeof Response>[0], init: ResponseInit = {}) => {
    const calls: { url: string; init: RequestInit | undefined }[] = []
    return { calls, fetch: (async (url: string, init2?: RequestInit) => (calls.push({ url, init: init2 }), new Response(body, init))) as unknown as typeof fetch }
  }
  const code = (c: string) => expect.objectContaining({ code: c })

  it('makes one GET of the file at the commit, with no redirect, and gives the rule of its text', async () => {
    const a = answer(TEXT)
    expect(await downloadRule(item(), a)).toEqual(parseRule('rule-tone', TEXT))
    expect(a.calls).toHaveLength(1)
    expect(a.calls[0]!.url).toBe(`https://raw.githubusercontent.com/owner/rules/${COMMIT}/rules/tone.md`)
    expect(a.calls[0]!.url).toBe(ruleUrl(item()))
    expect(a.calls[0]!.init).toMatchObject({ redirect: 'manual' })
  })

  it('refuses a blocked rule and a text the scan did not read, before any request', async () => {
    const a = answer(TEXT)
    const cases: [string, unknown][] = [
      ['blocked', { ...read, reviewed: { level: 'risk', blocked: true, note: 'x' } }],
      ['notAnalyzed', undefined],
      ['notAnalyzed', { ...read, commit: 'b'.repeat(40) }],
      ['notAnalyzed', { level: 'ok', commit: COMMIT, reading: { coverage: 'none', read: 0 } }],
    ]
    for (const [c, security] of cases) {
      expect(ruleStop(item({ security }))).toBe(c)
      await expect(downloadRule(item({ security }), a)).rejects.toEqual(code(c))
    }
    expect(a.calls).toEqual([])
  })

  it('refuses what is not the text curation read', async () => {
    await expect(downloadRule(item(), answer(TEXT + ' '))).rejects.toEqual(code('changed'))
    await expect(downloadRule(item(), answer('no', { status: 404 }))).rejects.toEqual(code('status'))
    await expect(downloadRule(item(), answer(null, { status: 302, headers: { location: 'https://example.test' } }))).rejects.toEqual(code('status'))
    const big = 'x'.repeat(MAX_RULE_BYTES + 1)
    await expect(downloadRule(item({}, big), answer(big))).rejects.toEqual(code('tooBig'))
    for (const bytes of [new Uint8Array([0xc3, 0x28]), new Uint8Array([97, 0, 98])]) await expect(downloadRule(item({}, bytes), answer(bytes))).rejects.toEqual(code('text'))
    await expect(downloadRule(item(), { fetch: async () => { throw new TypeError('fetch failed') } })).rejects.toEqual(code('network'))
  })

  it('refuses the text a file of the person would be refused for', async () => {
    const scoped = '---\nglobs: "*.ts"\n---\nx\n'
    await expect(downloadRule(item({}, scoped), answer(scoped))).rejects.toEqual(expect.objectContaining({ name: 'RuleError', code: 'scoped' }))
  })
})