// The private catalog on this computer (core/private-catalog.md): `~/.specialist-agent/private-catalog/` holds
// `config.json` (the address) and `catalog.json` (the one file taken from the repository). The repository goes to a
// temporary folder with no working tree, so none of its files, links or hooks ever reaches the disk as a file.
// Access is the user's own Git access: nothing here reads, keeps or passes on a credential.
import { spawnSync } from 'node:child_process'
import { chmodSync, closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MAX_CATALOG_BYTES } from '../catalog.ts'
import { mergePrivateCatalog, privateUrlProblem, type PrivateMerge } from '../private-catalog.ts'
import type { Catalog } from '../types.ts'

export interface PrivateConfig {
  version: 1
  url: string
  /** The commit `catalog.json` came from. */
  commit: string
  /** The MCP connector may show the private items to the AI. Off unless the person asked for it. */
  connector: boolean
}

export type PrivateFetchReason = 'address' | 'no-git' | 'access' | 'no-file' | 'not-file' | 'too-big' | 'encoding' | 'json'
export type PrivateFetch = { ok: true; text: string; data: unknown; commit: string } | { ok: false; reason: PrivateFetchReason; error?: string }

/** The folder and files of the private catalog, from the `~/.specialist-agent` folder. */
export function privatePaths(root: string) {
  const dir = join(root, 'private-catalog')
  return { dir, config: join(dir, 'config.json'), catalog: join(dir, 'catalog.json') }
}

/** A regular file up to `max` bytes, as UTF-8; null when it is anything else (a link included) or cannot be read. */
function readRegular(file: string, max: number): string | null {
  let fd: number | null = null
  try {
    // Size and content come from the same open file. Without O_NONBLOCK, a pipe with this name would hold the open.
    fd = openSync(file, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0))
    const st = fstatSync(fd)
    if (!st.isFile() || st.size > max || lstatSync(file).isSymbolicLink()) return null
    return decode(readFileSync(fd))
  } catch {
    return null
  } finally {
    if (fd !== null) closeSync(fd)
  }
}

/** Strict UTF-8, without a leading BOM; throws on anything else. */
const decode = (bytes: Uint8Array): string => new TextDecoder('utf-8', { fatal: true }).decode(bytes)

/** The configured private catalog; null when there is none or its file cannot be read. */
export function readPrivateConfig(root: string): PrivateConfig | null {
  const text = readRegular(privatePaths(root).config, 64 * 1024)
  if (text === null) return null
  try {
    const c = JSON.parse(text) as Partial<PrivateConfig> | null
    if (!c || c.version !== 1 || privateUrlProblem(c.url)) return null
    return { version: 1, url: c.url!, commit: /^[0-9a-f]{40,64}$/.test(String(c.commit)) ? String(c.commit) : '', connector: c.connector === true }
  } catch {
    return null
  }
}

export interface LoadedPrivate extends PrivateMerge {
  config: PrivateConfig
}

/** The public catalog joined to the private one on disk; null when none is configured. No network, no `git`, never throws. */
export function loadPrivateCatalog(cat: Catalog, root: string): LoadedPrivate | null {
  const config = readPrivateConfig(root)
  if (!config) return null
  const text = readRegular(privatePaths(root).catalog, MAX_CATALOG_BYTES)
  let data: unknown
  try {
    data = JSON.parse(text ?? '') // an empty text is not JSON: a file that cannot be read ends in the catch too
  } catch {
    return { config, catalog: cat, items: 0, packs: 0, problems: [{ pt: 'não consegui ler a cópia do catálogo privado', en: 'could not read the copy of the private catalog' }] }
  }
  return { config, ...mergePrivateCatalog(cat, data) }
}

/** Removes a tree by hand: the old Node 24 `rmSync` skips a path with an accent on Windows, and Git packs are read-only. */
function removeTree(p: string): void {
  const st = lstatSync(p, { throwIfNoEntry: false })
  if (!st) return
  if (st.isDirectory() && !st.isSymbolicLink()) {
    for (const n of readdirSync(p)) removeTree(join(p, n))
    rmdirSync(p)
    return
  }
  if (process.platform === 'win32' && !st.isSymbolicLink()) chmodSync(p, 0o666)
  unlinkSync(p)
}

type Env = Record<string, string | undefined>

export interface PrivateGitOptions {
  env?: Env
  /** The protocols Git may use (tests: `file`). `ssh` is here only for a person whose own Git rewrites https to it. */
  protocols?: string
  tempRoot?: string
  timeoutMs?: number
}

/** The environment of every `git` call: never asks for anything, never leaves the allowed protocols, ignores an outer repository. */
function gitEnv(env: Env, protocols: string): NodeJS.ProcessEnv {
  const out: Env = { ...env }
  for (const k of Object.keys(out)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR|NAMESPACE|TEMPLATE_DIR)$/i.test(k)) delete out[k]
  return {
    ...out,
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
    GIT_ASKPASS: out.GIT_ASKPASS ?? '',
    GIT_SSH_COMMAND: out.GIT_SSH_COMMAND ?? 'ssh -oBatchMode=yes',
    GIT_ALLOW_PROTOCOL: protocols,
    GIT_NO_LAZY_FETCH: '1',
  } as NodeJS.ProcessEnv
}

/** The last line Git wrote, for the message; an address with a user or password in it is never shown. */
const lastLine = (s: unknown) => (String(s ?? '').trim().split(/\r?\n/).filter(Boolean).pop() ?? '').replace(/:\/\/[^/\s]*@/g, '://***@').slice(0, 300)

/**
 * Downloads the root `catalog.json` of the repository with the user's own Git. Clones with no checkout into a temporary
 * folder, removed at the end, and reads only that file: a link, a folder or a file over 5 MB is refused.
 */
export function fetchPrivateCatalog(url: string, { env = process.env, protocols = 'https:ssh', tempRoot = tmpdir(), timeoutMs = 120_000 }: PrivateGitOptions = {}): PrivateFetch {
  if (privateUrlProblem(url)) return { ok: false, reason: 'address' }
  const folder = mkdtempSync(join(tempRoot, 'sa-private-'))
  const repo = join(folder, 'repo')
  const hooks = join(folder, 'no-hooks')
  const git = (args: string[]) =>
    spawnSync('git', ['-c', `core.hooksPath=${hooks}`, '-c', 'core.fsmonitor=false', '-c', 'core.symlinks=false', ...args], {
      cwd: folder,
      env: gitEnv(env, protocols),
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: timeoutMs,
      maxBuffer: MAX_CATALOG_BYTES + 64 * 1024,
      windowsHide: true,
    })
  try {
    const clone = git(['clone', '--quiet', '--depth', '1', '--no-checkout', '--no-tags', '--single-branch', '--no-recurse-submodules', '--template=', `--filter=blob:limit=${MAX_CATALOG_BYTES + 1}`, '--', url, repo])
    if ((clone.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') return { ok: false, reason: 'no-git' }
    if (clone.status !== 0) return { ok: false, reason: 'access', error: lastLine(clone.stderr) || clone.error?.message }
    const text = (args: string[]) => {
      const r = git(['-C', repo, ...args])
      return r.status === 0 ? String(r.stdout).trim() : null
    }
    const commit = text(['rev-parse', '--verify', 'HEAD^{commit}'])
    const entry = /^(\d{6}) (\w+) ([0-9a-f]{40,64})\tcatalog\.json$/.exec(text(['ls-tree', 'HEAD', '--', 'catalog.json']) ?? '')
    if (!commit || !entry) return { ok: false, reason: 'no-file' }
    if (entry[2] !== 'blob' || !entry[1]!.startsWith('100')) return { ok: false, reason: 'not-file' }
    // No size: the filter left the file out of the clone because it is over the limit.
    const size = Number(text(['cat-file', '-s', entry[3]!]) || Infinity)
    if (size > MAX_CATALOG_BYTES) return { ok: false, reason: 'too-big' }
    const blob = git(['-C', repo, 'cat-file', 'blob', entry[3]!])
    if (blob.status !== 0) return { ok: false, reason: 'no-file' }
    let content: string
    try {
      content = decode(blob.stdout)
    } catch {
      return { ok: false, reason: 'encoding' }
    }
    try {
      return { ok: true, text: content, data: JSON.parse(content) as unknown, commit }
    } catch {
      return { ok: false, reason: 'json' }
    }
  } finally {
    try {
      removeTree(folder)
    } catch {
      // A temporary folder left behind (an antivirus holding a file) changes nothing.
    }
  }
}

function writePrivate(file: string, text: string): void {
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, text, { mode: 0o600 })
  renameSync(tmp, file)
}

/** Keeps the checked file and its address, readable only by the user. Call it only with a catalog that joined with no problem. */
export function savePrivateCatalog(root: string, config: Omit<PrivateConfig, 'version'>, text: string): void {
  const p = privatePaths(root)
  mkdirSync(p.dir, { recursive: true, mode: 0o700 })
  writePrivate(p.catalog, text)
  writePrivate(p.config, JSON.stringify({ version: 1, url: config.url, commit: config.commit, connector: config.connector } satisfies PrivateConfig, null, 2) + '\n')
}

/** Whether there is anything of the private catalog on this computer, an unreadable configuration included. */
export const hasPrivateFolder = (root: string): boolean => existsSync(privatePaths(root).dir)

/** The private catalog is on this computer and cannot be used: what is private is not known, so no backup can be sent. */
export const privateUnread = (own: LoadedPrivate | null, root: string): boolean => (own ? own.problems.length > 0 : hasPrivateFolder(root))

/** Forgets the private catalog: removes its folder. What was installed from it stays. */
export function removePrivateCatalog(root: string): void {
  removeTree(privatePaths(root).dir)
}
