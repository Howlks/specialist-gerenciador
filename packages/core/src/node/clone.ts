// Pasta que já existe no lugar de um clone: confere se é um clone do mesmo endereço antes de reaproveitar.
// Lê só o .git/config, sem rodar o git.
import { readFileSync, statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'

/** `mesmo`: clone do endereço pedido; `outro`: clone de outro endereço; `sem-git`: não dá para dizer que é um clone. */
export type PastaDoClone = 'mesmo' | 'outro' | 'sem-git'

/** Endereço sem protocolo, usuário, `.git` nem barra no fim, em minúsculas: `github.com/dono/projeto`. */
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

/** A pasta do git de um clone: `.git` é a pasta ou um arquivo `gitdir: <caminho>` (worktree, submódulo). */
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

/** A pasta que tem o config: num worktree, a pasta do git (`.git/worktrees/<nome>`) não tem; o arquivo `commondir` leva à comum. */
function pastaDoConfig(git: string): string {
  try {
    const comum = readFileSync(join(git, 'commondir'), 'utf8').trim()
    return comum ? resolve(git, comum) : git
  } catch {
    return git
  }
}

/** O `url` do remoto `origin` no config do git, ou null. */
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

/** Diz se a pasta que já existe é um clone de `url`. */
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
