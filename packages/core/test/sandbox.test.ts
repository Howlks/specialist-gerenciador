// The limits of a sandboxed connector and the plan that registers it (`docs/specs/core/sandboxed-connector.md`).
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, parse } from 'node:path'
import { describe, expect, it } from 'vitest'
import { indexCatalog } from '../src/catalog.ts'
import { checkFolders, isInside, socketsIn } from '../src/node/sandbox.ts'
import { buildPlan, STEP_TX_EN, type PlanOptions, type PlanSandbox } from '../src/plan.ts'
import { allowsDestination, checkEnv, checkNetwork, connectorCommand, limitFlags, NO_LIMITS_OPEN, npxCommand, packageFolder, splitList } from '../src/sandbox.ts'
import type { Catalog, CatalogItem } from '../src/types.ts'
import { tempFolder } from './temp-folder.ts'

describe('limits', () => {
  it('network: takes host and host:port, and names every bad entry at once (R2, R5)', () => {
    expect(checkNetwork(['api.example.com', 'api.example.com:443', 'localhost:8188', 'a-b.example:1', 'xn--bcher-kva.example'])).toEqual([])
    const bad = { 'https://x.com': 'network', '*.x.com': 'network', '1.2.3.4': 'network', '127.1': 'network', '2130706433': 'network', '0x7f.0x1': 'network', '[::1]:80': 'network', 'x.com/a': 'network', 'x.com.': 'network', '-a.com': 'network', ':80': 'network', 'x.com:0': 'port', 'x.com:65536': 'port', 'x.com:': 'port', 'x.com:8a': 'port', localhost: 'localhost' }
    expect(Object.fromEntries(checkNetwork(Object.keys(bad)).map((p) => [p.value, p.code]))).toEqual(bad)
  })

  it('network: opens only the host and port of the list', () => {
    const list = ['api.example.com', 'one.example.com:443', 'localhost:8188']
    const yes: [string, number][] = [['api.example.com', 443], ['API.example.com', 22], ['one.example.com', 443], ['localhost', 8188], ['127.0.0.1', 8188], ['[::1]', 8188]]
    const no: [string, number][] = [['one.example.com', 80], ['localhost', 80], ['127.0.0.1', 80], ['[::1]', 80], ...['127.1', '0.0.0.0', '2130706433', '0x7f.1', '0x7f000001', '0177.0.0.1', '127.0.0.2', '127.0.0.1.', '::1', '[::ffff:127.0.0.1]', '[::ffff:7f00:1]', '[0:0:0:0:0:0:0:1]', '[::]', '10.0.0.1', '8.8.8.8'].map((h): [string, number] => [h, 8188]), ['example.com', 443], ['x.api.example.com', 443], ['api.example.com.evil.com', 443], ['', 443]]
    for (const [h, p] of yes) expect(allowsDestination(list, h, p), h).toBe(true)
    for (const [h, p] of no) expect(allowsDestination(list, h, p), h).toBe(false)
    expect(allowsDestination([], 'api.example.com', 443)).toBe(false)
    // Only `localhost` with that port opens them: not another name, and not a list that never passes the check.
    for (const other of [[], ['localhost'], ['api.example.com'], ['localtest.example.com:8188'], ['127.0.0.1:8188']]) for (const h of ['127.0.0.1', '[::1]']) expect(allowsDestination(other, h, 8188), other.join()).toBe(false)
  })

  it('env: takes names, and not the ones the launcher sets (R4)', () => {
    expect(checkEnv(['API_KEY', '_a1'])).toEqual([])
    expect(checkEnv(['1A', 'A=b', 'PATH', 'https_proxy', 'LD_PRELOAD', 'HOME']).map((p) => p.code)).toEqual(['env', 'env', 'reserved', 'reserved', 'reserved', 'reserved'])
  })

  it('folders: the real path of an existing folder, never the root, the home, a system or a protected one (R3)', () => {
    const top = realpathSync(tempFolder('sa-limits-'))
    const home = join(top, 'home')
    for (const d of ['work/in', 'guard/deep', 'other', 'with,comma']) mkdirSync(join(home, d), { recursive: true })
    writeFileSync(join(home, 'file'), '')
    symlinkSync(join(home, 'work'), join(home, 'link'), 'junction')
    const rules = { home, protect: [join(home, 'guard'), join(home, 'other', 'program')] }
    expect(checkFolders(['~/work', join(home, 'work'), join(home, 'link')], rules)).toEqual({ folders: [join(home, 'work')], problems: [] })
    const bad: [string, string][] = [[join(home, 'none'), 'missing'], [join(home, 'file'), 'missing'], [parse(top).root, 'root'], ['~', 'home'], [top, 'home'], [join(home, 'guard'), 'protected'], [join(home, 'guard', 'deep'), 'protected'], [join(home, 'with,comma'), 'comma']]
    for (const [value, code] of bad) expect(checkFolders([value], rules), value).toEqual({ folders: [], problems: [{ code, value }] })
    // A protected file that does not exist yet still guards its folder.
    expect(checkFolders([join(home, 'other')], rules).problems[0]?.code).toBe('protected')
    expect(checkFolders([join(home, 'link')], { ...rules, exact: true }).problems[0]?.code).toBe('link')
    expect(isInside('/a/b', '/a/bc')).toBe(false)
    expect(isInside('/a/b', '/a/b/..c')).toBe(true)
  })

  it('finds the live sockets inside the folders', () => {
    const table = () => 'Num       RefCount Protocol Flags    Type St Inode Path\n0000000000000000: 00000002 00000000 00010000 0001 01 100 /w/a/s.sock\n0000000000000000: 00000002 00000000 00010000 0001 01 101 /w/ab/s.sock\n0000000000000000: 00000003 00000000 00000000 0001 03 102\n0000000000000000: 00000002 00000000 00010000 0001 01 103 @/w/a/abstract\n'
    if (process.platform !== 'win32') expect(socketsIn(['/w/a'], table)).toEqual(['/w/a/s.sock'])
    expect(socketsIn([], table)).toEqual([])
  })

  it.skipIf(process.platform === 'win32')('refuses a folder whose path ends in a space, also behind a link: the launcher would open the one without it', () => {
    const at = realpathSync(tempFolder('sa-space-'))
    mkdirSync(join(at, 'work '))
    mkdirSync(join(at, 'work'))
    symlinkSync(join(at, 'work '), join(at, 'link'))
    expect(splitList(limitFlags({ ...NO_LIMITS_OPEN, folders: [join(at, 'work ')] })[1])).toEqual([join(at, 'work')])
    for (const p of ['work ', 'link']) expect(checkFolders([join(at, p)], { home: join(at, 'none') })).toEqual({ folders: [], problems: [{ code: 'space', value: join(at, p) }] })
  })

  it('reads only an npx command with one package at an exact version (R20)', () => {
    expect(npxCommand(['npx', '-y', '@a/b@1.2.3', '--x', '-y'])).toEqual({ name: '@a/b', version: '1.2.3', args: ['--x', '-y'] })
    expect(npxCommand(['npx', 'a@1.2.3-rc.1'])).toEqual({ name: 'a', version: '1.2.3-rc.1', args: [] })
    for (const c of ['npx -y a', 'npx -y a@latest', 'npx -y a@^1.2.3', 'npx -p a@1.2.3 b', 'npx -y ../a@1.2.3', 'npx -y github:a/b#c', 'uvx a@1.2.3', 'npx', 'node a']) expect(npxCommand(c.split(' ')), c).toBe(null)
    expect(packageFolder({ name: '@a/b', version: '1.2.3' })).toBe('@a+b@1.2.3')
    expect(splitList(' a, b,,a ')).toEqual(['a', 'b'])
    expect(limitFlags(NO_LIMITS_OPEN)).toEqual([])
    expect(connectorCommand('claude mcp add --scope user --transport http x https://x.com/mcp')).toEqual({ kind: 'remote' })
    expect(connectorCommand('claude plugin install a')).toBe(null)
  })
})

describe('plan with limits', () => {
  const item = (id: string, over: Partial<CatalogItem>): CatalogItem => ({ id, name: id, kind: 'mcp', os: { win: 1, mac: 1, linux: 1 }, need: ['claude', 'node'], req: {}, env: [], cat: [], tags: [], gh: { stars: 9000 }, i: { t: 'cmd', c: [] }, ...over }) as unknown as CatalogItem
  const cmd = (id: string, ...c: string[]) => item(id, { i: { t: 'cmd', c } })
  const items = [
    cmd('npx', 'claude mcp add --scope user npx -- npx -y @a/b@1.2.3 --flag'),
    cmd('switch', 'claude mcp add --env A=0 --env B=0 --scope user s -- npx -y s@1.2.3'),
    cmd('unpinned', 'claude mcp add --scope user u -- npx -y b'),
    cmd('uvx', 'claude mcp add --scope user uvx -- uvx c@1.2.3'),
    cmd('remote', 'claude mcp add --scope user --transport http r https://r.example/mcp'),
    cmd('plugin', 'claude plugin marketplace add a/b', 'claude plugin install c@b'),
    cmd('mixed', 'r2pm -i x', 'claude mcp add --scope user m -- npx -y m@1.2.3'),
    item('page', { i: { t: 'info', msg: 'open it' } }),
    item('skill', { kind: 'skill', i: { t: 'cmd', c: ['npx skills add x'] } }),
    item('hidden', { kind: 'cli', i: { t: 'cmd', c: ['claude mcp add h -- h serve'] } }),
  ]
  const cat = { items, packs: [], prerequisites: {}, starThreshold: 500 } as unknown as Catalog
  const index = indexCatalog(cat)
  const limits = { network: ['api.example.com'], folders: ['/home/me/my game'], env: ['KEY'] }
  const plan = (sandbox: Partial<PlanSandbox> | null, over: Partial<PlanOptions> = {}) =>
    buildPlan(items.map((m) => m.id), cat, index, { os: 'linux', base: '/b', home: '/home/me', lang: 'en', sandbox: sandbox && { limits, can: true, launcher: 'specialist-agent@4.0.0', ...sandbox }, ...over })

  it('downloads the package with no install script and registers the launcher with the limits (R12, R20)', () => {
    const it0 = plan({}).items[0]!
    const dir = '/home/me/.specialist-agent/connectors/@a+b@1.2.3'
    expect(it0).toMatchObject({ status: 'install', limits })
    expect(it0.steps).toEqual([
      { type: 'mkdir', path: dir },
      { type: 'exec', file: 'npm', args: ['install', '--prefix', dir, '--ignore-scripts', '--no-audit', '--no-fund', '--no-save', '@a/b@1.2.3'], cwd: '/b' },
      { type: 'exec', file: 'claude', args: ['mcp', 'add', '--scope', 'user', 'npx', '--', 'npx', '-y', 'specialist-agent@4.0.0', 'sandbox', '--network', 'api.example.com', '--folder', '/home/me/my game', '--env', 'KEY', '--', 'npx', '-y', '@a/b@1.2.3', '--flag'], cwd: '/b' },
    ])
  })

  it('a variable the line sets stays on it and its name joins the list, or the connector would not see it (R12)', () => {
    const it1 = plan({}).items.find((x) => x.m.id === 'switch')!
    expect(it1.limits).toEqual({ ...limits, env: ['KEY', 'A', 'B'] })
    const last = it1.steps.at(-1)!
    expect(last.type === 'exec' && last.args.slice(0, 9)).toEqual(['mcp', 'add', '--env', 'A=0', '--env', 'B=0', '--scope', 'user', 's'])
    expect(last.type === 'exec' && last.args.join(' ')).toContain('--env KEY,A,B -- npx -y s@1.2.3')
    expect(limits.env).toEqual(['KEY'])
  })

  it('skips every connector it cannot limit, and leaves the rest as they are (R13)', () => {
    const got = Object.fromEntries(plan({}).items.map((x) => [x.m.id, x.reason ?? x.status]))
    expect(got).toEqual({ npx: 'install', switch: 'install', unpinned: STEP_TX_EN.sandboxOther, uvx: STEP_TX_EN.sandboxOther, remote: STEP_TX_EN.sandboxRemote, plugin: STEP_TX_EN.sandboxOther, mixed: STEP_TX_EN.sandboxOther, page: STEP_TX_EN.sandboxOther, skill: 'install', hidden: STEP_TX_EN.sandboxOther })
  })

  it('skips one that Claude Code already has: it would keep running open (R13)', () => {
    expect(plan({ registered: (name) => name === 'npx' }).items[0]).toMatchObject({ status: 'skip', steps: [], reason: STEP_TX_EN.sandboxExists })
    expect(plan({ registered: () => false }).items[0]!.status).toBe('install')
  })

  it('skips every connector where nothing applies the limits (R14)', () => {
    const connectors = (p: ReturnType<typeof plan>) => p.items.filter((x) => x.m.id !== 'skill').map((x) => x.status)
    for (const p of [plan({ can: false }), plan({}, { os: 'win' }), plan({}, { os: 'mac' }), plan({ can: null }, { os: 'mac' })]) expect(new Set(connectors(p))).toEqual(new Set(['skip']))
    expect(plan({ can: null }).items[0]!.status).toBe('install')
    expect(plan({}, { ai: 'cursor' }).items[0]).toMatchObject({ status: 'skip', reason: STEP_TX_EN.sandboxClaude })
  })

  it('a dependency only a skipped item asked for leaves the plan (install-plan.md R29)', () => {
    const app = (id: string, ...deps: string[]) => item(id, { kind: 'cli', deps, i: { t: 'cmd', c: ['echo ' + id] } })
    const some = [app('base'), app('engine', 'base'), app('shared'), { ...cmd('mcp', 'claude mcp add --scope user g -- npx -y g@1.2.3'), deps: ['engine', 'shared'] }, app('tool', 'shared')] as CatalogItem[]
    const c = { items: some, packs: [], prerequisites: {}, starThreshold: 500 } as unknown as Catalog
    const ids = (requested: string[], os: 'win' | 'linux') => buildPlan(requested, c, indexCatalog(c), { os, base: '/b', home: '/h', sandbox: { limits, can: true, launcher: 'x@1.0.0' } }).items.map((x) => x.m.id)
    expect(ids(['mcp'], 'linux')).toEqual(['base', 'engine', 'shared', 'mcp'])
    expect(ids(['mcp'], 'win')).toEqual(['mcp'])
    expect(ids(['mcp', 'tool'], 'win')).toEqual(['shared', 'mcp', 'tool'])
    expect(ids(['mcp', 'engine'], 'win')).toEqual(['base', 'engine', 'mcp'])
    const registered = buildPlan(['mcp'], c, indexCatalog(c), { os: 'linux', base: '/b', home: '/h', sandbox: { limits, can: true, launcher: 'x@1.0.0', registered: () => true } })
    expect(registered.items.map((x) => [x.m.id, x.status])).toEqual([['mcp', 'skip']])
  })

  it('a dependency that leaves the plan does not take the marketplace another item uses', () => {
    const plugin = (id: string) => cmd(id, 'claude plugin marketplace add a/b', `claude plugin install ${id}@b`)
    const some = [{ ...plugin('left'), kind: 'plugin' }, { ...cmd('mcp', 'claude mcp add --scope user g -- npx -y g@1.2.3'), deps: ['left'] }, { ...plugin('stays'), kind: 'plugin' }] as CatalogItem[]
    const c = { items: some, packs: [], prerequisites: {}, starThreshold: 500 } as unknown as Catalog
    const { items } = buildPlan(['mcp', 'stays'], c, indexCatalog(c), { os: 'win', base: '/b', home: '/h', sandbox: { limits, can: true, launcher: 'x@1.0.0' } })
    expect(items.map((x) => x.m.id)).toEqual(['mcp', 'stays'])
    expect(items[1]!.steps.map((x) => (x as { cmd?: string }).cmd)).toEqual(['claude plugin marketplace add a/b', 'claude plugin install stays@b'])
  })

  it('is the plan of today without the option', () => {
    expect(plan(null).items[0]!.steps).toEqual([{ type: 'shell', cmd: 'claude mcp add --scope user npx -- npx -y @a/b@1.2.3 --flag', cwd: '/b', lenient: false }])
  })
})
