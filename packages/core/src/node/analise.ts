// Analyze an item from outside the catalog (spec planned/analyze-outside-item.md): the part built is the folder reading
// without network (R2 to R4, R8 with `rede: false`), which `skill validate` uses (core/create-skill.md R14). The folder is
// only read: nothing in it runs, links are not followed, and the files go through the catalog's own rules
// (`scanReadFiles`), so the same files give the same findings as the catalog scan. Nothing is written, nothing leaves.
import { closeSync, constants, fstatSync, openSync, readdirSync, type Dirent } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  CODE,
  IGNORE,
  citedFiles,
  isBinary,
  isOtherSource,
  isPackageJson,
  isRelevant,
  overallLevel,
  readOrder,
  scanReadFiles,
  type FoundPackage,
  type ReadFile,
  type ReadFinding,
} from '../../../../scripts/security-read.mjs'
import { FILE_MAX_BYTES, readCapped } from './skill-draft.ts'

/** Files read at most; past it, the first ones in the catalog's reading order (R2). */
export const MAX_FILES = 1500
/** The walk stops after this many entries (R2). */
export const MAX_ENTRIES = 20000
/** Paths read listed by name; the rest is a count (R3). */
export const LISTED = 50
/** Folders never walked (R2). */
const SKIP = new Set(['.git', 'node_modules'])
/**
 * A link swapped in after the walk is not followed where the system has O_NOFOLLOW (not on Windows), and a pipe never
 * blocks the open; the descriptor is then checked to be a regular file.
 */
const OPEN_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)
/** `skill: true` reads the folder as `skills/<name>/` of a repository, so its `.md` files count as instructions. */
const AS_SKILL = 'skills/skill/'

/** What was read and what was left out (R3). Paths are relative to the folder, with `/`. */
export interface Leitura {
  lidos: string[]
  maisLidos: number
  grandes: number
  limite: number
  binarios: number
  fonte: number
  ignorados: number
  links: number
  parcial: boolean
}

export interface AnaliseLocal {
  leitura: Leitura
  /** The catalog's findings (12 at most, the most severe first), `arquivo` relative to the folder. */
  achados: ReadFinding[]
  pacotes: FoundPackage[]
  /** Without network every package found is "não conferido" (R7, R8). */
  pacotesNaoConferidos: FoundPackage[]
  nivel: 'ok' | 'atencao' | 'risco'
}

/** Every regular file under `root`, without following links or walking `.git` and `node_modules` (R2). */
function walk(root: string): { files: string[]; links: number; parcial: boolean } {
  const files: string[] = []
  const stack = ['']
  let links = 0
  let entries = 0
  while (stack.length) {
    const rel = stack.pop()!
    let list: Dirent[]
    try {
      list = readdirSync(rel ? join(root, rel) : root, { withFileTypes: true })
    } catch {
      continue
    }
    for (const e of list) {
      if (++entries > MAX_ENTRIES) return { files: files.sort(), links, parcial: true }
      const p = rel ? `${rel}/${e.name}` : e.name
      if (e.isSymbolicLink()) links++
      else if (e.isDirectory()) {
        if (!SKIP.has(e.name)) stack.push(p)
      } else if (e.isFile()) files.push(p)
    }
  }
  return { files: files.sort(), links, parcial: false }
}

const decoder = new TextDecoder('utf-8')

/** The text of one file, through one descriptor, up to the 300 KB limit; `big` past it; null when it cannot be read. */
function readOne(root: string, rel: string): string | 'big' | null {
  let fd: number
  try {
    fd = openSync(join(root, rel), OPEN_FLAGS)
  } catch {
    return null
  }
  try {
    if (!fstatSync(fd).isFile()) return null
    const r = readCapped(fd, FILE_MAX_BYTES)
    return r.over ? 'big' : decoder.decode(r.bytes)
  } catch {
    return null
  } finally {
    closeSync(fd)
  }
}

/**
 * Reads a folder on this computer as the catalog reads a repository (R2 to R4) and checks no package (R8, `rede: false`):
 * the package.json files first, for the files their install scripts run, then the relevant files in the catalog's order,
 * up to 1,500, each up to 300 KB. Returns what was read, the findings, the packages and the level. Writes nothing.
 */
export function analisarPasta(pasta: string, { skill = false }: { rede: false; skill?: boolean }): AnaliseLocal {
  const root = resolve(pasta)
  const prefix = skill ? AS_SKILL : ''
  const walked = walk(root)
  // The rules see the path as the catalog would; what is shown is the path in the folder.
  const tree = walked.files.map((p) => prefix + p)
  const real = (p: string) => p.slice(prefix.length)
  const leitura: Leitura = {
    lidos: [],
    maisLidos: 0,
    grandes: 0,
    limite: 0,
    binarios: tree.filter(isBinary).length,
    fonte: tree.filter(isOtherSource).length,
    ignorados: tree.filter((p) => CODE.test(p) && IGNORE.test(p)).length,
    links: walked.links,
    parcial: walked.parcial,
  }
  const texts = new Map<string, string | 'big' | null>()
  const cited = new Set<string>()
  const paths = new Set(tree)
  for (const p of tree) {
    if (!isPackageJson(p)) continue
    const t = readOne(root, real(p))
    texts.set(p, t)
    if (t && t !== 'big') for (const c of citedFiles(p, t)) if (paths.has(c)) cited.add(c)
  }
  const wanted = tree.filter((p) => isRelevant(p) || cited.has(p)).map((caminho) => ({ caminho }))
  wanted.sort(readOrder(cited))
  const read: ReadFile[] = []
  for (const { caminho } of wanted) {
    if (read.length >= MAX_FILES) {
      leitura.limite++
      continue
    }
    const t = texts.has(caminho) ? texts.get(caminho)! : readOne(root, real(caminho))
    if (t === 'big') leitura.grandes++
    else if (t !== null) read.push({ caminho, texto: t })
  }
  const { achados, pacotes } = scanReadFiles(read, '', { cited, paths: tree })
  leitura.lidos = read.slice(0, LISTED).map((a) => real(a.caminho))
  leitura.maisLidos = Math.max(0, read.length - LISTED)
  const shown = achados.map((a) => (a.arquivo?.startsWith(prefix) ? { ...a, arquivo: real(a.arquivo) } : a))
  return { leitura, achados: shown, pacotes, pacotesNaoConferidos: pacotes, nivel: overallLevel(achados) }
}
