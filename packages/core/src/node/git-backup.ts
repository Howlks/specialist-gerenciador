// The library and the profiles in a Git repository of the person's own (docs/specs/core/git-backup.md). It carries what
// the Drive backup carries (drive-backup.ts), checked once more file by file, and comes back through the same import,
// which never replaces anything. It runs the installed git, with the person's own login, and keeps no credential.
//
// `~/.specialist-agent/git-backup/` is only a working copy of the remote: every send and every pull puts it back to what
// the remote has. `~/.specialist-agent/git-backup.json` says which remote it is and the last commit this computer sent or
// brought, so a send never drops what another computer sent in the meantime, and which items of it were in the library
// here: a send takes out of the repository only one of those.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync, chmodSync } from 'node:fs'
import { basename, delimiter, dirname, isAbsolute, join } from 'node:path'
import { claudePaths, maskSecrets, readConfigJson } from 'specialist-context'
import { hasAssignedSecret, hasSecret, isSecretFileName } from '../backup/secrets.ts'
import { MAX_BACKUP_BYTES, MAX_BACKUP_ITEMS } from '../backup/copies.ts'
import { privateCheck, type PrivateCheck } from '../backup/private.ts'
import { installJudge, withoutRefused, type RefusedRecord } from '../backup/refused.ts'
import type { PolicySource } from '../policy.ts'
import { showHidden } from '../private-catalog.ts'
import type { Catalog, CatalogItem } from '../types.ts'
import type { ContextController } from './context-controller.ts'
import { agentFolders } from './agent-files.ts'
import { andFolders, filesUnder, lostRecords } from './same-name.ts'
import { BackupError, buildBackup, configFileText, copyConfigs, createSameHere, nameKey, parseBackup, placeIn, recordHere, restoreBackup, shownConnector, type BackupLeftOut, type BuiltBackup, type IncomingConnector, type LibraryBackup, type Restored, type RestoreOptions, type StrippedConnector } from './drive-backup.ts'

/**
 * `noGit`: git is not installed; `noIdentity`: no user.name or user.email; `noUrl`: the first time needs an address;
 * `url`: an address that is not accepted; `otherUrl`: not the one kept; `config`: git-backup.json cannot be read;
 * `public`: anyone can read the repository; `notOurs`: the repository holds something else; `behind`: another computer
 * sent something, bring it first; `empty`: nothing to bring; `library`: the library manifest cannot be read; `invalid`:
 * the copy is not readable; `too-big`: above 20 MB; `too-many`: over 3,000 items; `files`: a file here could not be read or written; `partial`: the
 * restore stopped halfway; `private`: the private catalog of this computer has a problem, so what is private is not known;
 * `git`: git refused, with its message.
 */
export type GitBackupErrorCode = 'noGit' | 'noIdentity' | 'noUrl' | 'url' | 'otherUrl' | 'config' | 'public' | 'notOurs' | 'behind' | 'empty' | 'library' | 'invalid' | 'too-big' | 'too-many' | 'files' | 'partial' | 'private' | 'git'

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
export type GitRunner = (args: readonly string[], options?: { input?: string; env?: Record<string, string | undefined>; encoding?: 'utf8' | 'latin1' }) => GitRun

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
  return (args, { input, env, encoding = 'utf8' } = {}) => {
    if (!git) throw new GitBackupError('noGit')
    const all: Record<string, string | undefined> = { ...base, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C', ...env }
    // Set when this runs inside another git command (a hook): they would point at that repository.
    for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR']) delete all[k]
    const settings = ['core.autocrlf=false', 'core.symlinks=false', 'core.longpaths=true', 'core.quotepath=false', 'core.fsmonitor=false', 'submodule.recurse=false', 'fetch.recurseSubmodules=false', 'protocol.ext.allow=never']
    const p = spawnSync(git, [...settings.flatMap((s) => ['-c', s]), ...args], { encoding, env: all, windowsHide: true, maxBuffer: 256 * 1024 * 1024, timeout: 10 * 60_000, ...(input !== undefined ? { input } : { stdio: ['ignore', 'pipe', 'pipe'] as const }) })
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
  had: GitHad[]
  /**
   * What of it is another version of what is here, which the last pull left out by name: a send from here takes its place.
   * Only that very version: what the repository has now must have the `hash` noted, or nothing takes its place.
   */
  others: GitOther[]
}

/** An item by its id and, because two may have one name, its place in the repository; a file written up to 3.66.1 has no `path`. */
export interface GitHad extends GitBackupChange {
  path?: string
}

export interface GitOther extends GitBackupChange {
  path: string
  /** The hash of its record and its files (`contentsOf`). */
  hash: string
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const places = (ctl: ContextController) => {
  const root = join(ctl.environment.home, '.specialist-agent')
  return { root, clone: join(root, 'git-backup'), config: join(root, 'git-backup.json') }
}

const notes = (v: unknown): GitHad[] => recordsIn(v).map((h) => ({ ...changeOf(h), ...(typeof h.path === 'string' ? { path: h.path } : {}) }))
const othersIn = (v: unknown): GitOther[] => recordsIn(v).flatMap((h) => (typeof h.path === 'string' && typeof h.hash === 'string' ? [{ ...changeOf(h), path: h.path, hash: h.hash }] : []))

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
    if (isObj(c) && c.version === 1 && typeof c.remote === 'string' && typeof c.branch === 'string') return { version: 1, remote: checkRemote(c.remote), branch: c.branch, seen: typeof c.seen === 'string' ? c.seen : null, had: notes(c.had), others: othersIn(c.others) }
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

const MANIFEST = 'manifest.json'
const PROFILES = 'profiles.json'
const ATTRIBUTES = '.gitattributes'
const LIBRARY = 'library/'

/** More files than this and the backup is not read. */
const MAX_BACKUP_FILES = 50000

/** What the repository has. */
interface Contents {
  /** The files of the backup, by path with `/`. */
  files: Map<string, Buffer>
  /**
   * The rest, by path: what the person keeps there besides the backup, and a submodule or a link wherever it is. None is
   * read, and a send does not touch it.
   */
  rest: string[]
}

/**
 * Reads the commit from git itself, not from the working copy: a folder does not say that a submodule or a link is there,
 * a disk that takes no notice of case has one file for two, and thousands of files take minutes to open on Windows.
 */
function contentsIn({ git, clone, head }: Remote): Contents {
  const files = new Map<string, Buffer>()
  const rest: string[] = []
  if (!head) return { files, rest }
  const ask = (args: string[], options: { input?: string; encoding?: 'latin1' } = {}) => {
    const r = git(['-C', clone, ...args], options)
    if (r.code !== 0) throw new GitBackupError('git', said(r))
    return r.out
  }
  const ours: { path: string; id: string }[] = []
  let bytes = 0
  for (const line of ask(['ls-tree', '-r', '-l', '-z', head]).split('\0')) {
    const [about, path] = [line.slice(0, line.indexOf('\t')), line.slice(line.indexOf('\t') + 1)]
    const [mode, , id, size] = about.split(/ +/)
    if (!mode || !id) continue
    if (!mode.startsWith('100') || !(path.startsWith(LIBRARY) || [ATTRIBUTES, MANIFEST, PROFILES].includes(path))) {
      rest.push(path)
      continue
    }
    bytes += Number(size)
    if (!(bytes <= 4 * MAX_BACKUP_BYTES) || ours.length >= MAX_BACKUP_FILES) throw new GitBackupError('too-big')
    ours.push({ path, id })
  }
  if (!ours.length) return { files, rest }
  // Each answer: "<id> blob <size>", a line end, the bytes and a line end. latin1 is one character for each byte.
  const out = Buffer.from(ask(['cat-file', '--batch'], { input: ours.map((o) => `${o.id}\n`).join(''), encoding: 'latin1' }), 'latin1')
  let at = 0
  for (const { path, id } of ours) {
    const end = out.indexOf(10, at)
    const [found, type, size] = out.toString('latin1', at, end).split(' ')
    if (end < 0 || found !== id || type !== 'blob') throw new GitBackupError('git', path)
    at = end + 1 + Number(size)
    files.set(path, out.subarray(end + 1, at))
    at++
  }
  return { files, rest }
}

/** The same path for a disk that takes no notice of case or of how an accent is written. */
const folded = (path: string) => path.normalize('NFC').toLowerCase()

/** So that git changes no byte of the backup, whoever clones the repository. */
const AS_IT_IS = '* -text'
const OURS_AS_IT_IS = [`${LIBRARY}** -text`, `${MANIFEST} -text`, `${PROFILES} -text`]

/** The person's own `.gitattributes` with what the backup needs at the end, where it is worth more than the lines above. */
function attributesWith(own: Buffer | undefined): Buffer {
  // latin1: every byte of theirs comes back as it was.
  const lines = own?.toString('latin1').split(/(?<=\n)/) ?? []
  if (!lines.length) return Buffer.from(`${AS_IT_IS}\n`)
  if (lines.map((l) => l.trim()).findLast((l) => l && !l.startsWith('#')) === AS_IT_IS) return own!
  const theirs = lines.filter((l) => !OURS_AS_IT_IS.includes(l.trim())).join('')
  return Buffer.from(`${theirs}${theirs && !theirs.endsWith('\n') ? '\n' : ''}${OURS_AS_IT_IS.join('\n')}\n`, 'latin1')
}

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
/** A list in groups, each in the order of the list. */
function byKey<T>(list: Iterable<T>, key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const x of list) {
    const same = out.get(key(x))
    if (same) same.push(x)
    else out.set(key(x), [x])
  }
  return out
}
/** In the order a copy has: by id, and two of one name by their place. */
const inOrder = (a: Record<string, unknown>, b: Record<string, unknown>) => {
  const [x, y] = [a, b].map((r) => `${keyOf(r)}\n${String(r.storedPath)}`) as [string, string]
  return x < y ? -1 : x > y ? 1 : 0
}
const hadOf = (r: Record<string, unknown>, path = r.storedPath): GitHad => ({ ...changeOf(r), ...(typeof path === 'string' ? { path } : {}) })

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
  /** Every file of the backup after the send. */
  payload: ReadonlyMap<string, Buffer>
  /** What `applyPush` changes in the repository; it touches nothing else. */
  writes: string[]
  leaves: string[]
  /** The commit the plan was compared with. */
  head: string | null
  /** What the config keeps after the send: see `GitBackupConfig`. */
  had: GitHad[]
  others: GitOther[]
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

function payloadOf(ctl: ContextController, now: Date, check: PrivateCheck): { files: Map<string, Buffer>; leftOut: GitLeftOut[]; stripped: StrippedConnector[]; items: number; profiles: number; profilesPrivate: number; ids: BuiltBackup['ids']; rawId: (l: GitLeftOut) => string } {
  let built: BuiltBackup
  try {
    built = buildBackup(ctl, { computer: { id: '', name: '' }, check, now })
  } catch (e) {
    if (e instanceof BackupError) throw new GitBackupError(e.code, e.message)
    throw e
  }
  const { backup } = built
  const leftOut: GitLeftOut[] = [...built.leftOut]
  const libraryId = new Map(built.libraryId)
  const files = new Map<string, Buffer>()
  files.set(ATTRIBUTES, attributesWith(undefined))
  const under = filesUnder(backup.files)
  const stored = recordsOf(backup.manifest).filter((record) => {
    const mine = under(String(record.storedPath)).filter((f) => !notContent(f.path)).map((f) => [f.path, Buffer.from(f.data, 'base64')] as const)
    if (mine.some(([path, data]) => carriesSecret(path, data)) || carriesSecret('', Buffer.from(JSON.stringify(record)))) {
      const out: GitLeftOut = { id: built.ids.get(String(record.storedPath)) ?? String(record.id), ai: String(record.ai), reason: 'secretText' }
      leftOut.push(out)
      libraryId.set(out, String(record.id))
      return false
    }
    for (const [path, data] of mine) files.set(LIBRARY + path, data)
    return true
  })
  stored.sort(inOrder)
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
  return { files, leftOut, stripped: backup.stripped.filter((s) => !out.has(`${s.id}\n${s.ai}`)), items: stored.length, profiles, profilesPrivate, ids: built.ids, rawId: (l) => libraryId.get(l) ?? l.id }
}

/**
 * The items of a copy as texts to compare, wherever they are in it: `files` alone, and `all` with the record. Without the
 * date and what each computer works out by itself from the files and its catalog (the description, the size, the link): a
 * computer that brought a connector without its secret describes it in other words, and each send would swap the two.
 */
function contentsOf(files: ReadonlyMap<string, Buffer>): (record: Record<string, unknown>) => { files: string; all: string } {
  const under = filesUnder([...files].map(([path, data]) => ({ path, data })))
  const known = new Map<Record<string, unknown>, { files: string; all: string }>()
  return (record) => {
    const seen = known.get(record)
    if (seen) return seen
    const { at: _at, description: _description, tags: _tags, tokens: _tokens, fullTokens: _fullTokens, catalogId: _catalogId, storedPath, instructionsFile, ...others } = record
    const base = LIBRARY + String(storedPath)
    const rest = { ...others, ...(typeof instructionsFile === 'string' ? { instructionsFile: `${instructionsFile}/`.replace(`/${base}/`, '/library/') } : {}) }
    const mine = JSON.stringify(under(base).map((f) => [f.path.slice(base.length), hashOf(f.data)]))
    const out = { files: mine, all: `${JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)))}\n${mine}` }
    known.set(record, out)
    return out
  }
}

const hashOf = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')

/** The records of the repository, with the ones an older version left out (`lostRecords`), and the files that have none. */
function repositoryRecords(manifest: Record<string, unknown> | null, files: ReadonlyMap<string, Buffer>) {
  return lostRecords(manifest ? (manifest.stored as unknown[]) : [], [...files.keys()].filter((p) => p.startsWith(LIBRARY)).map((p) => p.slice(LIBRARY.length)), (p) => files.get(LIBRARY + p))
}

/** Whether an item of a copy is where its AI reads it (or turned off next to it). What cannot be read counts as there. */
function inAi(ctl: ContextController, record: Record<string, unknown>): boolean {
  const here = recordHere(ctl, record)
  const lever = isObj(here.lever) ? here.lever : {}
  const { home } = ctl.environment
  const place = lever.mode === 'json' ? lever.file : lever.path
  const path = placeIn(home, place)
  if (!path) return false
  if (lever.mode === 'json') {
    // OpenCode reads a connector in either key of its file, whatever the one a new connector goes to. The same name in its
    // other file is another connector.
    if (record.ai === 'opencode') {
      const own = isObj(record.lever) && typeof record.lever.file === 'string' ? join(ctl.folder('opencode'), basename(record.lever.file)) : path
      const file = existsSync(own) ? own : path
      if (ctl.adapters.opencode.servers().some((s) => s.name === record.name && s.file === file)) return true
      if (file !== path) return false
    }
    try {
      let at: unknown = readConfigJson(path, configFileText(path))
      for (const k of Array.isArray(lever.key) ? lever.key : []) at = isObj(at) && Object.hasOwn(at, String(k)) ? at[String(k)] : undefined
      return at !== undefined
    } catch {
      return true
    }
  }
  const off = agentFolders({ home, claudeDir: claudePaths(ctl.environment).dir }).off
  return existsSync(path) || (record.kind === 'agent' && existsSync(join(off, basename(path))))
}

/**
 * The send with what stays of the backup in it: the records of the kept items, their files and places in the key orders, and
 * the files of `loose` (the places of the library with no certain name). `paths`: the place each item gets.
 */
function withKept(next: ReadonlyMap<string, Buffer>, kept: readonly Record<string, unknown>[], before: ReadonlyMap<string, Buffer>, loose: ReadonlyMap<string, readonly string[]>): { files: Map<string, Buffer>; paths: Map<Record<string, unknown>, string> } {
  const paths = new Map<Record<string, unknown>, string>()
  const files = new Map(next)
  const manifest = manifestOf(next)!
  const stored = recordsOf(manifest)
  const taken = new Set(stored.map((r) => String(r.storedPath).toLowerCase()))
  // What stays was already side by side in the repository: only what is sent moves one, and never to the place of another.
  const theirs = new Set([...kept.map((r) => String(r.storedPath)), ...loose.keys()].map((p) => p.toLowerCase()))
  const freePlace = (own: string, busy: (path: string) => boolean) => {
    let path = own
    for (let n = 2; busy(path.toLowerCase()) || (path !== own && theirs.has(path.toLowerCase())); n++) path = own.replace(/\.[^./]+$|$/, (ext) => `-${n}${ext}`)
    if (path !== own) theirs.add(path.toLowerCase())
    return path
  }
  const under = filesUnder([...before].filter(([p]) => p.startsWith(LIBRARY)).map(([p, data]) => ({ path: p.slice(LIBRARY.length), data })))
  for (const r of kept) {
    if (typeof r.storedPath !== 'string') {
      stored.push(r)
      continue
    }
    // Two computers may have given the same place to different items.
    const path = freePlace(r.storedPath, (p) => taken.has(p))
    paths.set(r, path)
    // The record may name its instructions file inside the copy: it follows the copy.
    const from = `/${LIBRARY}${r.storedPath}`
    const file = typeof r.instructionsFile === 'string' && path !== r.storedPath && `${r.instructionsFile}/`.includes(`${from}/`) ? { instructionsFile: r.instructionsFile.replace(from, () => `/${LIBRARY}${path}`) } : {}
    stored.push({ ...r, storedPath: path, ...file })
    for (const f of under(r.storedPath)) files.set(LIBRARY + path + f.path.slice(r.storedPath.length), f.data)
  }
  // A place with no record goes back as it was, or beside what took its place in this send.
  const busy = new Set([...next.keys()].flatMap((p) => andFolders(p.toLowerCase())))
  for (const [place, mine] of loose) {
    const path = freePlace(place, (p) => busy.has(LIBRARY + p))
    for (const p of mine) files.set(LIBRARY + path + p.slice(place.length), before.get(LIBRARY + p)!)
  }
  stored.sort(inOrder)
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
  if (stored.length > MAX_BACKUP_ITEMS) throw new GitBackupError('too-many')
  return { files, paths }
}

/**
 * Which item of the repository each item of this send is. Of one name, the one with the same content is the same one, then
 * the one in the same place; what is left on both sides, in equal numbers, is this computer's versions of them. Only what
 * was here (`known`) or is the very version a pull left out and noted (`other`) gives its place this way, and what is still
 * left here takes the place of the noted ones, one by one. Any other one is new, and nothing takes its place.
 */
function sameItems(sent: readonly Record<string, unknown>[], there: readonly Record<string, unknown>[], text: { sent: (r: Record<string, unknown>) => string[]; there: (r: Record<string, unknown>) => string }, known: (r: Record<string, unknown>) => boolean, other: (r: Record<string, unknown>) => boolean): Map<Record<string, unknown>, Record<string, unknown>> {
  const pairs = new Map<Record<string, unknown>, Record<string, unknown>>()
  const named = byKey(there, keyOf)
  for (const [key, all] of byKey(sent, keyOf)) {
    let mine = all
    const theirs = new Set(named.get(key))
    const pair = (find: (a: Record<string, unknown>) => Record<string, unknown> | undefined) => {
      mine = mine.filter((a) => {
        const b = find(a)
        if (!b) return true
        pairs.set(a, b)
        theirs.delete(b)
        return false
      })
    }
    const inTurn = (list: readonly Record<string, unknown>[]) => {
      let n = 0
      pair(() => list[n++])
    }
    const texts = byKey([...theirs].reverse(), text.there)
    pair((a) => {
      const at = text.sent(a).find((x) => texts.get(x)?.length)
      return at === undefined ? undefined : texts.get(at)!.pop()
    })
    const places = new Map([...theirs].filter((b) => known(b) || other(b)).map((b) => [b.storedPath, b]))
    pair((a) => {
      const b = places.get(a.storedPath)
      return b && theirs.has(b) ? b : undefined
    })
    if (mine.length === theirs.size && [...theirs].every((b) => known(b) || other(b))) inTurn([...theirs])
    inTurn([...theirs].filter(other))
  }
  return pairs
}

/** What each connector of the repository runs, by its own file there. */
const configsIn = (files: ReadonlyMap<string, Buffer>) => copyConfigs([...files].filter(([p]) => p.startsWith(LIBRARY)).map(([p, d]) => ({ path: p.slice(LIBRARY.length), data: d.toString('base64') })))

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
  const { files: before, rest } = contentsIn(remote)
  const old = manifestOf(before)
  if (remote.head && !old) throw new GitBackupError('notOurs', url)
  if (remote.head && remote.head !== config?.seen) throw new GitBackupError('behind')

  // A file with no record is an item too, as in a pull. A place whose name is not certain goes back as it is.
  const { found, lost } = repositoryRecords(old, before)
  const was = [...recordsOf(old), ...found]
  const is = recordsOf(manifestOf(next.files))
  // By the place in the repository. An older version wrote the id alone, which says nothing of two items of one name.
  const had = new Set((config?.had ?? []).map((h) => `${keyOf(h)}\n${h.path ?? ''}`))
  const named = byKey(was, keyOf)
  const wasHere = (r: Record<string, unknown>) => (had.has(`${keyOf(r)}\n`) && named.get(keyOf(r))?.length === 1) || had.has(`${keyOf(r)}\n${String(r.storedPath)}`)
  const [sent, there] = [contentsOf(next.files), contentsOf(before)]
  const noted = new Map((config?.others ?? []).map((h) => [`${keyOf(h)}\n${h.path}`, h.hash]))
  const isOther = (r: Record<string, unknown>) => {
    const hash = noted.get(`${keyOf(r)}\n${String(r.storedPath)}`)
    return hash !== undefined && hash === hashOf(there(r).all)
  }
  const noRecord = new Set(found)
  const texts = { sent: (r: Record<string, unknown>) => [sent(r).all, sent(r).files], there: (r: Record<string, unknown>) => (noRecord.has(r) ? there(r).files : there(r).all) }
  const pairs = sameItems(is, was, texts, wasHere, isOther)
  const paired = new Set(pairs.values())
  /** What does not go, by the library's id: two of one name have two reasons. */
  const leftOut = byKey(next.leftOut, (l) => keyOf({ id: next.rawId(l), ai: l.ai }))
  const outOf = (r: Record<string, unknown>) => leftOut.get(keyOf(r)) ?? []
  const judge = installJudge(catalog, policies, configsIn(before))
  const kept: GitKept[] = []
  const stay: Record<string, unknown>[] = []
  const removed: GitBackupChange[] = []
  /** Every id shown in this plan, so a second item of a name in the repository never shows with the id of another one. */
  const used = new Set([...next.ids.values(), ...next.leftOut.map((l) => l.id)])
  const why = new Map<Record<string, unknown>, GitLeftOut>()
  for (const [, group] of byKey(was.filter((r) => !paired.has(r)), keyOf)) group.forEach((r, n) => {
    const l = outOf(r)[n] ?? outOf(r)[0]
    if (l) why.set(r, l)
  })
  const numbers = new Map<string, number>()
  const givenOut = new Set<GitLeftOut>()
  const shownAs = (r: Record<string, unknown>): GitBackupChange => {
    const l = why.get(r)
    if (l && !givenOut.has(l)) {
      givenOut.add(l)
      return { id: l.id, ai: l.ai }
    }
    let id = String(r.id)
    let n = numbers.get(id) ?? 2
    while (used.has(id)) id = `${String(r.id)}#${n++}`
    numbers.set(String(r.id), n)
    used.add(id)
    return { id, ai: String(r.ai) }
  }
  const hadStill: [Record<string, unknown>, GitHad][] = []
  for (const r of was) {
    if (paired.has(r)) continue
    const all = outOf(r)
    const { refusal } = judge(r)
    // What is here and is private goes out whatever the policy says.
    const reason = all.length ? (all.some((l) => l.reason === 'private') ? null : 'leftOut') : refusal ? ('policy' in refusal ? 'policy' : 'blocked') : !wasHere(r) ? 'notHere' : inAi(ctl, r) && check.record(r) !== 'private' ? 'inAi' : null
    if (reason) {
      kept.push({ ...shownAs(r), reason, ...(all.length ? { why: why.get(r)!.reason } : {}) })
      stay.push(r)
      // What is kept because it is still here, in the library or in the AI, goes out once the person removes it.
      if (reason === 'leftOut' || reason === 'inAi') hadStill.push([r, hadOf(r)])
    } else removed.push(shownAs(r))
  }
  /** What goes out without its name in the message: an older send carried it, and it is private now. */
  const quiet = new Set<GitBackupChange>()
  const loose = new Map<string, string[]>()
  for (const [place, files] of lost) {
    const change = { id: place, ai: place.split('/')[0]! }
    const name = basename(place)
    if ([name, name.replace(/\.[^.]+$/, ''), name.replace(/-\d+(\.[^.]+)?$/, '')].some(check.entry)) {
      removed.push(change)
      quiet.add(change)
    } else {
      loose.set(place, files)
      kept.push({ ...change, reason: 'notHere' })
    }
  }
  const shown = (r: Record<string, unknown>): GitBackupChange => ({ id: next.ids.get(String(r.storedPath)) ?? String(r.id), ai: String(r.ai) })
  const added = is.filter((r) => !pairs.has(r)).map(shown)
  const changed = is.filter((r) => pairs.has(r) && sent(r).all !== there(pairs.get(r)!).all).map(shown)
  const [p0, p1] = [before.get(PROFILES), next.files.get(PROFILES)]
  const profilesItem: GitBackupChange = { id: PROFILES, ai: '' }
  const { files: payload, paths } = stay.length || loose.size ? withKept(next.files, stay, before, loose) : { files: new Map(next.files), paths: new Map<Record<string, unknown>, string>() }
  // A link in the place of it, or none.
  if (!rest.includes(ATTRIBUTES)) payload.set(ATTRIBUTES, attributesWith(before.get(ATTRIBUTES)))
  else payload.delete(ATTRIBUTES)
  const whyProfiles = next.leftOut.find((l) => keyOf(l) === keyOf(profilesItem))?.reason
  const hadProfiles = !!config?.had.some((h) => keyOf(h) === keyOf(profilesItem))
  const keepProfiles = !!p0 && !p1 && (!!whyProfiles || !hadProfiles)
  if (keepProfiles) {
    payload.set(PROFILES, p0)
    kept.push({ ...profilesItem, ...(whyProfiles ? { reason: 'leftOut', why: whyProfiles } : { reason: 'notHere' }) })
  }
  const list = keepProfiles ? null : !p0 && p1 ? added : p0 && !p1 ? removed : p0 && p1 && !p0.equals(p1) ? changed : null
  list?.push(profilesItem)
  // What is not of the backup stays, unless a new file of this send needs its very place: then the plan says that it goes out.
  const places = new Set([...payload.keys()].filter((p) => !before.has(p)).map(folded))
  const folders = new Set([...places].flatMap(andFolders))
  const inTheWay = rest.filter((p) => folders.has(folded(p)) || andFolders(folded(p)).some((x) => places.has(x)))
  for (const id of inTheWay) removed.push({ id, ai: '' })
  const gone = new Set(inTheWay)
  for (const id of new Set(rest.filter((p) => !gone.has(p)).map((p) => (p.startsWith(LIBRARY) ? p : p.split('/')[0]!)))) kept.push({ id, ai: '', reason: 'notHere' })
  const sort = <T extends GitBackupChange>(l: T[]) => l.sort((a, b) => a.id.localeCompare(b.id) || a.ai.localeCompare(b.ai))
  for (const x of removed) if (check.entry(x.id.replace(/#\d+$/, ''))) quiet.add(x)
  const same = !!remote.head && !added.length && !removed.length && !changed.length
  const lines = [...sort(added).map((x) => ({ sign: '+', id: x.id })), ...sort(removed).filter((x) => !quiet.has(x)).map((x) => ({ sign: '-', id: x.id })), ...sort(changed).map((x) => ({ sign: '~', id: x.id }))].sort((a, b) => a.id.localeCompare(b.id))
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
    same,
    subject: `backup: ${count(next.items + stay.length, 'item')}, ${count(next.profiles, 'profile')}`,
    body: lines.filter((l) => !check.entry(l.id)).map((l) => `${l.sign} ${l.id}`).join('\n'),
    payload,
    writes: [...payload].filter(([path, data]) => !before.get(path)?.equals(data)).map(([path]) => path),
    leaves: [...inTheWay, ...[...before.keys()].filter((p) => !payload.has(p))],
    head: remote.head,
    // Where each one is in the repository after this: with nothing sent, where it was.
    had: [...is.map((r) => hadOf(r, same ? pairs.get(r)!.storedPath : r.storedPath)), ...hadStill.map(([r, x]) => (same ? x : hadOf(r, paths.get(r) ?? r.storedPath))), ...(p1 || (keepProfiles && whyProfiles) ? [profilesItem] : [])],
    others: stay.filter(isOther).map((r) => ({ ...changeOf(r), path: same ? String(r.storedPath) : (paths.get(r) ?? String(r.storedPath)), hash: hashOf(there(r).all) })),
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
    saveConfig(ctl, { version: 1, remote: plan.remote, branch, seen: head, had: plan.had, others: plan.others })
    return { commit: head! }
  }
  reset(git, clone, branch, head)
  try {
    onDisk(() => {
      for (const path of plan.leaves) removeTree(join(clone, ...path.split('/')))
      for (const path of plan.writes) {
        const p = join(clone, ...path.split('/'))
        mkdirSync(dirname(p), { recursive: true })
        writeFileSync(p, plan.payload.get(path)!)
      }
    })
    // One by one, never the whole folder: what is not of the backup stays as it is in the repository, a submodule and a link
    // too. No .gitignore takes part, so none leaves a file of a skill out without a word.
    const list = (paths: readonly string[]) => paths.map((p) => `${p}\0`).join('')
    if (plan.leaves.length) run(['update-index', '--force-remove', '-z', '--stdin'], list(plan.leaves))
    if (plan.writes.length) run(['update-index', '--add', '-z', '--stdin'], list(plan.writes))
    run(['commit', '--quiet', '--allow-empty', '--file', '-'], `${plan.subject}\n\n${plan.body}\n`)
    const commit = run(['rev-parse', 'HEAD'])
    const r = git(['-C', clone, 'push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`])
    if (r.code !== 0) throw new GitBackupError(/\[rejected\]|non-fast-forward|fetch first/i.test(r.err) ? 'behind' : 'git', said(r))
    saveConfig(ctl, { version: 1, remote: plan.remote, branch, seen: commit, had: plan.had, others: plan.others })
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

export interface PullPlan {
  remote: string
  branch: string
  /** What would happen to each item (`imported`: comes in; `exists`, `different` and `aiMissing`: stay out; `refused`: not safe). */
  result: Restored
  /** The person asked for the ones that are `different` here too. */
  different: boolean
  connectors: IncomingConnector[]
  /** What the team policy refuses and what curation blocked: it does not come in. */
  refused: RefusedRecord[]
  /** What comes in and the security analysis found risk in. */
  risk: CatalogItem[]
  /** Something new comes in. */
  changes: boolean
  /** The hash of each item of the repository, by its place: what `GitBackupConfig.others` notes. */
  hashes: ReadonlyMap<unknown, string>
  backup: LibraryBackup
  head: string
}

const toGit = (e: unknown): never => {
  if (e instanceof BackupError) throw new GitBackupError(e.code, e.message)
  throw e
}

/** What bringing the copy would do. Changes only the working copy; the copy is read as something a stranger wrote. */
export function planPull(ctl: ContextController, { url: asked, git = systemGit(), catalog = null, policies = [], different = false }: GitBackupOptions & Pick<RestoreOptions, 'different'> = {}): PullPlan {
  const { url, config } = askedUrl(ctl, asked)
  const remote = openRemote(ctl, git, url, config)
  if (!remote.head) throw new GitBackupError('empty', url)
  const { files } = contentsIn(remote)
  const manifest = manifestOf(files)
  if (!manifest) throw new GitBackupError('notOurs', url)
  let backup: LibraryBackup
  let judged: Record<string, unknown>[]
  let refused: RefusedRecord[]
  let result: Restored
  let connectors: IncomingConnector[] = []
  try {
    // From here on the records are the ones the library read (`parseBackup`), never the ones of the file.
    backup = parseBackup(
      JSON.stringify({
        version: 1,
        kind: 'library',
        manifest,
        profiles: files.get(PROFILES)?.toString('utf8') ?? null,
        files: [...files].filter(([p]) => p.startsWith(LIBRARY)).map(([p, d]) => ({ path: p.slice(LIBRARY.length), data: d.toString('base64') })),
      }),
    )
    judged = recordsOf(backup.manifest)
    const allowed = withoutRefused(backup.manifest.stored as unknown[], { catalog, policies, configOf: configsIn(files) })
    refused = allowed.refused
    backup.manifest = { ...backup.manifest, stored: allowed.stored }
    result = restoreBackup(ctl, backup, { simulate: true, different, check: (_, incoming) => void (connectors = incoming.map(shownConnector)) })
  } catch (e) {
    return toGit(e)
  }
  const text = contentsOf(files)
  const hashes = new Map([...recordsOf(manifest), ...repositoryRecords(manifest, files).found].map((r) => [r.storedPath, hashOf(text(r).all)]))
  const judge = installJudge(catalog, policies, configsIn(files))
  const incoming = new Set(result.items.filter((i) => i.status === 'imported').map(keyOf))
  const risk = [...new Set(judged.flatMap((r) => (incoming.has(keyOf(r)) ? (judge(r).risk ?? []) : [])))]
  return { remote: url, branch: remote.branch, result, different, connectors, refused, risk, changes: incoming.size > 0 || result.profiles === 'written', hashes, backup, head: remote.head }
}

/** Stops a pull that would bring something the plan did not say: checked with the real files, before the library changes. */
function onlyPlanned(plan: PullPlan): NonNullable<RestoreOptions['check']> {
  const planned = new Set(plan.result.items.filter((i) => i.status === 'imported').map(keyOf))
  const shown = new Set(plan.connectors.map((c) => JSON.stringify(c)))
  return (now, connectors) => {
    for (const i of now.items) if (i.status === 'imported' && !planned.has(keyOf(i))) throw new BackupError('invalid', showHidden(i.id, { exact: true }))
    for (const c of connectors) if (!shown.has(JSON.stringify(shownConnector(c)))) throw new BackupError('invalid', showHidden(c.id || c.name, { exact: true }))
  }
}

/** Brings the copy in after the person confirmed. Nothing here is replaced; the items wait in the library. */
export function applyPull(ctl: ContextController, plan: PullPlan): Restored {
  let result: Restored
  try {
    result = plan.changes ? restoreBackup(ctl, plan.backup, { different: plan.different, check: onlyPlanned(plan) }) : plan.result
  } catch (e) {
    return toGit(e)
  }
  // Seen only when everything that could come in did: otherwise the next send would drop from the repository what is missing here.
  const failed = result.items.some((i) => i.status === 'failed') || result.profiles === 'failed'
  const old = gitBackupConfig(ctl)
  // Of what the copy brought, only what is in the library now, or was and is back in the AI; not what was only in the AI.
  // Of two items of one name, each one by its content: the id alone would say that both are here.
  const { files, names } = plan.backup
  const libraryId = (r: Record<string, unknown>) => names?.library.get(nameKey(r)) ?? String(r.id)
  const here = new Set(ctl.library.read().stored.filter((s) => s.storedPath).map(keyOf))
  const before = old?.had ?? []
  const beforeKeys = new Set(before.map(keyOf))
  const beforePlaces = new Set(before.map((h) => `${keyOf(h)}\n${h.path ?? ''}`))
  const records = recordsOf(plan.backup.manifest).map((shown) => ({ shown, r: { ...shown, id: libraryId(shown) } as Record<string, unknown> }))
  const named = byKey(records, ({ r }) => keyOf(r))
  const statusOf = new Map(result.items.map((i) => [keyOf(i), i.status]))
  const same = createSameHere(ctl, files)
  const had: GitHad[] = []
  const others: GitOther[] = []
  for (const { shown, r } of records) {
    const twin = named.get(keyOf(r))!.length > 1
    const status = statusOf.get(keyOf(shown))
    // The import accepted the place of one that exists: only then is it read. Another version of what is here is not what is here.
    const inLibrary = status !== 'different' && (twin ? status === 'imported' || (status === 'exists' && same(r) === 'library') : here.has(keyOf(r)))
    const was = !twin ? beforeKeys.has(keyOf(r)) : beforePlaces.has(`${keyOf(r)}\n`) || beforePlaces.has(`${keyOf(r)}\n${String(r.storedPath)}`)
    // Nor is the place of one it refused.
    if (inLibrary || (was && status !== 'different' && status !== 'refused' && inAi(ctl, r))) had.push(hadOf(r))
    else if (status === 'different' || status === 'exists') {
      const hash = plan.hashes.get(r.storedPath)
      if (hash) others.push({ ...changeOf(r), path: String(r.storedPath), hash })
    }
  }
  const profilesItem = { id: PROFILES, ai: '' }
  if (result.profiles === 'written' || (result.profiles === 'kept' && before.some((h) => keyOf(h) === keyOf(profilesItem)))) had.push(profilesItem)
  saveConfig(ctl, { version: 1, remote: plan.remote, branch: plan.branch, ...(failed ? { seen: old?.seen ?? null, had: old?.had ?? [], others: old?.others ?? [] } : { seen: plan.head, had, others }) })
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
    .map(([hash, at, subject, body]) => ({ hash: hash!, at: at!, subject: showHidden(subject!, { exact: true }), lines: body!.split(/\r?\n/).filter(Boolean).map((l) => showHidden(l, { exact: true })) }))
}
