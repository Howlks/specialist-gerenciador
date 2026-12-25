// Folder that already exists in place of a clone: checks whether it is a clone of the same address before reusing it.
// Reads only the .git/config, without running git.
import { readFileSync, statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'

/** `mesmo`: clone of the requested address; `outro`: clone of another address; `sem-git`: cannot tell it is a clone. */
export type CloneFolder = 'mesmo' | 'outro' | 'sem-git'

/** Address without protocol, user, `.git` or trailing slash, in lowercase: `github.com/dono/projeto`. */
export function repoAddress(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^[a-z+]+:\/\//, '')
    .replace(/^[^@/]+@/, '')
    .replace(/^([^/:]+):(?!\d)/, '$1/')
    .replace(/\/+$/, '')
    .replace(/\.git$/, '')
}

/** The git folder of a clone: `.git` is the folder or a `gitdir: <path>` file (worktree, submodule). */
function gitFolder(dir: string): string | null {
  const dotGit = join(dir, '.git')
  try {
    const m = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, 'utf8'))
    if (!m) return null
    const target = m[1]!.trim()
    return isAbsolute(target) ? target : resolve(dir, target)
  } catch {
    // Not readable as a file: the git folder itself, or nothing.
    try {
      return statSync(dotGit).isDirectory() ? dotGit : null
    } catch {
      return null
    }
  }
}

/** The folder that has the config: in a worktree, the git folder (`.git/worktrees/<nome>`) does not; the `commondir` file leads to the common one. */
function configFolder(git: string): string {
  try {
    const common = readFileSync(join(git, 'commondir'), 'utf8').trim()
    return common ? resolve(git, common) : git
  } catch {
    return git
  }
}

/** The `url` of the `origin` remote in the git config, or null. */
function originFromConfig(text: string): string | null {
  let inOrigin = false
  for (const line of text.split(/\r?\n/)) {
    const section = /^\s*\[(.+)\]\s*$/.exec(line)
    if (section) {
      inOrigin = /^remote\s+"origin"$/i.test(section[1]!.trim())
      continue
    }
    const url = inOrigin && /^\s*url\s*=\s*(.+?)\s*$/i.exec(line)
    if (url) return url[1]!
  }
  return null
}

/** Says whether the folder that already exists is a clone of `url`. */
export function checkClone(dir: string, url: string): CloneFolder {
  const git = gitFolder(dir)
  if (!git) return 'sem-git'
  let config: string
  try {
    config = readFileSync(join(configFolder(git), 'config'), 'utf8')
  } catch {
    return 'sem-git'
  }
  const origin = originFromConfig(config)
  if (!origin) return 'sem-git'
  return repoAddress(origin) === repoAddress(url) ? 'mesmo' : 'outro'
}
