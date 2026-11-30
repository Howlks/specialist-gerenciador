// Leitura e escrita de arquivos com cuidado: JSON atômico, git sem rodar git, cabeçalho de skill.
import { AsyncLocalStorage } from 'node:async_hooks'
import { chmodSync, copyFileSync, existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ErroArquivo, ErroMudouNoMeio, type OpsMover, conferirNaoMudou, gravarTexto, lerConfigJson, lerTextoEstrito, mover } from '@specialist-agent/core/node/controlador/arquivos'

const semBom = (t: string) => t.replace(/^﻿/, '')

export function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(semBom(readFileSync(file, 'utf8'))) as T
  } catch {
    return fallback
  }
}

/** Arquivo de configuração que não deu para ler: a mensagem cita o caminho e quem chamou não regrava nada. */
export class ErroConfig extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErroConfig'
  }
}

/**
 * O JSON de um arquivo que vai ser regravado. Ausente (ENOENT) vale vazio. Erro de leitura, JSON que o JSON.parse
 * recusa (comentário e vírgula sobrando inclusive) e topo que não é objeto param com o caminho no erro.
 */
export function readJsonStrict(file: string): Record<string, unknown> {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return {}
    throw new ErroConfig(`Não consegui ler ${file} (${code || (e as Error).message}). Não mudei nada nele.`)
  }
  let data: unknown
  try {
    data = JSON.parse(semBom(text))
  } catch (e) {
    throw new ErroConfig(`O JSON de ${file} não é válido (${(e as Error).message}). Não mudei nada nele; conserte o arquivo e tente de novo.`)
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ErroConfig(`O JSON de ${file} não é um objeto. Não mudei nada nele.`)
  return data as Record<string, unknown>
}

const comModo = process.platform !== 'win32'
const modoDe = (file: string): number | null => {
  try {
    return statSync(file).mode & 0o777
  } catch {
    return null
  }
}

/**
 * Escreve num arquivo temporário e troca de nome: nunca deixa o arquivo pela metade. Mantém o modo do arquivo (ou usa
 * o pedido). É a gravação do núcleo: o temporário sai se a gravação falha, e o que um processo caído deixou sai na
 * gravação seguinte do mesmo arquivo.
 */
export function writeText(file: string, text: string, { mode, esperado }: { mode?: number; esperado?: string | null } = {}) {
  gravarTexto(file, text, { modo: mode, esperado })
}

export function writeJson(file: string, data: unknown, opts: { mode?: number; esperado?: string | null } = {}) {
  writeText(file, JSON.stringify(data, null, 2) + '\n', opts)
}

// Uma operação (uma tarefa da fila ou uma chamada do agente) guarda a cópia .sa-bak de cada arquivo uma vez.
const copiasDaOperacao = new AsyncLocalStorage<Set<string>>()
export const emOperacao = <T>(fn: () => T): T => copiasDaOperacao.run(new Set(), fn)

/**
 * Regrava um arquivo de configuração de outra ferramenta (~/.claude.json, settings.json). Na primeira gravação do
 * arquivo na operação, guarda <arquivo>.sa-bak com o conteúdo de antes e o mesmo modo. Arquivo novo não tem cópia.
 */
export function writeConfig(file: string, data: unknown, { esperado }: { esperado?: string | null } = {}) {
  // Com `esperado` (o texto lido antes da mudança), arquivo que outro programa regravou no meio não é tocado.
  if (esperado !== undefined) conferirNaoMudou(file, esperado)
  const feitas = copiasDaOperacao.getStore()
  if (!feitas?.has(file)) {
    feitas?.add(file)
    const modo = modoDe(file)
    if (modo !== null) {
      copyFileSync(file, file + '.sa-bak')
      if (comModo) chmodSync(file + '.sa-bak', modo)
    }
  }
  writeJson(file, data, { esperado })
}

/** Quantas vezes `editConfig` lê de novo e refaz a mudança quando outro programa grava no arquivo no meio. */
export const TENTATIVAS_DE_EDITAR = 3

/**
 * Lê, muda e regrava um arquivo de configuração de outra ferramenta, sem pisar no que ela gravou no meio. A gravação
 * confere que o arquivo ainda tem o texto lido; se mudou, lê de novo e refaz a mudança. Na última tentativa, para
 * com ErroConfig e o arquivo fica como o outro programa deixou. Arquivo ilegível para antes de qualquer mudança.
 */
export function editConfig(file: string, change: (data: Record<string, unknown>) => void) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      const text = lerTextoEstrito(file)
      const data = lerConfigJson(file, text)
      change(data)
      writeConfig(file, data, { esperado: text })
      return
    } catch (e) {
      if (e instanceof ErroMudouNoMeio && tentativa < TENTATIVAS_DE_EDITAR) continue
      throw e instanceof ErroArquivo ? new ErroConfig(e.message) : e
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

// Move uma pasta, pelo `mover` do núcleo. Em outro disco, copia ao lado do destino, troca de nome e só então apaga
// a origem; cópia que falha no meio não deixa nada no destino. Origem que não sai (pasta em uso) dá ErroOrigemFicou,
// com a pasta já inteira no destino.
export function moveDir(from: string, to: string, ops?: OpsMover) {
  if (existsSync(to)) throw new Error('destino já existe: ' + to)
  mover(from, to, ops)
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
