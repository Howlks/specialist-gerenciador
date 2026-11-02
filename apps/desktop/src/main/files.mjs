// Leitura e escrita de arquivos com cuidado: JSON atômico, git sem rodar git, cabeçalho de skill.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync, cpSync, rmSync, statSync, lstatSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

// Escreve num arquivo temporário e troca de nome: nunca deixa um JSON pela metade.
export function writeJson(file, data) {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n')
  renameSync(tmp, file)
}

export function isDir(p) {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

export function listDirs(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => !d.name.startsWith('.') && (d.isDirectory() || (d.isSymbolicLink() && isDir(join(dir, d.name)))))
      .map((d) => d.name)
  } catch {
    return []
  }
}

export function isLink(p) {
  try {
    return lstatSync(p).isSymbolicLink()
  } catch {
    return false
  }
}

export function realPath(p) {
  try {
    return realpathSync(p)
  } catch {
    return p
  }
}

// Move uma pasta. Se for para outro disco, copia e apaga.
export function moveDir(from, to) {
  mkdirSync(dirname(to), { recursive: true })
  if (existsSync(to)) throw new Error('destino já existe: ' + to)
  try {
    renameSync(from, to)
  } catch (e) {
    if (e.code !== 'EXDEV') throw e
    cpSync(from, to, { recursive: true, verbatimSymlinks: true })
    rmSync(from, { recursive: true, force: true })
  }
}

// Cabeçalho YAML simples de um SKILL.md: name e description.
export function readFrontmatter(file) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return null
  }
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  const out = { size: text.length }
  if (!m) return out
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^(name|description|version)\s*:\s*(.*)$/.exec(line)
    if (kv) out[kv[1]] = kv[2].replace(/^["']|["']$/g, '').trim()
  }
  return out
}

// Lê a origem e o commit de um repositório git direto dos arquivos (rápido, sem rodar o git).
export function readGitInfo(dir) {
  let gitDir = join(dir, '.git')
  try {
    if (statSync(gitDir).isFile()) {
      const m = /gitdir:\s*(.+)/.exec(readFileSync(gitDir, 'utf8'))
      if (!m) return null
      gitDir = join(dir, m[1].trim())
    }
  } catch {
    return null
  }
  const info = { url: null, commit: null, branch: null }
  try {
    const cfg = readFileSync(join(gitDir, 'config'), 'utf8')
    const m = /\[remote "origin"\][^[]*?url\s*=\s*(\S+)/.exec(cfg)
    if (m) info.url = m[1]
  } catch {}
  try {
    const head = readFileSync(join(gitDir, 'HEAD'), 'utf8').trim()
    if (/^[0-9a-f]{40}$/.test(head)) info.commit = head
    else {
      const ref = /^ref:\s*(.+)$/.exec(head)?.[1]
      if (ref) {
        info.branch = ref.replace(/^refs\/heads\//, '')
        const loose = join(gitDir, ref)
        if (existsSync(loose)) info.commit = readFileSync(loose, 'utf8').trim()
        else {
          const packed = readFileSync(join(gitDir, 'packed-refs'), 'utf8')
          const line = packed.split('\n').find((l) => l.endsWith(' ' + ref))
          if (line) info.commit = line.split(' ')[0]
        }
      }
    }
  } catch {}
  return info
}

// "https://github.com/Dono/Projeto.git" ou "git@github.com:Dono/Projeto" viram "dono/projeto".
export function repoFromUrl(url) {
  const m = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(String(url || '').trim())
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null
}
