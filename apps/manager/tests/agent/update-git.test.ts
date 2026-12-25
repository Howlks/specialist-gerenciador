// Updating a skill's folder with real git (install-update-toggle-remove.md R6): a pinned update keeps a full clone full and
// its history, a shallow clone takes only the commit, and a folder left detached by a released commit updates to the
// remote HEAD again once its item no longer has one (update-check.md R4).
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { beforeAll, describe, expect, test } from 'vitest'
import { isShallowRepository } from '@specialist-agent/core/node/git-info'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry, StatusInfo } from '../../src/shared/types'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import type { RunStep } from '../../src/agent/jobs'
import { createOps } from '../../src/agent/ops'
import { tempFolder } from '../temp-folder'

const ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'Teste', GIT_AUTHOR_EMAIL: 'teste@example.com', GIT_COMMITTER_NAME: 'Teste', GIT_COMMITTER_EMAIL: 'teste@example.com' }
const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`)
  return r.stdout.trim()
}

const noExec = { has: () => false, which: () => null, tool: async () => ({ code: null, out: '', err: '', missing: true }), shell: async () => ({ code: null, out: '', err: '' }), killAll() {} } as ExecLike
const ops = () => createOps({ ctx: createEnv({ home: tempFolder('sa-ug-home-'), os: 'linux', env: {} }), claude: {} as never, exec: noExec, trash: async () => '/trash/x', registry: { get: () => ({ version: 1, items: {} }), unmark() {} } })
const can = { toggle: true, update: true, remove: true, open: true }
const item = (commit: string | null) =>
  ({ id: 'projeto', name: 'Projeto', repo: 'dono/projeto', kind: 'skill', i: { t: 'skilldir', url: 'https://github.com/dono/projeto', dir: 'projeto' }, security: { level: 'ok', checks: [], findings: [], ...(commit ? { commit } : {}) } }) as unknown as CatalogItem
const entry = (dir: string): Entry => ({ key: 'skill:projeto', source: 'skill', id: 'projeto', itemId: 'projeto', kind: 'skill', name: 'Projeto', enabled: true, commit: git(dir, 'rev-parse', 'HEAD'), remote: 'https://github.com/dono/projeto', path: dir, can })

/** Plans the update of the folder and runs its git steps, as the queue would. Returns the command lines. */
function update(dir: string, m: CatalogItem, status?: StatusInfo): string[] {
  const steps = ops().updateSteps(entry(dir), m, { lang: 'pt', pc: null, status }).filter((s: RunStep) => s.k === 'exec')
  for (const s of steps) {
    const r = spawnSync(s.file!, s.args ?? [], { cwd: s.cwd, env: ENV, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(`${s.file} ${(s.args ?? []).join(' ')}: ${r.stderr}`)
  }
  return steps.map((s) => (s.args ?? []).filter((a) => a !== '-C' && a !== dir).join(' '))
}

let root: string
let url: string
let commits: string[]
/** One more commit on the source, as the author pushing after the install. */
const push = (n: number) => {
  writeFileSync(join(root, 'src', 'f.txt'), `v${n}\n`)
  git(join(root, 'src'), 'commit', '-q', '-am', `c${n}`)
  return git(join(root, 'src'), 'rev-parse', 'HEAD')
}

let clones = 0
const clone = (shallow: boolean) => {
  const dir = join(root, `item-${++clones}`)
  git(root, 'clone', '-q', ...(shallow ? ['--depth', '1'] : []), url, dir)
  return dir
}
const shallowAsGit = (dir: string) => git(dir, 'rev-parse', '--is-shallow-repository') === 'true'

// Git is slow to start on a busy Windows machine: the setup and each test get more than the default 30 s.
beforeAll(() => {
  root = tempFolder('sa-ug-')
  const src = join(root, 'src')
  mkdirSync(src)
  git(src, 'init', '-q', '-b', 'main')
  // Serves a commit that is not a branch tip, like GitHub.
  git(src, 'config', 'uploadpack.allowReachableSHA1InWant', 'true')
  writeFileSync(join(src, 'f.txt'), 'v1\n')
  git(src, 'add', '.')
  git(src, 'commit', '-q', '-m', 'c1')
  commits = [git(src, 'rev-parse', 'HEAD'), push(2), push(3), push(4)]
  url = pathToFileURL(src).href
}, 60000)

describe('update by the released commit and back to the remote HEAD (R6)', { timeout: 120000 }, () => {
  test('a full clone stays full and keeps its history after a pinned update; a shallow clone takes only the commit', () => {
    const full = clone(false)
    expect([isShallowRepository(full), shallowAsGit(full)]).toEqual([false, false])
    expect(update(full, item(commits[1]!))).toEqual([`fetch origin ${commits[1]}`, `checkout --detach ${commits[1]}`])
    expect(git(full, 'rev-parse', 'HEAD')).toBe(commits[1])
    expect([isShallowRepository(full), shallowAsGit(full)]).toEqual([false, false])
    // The branch still shows its whole history (a --depth 1 fetch would have cut it to 2 commits).
    expect(git(full, 'log', '--format=%H', 'main').split('\n')).toHaveLength(4)

    const shallow = clone(true)
    expect([isShallowRepository(shallow), shallowAsGit(shallow)]).toEqual([true, true])
    expect(update(shallow, item(commits[2]!))).toEqual([`fetch --depth 1 origin ${commits[2]}`, `checkout --detach ${commits[2]}`])
    expect(git(shallow, 'rev-parse', 'HEAD')).toBe(commits[2])
  })

  test('a folder left detached by a released commit goes to the remote HEAD once its item has no released commit', () => {
    const tip = push(5)
    for (const shallow of [false, true]) {
      // The install of the plan (a depth-1 clone, or a clone made by hand) moved back to an older released commit.
      const dir = clone(shallow)
      update(dir, item(commits[1]!))
      expect(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'detached').toBe('HEAD')
      // The item lost its security.commit: in a shallow clone the detached commit sits below the shallow line, where a pull
      // cannot fast-forward, so the folder fetches the remote HEAD and checks it out.
      expect(update(dir, item(null))).toEqual([`fetch ${shallow ? '--depth 1 ' : ''}origin HEAD`, 'checkout --detach FETCH_HEAD'])
      expect(git(dir, 'rev-parse', 'HEAD'), shallow ? 'shallow' : 'full').toBe(tip)
      expect(shallowAsGit(dir)).toBe(shallow)
    }
    // A folder on its branch pulls the remote HEAD, as before.
    const branch = clone(true)
    const newer = push(6)
    expect(update(branch, item(null))).toEqual(['pull --ff-only origin HEAD'])
    expect([git(branch, 'rev-parse', 'HEAD'), git(branch, 'rev-parse', '--abbrev-ref', 'HEAD')]).toEqual([newer, 'main'])
  })

  test('an update goes to the commit the window showed, not to one pushed since', () => {
    const [branch, shallow, detached] = [clone(false), clone(true), clone(true)]
    update(detached, item(commits[1]!))
    const seen = push(7)
    const status: StatusInfo = { status: 'update', latest: seen.slice(0, 7), commit: seen }
    push(8)
    for (const dir of [branch, shallow]) {
      expect(update(dir, item(null), status)).toEqual(['fetch origin HEAD', `merge --ff-only ${seen}`])
      expect([git(dir, 'rev-parse', 'HEAD'), git(dir, 'rev-parse', '--abbrev-ref', 'HEAD')]).toEqual([seen, 'main'])
    }
    expect(update(detached, item(null), status)).toEqual([`fetch --depth 1 origin ${seen}`, `checkout --detach ${seen}`])
    expect(git(detached, 'rev-parse', 'HEAD')).toBe(seen)
  })

  test('an npm program goes to the version the window showed', () => {
    const e = { ...entry(clone(true)), source: 'program', npm: 'ccusage' } as Entry
    const args = (status?: StatusInfo) => ops().updateSteps(e, null, { lang: 'pt', pc: null, status })[1]!.args
    expect(args({ status: 'update', latest: '2.0.0' })).toEqual(['install', '-g', 'ccusage@2.0.0'])
    for (const s of [undefined, { status: 'current', latest: '2.0.0' }, { status: 'update', latest: '--evil' }] as const) expect(args(s)).toEqual(['install', '-g', 'ccusage@latest'])
  })
})
