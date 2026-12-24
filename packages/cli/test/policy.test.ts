// The team policy in the terminal and in the connector (core/team-policy.md): install, project --check and policy,
// with a fake home folder and a fake executePlan.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { removeTree, tempFolder } from './temp-folder.ts'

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
const { policy } = await import('../src/commands/policy.ts')
const { project } = await import('../src/commands/project.ts')
const { loadCliCatalog } = await import('../src/context.ts')
const { createTools } = await import('../src/mcp/tools.ts')
const { run } = await import('../src/run.ts')
const { cliPolicy } = await import('../src/policy.ts')

vi.setConfig({ testTimeout: 60_000 })
const catalog = loadCliCatalog().catalog
const free = catalog.items.filter((m) => m.kind === 'skill' && !m.deps.length && m.i.t === 'cmd' && !(m.i.c ?? []).some((x) => /claude plugin install/.test(x)))
const [A, B] = [free[0]!.id, free[1]!.id]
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
