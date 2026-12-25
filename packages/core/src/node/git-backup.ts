// The library and the profiles in a Git repository of the person's own (docs/specs/core/git-backup.md). It carries what
// the Drive backup carries (drive-backup.ts), checked once more file by file, and comes back through the same import,
// which never replaces anything. It runs the installed git, with the person's own login, and keeps no credential.
//
// `~/.specialist-agent/git-backup/` is only a working copy of the remote: every send and every pull puts it back to what
// the remote has. `~/.specialist-agent/git-backup.json` says which remote it is and the last commit this computer sent or
// brought, so a send never drops what another computer sent in the meantime, and which items of it were in the library
// here: a send takes out of the repository only one of those.
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync, chmodSync } from 'node:fs'
import { basename, delimiter, dirname, isAbsolute, join } from 'node:path'
import { claudePaths, maskSecrets, readConfigJson, type ImportResult } from 'specialist-context'
import { hasAssignedSecret, hasSecret, isSecretFileName } from '../backup/secrets.ts'
import { MAX_BACKUP_BYTES } from '../backup/copies.ts'
import { privateCheck, type PrivateCheck } from '../backup/private.ts'
import { installJudge, withoutRefused, type RefusedRecord } from '../backup/refused.ts'
import type { PolicySource } from '../policy.ts'
import { showHidden } from '../private-catalog.ts'
import type { Catalog, CatalogItem } from '../types.ts'
import type { ContextController } from './context-controller.ts'
import { agentFolders } from './agent-files.ts'
import { BackupError, buildBackup, claudePlaces, parseBackup, restoreBackup, type BackupLeftOut, type BuiltBackup, type LibraryBackup, type StrippedConnector } from './drive-backup.ts'

/**
 * `noGit`: git is not installed; `noIdentity`: no user.name or user.email; `noUrl`: the first time needs an address;
 * `url`: an address that is not accepted; `otherUrl`: not the one kept; `config`: git-backup.json cannot be read;
 * `public`: anyone can read the repository; `notOurs`: the repository holds something else; `behind`: another computer
 * sent something, bring it first; `empty`: nothing to bring; `library`: the library manifest cannot be read; `invalid`:
 * the copy is not readable; `too-big`: above 20 MB; `files`: a file here could not be read or written; `partial`: the
 * restore stopped halfway; `private`: the private catalog of this computer has a problem, so what is private is not known;
 * `git`: git refused, with its message.
 */
export type GitBackupErrorCode = 'noGit' | 'noIdentity' | 'noUrl' | 'url' | 'otherUrl' | 'config' | 'public' | 'notOurs' | 'behind' | 'empty' | 'library' | 'invalid' | 'too-big' | 'files' | 'partial' | 'private' | 'git'

export class GitBackupError extends Error {
  readonly code: GitBackupErrorCode
  constructor(code: GitBackupErrorCode, detail = '') {
    super(detail || code)
    this.name = 'GitBackupError'
    this.code = code
  }
}

export interface GitRun {
  code: number
  out: string
  err: string
}

/** Runs git with these arguments. `env` goes over the process's. */
export type GitRunner = (args: readonly string[], options?: { input?: string; env?: Record<string, string | undefined> }) => GitRun

const isWindows = process.platform === 'win32'

/**
 * The full path of git, looked for only in the PATH: Windows would also start a `git.exe` of the current folder, and
 * the current folder here may be anything the person downloaded.
 */
function findGit(env: Record<string, string | undefined>): string | null {
  const path = Object.entries(env).find(([k]) => k.toUpperCase() === 'PATH')?.[1] ?? ''
  for (const dir of path.split(delimiter)) {
    const file = join(dir.replace(/^"|"$/g, ''), isWindows ? 'git.exe' : 'git')
    if (isAbsolute(file) && existsSync(file)) return file
  }
  return null
}

/** The installed git, without a shell and without asking for a password in the terminal. */
export function systemGit(base: Record<string, string | undefined> = process.env): GitRunner {
  const git = findGit(base)
  return (args, { input, env } = {}) => {
    if (!git) throw new GitBackupError('noGit')
    const all: Record<string, string | undefined> = { ...base, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C', ...env }
    // Set when this runs inside another git command (a hook): they would point at that repository.
    for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR']) delete all[k]
    const settings = ['core.autocrlf=false', 'core.symlinks=false', 'core.longpaths=true', 'core.quotepath=false', 'core.fsmonitor=false', 'submodule.recurse=false', 'fetch.recurseSubmodules=false', 'protocol.ext.allow=never']
    const p = spawnSync(git, [...settings.flatMap((s) => ['-c', s]), ...args], { encoding: 'utf8', env: all, windowsHide: true, maxBuffer: 256 * 1024 * 1024, timeout: 10 * 60_000, ...(input !== undefined ? { input } : { stdio: ['ignore', 'pipe', 'pipe'] as const }) })
    if (p.error && p.status === null) throw new GitBackupError('git', p.error.message)
    return { code: p.status ?? 1, out: p.stdout ?? '', err: p.stderr ?? '' }
  }
}

/** The address, checked. Never one with a password or a token in it, nor one git would run as a command. */
export function checkRemote(raw: string): string {
  const url = raw.trim()
  const refuse = (): never => {
    throw new GitBackupError('url', maskSecrets(url))
  }
  if (!url || url.startsWith('-') || /[\u0000-\u001f]/.test(url) || url.includes('::') || hasSecret(url)) refuse()
  if (/^(https|ssh):\/\//i.test(url)) {
    let u: URL
    try {
      u = new URL(url)
    } catch {
      return refuse()
    }
    if (u.password || u.search || u.hash || !/^[A-Za-z0-9[]/.test(u.hostname) || u.pathname.length < 2) refuse()
    if (u.protocol === 'https:' && u.username) refuse()
    if (u.username && !/^[A-Za-z0-9._-]+$/.test(u.username)) refuse()
    return url
  }
  if (/^[A-Za-z0-9_][A-Za-z0-9._-]*@[A-Za-z0-9][A-Za-z0-9.-]*:[^\s-]\S*$/.test(url)) return url
  if (isAbsolute(url) && !url.includes('://')) return url
  return refuse()
}

export interface GitBackupConfig {
  version: 1
  remote: string
  branch: string
  /** The last commit of the remote this computer sent or brought. */
  seen: string | null
  /** What that commit has that was in this computer's library too: only this can go out of the repository in a send. */
  had: GitBackupChange[]
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const places = (ctl: ContextController) => {
  const root = join(ctl.environment.home, '.specialist-agent')
  return { root, clone: join(root, 'git-backup'), config: join(root, 'git-backup.json') }
}

/** The repository kept, or null before the first send or pull. Reads only. */
export function gitBackupConfig(ctl: ContextController): GitBackupConfig | null {
  const file = places(ctl).config
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw new GitBackupError('config', file)
  }
  try {
    const c: unknown = JSON.parse(text)
    if (isObj(c) && c.version === 1 && typeof c.remote === 'string' && typeof c.branch === 'string') return { version: 1, remote: checkRemote(c.remote), branch: c.branch, seen: typeof c.seen === 'string' ? c.seen : null, had: recordsIn(c.had).map(changeOf) }
  } catch {
    // Said below.
  }
  throw new GitBackupError('config', file)
}

function saveConfig(ctl: ContextController, config: GitBackupConfig): void {
  const file = places(ctl).config
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(`${file}.tmp`, `${JSON.stringify(config, null, 2)}\n`)
    renameSync(`${file}.tmp`, file)
  } catch (e) {
    throw new GitBackupError('files', e instanceof Error ? e.message : String(e))
  }
}

/** Removes a tree by hand: git keeps its objects read-only, and the old Node 24 `rmSync` skips accents on Windows. */
function removeTree(p: string): void {
  let st
  try {
    st = lstatSync(p)
  } catch {
    return
  }
  if (st.isDirectory() && !st.isSymbolicLink()) {
    for (const n of readdirSync(p)) removeTree(join(p, n))
    rmdirSync(p)
    return
  }
  if (isWindows && !st.isSymbolicLink()) chmodSync(p, 0o666)
  unlinkSync(p)
}

const onDisk = <T>(what: () => T): T => {
  try {
    return what()
  } catch (e) {
    if (e instanceof GitBackupError) throw e
    throw new GitBackupError('files', e instanceof Error ? e.message : String(e))
  }
}

export interface GitBackupOptions {
  /** The address of the repository: needed the first time. */
  url?: string
  git?: GitRunner
  now?: Date
  /**
   * The public catalog with the private one joined. A send takes out what is private by it; without one, everything
   * linked to a catalog id stays here, because nothing says it is public.
   */
  catalog?: Catalog | null
  /** The team policies (core/team-policy.md): an item they refuse does not come in, and a send never takes it out. */
  policies?: readonly PolicySource[]
}

/** The remote as it is now, in the working copy. */
interface Remote {
  git: GitRunner
  clone: string
  url: string
  branch: string
  /** Its last commit, or null when it is empty. */
  head: string | null
}

/** What git said. The server at the other end writes part of it, so its terminal codes show as text. */
const said = (r: GitRun) => showHidden(maskSecrets((r.err.trim() || r.out.trim()).slice(-2000)).replace(/\r\n?/g, '\n'))

function askedUrl(ctl: ContextController, url: string | undefined): { url: string; config: GitBackupConfig | null } {
  const config = gitBackupConfig(ctl)
  if (url === undefined) {
    if (!config) throw new GitBackupError('noUrl')
    return { url: config.remote, config }
  }
  const checked = checkRemote(url)
  if (config && config.remote !== checked) throw new GitBackupError('otherUrl', config.remote)
  return { url: checked, config }
}

/**
 * Nothing the repository carries runs or changes a file on the way to the disk: its `.gitattributes` does not start the
 * filters the person has configured (Git LFS, for example), and a global `core.hooksPath` that is a relative folder, such
 * as `.githooks`, does not turn the repository's files into hooks. The person's own hooks still apply.
 */
function guard(git: GitRunner, clone: string): void {
  onDisk(() => {
    mkdirSync(join(clone, '.git', 'info'), { recursive: true })
    writeFileSync(join(clone, '.git', 'info', 'attributes'), '* -text -eol -filter -ident -working-tree-encoding\n')
  })
  const hooks = git(['-C', clone, 'config', '--get', 'core.hooksPath']).out.trim()
  if (!hooks || isAbsolute(hooks) || /^(~|%\(prefix\))/.test(hooks)) return
  const r = git(['-C', clone, 'config', 'core.hooksPath', join(clone, '.git', 'hooks')])
  if (r.code !== 0) throw new GitBackupError('git', said(r))
}

/** Clones the remote, or brings the working copy to what the remote has. Changes only the working copy. */
function openRemote(ctl: ContextController, git: GitRunner, url: string, config: GitBackupConfig | null): Remote {
  const { root, clone } = places(ctl)
  const run = (...args: string[]) => git(['-C', clone, ...args])
  const must = (r: GitRun) => {
    if (r.code !== 0) throw new GitBackupError('git', said(r))
    return r.out.trim()
  }
  const usable = existsSync(join(clone, '.git')) && run('remote', 'get-url', 'origin').out.trim() === url
  if (usable) {
    guard(git, clone)
    must(run('fetch', '--prune', '--quiet', 'origin'))
  } else {
    onDisk(() => {
      removeTree(clone)
      mkdirSync(root, { recursive: true })
    })
    const r = git(['clone', '--quiet', '--no-checkout', '--origin', 'origin', '--', url, clone])
    if (r.code !== 0) {
      onDisk(() => removeTree(clone))
      throw new GitBackupError('git', said(r))
    }
    guard(git, clone)
  }
  const branches = must(run('for-each-ref', '--format=%(refname:strip=3)', 'refs/remotes/origin')).split('\n').map((b) => b.trim()).filter((b) => b && b !== 'HEAD')
  const current = run('symbolic-ref', '--short', 'HEAD').out.trim() || 'main'
  const branch = [config?.branch, current, 'main', 'master'].find((b) => b && branches.includes(b)) ?? (branches.length ? branches[0]! : (config?.branch ?? current))
  const head = branches.includes(branch) ? must(run('rev-parse', '--verify', `refs/remotes/origin/${branch}^{commit}`)) : null
  reset(git, clone, branch, head)
  return { git, clone, url, branch, head }
}

/** The working copy exactly as this commit (null: no commit yet, no files). */
function reset(git: GitRunner, clone: string, branch: string, head: string | null): void {
  const run = (...args: string[]) => {
    const r = git(['-C', clone, ...args])
    if (r.code !== 0) throw new GitBackupError('git', said(r))
  }
  run('symbolic-ref', 'HEAD', `refs/heads/${branch}`)
  if (head) {
    run('reset', '--hard', '--quiet', head)
    run('clean', '-ffdxq')
    return
  }
  git(['-C', clone, 'update-ref', '-d', `refs/heads/${branch}`])
  onDisk(() => clearFiles(clone))
  run('read-tree', '--empty')
}

function clearFiles(clone: string): void {
  for (const n of readdirSync(clone)) if (n !== '.git') removeTree(join(clone, n))
}

/** The files of the working copy, by path with `/`. Links are never followed. */
function filesIn(clone: string): Map<string, Buffer> {
  const out = new Map<string, Buffer>()
  let bytes = 0
  const walk = (dir: string, rel: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!rel && e.name === '.git') continue
      if (e.isDirectory()) walk(join(dir, e.name), `${rel}${e.name}/`)
      else if (e.isFile()) {
        bytes += lstatSync(join(dir, e.name)).size
        if (bytes > 4 * MAX_BACKUP_BYTES) throw new GitBackupError('too-big')
        out.set(rel + e.name, readFileSync(join(dir, e.name)))
      }
    }
  }
  onDisk(() => walk(clone, ''))
  return out
}

const MANIFEST = 'manifest.json'
const PROFILES = 'profiles.json'
const LIBRARY = 'library/'

function manifestOf(files: ReadonlyMap<string, Buffer>): Record<string, unknown> | null {
  try {
    const m: unknown = JSON.parse(files.get(MANIFEST)?.toString('utf8') ?? '')
    return isObj(m) && m.version === 1 && Array.isArray(m.stored) ? m : null
  } catch {
    return null
  }
}

const recordsIn = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).filter(isObj) : [])
const recordsOf = (manifest: Record<string, unknown> | null) => recordsIn(manifest?.stored)
const changeOf = (r: { id?: unknown; ai?: unknown }): GitBackupChange => ({ id: String(r.id), ai: String(r.ai) })
const keyOf = (r: { id?: unknown; ai?: unknown }) => `${String(r.id)}\n${String(r.ai)}`
const inside = (record: Record<string, unknown>, path: string) => typeof record.storedPath === 'string' && (path === record.storedPath || path.startsWith(`${record.storedPath}/`))

/**
 * Who can read the repository. An https address is asked for without any login: an answer means it is public. The usual
 * hosts are asked by https for their ssh addresses too. `unknown`: it could not be checked.
 */
export function remotePrivacy(ctl: ContextController, url: string, git: GitRunner): 'public' | 'private' | 'unknown' {
  const ssh = /^(?:ssh:\/\/)?[A-Za-z0-9._-]+@(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)(?::\d+\/|[:/])(.+)$/i.exec(url)
  const https = ssh ? `https://${ssh[1]}/${ssh[2]}` : /^https:/i.test(url) ? url : null
  if (!https) return 'unknown'
  // Another home folder: neither the person's saved login (.netrc) nor an address rewrite in .gitconfig takes part.
  const { root } = places(ctl)
  const nowhere = join(root, 'git-backup-no-login')
  const r = git(['-c', 'credential.helper=', '-c', 'core.askPass=', 'ls-remote', '--', https], {
    env: { HOME: nowhere, USERPROFILE: nowhere, XDG_CONFIG_HOME: nowhere, GIT_CONFIG_GLOBAL: join(nowhere, 'none'), GCM_INTERACTIVE: 'never', GIT_ASKPASS: '', SSH_ASKPASS: '' },
  })
  if (r.code === 0) return 'public'
  return /could not read Username|terminal prompts disabled|Authentication failed|not found|\b40[134]\b|access denied/i.test(r.err) ? 'private' : 'unknown'
}

export interface GitBackupChange {
  id: string
  ai: string
}

/** An item that does not go, with the same reasons as in Drive. */
export type GitLeftOut = BackupLeftOut

/**
 * What the repository has and this send does not, and stays there as it is. `leftOut`: it is here and cannot go, for the
 * reason in `why`; `inAi`: it was given back to the AI and is still there; `policy`: it is not here and a policy
 * refuses it; `blocked`: it is not here and curation blocked it; `notHere`: it never came into this library.
 */
export interface GitKept extends GitBackupChange {
  reason: 'leftOut' | 'inAi' | 'policy' | 'blocked' | 'notHere'
  why?: GitLeftOut['reason']
}

export interface PushPlan {
  remote: string
  branch: string
  /** The repository has nothing yet. */
  first: boolean
  /** `unknown`: tell the person it could not be checked. A public repository throws before the plan. */
  privacy: 'private' | 'unknown'
  added: GitBackupChange[]
  removed: GitBackupChange[]
  changed: GitBackupChange[]
  leftOut: GitLeftOut[]
  kept: GitKept[]
  /** Entries of profiles.json that name something private and do not go. */
  profilesPrivate: number
  /** The connectors that go without the value of these fields. */
  stripped: StrippedConnector[]
  /** Every file that goes, with its size; not the ones of the kept items. */
  files: { path: string; size: number }[]
  /** The items that go, without the kept ones. */
  items: number
  profiles: number
  /** The repository already has exactly this. */
  same: boolean
  subject: string
  body: string
  /** What `applyPush` writes. */
  payload: ReadonlyMap<string, Buffer>
  /** The commit the plan was compared with. */
  head: string | null
  /** What the config keeps after the send: see `GitBackupConfig.had`. */
  had: GitBackupChange[]
  git: GitRunner
}

/** Looks for a secret in any file, a binary or UTF-16 one too: the last gate before something leaves the computer. */
export function carriesSecret(path: string, data: Buffer): boolean {
  if (isSecretFileName(path) || hasSecret(path)) return true
  const text = data.toString('latin1')
  const plain = data.includes(0) ? text.replace(/\0/g, '') : text
  return hasSecret(text) || hasSecret(plain) || hasAssignedSecret(plain)
}

/** Folders that are not the item's content and that git would not take. */
const notContent = (path: string) => path.split('/').some((s) => s.toLowerCase() === '.git' || s === 'node_modules')

function payloadOf(ctl: ContextController, now: Date, check: PrivateCheck): { files: Map<string, Buffer>; leftOut: GitLeftOut[]; stripped: StrippedConnector[]; items: number; profiles: number; profilesPrivate: number } {
  let built: BuiltBackup
  try {
    built = buildBackup(ctl, { computer: { id: '', name: '' }, check, now })
  } catch (e) {
    if (e instanceof BackupError) throw new GitBackupError(e.code, e.message)
    throw e
  }
  const { backup } = built
  const leftOut: GitLeftOut[] = [...built.leftOut]
  const files = new Map<string, Buffer>()
  files.set('.gitattributes', Buffer.from('* -text\n'))
  const stored = recordsOf(backup.manifest).filter((record) => {
    const mine = backup.files.filter((f) => inside(record, f.path) && !notContent(f.path)).map((f) => [f.path, Buffer.from(f.data, 'base64')] as const)
    if (mine.some(([path, data]) => carriesSecret(path, data)) || carriesSecret('', Buffer.from(JSON.stringify(record)))) {
      leftOut.push({ id: String(record.id), ai: String(record.ai), reason: 'secretText' })
      return false
    }
    for (const [path, data] of mine) files.set(LIBRARY + path, data)
    return true
  })
  stored.sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1))
  const manifest = Buffer.from(`${JSON.stringify({ ...backup.manifest, stored }, null, 2)}\n`)
  if (hasSecret(manifest.toString('utf8'))) throw new GitBackupError('library', 'secret in the manifest')
  files.set(MANIFEST, manifest)
  let profiles = 0
  let profilesPrivate = 0
  if (backup.profiles !== null) {
    const text = backup.profiles
    if (carriesSecret('', Buffer.from(text))) leftOut.push({ id: PROFILES, ai: '', reason: 'secretText' })
    else {
      files.set(PROFILES, Buffer.from(text))
      profilesPrivate = built.profilesPrivate
      const p: unknown = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
      profiles = isObj(p) && isObj(p.profiles) ? Object.keys(p.profiles).length : 0
    }
  }
  const out = new Set(leftOut.map((l) => `${l.id}\n${l.ai}`))
  leftOut.sort((a, b) => a.id.localeCompare(b.id))
  return { files, leftOut, stripped: backup.stripped.filter((s) => !out.has(`${s.id}\n${s.ai}`)), items: stored.length, profiles, profilesPrivate }
}

/** An item of a copy as a text to compare: its record without the date and its files. */
function content(record: Record<string, unknown>, files: ReadonlyMap<string, Buffer>): string {
  const { at: _at, storedPath, ...rest } = record
  const base = LIBRARY + String(storedPath)
  const mine = [...files].filter(([p]) => p === base || p.startsWith(`${base}/`)).map(([p, d]) => [p.slice(base.length), d.toString('base64')])
  return JSON.stringify([rest, mine.sort(([a], [b]) => (a! < b! ? -1 : 1))])
}

/** Whether an item of a copy is where its AI reads it (or turned off next to it). What cannot be read counts as there. */
function inAi(ctl: ContextController, record: Record<string, unknown>): boolean {
  const lever = isObj(record.lever) ? record.lever : {}
  const { home } = ctl.environment
  const place = lever.mode === 'json' ? lever.file : lever.path
  if (typeof place !== 'string' || !place.startsWith('~/')) return false
  const path = join(home, ...(record.ai === 'claude' ? claudePlaces(ctl).toHere(place) : place).slice(2).split('/'))
  if (lever.mode === 'json') {
    try {
      let at: unknown = readConfigJson(path)
      for (const k of Array.isArray(lever.key) ? lever.key : []) at = isObj(at) && Object.hasOwn(at, String(k)) ? at[String(k)] : undefined
      return at !== undefined
    } catch {
      return true
    }
  }
  const off = agentFolders({ home, claudeDir: claudePaths(ctl.environment).dir }).off
  return existsSync(path) || (record.kind === 'agent' && existsSync(join(off, basename(path))))
}

/** The send with the kept items of the repository in it: their records, files and places in the key orders. */
function withKept(next: ReadonlyMap<string, Buffer>, kept: readonly Record<string, unknown>[], before: ReadonlyMap<string, Buffer>): Map<string, Buffer> {
  const files = new Map(next)
  const manifest = manifestOf(next)!
  const stored = recordsOf(manifest)
  const taken = new Set(stored.map((r) => String(r.storedPath).toLowerCase()))
  for (const r of kept) {
    if (typeof r.storedPath !== 'string') {
      stored.push(r)
      continue
    }
    // Two computers may have given the same place to different items.
    let path = r.storedPath
    for (let n = 2; taken.has(path.toLowerCase()); n++) path = r.storedPath.replace(/\.[^./]+$|$/, (ext) => `-${n}${ext}`)
    taken.add(path.toLowerCase())
    // The record may name its instructions file inside the copy: it follows the copy.
    const from = `/${LIBRARY}${r.storedPath}`
    const file = typeof r.instructionsFile === 'string' && path !== r.storedPath && `${r.instructionsFile}/`.includes(`${from}/`) ? { instructionsFile: r.instructionsFile.replace(from, () => `/${LIBRARY}${path}`) } : {}
    stored.push({ ...r, storedPath: path, ...file })
    for (const [p, data] of before) if (p.startsWith(LIBRARY) && inside(r, p.slice(LIBRARY.length))) files.set(LIBRARY + path + p.slice(LIBRARY.length + r.storedPath.length), data)
  }
  stored.sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1))
  const orders: Record<string, unknown> = isObj(manifest.keyOrders) ? { ...manifest.keyOrders } : {}
  const old = manifestOf(before)?.keyOrders
  const names = new Set(kept.filter((r) => isObj(r.lever) && r.lever.mode === 'json').map((r) => r.name))
  for (const [k, list] of Object.entries(isObj(old) ? old : {})) {
    const now = Array.isArray(orders[k]) ? (orders[k] as unknown[]) : []
    const more = Array.isArray(list) ? list.filter((n) => names.has(n) && !now.includes(n)) : []
    if (more.length) orders[k] = [...now, ...more]
  }
  files.set(MANIFEST, Buffer.from(`${JSON.stringify({ ...manifest, stored, ...(Object.keys(orders).length ? { keyOrders: orders } : {}) }, null, 2)}\n`))
  if ([...files.values()].reduce((n, d) => n + d.length, 0) > MAX_BACKUP_BYTES) throw new GitBackupError('too-big')
  return files
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * What a send would do: compares this computer's library and profiles with the repository. Changes only the working copy.
 * It refuses a public repository, one that holds something else, and one another computer has sent to since. An item of
 * the repository that is not sent goes out only when it is private, or when it was here at the last send or pull, is
 * gone from the library and from the AI, and neither a policy nor curation refuses it.
 */
export function planPush(ctl: ContextController, { url: asked, git = systemGit(), now = new Date(), catalog = null, policies = [] }: GitBackupOptions = {}): PushPlan {
  const { url, config } = askedUrl(ctl, asked)
  for (const k of ['user.name', 'user.email']) if (!git(['config', '--get', k]).out.trim()) throw new GitBackupError('noIdentity', k)
  const privacy = remotePrivacy(ctl, url, git)
  if (privacy === 'public') throw new GitBackupError('public', url)
  const check = privateCheck(catalog)
  const next = payloadOf(ctl, now, check)
  const remote = openRemote(ctl, git, url, config)
  const before = remote.head ? filesIn(remote.clone) : new Map<string, Buffer>()
  const old = manifestOf(before)
  if (remote.head && !old) throw new GitBackupError('notOurs', url)
  if (remote.head && remote.head !== config?.seen) throw new GitBackupError('behind')

  const was = new Map(recordsOf(old).map((r) => [keyOf(r), r]))
  const is = new Map(recordsOf(manifestOf(next.files)).map((r) => [keyOf(r), r]))
  const had = new Set(config?.had.map(keyOf))
  const leftOut = new Map(next.leftOut.map((l) => [keyOf(l), l.reason]))
  const judge = installJudge(catalog, policies)
  const kept: GitKept[] = []
  const stay: Record<string, unknown>[] = []
  const removed: GitBackupChange[] = []
  for (const [k, r] of was) {
    if (is.has(k)) continue
    const why = leftOut.get(k)
    const { refusal } = judge(r)
    // What is here and is private goes out whatever the policy says.
    const reason = why ? (why === 'private' ? null : 'leftOut') : refusal ? ('policy' in refusal ? 'policy' : 'blocked') : !had.has(k) ? 'notHere' : inAi(ctl, r) && check.record(r) !== 'private' ? 'inAi' : null
    if (reason) {
      kept.push({ ...changeOf(r), reason, ...(why ? { why } : {}) })
      stay.push(r)
    } else removed.push(changeOf(r))
  }
  const added = [...is].filter(([k]) => !was.has(k)).map(([, r]) => changeOf(r))
  const changed = [...is].filter(([k, r]) => was.has(k) && content(r, next.files) !== content(was.get(k)!, before)).map(([, r]) => changeOf(r))
  const [p0, p1] = [before.get(PROFILES), next.files.get(PROFILES)]
  const profilesItem: GitBackupChange = { id: PROFILES, ai: '' }
  const payload = stay.length ? withKept(next.files, stay, before) : new Map(next.files)
  const whyProfiles = leftOut.get(keyOf(profilesItem))
  const keepProfiles = !!p0 && !p1 && (!!whyProfiles || !had.has(keyOf(profilesItem)))
  if (keepProfiles) {
    payload.set(PROFILES, p0)
    kept.push({ ...profilesItem, ...(whyProfiles ? { reason: 'leftOut', why: whyProfiles } : { reason: 'notHere' }) })
  }
  const list = keepProfiles ? null : !p0 && p1 ? added : p0 && !p1 ? removed : p0 && p1 && !p0.equals(p1) ? changed : null
  list?.push(profilesItem)
  const sort = <T extends GitBackupChange>(l: T[]) => l.sort((a, b) => a.id.localeCompare(b.id) || a.ai.localeCompare(b.ai))
  const lines = [...sort(added).map((x) => ({ sign: '+', id: x.id })), ...sort(removed).map((x) => ({ sign: '-', id: x.id })), ...sort(changed).map((x) => ({ sign: '~', id: x.id }))].sort((a, b) => a.id.localeCompare(b.id))
  return {
    remote: url,
    branch: remote.branch,
    first: !remote.head,
    privacy,
    added,
    removed,
    changed,
    leftOut: next.leftOut,
    kept: sort(kept),
    profilesPrivate: next.profilesPrivate,
    stripped: next.stripped,
    files: [...next.files].map(([path, d]) => ({ path, size: d.length })).sort((a, b) => (a.path < b.path ? -1 : 1)),
    items: next.items,
    profiles: next.profiles,
    // Only the dates in the manifest changed: nothing to send.
    same: !!remote.head && !lines.length,
    subject: `backup: ${count(next.items + stay.length, 'item')}, ${count(next.profiles, 'profile')}`,
    // An item an older send carried and that is private now goes out without its name in the message.
    body: lines.filter((l) => !check.entry(l.id)).map((l) => `${l.sign} ${l.id}`).join('\n'),
    payload,
    head: remote.head,
    // What is kept because it is still here, in the library or in the AI, goes out once the person removes it.
    had: [...[...is.values()].map(changeOf), ...(p1 ? [profilesItem] : []), ...kept.filter((x) => x.reason === 'leftOut' || x.reason === 'inAi').map(changeOf)],
    git,
  }
}

/**
 * Commits and sends a plan the person confirmed. Never forced: when somebody sent something in between, git refuses and
 * this throws `behind`. When the send fails the working copy goes back to what the remote has, and the next one tries again.
 */
export function applyPush(ctl: ContextController, plan: PushPlan): { commit: string } {
  const { clone } = places(ctl)
  const { git, branch, head } = plan
  const run = (args: string[], input?: string) => {
    const r = git(['-C', clone, ...args], input !== undefined ? { input } : {})
    if (r.code !== 0) throw new GitBackupError('git', said(r))
    return r.out.trim()
  }
  if (plan.same) {
    saveConfig(ctl, { version: 1, remote: plan.remote, branch, seen: head, had: plan.had })
    return { commit: head! }
  }
  reset(git, clone, branch, head)
  try {
    onDisk(() => {
      clearFiles(clone)
      for (const [path, data] of plan.payload) {
        const p = join(clone, ...path.split('/'))
        mkdirSync(dirname(p), { recursive: true })
        writeFileSync(p, data)
      }
    })
    // -f: a .gitignore inside a skill, or the person's global one, would leave files out without a word.
    run(['add', '--all', '--force', '--', '.'])
    run(['commit', '--quiet', '--allow-empty', '--file', '-'], `${plan.subject}\n\n${plan.body}\n`)
    const commit = run(['rev-parse', 'HEAD'])
    const r = git(['-C', clone, 'push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`])
    if (r.code !== 0) throw new GitBackupError(/\[rejected\]|non-fast-forward|fetch first/i.test(r.err) ? 'behind' : 'git', said(r))
    saveConfig(ctl, { version: 1, remote: plan.remote, branch, seen: commit, had: plan.had })
    return { commit }
  } catch (e) {
    try {
      reset(git, clone, branch, head)
    } catch {
      // The next send starts by putting the working copy right again: the first error is the one to show.
    }
    throw e
  }
}

/** A connector that comes in: what it runs and the fields to fill in before it goes back to the AI. */
export interface IncomingConnector {
  id: string
  ai: string
  /** The variables it sets, the command with its arguments or the address, and any other field. Hidden characters show as their code. */
  runs: string
  fill: string[]
}

export interface PullPlan {
  remote: string
  branch: string
  /** What would happen to each item (`imported`: comes in; `exists` and `aiMissing`: stay out; `refused`: not safe). */
  result: ImportResult
  connectors: IncomingConnector[]
  /** What the team policy refuses and what curation blocked: it does not come in. */
  refused: RefusedRecord[]
  /** What comes in and the security analysis found risk in. */
  risk: CatalogItem[]
  /** Something new comes in. */
  changes: boolean
  backup: LibraryBackup
  head: string
}

/** Everything in a connector's configuration that decides what it runs, so nothing comes in without being shown. */
export function connectorRuns(c: Record<string, unknown>): string {
  const word = (x: unknown) => (typeof x === 'string' && x !== '' && !/\s/.test(x) ? x : JSON.stringify(x))
  const { command, args, url, env, headers, type: _type, ...rest } = c
  const vars = isObj(env) ? Object.entries(env).filter(([, v]) => v !== '').map(([k, v]) => `${k}=${word(v)}`) : env === undefined ? [] : [`env=${word(env)}`]
  const list = Array.isArray(args) ? args.map(word) : args === undefined ? [] : [`args=${word(args)}`]
  const main = [command, url].filter((x) => x !== undefined)
  // `${GITHUB_TOKEN}` in a header goes to the address, so a header with a value shows too.
  const heads = isObj(headers) ? Object.entries(headers).filter(([, v]) => v !== '').map(([k, v]) => `headers.${k}=${word(v)}`) : headers === undefined ? [] : [`headers=${word(headers)}`]
  return showHidden([...vars, ...(main[0] === undefined ? [] : [word(main[0])]), ...list, ...main.slice(1).map(word), ...heads, ...Object.entries(rest).map(([k, v]) => `${k}=${word(v)}`)].join(' '), { line: true })
}

/** The same path for a disk that takes no notice of case or of how an accent is written. */
const folded = (p: unknown) => String(p).normalize('NFC').toLowerCase()

const toGit = (e: unknown): never => {
  if (e instanceof BackupError) throw new GitBackupError(e.code, e.message)
  throw e
}

/** What bringing the copy would do. Changes only the working copy; the copy is read as something a stranger wrote. */
export function planPull(ctl: ContextController, { url: asked, git = systemGit(), catalog = null, policies = [] }: GitBackupOptions = {}): PullPlan {
  const { url, config } = askedUrl(ctl, asked)
  const remote = openRemote(ctl, git, url, config)
  if (!remote.head) throw new GitBackupError('empty', url)
  const files = filesIn(remote.clone)
  const whole = manifestOf(files)
  if (!whole) throw new GitBackupError('notOurs', url)
  const { stored, refused } = withoutRefused(whole.stored as unknown[], { catalog, policies })
  const judge = installJudge(catalog, policies)
  const manifest = { ...whole, stored }
  let backup: LibraryBackup
  let result: ImportResult
  try {
    backup = parseBackup(
      JSON.stringify({
        version: 1,
        kind: 'library',
        manifest,
        profiles: files.get(PROFILES)?.toString('utf8') ?? null,
        files: [...files].filter(([p]) => p.startsWith(LIBRARY)).map(([p, d]) => ({ path: p.slice(LIBRARY.length), data: d.toString('base64') })),
      }),
    )
    result = restoreBackup(ctl, backup, { simulate: true })
  } catch (e) {
    return toGit(e)
  }
  const incoming = new Set(result.items.filter((i) => i.status === 'imported').map((i) => `${i.id}\n${i.ai}`))
  const connectors = recordsOf(manifest)
    .filter((r) => incoming.has(keyOf(r)) && isObj(r.lever) && r.lever.mode === 'json')
    .map((r): IncomingConnector => {
      let c: unknown = null
      try {
        const data = backup.files.find((f) => folded(f.path) === folded(r.storedPath))?.data ?? ''
        c = JSON.parse(Buffer.from(data, 'base64').toString('utf8').replace(/^\ufeff/, ''))
      } catch {
        // Said below.
      }
      // The import takes it and what it runs cannot be shown: the pull stops, so nobody confirms what they did not see.
      if (!isObj(c)) throw new GitBackupError('invalid', showHidden(String(r.id), { line: true }))
      const at = c
      const fill = ['env', 'headers'].flatMap((k) => (isObj(at[k]) ? Object.entries(at[k]).filter(([, v]) => v === '').map(([n]) => showHidden(`${k}.${n}`, { line: true })) : []))
      const runs = connectorRuns(at)
      return { id: String(r.id), ai: String(r.ai), runs, fill: runs.includes('***') ? [...fill, '***'] : fill }
    })
  const risk = [...new Set(recordsOf(manifest).flatMap((r) => (incoming.has(keyOf(r)) ? (judge(r).risk ?? []) : [])))]
  return { remote: url, branch: remote.branch, result, connectors, refused, risk, changes: incoming.size > 0 || result.profiles === 'written', backup, head: remote.head }
}

/** Brings the copy in after the person confirmed. Nothing here is replaced; the items wait in the library. */
export function applyPull(ctl: ContextController, plan: PullPlan): ImportResult {
  let result: ImportResult
  try {
    result = plan.changes ? restoreBackup(ctl, plan.backup) : plan.result
  } catch (e) {
    return toGit(e)
  }
  // Seen only when everything that could come in did: otherwise the next send would drop from the repository what is missing here.
  const failed = result.items.some((i) => i.status === 'failed') || result.profiles === 'failed'
  const old = gitBackupConfig(ctl)
  // Of what the copy brought, only what is in the library now, or was and is back in the AI; not what was only in the AI.
  const here = new Set(ctl.library.read().stored.filter((s) => s.storedPath).map(keyOf))
  const before = new Set(old?.had.map(keyOf))
  const had = recordsOf(plan.backup.manifest).filter((r) => here.has(keyOf(r)) || (before.has(keyOf(r)) && inAi(ctl, r))).map(changeOf)
  const profilesItem = { id: PROFILES, ai: '' }
  if (result.profiles === 'written' || (result.profiles === 'kept' && before.has(keyOf(profilesItem)))) had.push(profilesItem)
  saveConfig(ctl, { version: 1, remote: plan.remote, branch: plan.branch, ...(failed ? { seen: old?.seen ?? null, had: old?.had ?? [] } : { seen: plan.head, had }) })
  return result
}

export interface BackupCommit {
  hash: string
  /** ISO date. */
  at: string
  subject: string
  /** `+ id`, `- id` and `~ id`. */
  lines: string[]
}

/** The sends in the working copy, newest first; null before the first backup. No network. */
export function gitBackupHistory(ctl: ContextController, { limit = 20, git = systemGit() }: { limit?: number; git?: GitRunner } = {}): BackupCommit[] | null {
  const config = gitBackupConfig(ctl)
  if (!config) return null
  const { clone } = places(ctl)
  if (!existsSync(join(clone, '.git'))) return []
  const r = git(['-C', clone, 'log', ...(Number.isFinite(limit) ? ['-n', String(limit)] : []), '--no-show-signature', '--format=%h%x1f%cI%x1f%s%x1f%b%x1e', 'HEAD', '--'])
  if (r.code !== 0) return []
  return r.out
    .split('\x1e')
    .map((x) => x.trim().split('\x1f'))
    .filter((x) => x.length === 4)
    .map(([hash, at, subject, body]) => ({ hash: hash!, at: at!, subject: showHidden(subject!, { line: true }), lines: body!.split(/\r?\n/).filter(Boolean).map((l) => showHidden(l, { line: true })) }))
}
