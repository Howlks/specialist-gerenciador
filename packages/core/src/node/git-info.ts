// The origin, commit and branch of a git folder, read straight from its files (fast, without running git). The manager's
// scanner and plugin list use it. The project manifest reads the installed commit with specialist-context's `gitHead`,
// which follows the same files.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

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

/** Reads the origin and the commit of a git repository straight from the files. Null when the folder has no git. */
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
