// `rules` in the terminal (docs/specs/core/rules-and-instructions.md): the real program over a fake home folder.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AIS, AI_NAME } from 'specialist-context'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeHome, snapshot, write } from './small-home.ts'
import { rules, unify } from '../src/commands/rules.ts'
import type { Catalog, CatalogItem } from '@specialist-agent/core/types'
import { createContextController, useManagerLanguage } from '@specialist-agent/core/node/context-controller'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

function run(f: ReturnType<typeof createFakeHome>, args: string[], lang = 'en') {
  const env = { ...process.env, NO_COLOR: '1', SA_LANG: lang, HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', GEMINI_CLI_HOME: '', OPENCODE_CONFIG_DIR: '', XDG_CONFIG_HOME: '', SPECIALIST_CATALOG_URL: '' }
  const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd: f.project, timeout: 60000 })
  return { code: p.status, out: p.stdout, all: p.stdout + p.stderr }
}

describe('rules', { timeout: 120000 }, () => {
  it('lists what each AI reads, with the imports and the total, and changes nothing', () => {
    const f = createFakeHome()
    write(join(f.home, '.claude', 'rules', 'estilo.md'), 'Frases curtas.\n')
    write(join(f.project, 'CLAUDE.md'), '@guia.md @falta.md\n')
    write(join(f.project, 'guia.md'), 'g'.repeat(400))
    writeFileSync(join(f.home, '.claude', 'rules', 'ruim.md'), Buffer.from([0xc3, 0x28]))
    const before = snapshot(f.root)
    const r = run(f, ['rules'])
    expect(r.all).not.toMatch(/undefined|NaN/)
    expect(r.code).toBe(0)
    for (const name of ['Claude Code', 'Cursor', 'Codex']) expect(r.out).toContain(name)
    expect(r.out).toMatch(/rule\s+estilo\s+on/)
    expect(r.out).toMatch(/rule\s+ruim\s+unreadable/)
    expect(r.out).toMatch(/guia\.md: ~100 tokens/)
    expect(r.out).toMatch(/falta\.md: missing/)
    expect(r.out.match(/Instructions and rules always loaded: ~\d/g)).toHaveLength(3)
    const pt = run(f, ['rules', 'list', '--ai', 'claude'], 'pt')
    expect(pt.out).toContain('Instruções e regras sempre carregadas')
    expect(pt.out).not.toContain('Cursor')
    expect(snapshot(f.root)).toEqual(before)
  })

  it('lists the same with a policy that is not valid, in the project and in the computer: it only reads', () => {
    const f = createFakeHome()
    const plain = run(f, ['rules'])
    expect(plain.code).toBe(0)
    write(join(f.project, 'specialist-policy.json'), '{ broken')
    write(join(f.home, '.specialist-agent', 'policy.json'), '{"version": 9}')
    const before = snapshot(f.root)
    expect(run(f, ['rules'])).toEqual(plain)
    expect(snapshot(f.root)).toEqual(before)
  })

  it('refuses another action, a flag of the other action and an extra word', () => {
    const f = createFakeHome()
    for (const args of [['dance'], ['install'], ['remove'], ['install', 'a.md', 'b.md'], ['list', '--project'], ['unify', '--project'], ['list', '--yes'], ['unify', '--ai', 'claude'], ['unify', 'x'], ['list', '--all']]) expect(run(f, ['rules', ...args]).code, args.join(' ')).toBe(1)
  })

  it('unify shows the plan first, needs a yes and creates only what does not exist', () => {
    const f = createFakeHome()
    const file = join(f.project, 'CLAUDE.md')
    expect(run(f, ['rules', 'unify']).code).toBe(1)
    const dry = run(f, ['rules', 'unify', '--dry-run'])
    expect(dry.code).toBe(0)
    expect(dry.out).toContain('@AGENTS.md')
    expect(() => readFileSync(file)).toThrow('ENOENT')
    expect(run(f, ['rules', 'unify', '--yes']).code).toBe(0)
    expect(readFileSync(file, 'utf8')).toBe('@AGENTS.md\n')
    expect(run(f, ['rules', 'unify', '--yes']).out).toContain('already reads AGENTS.md')
    writeFileSync(file, 'mine')
    const exists = run(f, ['rules', 'unify', '--yes'])
    expect(exists.code).toBe(0)
    expect(exists.out).toMatch(/already\s+exists/)
    expect(readFileSync(file, 'utf8')).toBe('mine')
  })

  it('installs a rule in every AI and takes it out, with the text of the person as it was', () => {
    const f = createFakeHome()
    write(join(f.project, 'style.md'), '---\ndescription: d\n---\nShort answers.\n')
    const before = snapshot(f.root)
    const install = ['rules', 'install', 'style.md', '--ai', 'all']
    const stop = run(f, install)
    expect(stop.code).toBe(1)
    expect(stop.all).toContain('--yes')
    const dry = run(f, [...install, '--dry-run'])
    expect(dry.code).toBe(0)
    expect(dry.out).toContain('| Short answers.')
    expect(dry.out).toMatch(/Cursor: keeps/)
    expect(run(f, ['rules', 'install', 'style.md', '--ai', 'cursor', '--yes']).code).toBe(1)
    expect(run(f, ['rules', 'remove', 'style', '--ai', 'all', '--yes']).code).toBe(1)
    expect(snapshot(f.root)).toEqual(before)

    const done = run(f, [...install, '--yes'], 'pt')
    expect(done.code, done.all).toBe(0)
    expect(done.out).toContain('Vai instalar a regra style')
    expect(run(f, ['rules']).out).toMatch(/rule\s+style\s+on/)
    expect(run(f, [...install, '--yes']).out).toContain('already installed')
    const out = run(f, ['rules', 'remove', 'style', '--ai', 'all', '--yes'])
    expect(out.code, out.all).toBe(0)
    const after = Object.fromEntries(Object.entries(snapshot(f.root)).filter(([k]) => !k.startsWith('home/.specialist-agent/removed/') && k !== 'home/.specialist-agent/removals.json'))
    expect(after).toEqual(before)
  })

  it('reaches the other AIs with --ai all, and says which sessions of VS Code read the file', () => {
    const f = createFakeHome()
    for (const file of ['.gemini/config/mcp_config.json', '.gemini/settings.json', '.copilot/mcp-config.json', '.config/opencode/opencode.json']) write(join(f.home, file), '{}\n')
    write(join(f.project, 'style.md'), 'Short answers.\n')
    const files = ['.gemini/config/rules/style.md', '.gemini/GEMINI.md', '.copilot/copilot-instructions.md', '.config/opencode/AGENTS.md']
    const done = run(f, ['rules', 'install', 'style.md', '--ai', 'all', '--yes'])
    expect(done.code, done.all).toBe(0)
    for (const name of ['Antigravity', 'Gemini CLI', 'VS Code', 'OpenCode']) expect(done.out).toContain(name)
    expect(done.out).toMatch(/older\s+VS\s+Code\s+sessions/)
    for (const file of files) expect(readFileSync(join(f.home, file), 'utf8')).toContain('Short answers.')
    expect(run(f, ['rules', 'install', 'style.md', '--ai', 'vscode', '--project', '--yes']).out).not.toMatch(/older\s+VS\s+Code/)
    expect(run(f, ['rules', 'remove', 'style', '--ai', 'all', '--yes']).code).toBe(0)
    for (const file of files) expect(existsSync(join(f.home, file))).toBe(false)
  })

  it('does not install a rule that is stored in the library', () => {
    const f = createFakeHome()
    write(join(f.project, 'style.md'), 'Short answers.\n')
    expect(run(f, ['rules', 'install', 'style.md', '--yes']).code).toBe(0)
    const store = run(f, ['library', 'store', 'style'])
    expect(store.code, store.all).toBe(0)
    const again = run(f, ['rules', 'install', 'style.md', '--yes'])
    expect(again.code).toBe(1)
    expect(again.all).toContain('library return style')
    expect(existsSync(join(f.home, '.claude', 'rules', 'style.md'))).toBe(false)
  })

  it('the team policy decides by the name of the rule, and an invalid one stops both', () => {
    const f = createFakeHome()
    const policy = (p: object) => write(join(f.project, 'specialist-policy.json'), JSON.stringify({ version: 1, ...p }))
    write(join(f.project, 'style.md'), 'Short answers.\n')
    const go = (...args: string[]) => run(f, ['rules', ...args, '--yes'])
    const own = join(f.home, '.claude', 'rules', 'style.md')
    for (const p of [{ forbidden: { items: ['style'] } }, { allowed: { items: ['other'], owners: ['howlks'] } }, { version: 9 }]) {
      policy(p)
      expect(go('install', 'style.md').code).toBe(1)
      expect(existsSync(own)).toBe(false)
    }
    policy({ allowed: { items: ['style'] }, required: ['style'] })
    expect(go('install', 'style.md').code).toBe(0)
    const held = go('remove', 'style')
    expect(held.code).toBe(1)
    expect(held.all).toContain('requires')
    policy({ version: 9 })
    expect(go('remove', 'style').code).toBe(1)
    expect(existsSync(own)).toBe(true)
    policy({ forbidden: { items: ['style'] } })
    expect(go('remove', 'style').code).toBe(0)
    expect(existsSync(own)).toBe(false)
  })

  it('a no in the question changes nothing', async () => {
    const f = createFakeHome()
    let asked = 0
    const answer = (yes: boolean) => async () => {
      asked++
      return yes
    }
    expect(await unify({}, { folder: f.project, home: f.home, confirm: answer(false) })).toBe(0)
    expect(existsSync(join(f.project, 'CLAUDE.md'))).toBe(false)
    expect(await unify({}, { folder: f.project, home: f.home, confirm: answer(true) })).toBe(0)
    expect(existsSync(join(f.project, 'CLAUDE.md'))).toBe(true)
    expect(asked).toBe(2)
  })
})

describe('rules install <id> (docs/specs/core/rules-in-catalog.md R3 to R5)', { timeout: 120000 }, () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  const COMMIT = 'a'.repeat(40)
  const TEXT = '---\napplyTo: "**"\n---\n# Tone\n\nShort answers.\n'
  const security = { level: 'ok', commit: COMMIT, reading: { coverage: 'full', read: 1 } }
  const rule = (over: object = {}) =>
    ({ id: 'rule-tone', name: 'Tone', repo: 'owner/rules', kind: 'rule', env: ['ccpc'], cats: [], deps: [], need: [], req: {}, os: { win: 1, mac: 1, linux: 1 }, gh: { stars: 5, license: 'MIT' }, i: { t: 'rulefile', file: 'rules/tone.md', commit: COMMIT, sha256: createHash('sha256').update(TEXT).digest('hex') }, security, ...over }) as unknown as CatalogItem
  const app = { ...rule(), id: 'some-app', name: 'Some app', kind: 'app', i: { t: 'info', msg: 'x' } } as unknown as CatalogItem

  /** One run over a fake home, with a fake catalog and a fake download; what it printed and how many downloads it made. */
  function setup(item = rule(), body = TEXT, answer: ResponseInit = {}) {
    vi.stubEnv('SA_LANG', 'en')
    useManagerLanguage(process.env, 'en')
    const f = createFakeHome()
    const catalog = { version: 1, updatedAt: '2026-12-25', kinds: { rule: 'Rule', app: 'Program' }, categories: {}, environments: {}, prerequisites: {}, items: [item, app], packs: [] } as unknown as Catalog
    const lines: string[] = []
    for (const k of ['log', 'error'] as const) vi.spyOn(console, k).mockImplementation((s = '') => void lines.push(String(s)))
    let downloads = 0
    const go = (word: string, flags: Record<string, string | true> = {}, yes: boolean | null = true, action: 'install' | 'remove' = 'install') => {
      lines.length = 0
      const ctl = createContextController({ home: f.home, project: f.project, catalog, env: {}, os: 'linux' })
      return rules(() => ctl, [action, word], flags, {
        folder: f.project,
        home: f.home,
        confirm: yes === null ? null : async () => yes,
        catalog: async () => ({ catalog }),
        fetch: (async () => (downloads++, new Response(body, answer))) as unknown as typeof fetch,
      })
    }
    return { f, go, out: () => lines.join('\n').replace(/\s+/g, ' '), downloads: () => downloads, items: () => createContextController({ home: f.home, project: f.project, catalog, env: {}, os: 'linux' }).items('claude') }
  }

  it('shows the source and the whole text, and installs the same file a local one gives', async () => {
    const t = setup()
    const before = snapshot(t.f.root)
    expect(await t.go('rule-tone', { dryRun: true })).toBe(0)
    for (const x of ['Tone rule-tone', `github.com/owner/rules/blob/${COMMIT}/rules/tone.md`, 'License: MIT', 'Security: Analyzed', '| Short answers.', 'Dry run.']) expect(t.out()).toContain(x)
    expect(await t.go('rule-tone', {}, false)).toBe(0)
    expect(await t.go('rule-tone', {}, null)).toBe(1)
    expect(snapshot(t.f.root)).toEqual(before)
    expect(await t.go('rule-tone', { yes: true })).toBe(0)
    expect(t.out()).toContain('library store rule-tone')
    const file = join(t.f.home, '.claude', 'rules', 'rule-tone.md')
    const fromCatalog = readFileSync(file, 'utf8')
    expect(t.items().find((i) => i.kind === 'rule' && i.name === 'rule-tone')).toMatchObject({ catalogId: 'rule-tone' })
    const own = setup()
    write(join(own.f.project, 'rule-tone.md'), TEXT)
    expect(await own.go(join(own.f.project, 'rule-tone.md'), { yes: true })).toBe(0)
    expect(own.downloads()).toBe(0)
    expect(readFileSync(join(own.f.home, '.claude', 'rules', 'rule-tone.md'), 'utf8')).toBe(fromCatalog)
  })

  it('without an answer from GitHub, says so in both languages, that later is enough, and writes nothing (core/download-retry.md R9)', async () => {
    // It asks for an hour: not asked again now.
    const t = setup(rule(), 'busy', { status: 503, headers: { 'retry-after': '3600' } })
    const before = snapshot(t.f.root)
    expect(await t.go('rule-tone', { yes: true })).toBe(1)
    expect(t.out()).toContain('The GitHub server did not answer (503). Trying again later is enough.')
    useManagerLanguage(process.env, 'pt')
    vi.stubEnv('SA_LANG', 'pt')
    expect(await t.go('rule-tone', { yes: true })).toBe(1)
    expect(t.out()).toContain('O servidor do GitHub não respondeu (503). Basta tentar de novo mais tarde.')
    expect(t.downloads()).toBe(2)
    expect(snapshot(t.f.root)).toEqual(before)
  })

  it.each(AIS)('goes into %s, and out, with the files as they were', async (ai) => {
    const t = setup()
    for (const file of ['.gemini/config/mcp_config.json', '.gemini/settings.json', '.copilot/mcp-config.json', '.config/devin/mcp_config.json', '.config/opencode/opencode.json']) write(join(t.f.home, file), '{}\n')
    const files = () => Object.fromEntries(Object.entries(snapshot(t.f.root)).filter(([k]) => !k.startsWith('home/.specialist-agent/')))
    const before = files()
    // Cursor has no file for the user's rules.
    const flags: Record<string, string | true> = { ai, yes: true, ...(ai === 'cursor' ? { project: true } : {}) }
    expect(await t.go('rule-tone', flags), t.out()).toBe(0)
    expect(t.out()).toContain(AI_NAME[ai])
    const added = Object.entries(files()).filter(([k, v]) => before[k] !== v)
    expect(added).toHaveLength(1)
    expect(added[0]![1]).toContain('Short answers.')
    expect(await t.go('rule-tone', flags, true, 'remove')).toBe(0)
    expect(files()).toEqual(before)
  })

  it('each refusal exits with 1, says why and leaves the home as it was', async () => {
    const cases: [CatalogItem, string, string, RegExp, number][] = [
      [rule(), TEXT, 'rule-tonn', /Could not find.*Did you mean: rule-tone\?.*--update/, 0],
      [rule(), TEXT, 'constructor', /Could not find/, 0],
      [rule(), TEXT, 'some-app', /type Program, not a rule.*install some-app/, 0],
      [rule({ security: undefined }), TEXT, 'rule-tone', /has not read/, 0],
      [rule({ security: { ...security, reviewed: { level: 'risk', blocked: true, note: 'Ruim.', noteEn: 'Sends data.' } } }), TEXT, 'rule-tone', /blocked.*Sends data\./, 0],
      [rule(), `${TEXT}more`, 'rule-tone', /not the text curation read/, 1],
    ]
    for (const [item, body, word, why, downloads] of cases) {
      const t = setup(item, body)
      const before = snapshot(t.f.root)
      expect(await t.go(word, { yes: true }), word).toBe(1)
      expect(t.out()).toMatch(why)
      expect(t.out()).toContain('Nothing changed.')
      expect(t.downloads()).toBe(downloads)
      expect(snapshot(t.f.root)).toEqual(before)
    }
  })

  it('advanced use and the risk seal need --advanced next to --yes, after the warning', async () => {
    for (const item of [rule({ advanced: 1, risk: 'Changes everything.' }), rule({ security: { ...security, level: 'risk' } })]) {
      const t = setup(item)
      const before = snapshot(t.f.root)
      expect(await t.go('rule-tone', { yes: true })).toBe(1)
      expect(t.out()).toMatch(/Changes everything\.|Security: Risk/)
      expect(snapshot(t.f.root)).toEqual(before)
      expect(await t.go('rule-tone', { yes: true, advanced: true })).toBe(0)
    }
  })

  it('the policy judges the item, with its owner, before the download', async () => {
    const t = setup()
    const policy = (p: object) => write(join(t.f.project, 'specialist-policy.json'), JSON.stringify({ version: 1, ...p }))
    policy({ allowed: { owners: ['someone'] } })
    expect(await t.go('rule-tone', { yes: true })).toBe(1)
    expect(t.downloads()).toBe(0)
    policy({ allowed: { owners: ['owner'] } })
    expect(await t.go('rule-tone', { yes: true })).toBe(0)
  })

  it('--update and --advanced are only for a rule of the catalog', async () => {
    const t = setup()
    write(join(t.f.project, 'style.md'), 'Short.\n')
    for (const flag of ['update', 'advanced']) await expect(t.go(join(t.f.project, 'style.md'), { [flag]: true })).rejects.toThrow(`--${flag}`)
  })

  it('shows a character that would hide text as its code', async () => {
    const body = `Good.${String.fromCharCode(27)}[2K${String.fromCodePoint(0x202e)}bad${String.fromCodePoint(0x200b)}\n`
    const t = setup(rule({ i: { ...rule().i, sha256: createHash('sha256').update(body).digest('hex') } }), body)
    expect(await t.go('rule-tone', { dryRun: true })).toBe(0)
    expect(t.out()).toContain('| Good.<U+001B>[2K<U+202E>bad<U+200B>')
  })
})