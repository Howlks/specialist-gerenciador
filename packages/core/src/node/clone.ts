// Folder that already exists in place of a clone: checks whether it is a clone of the same address before reusing it.
// Reads only the .git/config, without running git.
import { readFileSync, statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'

/** `mesmo`: clone of the requested address; `outro`: clone of another address; `sem-git`: cannot tell it is a clone. */
export type PastaDoClone = 'mesmo' | 'outro' | 'sem-git'

/** Address without protocol, user, `.git` or trailing slash, in lowercase: `github.com/dono/projeto`. */
export function enderecoDoRepo(url: string): string {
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
function pastaDoGit(dir: string): string | null {
  const dotGit = join(dir, '.git')
  try {
    if (statSync(dotGit).isDirectory()) return dotGit
    const m = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, 'utf8'))
    if (!m) return null
    const alvo = m[1]!.trim()
    return isAbsolute(alvo) ? alvo : resolve(dir, alvo)
  } catch {
    return null
  }
}

/** The folder that has the config: in a worktree, the git folder (`.git/worktrees/<nome>`) does not; the `commondir` file leads to the common one. */
function pastaDoConfig(git: string): string {
  try {
    const comum = readFileSync(join(git, 'commondir'), 'utf8').trim()
    return comum ? resolve(git, comum) : git
  } catch {
    return git
  }
}

/** The `url` of the `origin` remote in the git config, or null. */
function origemDoConfig(texto: string): string | null {
  let naOrigem = false
  for (const linha of texto.split(/\r?\n/)) {
    const secao = /^\s*\[(.+)\]\s*$/.exec(linha)
    if (secao) {
      naOrigem = /^remote\s+"origin"$/i.test(secao[1]!.trim())
      continue
    }
    const url = naOrigem && /^\s*url\s*=\s*(.+?)\s*$/i.exec(linha)
    if (url) return url[1]!
  }
  return null
}

/** Says whether the folder that already exists is a clone of `url`. */
export function conferirClone(dir: string, url: string): PastaDoClone {
  const git = pastaDoGit(dir)
  if (!git) return 'sem-git'
  let config: string
  try {
    config = readFileSync(join(pastaDoConfig(git), 'config'), 'utf8')
  } catch {
    return 'sem-git'
  }
  const origem = origemDoConfig(config)
  if (!origem) return 'sem-git'
  return enderecoDoRepo(origem) === enderecoDoRepo(url) ? 'mesmo' : 'outro'
}
