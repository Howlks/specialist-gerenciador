// The origin, commit and branch of a git folder, read straight from its files (fast, without running git). The manager's
// scanner and plugin list use it. The project manifest reads the installed commit with specialist-context's `gitHead`,
// which follows the same files. Each file is read once, without checking it first: there is no gap between a check and
// the read for another program to change the file in.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export interface GitInfo {
  url: string | null
  commit: string | null
  branch: string | null
}

const errorCode = (err: unknown) => (err as NodeJS.ErrnoException | null)?.code

function headCommit(gitDir: string, info: GitInfo) {
  const head = readFileSync(join(gitDir, 'HEAD'), 'utf8').trim()
  if (/^[0-9a-f]{40}$/.test(head)) {
    info.commit = head
    return
  }
  const ref = /^ref:\s*(.+)$/.exec(head)?.[1]
  if (!ref) return
  info.branch = ref.replace(/^refs\/heads\//, '')
  try {
    info.commit = readFileSync(join(gitDir, ref), 'utf8').trim()
    return
  } catch (err) {
    // No loose ref: the commit is in packed-refs.
    if (errorCode(err) !== 'ENOENT') throw err
  }
  const line = readFileSync(join(gitDir, 'packed-refs'), 'utf8').split('\n').find((l) => l.endsWith(' ' + ref))
  if (line) info.commit = line.split(' ')[0] || null
}

/** The git folder of a repository: `.git`, or where its `gitdir:` file points. Null when the folder has no git. */
function gitDirOf(dir: string): string | null {
  const gitDir = join(dir, '.git')
  // `.git` is a folder, or a file with `gitdir:` (submodule, --separate-git-dir, worktree).
  let pointer: string | null = null
  try {
    pointer = readFileSync(gitDir, 'utf8')
  } catch (err) {
    if (errorCode(err) !== 'EISDIR') return null
  }
  if (pointer === null) return gitDir
  const m = /gitdir:\s*(.+)/.exec(pointer)
  // A submodule uses a relative path; --separate-git-dir and worktree use an absolute path.
  return m ? resolve(dir, m[1]!.trim()) : null
}

/**
 * Whether the repository is shallow, as `git rev-parse --is-shallow-repository` says: its git folder (the common one, for a
 * worktree) has a `shallow` file. False when the folder has no git.
 */
export function isShallowRepository(dir: string): boolean {
  const gitDir = gitDirOf(dir)
  if (!gitDir) return false
  let common = gitDir
  try {
    common = resolve(gitDir, readFileSync(join(gitDir, 'commondir'), 'utf8').trim())
  } catch {
    // not a worktree: the git folder is the common one
  }
  return existsSync(join(common, 'shallow'))
}

/** Reads the origin and the commit of a git repository straight from the files. Null when the folder has no git. */
export function readGitInfo(dir: string): GitInfo | null {
  const gitDir = gitDirOf(dir)
  if (!gitDir) return null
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
