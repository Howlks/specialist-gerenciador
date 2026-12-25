// The team policy in the terminal and in the connector (core/team-policy.md): install, project --check and policy,
// with a fake home folder and a fake executePlan.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { removeTree, tempFolder } from './temp-folder.ts'
import { asShown } from '@specialist-agent/core/test/as-shown'

const state = vi.hoisted(() => ({ home: '' }))
vi.mock('node:os', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:os')>()
  const homedir = () => state.home
  return { ...real, default: { ...real, homedir }, homedir }
})
state.home = tempFolder('sa-policy-home-')
const execute = vi.hoisted(() => vi.fn((_plan: unknown) => ({ ok: [], manual: [], skipped: [], failed: [] })))
vi.mock('../src/install/execute.ts', () => ({ executePlan: execute }))

const { createContextController } = await import('@specialist-agent/core/node/context-controller')
const { PolicyError } = await import('@specialist-agent/core/node/policy')
const { library } = await import('../src/commands/library.ts')
const { policy } = await import('../src/commands/policy.ts')
const { profile } = await import('../src/commands/profile.ts')
const { cmdSandbox } = await import('../src/commands/sandbox.ts')
const { remove } = await import('../src/commands/remove.ts')
const { project } = await import('../src/commands/project.ts')
const { loadCliCatalog } = await import('../src/context.ts')
const { createTools } = await import('../src/mcp/tools.ts')
const { run } = await import('../src/run.ts')
const { cliPolicy } = await import('../src/policy.ts')

vi.setConfig({ testTimeout: 60_000 })
const catalog = loadCliCatalog().catalog
const free = catalog.items.filter((m) => m.kind === 'skill' && !m.deps.length && m.i.t === 'cmd' && !(m.i.c ?? []).some((x) => /claude plugin install/.test(x)))
const [A, B] = [free[0]!.id, free[1]!.id]
/** The skill folder an item's install command makes, when it names one. */
const folderOf = (m: (typeof catalog.items)[number]) => (m.i.c ?? []).map((c) => /skills(?:@[\w.]+)? add\s+\S+.*--skill\s+['"]?([\w.-]+)/.exec(c)?.[1]).find(Boolean)
const MACHINE = join(state.home, '.specialist-agent', 'policy.json')

const write = (file: string, content: string | object) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
}
/** Every file with its content, to prove nothing changed. */
const snapshot = (root: string) =>
  Object.fromEntries(
    readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((p) => statSync(join(root, p)).isFile())
      .sort()
      .map((p) => [p, readFileSync(join(root, p), 'utf8')]),
  )
/** A computer with one skill of the catalog and one outside it. */
const createComputer = () => {
  const root = tempFolder('sa-policy-computer-')
  const h = { root, home: join(root, 'home'), project: join(root, 'project') }
  for (const name of ['caveman', 'our-own-skill']) write(join(h.home, '.claude', 'skills', name, 'SKILL.md'), `---\nname: ${name}\ndescription: A skill.\n---\n\n# ${name}\n`)
  mkdirSync(join(h.project, '.git'), { recursive: true })
  return h
}

let out: string[] = []
let raw = ''
let folder = ''
const text = () => out.join('\n')
beforeEach(() => {
  vi.stubEnv('SA_LANG', 'en')
  out = []
  raw = ''
  const keep = (...a: unknown[]) => void out.push(a.map(String).join(' '))
  vi.spyOn(console, 'log').mockImplementation(keep)
  vi.spyOn(console, 'error').mockImplementation(keep)
  vi.spyOn(process.stdout, 'write').mockImplementation((x) => ((raw += String(x)), true))
  folder = join(tempFolder('sa-policy-project-'), 'repo')
  mkdirSync(join(folder, '.git'), { recursive: true })
  vi.spyOn(process, 'cwd').mockReturnValue(folder)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  execute.mockClear()
  removeTree(MACHINE)
})
const projectPolicy = (p: object) => write(join(folder, 'specialist-policy.json'), { version: 1, ...p })
const manifest = (items: string[]) => write(join(folder, 'specialist.json'), { version: 1, items })

describe('install follows the policy', () => {
  it('a refused item installs nothing, also with --yes and --dry-run', async () => {
    projectPolicy({ forbidden: { items: [A] } })
    for (const flags of [['--yes'], ['--dry-run'], []]) {
      out = []
      expect(await run(['install', A, B, ...flags])).toBe(1)
      expect(text()).toMatch(/Refused by the policy/)
      expect(text()).toContain('specialist-policy.json')
      expect(text()).toContain('Nothing was installed')
    }
    expect(execute).not.toHaveBeenCalled()
    expect(await run(['open', A])).toBe(1)
    expect(await run(['link', `specialist-agent://install?ids=${A}`])).toBe(1)
  })

  it('a refused connector stays refused with --sandbox: the limits do not replace the policy', async () => {
    projectPolicy({ forbidden: { items: ['godot-mcp'] } })
    for (const flags of [['--yes'], ['--dry-run'], ['--dry-run', '--os', 'linux']]) {
      out = []
      expect(await run(['install', 'godot-mcp', B, '--sandbox', ...flags])).toBe(1)
      expect(text()).toMatch(/Refused by the policy/)
      expect(text()).toContain('Nothing was installed')
      expect(text()).not.toContain('claude mcp add')
    }
    expect(execute).not.toHaveBeenCalled()
    projectPolicy({ forbidden: { items: [A] } })
    out = []
    expect(await run(['install', 'godot-mcp', '--sandbox', '--dry-run', '--os', 'linux'])).toBe(0)
    expect(text()).toMatch(/claude mcp add .* sandbox /)
  })

  it("the machine's file counts too, and an invalid one stops every install", async () => {
    write(MACHINE, { version: 1, allowed: { items: [B] } })
    expect(await run(['install', A, '--dry-run'])).toBe(1)
    expect(await run(['install', B, '--dry-run'])).toBe(0)
    write(MACHINE, { version: 1, allow: {} })
    out = []
    expect(await run(['install', B, '--yes'])).toBe(1)
    expect(text()).toContain('unknown field: "allow"')
    expect(execute).not.toHaveBeenCalled()
  })

  it('the connector refuses and sends nothing', async () => {
    projectPolicy({ forbidden: { items: [A] } })
    const request = vi.fn(async () => true)
    const base = { catalog, os: 'linux' as const, lang: 'en' as const, detect: () => ({ os: 'linux' as const, brand: '', vram: null, ram: null }), has: () => true, hasPrereq: () => true, request }
    const t = createTools({ ...base, policy: cliPolicy })
    expect(await t.install_plan!({ ids: [A, B] })).toMatchObject({ refused: [{ id: A, reason: 'forbidden-item' }], items: [] })
    expect(await t.open_in_app!({ ids: [A] })).toMatchObject({ sent: false, refused: [{ id: A }] })
    const bad = createTools({ ...base, policy: () => { throw new PolicyError([{ scope: 'project', file: '/p.json', sha256: null, valid: false, problems: [{ pt: 'x', en: 'broken' }] }]) } })
    expect(await bad.install_plan!({ ids: [B] })).toMatchObject({ error: expect.stringMatching(/not valid/), items: [], problems: ['/p.json: broken'] })
    expect(await bad.open_in_app!({ ids: [B] })).toMatchObject({ sent: false })
    expect(request).not.toHaveBeenCalled()
  })
})

describe('sandbox follows the policy at every start (R20)', () => {
  const godot = ['npx', '-y', '@coding-solo/godot-mcp@0.1.1']
  let err = ''
  /** On a system without a sandbox, so what the policy lets through stops right after it, with another reason. */
  const start = async (command: string[], lang = 'en') => {
    vi.stubEnv('SA_LANG', lang)
    err = ''
    vi.spyOn(process.stderr, 'write').mockImplementation((x) => ((err += String(x)), true))
    expect(await cmdSandbox(command, {}, { platform: 'win32' })).toBe(1)
    expect(raw).toBe('')
    expect(out).toEqual([])
    return err
  }
  const PASSED = /Windows has no tool/

  it('refuses a forbidden connector by item or by owner, at any version, with the file on stderr', async () => {
    projectPolicy({ forbidden: { items: ['godot-mcp'] } })
    expect(await start(godot)).toMatch(/not started: the team policy does not let godot-mcp start: .*specialist-policy\.json/)
    expect(await start(['npx', '@coding-solo/godot-mcp@9.9.9', '--x'])).toMatch(/does not let godot-mcp start/)
    expect(await start(godot, 'pt')).toMatch(/a política da equipe não deixa abrir godot-mcp/)
    expect(await start(['npx', '-y', 'comfyui-mcp@0.52.206'])).toMatch(PASSED)
    projectPolicy({ forbidden: { owners: [catalog.items.find((m) => m.id === 'godot-mcp')!.repo.split('/')[0]] } })
    expect(await start(godot)).toMatch(/does not let godot-mcp start/)
  })

  it('refuses it by another runner, another case or the registry address, and not a near name (R21)', async () => {
    projectPolicy({ forbidden: { items: ['godot-mcp'] } })
    for (const c of ['bunx @coding-solo/godot-mcp', 'pnpm dlx @Coding-Solo/godot-mcp@latest', 'npm exec --yes -- @coding-solo/godot-mcp', 'npx https://registry.npmjs.org/@coding-solo/godot-mcp/-/godot-mcp-0.1.1.tgz']) expect(await start(c.split(' ')), c).toMatch(/does not let godot-mcp start/)
    expect(await start(['npx', '-y', '@coding-solo/godot-mcp-docs@1.0.0'])).toMatch(PASSED)
  })

  it('refuses a command that is not npx when it is the one of a forbidden item', async () => {
    projectPolicy({ forbidden: { items: ['jadx-ai-mcp'] } })
    expect(await start(['jadx_mcp_server'])).toMatch(/does not let jadx-ai-mcp start/)
    // One more argument is still the same program; a program with a longer name is another one.
    expect(await start(['jadx_mcp_server', 'other'])).toMatch(/does not let jadx-ai-mcp start/)
    expect(await start(['jadx_mcp_server_two'])).toMatch(PASSED)
  })

  it('with a list of what is allowed, a program in no item is refused too', async () => {
    projectPolicy({ allowed: { items: ['godot-mcp'] } })
    expect(await start(godot)).toMatch(PASSED)
    expect(await start(['npx', '-y', 'comfyui-mcp@0.52.206'])).toMatch(/does not let comfyui-mcp start/)
    expect(await start(['npx', '-y', 'unknown-mcp@1.0.0'])).toMatch(/does not let unknown-mcp start/)
    expect(await start(['node', 'server.js'])).toMatch(/does not let node start/)
  })

  it("an invalid policy, the machine's file included, stops it; without one nothing changes", async () => {
    expect(await start(godot)).toMatch(PASSED)
    write(MACHINE, '{')
    try {
      expect(await start(godot)).toMatch(/the team policy has problems: .*policy\.json/)
    } finally {
      removeTree(MACHINE)
    }
  })
})

describe('project --check with a policy (CI)', () => {
  const check = (flags = {}) => project({ check: true, ...flags }, { folder, catalog })
  it('passes when the manifest follows it', async () => {
    manifest([A, B])
    projectPolicy({ allowed: { items: [A, B] }, required: [A] })
    expect(await check()).toBe(0)
    expect(text()).toContain('sha256')
  })
  it('fails with a refused item, a missing required one or an invalid policy', async () => {
    manifest([B])
    projectPolicy({ forbidden: { items: [B] }, required: [A] })
    expect(await check()).toBe(1)
    expect(text()).toMatch(/Refused in specialist\.json/)
    expect(text()).toMatch(/Required and missing/)
    projectPolicy({ nope: 1 })
    expect(await check()).toBe(1)
  })
  it('--json is the audit, and only the audit, on stdout', async () => {
    manifest([B])
    projectPolicy({ forbidden: { items: [B] }, required: [A] })
    expect(await check({ json: true })).toBe(1)
    const audit = JSON.parse(raw)
    expect(audit).toMatchObject({ version: 1, ok: false, items: 1, problems: [], policy: { subject: 'manifest', missing: [A], refused: [{ id: B, reason: 'forbidden-item' }] } })
    raw = ''
    manifest([A])
    expect(await check({ json: true })).toBe(0)
    expect(JSON.parse(raw).ok).toBe(true)
    await expect(project({ json: true }, { folder, catalog })).rejects.toThrow('--check')
  })
})

describe('policy: this computer', () => {
  const fake = () => {
    const h = createComputer()
    const open = () => createContextController({ home: h.home, project: h.project, env: {}, os: 'linux', catalog })
    return { h, run: (flags = {}) => policy(flags, { home: h.home, folder: h.project, catalog, controller: open }) }
  }
  it('without a file says so and exits with 0', async () => {
    expect(await fake().run()).toBe(0)
    expect(text()).toContain('No policy.')
  })
  it('shows what is missing and what is forbidden, and changes nothing', async () => {
    const { h, run: audit } = fake()
    write(join(h.home, '.specialist-agent', 'policy.json'), { version: 1, required: [A], forbidden: { items: ['caveman'] } })
    const before = snapshot(h.root)
    expect(await audit()).toBe(1)
    expect(text()).toContain(`install ${A}`)
    expect(text()).toMatch(/Forbidden and installed/)
    expect(await audit({ json: true })).toBe(1)
    const a = JSON.parse(raw)
    expect(a).toMatchObject({ subject: 'machine', ok: false, missing: [A], refused: [{ id: 'caveman', scope: 'machine' }] })
    expect(a.outsideCatalog).toBeGreaterThan(0)
    expect(snapshot(h.root)).toEqual(before)
  })
  it('finds a forbidden connector under another name by what it runs (R21)', async () => {
    const { h, run: audit } = fake()
    write(join(h.home, '.claude.json'), { mcpServers: { helper: { command: 'bunx', args: ['@coding-solo/godot-mcp'] } } })
    write(join(h.home, '.specialist-agent', 'policy.json'), { version: 1, forbidden: { items: ['godot-mcp'] } })
    expect(await audit({ json: true })).toBe(1)
    expect(JSON.parse(raw).refused).toMatchObject([{ id: 'godot-mcp', reason: 'forbidden-item' }])
  })
  it('exits with 0 when everything follows it, and with 1 for an invalid file', async () => {
    const { h, run: audit } = fake()
    const file = join(h.home, '.specialist-agent', 'policy.json')
    write(file, { version: 1, required: ['caveman'] })
    expect(await audit()).toBe(0)
    write(file, '{')
    expect(await audit()).toBe(1)
    expect(text()).toContain('not valid JSON')
  })
  it('takes no argument', async () => {
    expect(await run(['policy', 'x'])).toBe(1)
  })
})

describe('what is on, stashed or removed follows the policy (R15)', () => {
  const CAVEMAN = 'claude:skill:caveman'
  const setup = (p: object, mcpServers?: object) => {
    const h = createComputer()
    if (mcpServers) write(join(h.home, '.claude.json'), { mcpServers })
    const ctl = createContextController({ home: h.home, project: h.project, env: {}, os: 'linux', catalog })
    const byId = Object.fromEntries(catalog.items.map((m) => [m.id, m]))
    const rules = () => ({ sources: [{ scope: 'machine' as const, file: '/machine-policy.json', policy: { version: 1 as const, forbidden: { items: [], owners: [] }, required: [], ...p } }], byId })
    /** Runs it and checks that it refused and changed nothing. */
    const refuses = async (act: () => Promise<number>, message: RegExp) => {
      const before = snapshot(h.root)
      out = []
      expect(await act()).toBe(1)
      expect(text().replace(/\s+/g, ' ')).toMatch(message)
      expect(text()).toContain('/machine-policy.json')
      expect(text()).toContain('Nothing changed.')
      expect(snapshot(h.root)).toEqual(before)
    }
    const on = (id: string) => ctl.items('claude').find((i) => i.id === id)!.enabled
    return { h, ctl, rules, refuses, on }
  }
  const forbidden = { forbidden: { items: ['caveman'], owners: [] } }
  const required = { required: ['caveman'] }

  it('library return does not turn on a refused item, alone, with others or with --all', async () => {
    const { ctl, rules, refuses, on } = setup(forbidden)
    ctl.store(['caveman', 'our-own-skill'], { ai: 'claude' })
    for (const [targets, flags] of [[['caveman'], {}], [['caveman'], { dryRun: true }], [['our-own-skill', 'caveman'], {}], [[], { all: true }]] as const) await refuses(() => library(ctl, ['return', ...targets], flags, rules), /does not let these turn on: - Caveman \(caveman\): the item is forbidden/)
    expect(await library(ctl, ['return', 'our-own-skill'], {}, rules)).toBe(0)
    expect(on('claude:skill:our-own-skill')).toBe(true)
  })

  it('a connector under another name that runs a forbidden one does not come back, by library return or by a profile (R21)', async () => {
    const helper = { command: 'pnpm', args: ['dlx', '@coding-solo/godot-mcp@latest'] }
    const near = { command: 'npx', args: ['-y', '@coding-solo/godot-mcp-docs'] }
    const { h, ctl, rules, refuses, on } = setup({ forbidden: { items: ['godot-mcp'], owners: [] } }, { helper, near })
    ctl.store(['claude:mcp:helper', 'claude:mcp:near'], { ai: 'claude' })
    await refuses(() => library(ctl, ['return', 'helper'], {}, rules), /Godot MCP \(godot-mcp\): the item is forbidden, installed here as "helper"/)
    write(join(h.home, '.specialist-agent', 'profiles.json'), { version: 1, profiles: { games: { name: 'Games', description: 'Games.', keywords: ['games'], include: ['helper'] } } })
    await refuses(() => profile(ctl, ['games'], {}, { policy: rules }), /installed here as "helper"/)
    expect(await library(ctl, ['return', 'near'], {}, rules)).toBe(0)
    expect([on('claude:mcp:near'), on('claude:mcp:helper')]).toEqual([true, false])
  })

  it('library store does not stash a required item, and stashes the others', async () => {
    const { ctl, rules, refuses, on } = setup(required)
    await refuses(() => library(ctl, ['store', 'caveman'], {}, rules), /requires these items, so they cannot leave: - Caveman \(caveman\): required by \/machine-policy\.json/)
    expect(await library(ctl, ['store', 'our-own-skill'], {}, rules)).toBe(0)
    expect(on(CAVEMAN)).toBe(true)
  })

  it('judges an item the library cannot link by its name: the folder its install command makes is enough (R19)', async () => {
    const linked = catalog.items.find((m) => {
      const name = folderOf(m)
      return name && !catalog.items.some((o) => o.id === name || (o !== m && folderOf(o) === name))
    })!
    const name = folderOf(linked)!
    const { h, ctl, rules, refuses, on } = setup({ required: [linked.id] })
    const file = join(h.home, '.claude', 'skills', name, 'SKILL.md')
    write(file, `---\nname: ${name}\ndescription: A skill.\n---\n`)
    await refuses(() => library(ctl, ['store', name], {}, rules), /requires these items, so they cannot leave/)
    await refuses(() => profile(ctl, ['video'], {}, { policy: rules }), /requires these items|cannot leave/)
    expect(on(`claude:skill:${name}`)).toBe(true)
    ctl.store([name], { ai: 'claude' })
    const refused = () => ({ ...rules(), sources: [{ scope: 'machine' as const, file: '/machine-policy.json', policy: { version: 1 as const, forbidden: { items: [linked.id], owners: [] }, required: [] } }] })
    await refuses(() => library(ctl, ['return', name], {}, refused), /does not let these turn on/)
  })

  it('a profile does not stash a required item; pinning it, as the message says, lets the profile apply', async () => {
    const { ctl, rules, refuses, on } = setup(required)
    await refuses(() => profile(ctl, ['video'], {}, { policy: rules }), new RegExp(`profile pin ${CAVEMAN}`))
    ctl.pin([CAVEMAN])
    expect(await profile(ctl, ['video'], {}, { policy: rules, asking: { confirm: async () => true, inWindow: async () => false } })).toBe(0)
    expect([on(CAVEMAN), on('claude:skill:our-own-skill')]).toEqual([true, false])
  })

  it('a profile and --restore do not turn on a refused item', async () => {
    const { ctl, rules, refuses } = setup(forbidden)
    asShown(ctl).applyProfile('video', 'claude')
    await refuses(() => profile(ctl, [], { restore: true }, { policy: rules }), /does not let these turn on/)
    ctl.saveProfile({ id: 'terse', name: 'Terse', description: '', keywords: [], categories: [], catalogItems: ['caveman'], include: [], exclude: [] })
    await refuses(() => profile(ctl, ['terse'], {}, { policy: rules }), /does not let these turn on/)
  })

  it('remove refuses a required item and names the policy file, also with --yes and --dry-run', async () => {
    const { h, ctl, rules, refuses } = setup(required)
    write(join(h.home, '.codex', 'config.toml'), '')
    write(join(h.home, '.agents', 'skills', 'caveman', 'SKILL.md'), '---\nname: caveman\ndescription: A skill.\n---\n')
    for (const flags of [{ yes: true }, { dryRun: true }] as const) await refuses(() => remove(ctl, ['caveman'], { ai: 'codex', ...flags }, rules), /cannot leave: - Caveman \(caveman\): required by \/machine-policy\.json/)
    // Refused by another rule at the same time: it may leave.
    expect(await remove(ctl, ['caveman'], { ai: 'codex', yes: true }, setup({ ...required, ...forbidden }).rules)).toBe(0)
  })

  it('project does not offer to stash a required item, nor a profile that stashes it', async () => {
    const { h, ctl } = setup({})
    write(join(h.home, '.claude', 'skills', 'phaser', 'SKILL.md'), '---\nname: phaser\ndescription: Games.\n---\n')
    write(join(folder, 'specialist.json'), { version: 1, items: ['phaser'], profile: { include: ['phaser'], exclude: ['caveman'], categories: [] } })
    projectPolicy({ required: ['caveman'] })
    expect(await project({}, { folder, catalog, controller: () => ctl })).toBe(1)
    expect(text()).toMatch(/cannot leave/)
    expect(ctl.items('claude').find((i) => i.id === CAVEMAN)!.enabled).toBe(true)
  })

  it('an invalid policy file stops the change', async () => {
    write(MACHINE, '{')
    expect(await run(['library', 'store', 'x'])).toBe(1)
    expect(text()).toContain('nothing installs or changes')
  })

  const tools = (p: object) => {
    const s = setup(p)
    s.ctl.store(['caveman'], { ai: 'claude' })
    return createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), controller: () => s.ctl, ai: () => 'claude', policy: () => s.rules().sources, policyItems: () => s.rules().byId })
  }
  it('activate_profile gives no command for a profile the terminal would refuse', async () => {
    const s = setup(required)
    const t = createTools({ catalog, os: 'linux', lang: 'en', controller: () => s.ctl, ai: () => 'claude', policy: () => s.rules().sources, policyItems: () => s.rules().byId })
    const r = await t.activate_profile!({ name: 'video' })
    expect(r).toMatchObject({ profile: 'video', refused: [], required: [{ id: 'caveman', file: '/machine-policy.json' }] })
    expect(r).not.toHaveProperty('command')
  })

  it('recommend never suggests to install what the policy refuses', async () => {
    const task = { task: 'edit a video with captions' }
    const ids = async (p: object) => ((await tools(p).recommend!(task)) as { install: { id: string }[] }).install.map((i) => i.id)
    const all = await ids({})
    expect(all.length).toBeGreaterThan(1)
    expect(await ids({ forbidden: { items: [all[0]], owners: [] } })).not.toContain(all[0])
    expect(await ids({ allowed: { items: [all[1]], owners: [] } })).toEqual([all[1]])
    expect(await ids({ allowed: { items: [], owners: [] } })).toEqual([])
  })

  it('search_catalog and recommend leave out the same items, and search says how many it hid', async () => {
    type Found = { total: number; items: { id: string }[]; packs: { items: string[] }[]; hiddenByPolicy?: number; message?: string }
    const text = 'edit a video with captions'
    const ask = async (p: object) => {
      const t = tools(p)
      const search = (await t.search_catalog!({ query: text, limit: 30 })) as Found
      const { install } = (await t.recommend!({ task: text })) as { install: { id: string }[] }
      return { search, found: search.items.map((i) => i.id), install: install.map((i) => i.id) }
    }
    const all = await ask({})
    expect(all.search).not.toHaveProperty('hiddenByPolicy')
    expect(all.install.length).toBeGreaterThan(1)
    const target = all.install[0]!
    const owner = catalog.items.find((m) => m.id === target)!.repo.split('/')[0]!.toLowerCase()
    for (const p of [{ forbidden: { items: [target], owners: [] } }, { forbidden: { items: [], owners: [owner] } }, { allowed: { items: [all.install[1]], owners: [] } }]) {
      const r = await ask(p)
      expect(r.found).not.toContain(target)
      expect(r.install).not.toContain(target)
      // What is suggested is always in the search, in the same order.
      expect(r.found.filter((id) => r.install.includes(id))).toEqual(r.install)
      expect(r.search.packs.flatMap((x) => x.items)).not.toContain(target)
      expect(r.search.hiddenByPolicy).toBeGreaterThan(0)
    }
    const none = await ask({ allowed: { items: [], owners: [] } })
    expect(none.install).toEqual([])
    expect(none.search).toMatchObject({ total: 0, items: [], packs: [], message: expect.stringMatching(/policy refuses/) })
  })

  it('search_catalog, recommend and activate_profile answer with the problems of an invalid policy', async () => {
    const t = createTools({ catalog, os: 'linux', lang: 'en', ai: () => 'claude', policy: () => { throw new PolicyError([{ scope: 'project', file: '/p.json', sha256: null, valid: false, problems: [{ pt: 'x', en: 'broken' }] }]) } })
    for (const r of [await t.search_catalog!({ query: 'video' }), await t.recommend!({ task: 'video' }), await t.activate_profile!({ name: 'video' })]) expect(r).toMatchObject({ error: expect.stringMatching(/not valid/), problems: ['/p.json: broken'] })
  })
})
