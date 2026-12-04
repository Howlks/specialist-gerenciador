// Careful file reading and writing: atomic JSON, git without running git, skill header.
import { AsyncLocalStorage } from 'node:async_hooks'
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ChangedMeanwhileError, FileError, type MoveOps, checkUnchanged, move, readConfigJson, readTextStrict, writeText as writeTextAtomic } from 'specialist-context'

const stripBom = (t: string) => t.replace(/^﻿/, '')

export function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(stripBom(readFileSync(file, 'utf8'))) as T
  } catch {
    return fallback
  }
}

/** Configuration file that could not be read: the message cites the path and the caller rewrites nothing. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

/**
 * The JSON of a file that is going to be rewritten. Missing (ENOENT) counts as empty. A read error, JSON that JSON.parse
 * rejects (comments and trailing commas included) and a top level that is not an object stop with the path in the error.
 */
export function readJsonStrict(file: string): Record<string, unknown> {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return {}
    throw new ConfigError(`Não consegui ler ${file} (${code || (e as Error).message}). Não mudei nada nele.`)
  }
  let data: unknown
  try {
    data = JSON.parse(stripBom(text))
  } catch (e) {
    throw new ConfigError(`O JSON de ${file} não é válido (${(e as Error).message}). Não mudei nada nele; conserte o arquivo e tente de novo.`)
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ConfigError(`O JSON de ${file} não é um objeto. Não mudei nada nele.`)
  return data as Record<string, unknown>
}

const withMode = process.platform !== 'win32'
const modeOf = (file: string): number | null => {
  try {
    return statSync(file).mode & 0o777
  } catch {
    return null
  }
}

/**
 * Writes to a temporary file and renames: never leaves a half-written file. Keeps the file mode (or uses
 * the requested one). It is specialist-context's write: the temporary file goes away if the write fails, and what a crashed process left goes away on the
 * next write of the same file.
 */
export function writeText(file: string, text: string, { mode, expected }: { mode?: number; expected?: string | null } = {}) {
  writeTextAtomic(file, text, { mode, expected: expected })
}

export function writeJson(file: string, data: unknown, opts: { mode?: number; expected?: string | null } = {}) {
  writeText(file, JSON.stringify(data, null, 2) + '\n', opts)
}

// One operation (a queue job or an agent call) keeps the .sa-bak copy of each file once.
const operationCopies = new AsyncLocalStorage<Set<string>>()
export const inOperation = <T>(fn: () => T): T => operationCopies.run(new Set(), fn)

/**
 * Rewrites a configuration file of another tool (~/.claude.json, settings.json). On the first write of the
 * file in the operation, keeps <file>.sa-bak with the previous content and the same mode. A new file has no copy.
 */
export function writeConfig(file: string, data: unknown, { expected }: { expected?: string | null } = {}) {
  // With `expected` (the text read before the change), a file that another program rewrote midway is not touched.
  if (expected !== undefined) checkUnchanged(file, expected)
  const completed = operationCopies.getStore()
  if (!completed?.has(file)) {
    completed?.add(file)
    const mode = modeOf(file)
    if (mode !== null) {
      copyFileSync(file, file + '.sa-bak')
      if (withMode) chmodSync(file + '.sa-bak', mode)
    }
  }
  writeJson(file, data, { expected })
}

/** How many times `editConfig` reads again and redoes the change when another program writes to the file midway. */
export const EDIT_ATTEMPTS = 3

/**
 * Reads, changes and rewrites a configuration file of another tool, without stepping on what it wrote midway. The write
 * checks that the file still has the text that was read; if it changed, reads again and redoes the change. On the last attempt, stops
 * with ConfigError and the file stays as the other program left it. An unreadable file stops before any change.
 */
export function editConfig(file: string, change: (data: Record<string, unknown>) => void) {
  for (let attempt = 1; ; attempt++) {
    try {
      const text = readTextStrict(file)
      const data = readConfigJson(file, text)
      change(data)
      writeConfig(file, data, { expected: text })
      return
    } catch (e) {
      if (e instanceof ChangedMeanwhileError && attempt < EDIT_ATTEMPTS) continue
      throw e instanceof FileError ? new ConfigError(e.message) : e
    }
  }
}

export function isDir(p: string) {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

/**
 * A folder that exists and accepts writing: creates and removes an empty folder in it, because checking the permission
 * (`accessSync`) ignores the Windows ACLs. `rmdirSync`, since the old Node 24 `rmSync` skips a path with an accent.
 */
export function canWriteIn(dir: string): boolean {
  if (!isDir(dir)) return false
  try {
    rmdirSync(mkdtempSync(join(dir, '.sa-teste-')))
    return true
  } catch {
    return false
  }
}

export function listDirs(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => !d.name.startsWith('.') && (d.isDirectory() || (d.isSymbolicLink() && isDir(join(dir, d.name)))))
      .map((d) => d.name)
  } catch {
    return []
  }
}

export function isLink(p: string) {
  try {
    return lstatSync(p).isSymbolicLink()
  } catch {
    return false
  }
}

export function realPath(p: string) {
  try {
    return realpathSync(p)
  } catch {
    return p
  }
}

// Moves a folder, with specialist-context's `move`. On another disk, copies next to the destination, renames and only then deletes
// the source; a copy that fails midway leaves nothing at the destination. A source that does not go away (folder in use) gives SourceLeftError,
// with the folder already whole at the destination.
export function moveDir(from: string, to: string, ops?: MoveOps) {
  if (existsSync(to)) throw new Error('destino já existe: ' + to)
  move(from, to, ops)
}

export interface Frontmatter {
  size: number
  name?: string
  description?: string
  version?: string
}

// Simple YAML header of a SKILL.md: name and description.
export function readFrontmatter(file: string): Frontmatter | null {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return null
  }
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  const out: Frontmatter = { size: text.length }
  if (!m) return out
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = /^(name|description|version)\s*:\s*(.*)$/.exec(line)
    if (kv) out[kv[1] as 'name' | 'description' | 'version'] = kv[2]!.replace(/^["']|["']$/g, '').trim()
  }
  return out
}

export interface GitInfo {
  url: string | null
  commit: string | null
  branch: string | null
}

function headCommit(gitDir: string, info: GitInfo) {
  const head = readFileSync(join(gitDir, 'HEAD'), 'utf8').trim()
  if (/^[0-9a-f]{40}$/.test(head)) {
    info.commit = head
    return
  }
  const ref = /^ref:\s*(.+)$/.exec(head)?.[1]
  if (!ref) return
  info.branch = ref.replace(/^refs\/heads\//, '')
  const loose = join(gitDir, ref)
  if (existsSync(loose)) info.commit = readFileSync(loose, 'utf8').trim()
  else {
    const line = readFileSync(join(gitDir, 'packed-refs'), 'utf8').split('\n').find((l) => l.endsWith(' ' + ref))
    if (line) info.commit = line.split(' ')[0] || null
  }
}

// Reads the origin and the commit of a git repository straight from the files (fast, without running git).
export function readGitInfo(dir: string): GitInfo | null {
  let gitDir = join(dir, '.git')
  try {
    if (statSync(gitDir).isFile()) {
      const m = /gitdir:\s*(.+)/.exec(readFileSync(gitDir, 'utf8'))
      if (!m) return null
      // A submodule uses a relative path; --separate-git-dir and worktree use an absolute path.
      gitDir = resolve(dir, m[1]!.trim())
    }
  } catch {
    return null
  }
  const info: GitInfo = { url: null, commit: null, branch: null }
  try {
    const m = /\[remote "origin"\][^[]*?url\s*=\s*(\S+)/.exec(readFileSync(join(gitDir, 'config'), 'utf8'))
    if (m) info.url = m[1]!
  } catch {
    // no config: stays without an address
  }
  try {
    headCommit(gitDir, info)
  } catch {
    // unreadable HEAD: stays without a commit
  }
  return info
}

// "https://github.com/Dono/Projeto.git" or "git@github.com:Dono/Projeto" become "dono/projeto".
export function repoFromUrl(url: string | null | undefined): string | null {
  const m = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(String(url || '').trim())
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null
}
