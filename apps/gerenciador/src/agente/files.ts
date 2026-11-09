// Leitura e escrita de arquivos com cuidado: JSON atômico, git sem rodar git, cabeçalho de skill.
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return fallback
  }
}

// Escreve num arquivo temporário e troca de nome: nunca deixa um JSON pela metade.
export function writeJson(file: string, data: unknown) {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n')
  renameSync(tmp, file)
}

export function isDir(p: string) {
  try {
    return statSync(p).isDirectory()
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

// Move uma pasta. Se for para outro disco, copia e apaga.
export function moveDir(from: string, to: string) {
  mkdirSync(dirname(to), { recursive: true })
  if (existsSync(to)) throw new Error('destino já existe: ' + to)
  try {
    renameSync(from, to)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e
    cpSync(from, to, { recursive: true, verbatimSymlinks: true })
    rmSync(from, { recursive: true, force: true })
  }
}

export interface Frontmatter {
  size: number
  name?: string
  description?: string
  version?: string
}

// Cabeçalho YAML simples de um SKILL.md: name e description.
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

// Lê a origem e o commit de um repositório git direto dos arquivos (rápido, sem rodar o git).
export function readGitInfo(dir: string): GitInfo | null {
  let gitDir = join(dir, '.git')
  try {
    if (statSync(gitDir).isFile()) {
      const m = /gitdir:\s*(.+)/.exec(readFileSync(gitDir, 'utf8'))
      if (!m) return null
      // Submódulo usa caminho relativo; --separate-git-dir e worktree usam caminho absoluto.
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
    // sem config: fica sem endereço
  }
  try {
    headCommit(gitDir, info)
  } catch {
    // HEAD ilegível: fica sem commit
  }
  return info
}

// "https://github.com/Dono/Projeto.git" ou "git@github.com:Dono/Projeto" viram "dono/projeto".
export function repoFromUrl(url: string | null | undefined): string | null {
  const m = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(String(url || '').trim())
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null
}
