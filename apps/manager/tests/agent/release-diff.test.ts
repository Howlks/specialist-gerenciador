// What a released commit changes, before updating (rollback-skip-whats-new.md R25 to R31), with real git on local
// repositories (file://): the text before and after, the cuts, the temporary folder, the item's folder left byte for
// byte as it was, no fetch without the network, one read per pair, and the compare link with an unknown commit in use.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { beforeAll, describe, expect, test } from 'vitest'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry, PreviousVersion } from '../../src/shared/types'
import { MAX_OUT, createExec } from '../../src/agent/exec'
import { MAX_TEXT, STALE_MS, createReleaseReader, cutText, instructionChanges, releaseRange, removeStale } from '../../src/agent/release-diff'
import { whatsNew } from '../../src/agent/versions'
import { tempFolder } from '../temp-folder'

// No automatic maintenance: after a commit git may start `maintenance run --auto` in the background, whose
// `.git/objects/maintenance.lock` would show up in a snapshot taken a moment later.
const ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'Teste', GIT_AUTHOR_EMAIL: 'teste@example.com', GIT_COMMITTER_NAME: 'Teste', GIT_COMMITTER_EMAIL: 'teste@example.com', GIT_CONFIG_COUNT: '2', GIT_CONFIG_KEY_0: 'maintenance.auto', GIT_CONFIG_VALUE_0: 'false', GIT_CONFIG_KEY_1: 'gc.auto', GIT_CONFIG_VALUE_1: '0' }
const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`)
  return r.stdout.trim()
}
const write = (dir: string, files: Record<string, string>) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
}

/** Every file under a folder, `.git` included, with the hash of its bytes: the same list means nothing was written. */
const snapshot = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => {
      const p = join(d.parentPath, d.name)
      // One read per file: the size and the hash come from the same bytes.
      const bytes = readFileSync(p)
      return `${relative(dir, p)} ${bytes.length} ${createHash('sha256').update(bytes).digest('hex')}`
    })
    .sort()

const LONG = 'linha da instrução\n'.repeat(600)
const BIG = 'x'.repeat(310 * 1024)

/** The source repository (`<root>/dono/projeto`), with two commits; it serves a commit that is not a branch tip, like GitHub. */
function source(root: string) {
  const dir = join(root, 'dono', 'projeto')
  mkdirSync(dir, { recursive: true })
  git(dir, 'init', '-q')
  git(dir, 'config', 'uploadpack.allowReachableSHA1InWant', 'true')
  write(dir, { 'SKILL.md': '---\nname: projeto\n---\nFaça o pedido.\n', 'agents/velho.md': 'Agente antigo.\n', 'README.md': 'leia-me\n', 'src/a.js': 'x\n' })
  git(dir, 'add', '.')
  git(dir, 'commit', '-q', '-m', 'primeiro')
  const first = git(dir, 'rev-parse', 'HEAD')
  git(dir, 'rm', '-q', 'agents/velho.md')
  write(dir, { 'SKILL.md': '---\nname: projeto\nallowed-tools: WebFetch\n---\n' + LONG, 'commands/novo.md': 'Rode o teste.\n', 'skills/grande/SKILL.md': BIG, 'README.md': 'mudou\n', 'src/a.js': 'y\n' })
  git(dir, 'add', '.')
  git(dir, 'commit', '-q', '-m', 'segundo')
  return { dir, url: pathToFileURL(dir).href, base: pathToFileURL(root).href, first, second: git(dir, 'rev-parse', 'HEAD') }
}

/** The item's folder at `commit`, with only that commit (a depth-1 install), detached. */
let folders = 0
function itemFolder(root: string, url: string, commit: string) {
  const dir = join(root, 'skills', `projeto-${++folders}`)
  mkdirSync(dir, { recursive: true })
  git(dir, 'init', '-q')
  git(dir, 'remote', 'add', 'origin', 'https://github.com/dono/projeto')
  git(dir, 'fetch', '-q', '--depth', '1', url, commit)
  git(dir, 'checkout', '-q', '--detach', commit)
  return dir
}

const OS = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux'
const realExec = () => createExec({ os: OS, env: ENV, home: tempFolder('sa-rd-home-') })
const counting = () => {
  const exec = realExec()
  const fetches: string[][] = []
  return { fetches, exec: { has: exec.has, tool: (cmd: string, args: string[] = [], opts = {}) => (args.includes('fetch') && fetches.push(args), exec.tool(cmd, args, opts)) } }
}

// One source repository for the whole file: each test makes its own item folder.
let root: string
let s: ReturnType<typeof source>
// Git is slow to start on a busy Windows machine: the setup gets more than the default 10 s.
beforeAll(() => {
  root = tempFolder('sa-rd-')
  s = source(root)
}, 60000)

const can = { toggle: true, update: true, remove: true, open: true }
const item = (commit: string, changes?: unknown) =>
  ({ id: 'projeto', name: 'Projeto', repo: 'dono/projeto', kind: 'skill', i: { t: 'skilldir', url: 'https://github.com/dono/projeto', dir: 'projeto' }, security: { level: 'ok', checks: [], findings: [], commit, ...(changes ? { changes } : {}) } }) as unknown as CatalogItem
const entry = (path: string | null, commit: string | null): Entry => ({ key: 'skill:projeto', source: 'skill', id: 'projeto', itemId: 'projeto', kind: 'skill', name: 'Projeto', enabled: true, commit, remote: 'https://github.com/dono/projeto', path, can })
const saved = (commit: string): PreviousVersion => ({ key: 'skill:projeto', itemId: 'projeto', name: 'Projeto', source: 'skill', version: null, commit, npm: null, repo: 'dono/projeto', at: '2026-12-01T00:00:00Z', code: '' })

describe('the 8,000-character cut (R28)', () => {
  test('a cut that would split an emoji in two moves one back; a text at the limit and CRLF line ends stay whole', () => {
    const emoji = String.fromCodePoint(0x1f389)
    expect(cutText('a'.repeat(MAX_TEXT - 1) + emoji + 'fim')).toEqual({ text: 'a'.repeat(MAX_TEXT - 1), cut: true })
    expect(cutText('a'.repeat(MAX_TEXT - 2) + emoji + 'fim')).toEqual({ text: 'a'.repeat(MAX_TEXT - 2) + emoji, cut: true })
    expect(cutText('x'.repeat(MAX_TEXT))).toEqual({ text: 'x'.repeat(MAX_TEXT), cut: false })
    expect(cutText('linha\r\n'.repeat(10))).toEqual({ text: 'linha\r\n'.repeat(10), cut: false })
  })
})

describe('a file list over what the agent reads from git (R28)', () => {
  test('a list cut at the runner limit gives no text, never files wrongly added or removed', async () => {
    const tool = async (_cmd: string, args: string[] = []) => (args.includes('ls-tree') ? { code: 0, out: '100644 blob 1234\tSKILL.md\0'.padEnd(MAX_OUT, 'x'), err: '' } : { code: 0, out: '', err: '' })
    const r = await instructionChanges({ exec: { has: () => true, tool }, folder: '/item', url: 'file:///nada', from: 'a'.repeat(40), to: 'b'.repeat(40), net: false, tmpRoot: tempFolder('sa-rd-tmp-') })
    expect(r).toEqual({ why: 'too-many-files' })
  })
})

describe('an instruction behind a link (R28)', { timeout: 120000 }, () => {
  /** Commits a tree whose links are written straight in git's index, so the test is the same where links need permission. */
  const commit = (dir: string, files: Record<string, string>, links: Record<string, string>) => {
    git(dir, 'read-tree', '--empty')
    const add = (mode: string, path: string, text: string) => {
      const r = spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, env: ENV, encoding: 'utf8', input: text })
      git(dir, 'update-index', '--add', '--cacheinfo', `${mode},${r.stdout.trim()},${path}`)
    }
    for (const [path, text] of Object.entries(files)) add('100644', path, text)
    for (const [path, text] of Object.entries(links)) add('120000', path, text)
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'x')
    return git(dir, 'rev-parse', 'HEAD')
  }
  const changes = async (one: [Record<string, string>, Record<string, string>], two: [Record<string, string>, Record<string, string>]) => {
    const dir = tempFolder('sa-rd-link-')
    git(dir, 'init', '-q')
    const [from, to] = [commit(dir, ...one), commit(dir, ...two)]
    const r = await instructionChanges({ exec: realExec(), folder: dir, url: 'file:///nada', from, to, net: false, tmpRoot: tempFolder('sa-rd-tmp-') })
    if ('why' in r) throw new Error(r.why)
    return r.files.map((f) => [f.path, f.status, f.before?.text ?? null, f.after?.text ?? null])
  }
  const link = { 'skills/a/SKILL.md': '../../text/a.txt' }

  test('the text of the file it leads to, when that text changes and when the link moves', async () => {
    expect(await changes([{ 'text/a.txt': 'old' }, link], [{ 'text/a.txt': 'new' }, link])).toEqual([['skills/a/SKILL.md → text/a.txt', 'changed', 'old', 'new']])
    const both = { 'text/a.txt': 'old', 'text/b.txt': 'new' }
    expect(await changes([both, link], [both, { 'skills/a/SKILL.md': '../../text/b.txt' }])).toEqual([['skills/a/SKILL.md → text/b.txt', 'changed', 'old', 'new']])
    expect(await changes([{ 'text/a.txt': 'new', 'skills/a/SKILL.md': 'old' }, {}], [{ 'text/a.txt': 'new' }, link])).toEqual([['skills/a/SKILL.md → text/a.txt', 'changed', 'old', 'new']])
  })

  test('a folder that is a link, a link to a link, and a file already in the list by its own name', async () => {
    const folder = { 'skills/a': '../kept', kept: 'content/a' }
    expect(await changes([{ 'content/a/guide.md': 'old' }, folder], [{ 'content/a/guide.md': 'new' }, folder])).toEqual([['skills/a/guide.md → content/a/guide.md', 'changed', 'old', 'new']])
    expect(await changes([{ 'CLAUDE.md': 'old' }, { 'AGENTS.md': 'CLAUDE.md' }], [{ 'CLAUDE.md': 'new' }, { 'AGENTS.md': 'CLAUDE.md' }])).toEqual([['CLAUDE.md', 'changed', 'old', 'new']])
  })

  test('a link that leaves the repository, leads nowhere or turns around shows where it points', async () => {
    const seen = await changes([{ x: '1' }, {}], [{ x: '1' }, { 'a/SKILL.md': '/etc/passwd', 'b/SKILL.md': '../../out.md', 'c/SKILL.md': 'none.md', 'd/SKILL.md': 'SKILL.md' }])
    expect(seen).toEqual([
      ['a/SKILL.md → /etc/passwd', 'added', null, '/etc/passwd'],
      ['b/SKILL.md → ../../out.md', 'added', null, '../../out.md'],
      ['c/SKILL.md → c/none.md', 'added', null, 'none.md'],
      ['d/SKILL.md → SKILL.md', 'added', null, 'SKILL.md'],
    ])
  })
})

describe('temporary folders left behind (R32)', () => {
  const age = (path: string, ms: number) => {
    const t = new Date(Date.now() - ms)
    utimesSync(path, t, t)
  }
  const folder = (root: string, name: string, ms: number) => {
    const path = join(root, name)
    mkdirSync(path)
    writeFileSync(join(path, 'pack'), 'x')
    age(path, ms)
    return path
  }
  const OLD = STALE_MS + 3600e3

  test('only sa-changes-<6> folders untouched for 24 h go; a fresh one, other names, a file and a link stay, and the link is not followed', async () => {
    const root = tempFolder('sa-rd-stale-')
    const outside = tempFolder('sa-rd-outside-')
    writeFileSync(join(outside, 'keep.txt'), 'x')
    age(outside, OLD)
    folder(root, 'sa-changes-abc123', OLD)
    folder(root, 'sa-changes-new456', 60e3)
    folder(root, 'sa-changes-toolong7', OLD)
    folder(root, 'outro-abc123', OLD)
    writeFileSync(join(root, 'sa-changes-file12'), 'x')
    age(join(root, 'sa-changes-file12'), OLD)
    // A junction on Windows (no admin needed), a folder link elsewhere: never followed, never removed.
    symlinkSync(outside, join(root, 'sa-changes-link12'), 'junction')
    await removeStale(root)
    expect(readdirSync(root).sort()).toEqual(['outro-abc123', 'sa-changes-file12', 'sa-changes-link12', 'sa-changes-new456', 'sa-changes-toolong7'])
    expect(existsSync(join(outside, 'keep.txt'))).toBe(true)
  })

  test('each read starts by removing them, even when it ends without git', async () => {
    const root = tempFolder('sa-rd-stale-')
    folder(root, 'sa-changes-run123', OLD)
    const exec = { has: () => false, tool: async () => ({ code: 1, out: '', err: '' }) }
    expect(await instructionChanges({ exec, folder: null, url: 'file:///nada', from: 'a'.repeat(40), to: 'b'.repeat(40), net: false, tmpRoot: root })).toEqual({ why: 'no-git' })
    expect(readdirSync(root)).toEqual([])
  })
})

// Real git: each test runs a dozen git commands, which take more than the default 30 s on a busy Windows machine.
const GIT_TESTS = { timeout: 120000 }

describe('instruction text before and after (R28, R29)', GIT_TESTS, () => {
  test('the changed instruction files in path order, the text of each side, the 8,000-character cut and the file over 300 KB', async () => {
    const folder = itemFolder(root, s.url, s.first)
    const r = await instructionChanges({ exec: realExec(), folder, url: s.url, from: s.first, to: s.second, net: true, tmpRoot: tempFolder('sa-rd-tmp-') })
    if ('why' in r) throw new Error(r.why)
    // README.md and src/a.js changed too, but they are not instructions.
    expect(r.files.map((f) => [f.path, f.status])).toEqual([
      ['SKILL.md', 'changed'],
      ['agents/velho.md', 'removed'],
      ['commands/novo.md', 'added'],
      ['skills/grande/SKILL.md', 'added'],
    ])
    const [skill, old, added, big] = r.files
    expect(skill!.before).toEqual({ text: '---\nname: projeto\n---\nFaça o pedido.\n', cut: false })
    expect(skill!.after!.cut).toBe(true)
    expect(skill!.after!.text).toHaveLength(MAX_TEXT)
    expect(skill!.after!.text!.startsWith('---\nname: projeto\nallowed-tools: WebFetch\n---\nlinha da instrução')).toBe(true)
    expect([old!.before?.text, old!.after]).toEqual(['Agente antigo.\n', null])
    expect([added!.before, added!.after?.text]).toEqual([null, 'Rode o teste.\n'])
    expect(big!.after).toEqual({ text: null, cut: false })
    expect(r.more).toBe(0)
  })

  test('up to 10 files with their text; the rest is only counted', async () => {
    const dir = join(tempFolder('sa-rd-many-'), 'projeto')
    mkdirSync(dir, { recursive: true })
    git(dir, 'init', '-q')
    write(dir, { 'SKILL.md': 'a\n' })
    git(dir, 'add', '.')
    git(dir, 'commit', '-q', '-m', 'um')
    const first = git(dir, 'rev-parse', 'HEAD')
    write(dir, Object.fromEntries(Array.from({ length: 12 }, (_, n) => [`commands/c${String(n).padStart(2, '0')}.md`, `comando ${n}\n`])))
    git(dir, 'add', '.')
    git(dir, 'commit', '-q', '-m', 'dois')
    const r = await instructionChanges({ exec: realExec(), folder: dir, url: 'file:///nada', from: first, to: git(dir, 'rev-parse', 'HEAD'), net: false })
    if ('why' in r) throw new Error(r.why)
    expect(r.files).toHaveLength(10)
    expect(r.files[0]!.path).toBe('commands/c00.md')
    expect(r.more).toBe(2)
    // Both commits were in the folder: nothing was fetched, even without the network.
    expect(r.fetched).toEqual([])
  })

  test('only the missing commit goes to a temporary folder, the item folder stays byte for byte the same and the temporary folder is gone', async () => {
    const folder = itemFolder(root, s.url, s.first)
    const tmpRoot = tempFolder('sa-rd-tmp-')
    const before = snapshot(folder)
    const { exec, fetches } = counting()
    const r = await instructionChanges({ exec, folder, url: s.url, from: s.first, to: s.second, net: true, tmpRoot })
    expect('why' in r ? r.why : r.fetched).toEqual([s.second])
    expect(fetches).toHaveLength(1)
    expect(fetches[0]!.slice(fetches[0]!.indexOf('fetch'))).toEqual(['fetch', '--quiet', '--no-tags', '--depth', '1', s.url, s.second])
    // The fetch ran in the temporary folder, never in the item's folder.
    expect(fetches[0]![1]).not.toBe(folder)
    expect(snapshot(folder)).toEqual(before)
    expect(git(folder, 'rev-parse', 'HEAD')).toBe(s.first)
    expect(readdirSync(tmpRoot)).toEqual([])
  })

  test('when the commit in use is not in the folder, both commits go to the temporary folder', async () => {

    // A folder that is a clone of something else: the commit in use is not there.
    const other = join(root, 'outro')
    mkdirSync(other)
    git(other, 'init', '-q')
    write(other, { 'x.txt': 'x' })
    git(other, 'add', '.')
    git(other, 'commit', '-q', '-m', 'x')
    const before = snapshot(other)
    const tmpRoot = tempFolder('sa-rd-tmp-')
    for (const folder of [other, null]) {
      const r = await instructionChanges({ exec: realExec(), folder, url: s.url, from: s.first, to: s.second, net: true, tmpRoot })
      if ('why' in r) throw new Error(r.why)
      expect(r.fetched).toEqual([s.first, s.second])
      expect(r.files.map((f) => f.path)).toEqual(['SKILL.md', 'agents/velho.md', 'commands/novo.md', 'skills/grande/SKILL.md'])
    }
    expect(snapshot(other)).toEqual(before)
    expect(readdirSync(tmpRoot)).toEqual([])
  })

  test('with a commit to fetch: no network (SA_NO_NET), no git or a failed fetch give no text and leave no folder', async () => {
    const folder = itemFolder(root, s.url, s.first)
    const tmpRoot = tempFolder('sa-rd-tmp-')
    const { exec, fetches } = counting()
    expect(await instructionChanges({ exec, folder, url: s.url, from: s.first, to: s.second, net: false, tmpRoot })).toEqual({ why: 'no-net' })
    expect(fetches).toEqual([])
    expect(await instructionChanges({ exec: { ...exec, has: () => false }, folder, url: s.url, from: s.first, to: s.second, net: true, tmpRoot })).toEqual({ why: 'no-git' })
    expect(await instructionChanges({ exec, folder, url: pathToFileURL(join(root, 'nao-existe')).href, from: s.first, to: s.second, net: true, tmpRoot })).toEqual({ why: 'fetch-failed' })
    expect(readdirSync(tmpRoot)).toEqual([])
  })
})

describe('the released commit part of what\'s new (R25, R26, R30, R31)', GIT_TESTS, () => {
  test('pending update: from the commit in use to security.commit, the summary, what it starts to ask for and the text, read once', async () => {
    const folder = itemFolder(root, s.url, s.first)
    const { exec, fetches } = counting()
    const read = createReleaseReader({ exec: () => exec, net: () => true, tmpRoot: tempFolder('sa-rd-tmp-'), base: s.base.replace(/\/$/, '') })
    const m = item(s.second, { from: s.first, at: '2026-12-03', findings: ['credenciais'], access: { tools: ['WebFetch'], hooks: [] } })
    const status = { status: 'update' as const, latest: s.second.slice(0, 7) }
    const v = await read(entry(folder, s.first), m, status, null)
    expect(v).toMatchObject({ commit: s.second, from: s.first, partial: false, summary: { from: s.first, findings: ['credenciais'] } })
    expect(v!.asks.internet).toEqual([{ kind: 'tool', value: 'WebFetch' }])
    expect(v!.asks.outside).toEqual([{ kind: 'finding', value: 'credenciais' }])
    expect(v!.asks.terminal).toEqual([])
    expect('files' in v!.text && v!.text.files.map((f) => f.path)).toEqual(['SKILL.md', 'agents/velho.md', 'commands/novo.md', 'skills/grande/SKILL.md'])
    // Opening the section again does not fetch again (R30).
    await read(entry(folder, s.first), m, status, null)
    expect(fetches).toHaveLength(1)
  })

  test('a summary from another commit covers only the last release; a failed read is not kept', async () => {
    const folder = itemFolder(root, s.url, s.first)
    const { exec, fetches } = counting()
    const read = createReleaseReader({ exec: () => exec, net: () => true, tmpRoot: tempFolder('sa-rd-tmp-'), base: pathToFileURL(join(root, 'nada')).href })
    const m = item(s.second, { from: 'f'.repeat(40), at: '2026-12-03', findings: [] })
    const status = { status: 'update' as const, latest: s.second.slice(0, 7) }
    const v = await read(entry(folder, s.first), m, status, null)
    expect(v).toMatchObject({ partial: true, text: { why: 'fetch-failed' } })
    await read(entry(folder, s.first), m, status, null)
    expect(fetches).toHaveLength(2)
  })

  test('an unknown commit in use keeps the compare link from the saved commit; with none, the summary without text', async () => {
    const SECOND = 'b'.repeat(40)
    const SAVED = 'c'.repeat(40)
    const m = item(SECOND, { from: 'a'.repeat(40), at: '2026-12-03', findings: ['sudo'] })
    const status = { status: 'update' as const, latest: SECOND.slice(0, 7) }
    const unknown = entry('/nada', null)
    const log = await whatsNew(unknown, m, status, saved(SAVED), undefined, 'pt')
    expect(log!.compare).toBe(`https://github.com/dono/projeto/compare/${SAVED}...${SECOND.slice(0, 7)}`)
    expect(releaseRange(unknown, m, status, saved(SAVED))).toEqual({ from: SAVED, to: SECOND })
    const read = createReleaseReader({ exec: () => ({ has: () => true, tool: async () => ({ code: 1, out: '', err: '' }) }), net: () => false })
    const v = await read(unknown, m, status, null)
    expect(v).toMatchObject({ from: null, partial: true, text: { why: 'no-commit' } })
    expect(v!.asks.terminal).toEqual([{ kind: 'finding', value: 'sudo' }])
  })

  test('only for an item that updates to its released commit: no security.commit, another remote or no pending update give nothing', async () => {
    const SECOND = 'b'.repeat(40)
    const FIRST = 'a'.repeat(40)
    const status = { status: 'update' as const, latest: SECOND.slice(0, 7) }
    const noCommit = { ...item(SECOND), security: { level: 'ok', checks: [], findings: [] } } as unknown as CatalogItem
    expect(releaseRange(entry('/p', FIRST), noCommit, status, null)).toBeNull()
    expect(releaseRange({ ...entry('/p', FIRST), remote: 'https://github.com/outro/fork' }, item(SECOND), status, null)).toBeNull()
    expect(releaseRange(entry('/p', FIRST), item(SECOND), { status: 'current' }, null)).toBeNull()
    // The finished job: the commit in use is already the released one, compared with the saved one.
    expect(releaseRange(entry('/p', SECOND), item(SECOND), { status: 'current' }, saved(FIRST))).toEqual({ from: FIRST, to: SECOND })
  })
})
