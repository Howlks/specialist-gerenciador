// Analyze an item from outside the catalog (spec core/analyze-outside-item.md): the part built is the folder reading
// without network (R2 to R4, R8 with `rede: false`), which `skill validate` uses (core/create-skill.md R14). The folder is
// only read: nothing in it runs, links are not followed, and the files go through the catalog's own rules
// (`scanReadFiles`), so the same files give the same findings as the catalog scan. Nothing is written, nothing leaves.
import { closeSync, constants, fstatSync, openSync, readdirSync, type Dirent } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import {
  CODE,
  IGNORE,
  citedFiles,
  isAgentText,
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
  /** Symbolic links and Git LFS pointers: what they lead to is not read. */
  links: number
  parcial: boolean
  /** The files read as Claude Code agents, for their front matter (R4a). */
  agentes: string[]
}

export interface AnaliseLocal {
  leitura: Leitura
  /** The catalog's findings (12 at most, the most severe first), `file` relative to the folder. */
  achados: ReadFinding[]
  pacotes: FoundPackage[]
  /** Without network every package found is "não conferido" (R7, R8). */
  pacotesNaoConferidos: FoundPackage[]
  nivel: 'ok' | 'warning' | 'risk'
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

/** Every path a source has, as the catalog's rules see it, and what the walk already left out. */
export interface Tree {
  tree: string[]
  links: number
  parcial: boolean
}

/** The files the install scripts of the package.json files run, when they are in the tree. */
export function citedIn(tree: readonly string[], textOf: (p: string) => string | 'big' | null): Set<string> {
  const cited = new Set<string>()
  const paths = new Set(tree)
  for (const p of tree) {
    if (!isPackageJson(p)) continue
    const t = textOf(p)
    if (t && t !== 'big') for (const c of citedFiles(p, t)) if (paths.has(c)) cited.add(c)
  }
  return cited
}

/** Markdown the catalog's rules do not read by its path: only its front matter says whether it is an agent (R4a). */
export const maybeAgents = (tree: readonly string[]): string[] => tree.filter((p) => /\.md$/i.test(p) && !isRelevant(p) && !IGNORE.test(p))

/** The relevant files, the cited ones and the `agents` found by front matter, in the catalog's reading order. */
export const wantedFiles = (tree: readonly string[], cited: ReadonlySet<string>, agents: ReadonlySet<string> = new Set()): string[] =>
  tree
    .filter((p) => isRelevant(p) || cited.has(p) || agents.has(p))
    .map((caminho) => ({ caminho }))
    .sort(readOrder(cited, agents))
    .map((a) => a.caminho)

/** The agents among `maybeAgents`: the first 1,500 are opened, and the ones not opened or over 300 KB are counted as left out. */
export function findAgents(paths: readonly string[], textOf: (p: string) => string | 'big' | null): { agents: Set<string>; big: number; over: number } {
  const agents = new Set<string>()
  let big = 0
  for (const p of paths.slice(0, MAX_FILES)) {
    const t = textOf(p)
    if (t === 'big') big++
    else if (t !== null && isAgentText(t)) agents.add(p)
  }
  return { agents, big, over: Math.max(0, paths.length - MAX_FILES) }
}

/** An agent of an `agents` folder, which the catalog's rules already read. */
const inAgentsFolder = (p: string) => /(^|\/)agents\/.*\.md$/i.test(p) && !/(^|\/)SKILL\.md$/i.test(p)

/** The few lines Git LFS keeps in the repository in place of a file: the text the AI would read is stored somewhere else. */
const LFS_POINTER = /^version https:\/\/git-lfs\.github\.com\/spec\/v\d+\r?\n(?:[^\r\n]+\r?\n)*?oid sha256:[0-9a-f]{64}(?:\r?\n|$)/

/** Reads the wanted files up to 1,500, counts what stays out and runs the catalog's rules (R2 to R4). */
export function readTree({ tree, links, parcial }: Tree, wanted: readonly string[], cited: ReadonlySet<string>, textOf: (p: string) => string | 'big' | null, repo = '', found?: ReturnType<typeof findAgents>): AnaliseLocal {
  const leitura: Leitura = {
    lidos: [],
    maisLidos: 0,
    grandes: found?.big ?? 0,
    limite: found?.over ?? 0,
    binarios: tree.filter(isBinary).length,
    fonte: tree.filter(isOtherSource).length,
    ignorados: tree.filter((p) => CODE.test(p) && IGNORE.test(p)).length,
    links,
    parcial,
    agentes: [],
  }
  const read: ReadFile[] = []
  for (const caminho of wanted) {
    if (read.length >= MAX_FILES) {
      leitura.limite++
      continue
    }
    const t = textOf(caminho)
    if (t === 'big') leitura.grandes++
    else if (t && LFS_POINTER.test(t)) leitura.links++
    else if (t !== null) read.push({ caminho, texto: t })
  }
  const agentFiles = new Set(found ? read.filter((a) => found.agents.has(a.caminho) || (inAgentsFolder(a.caminho) && isAgentText(a.texto))).map((a) => a.caminho) : [])
  const { findings: achados, pacotes } = scanReadFiles(read, repo, { cited, agentFiles, paths: tree })
  leitura.agentes = [...agentFiles]
  leitura.lidos = read.slice(0, LISTED).map((a) => a.caminho)
  leitura.maisLidos = Math.max(0, read.length - LISTED)
  return { leitura, achados, pacotes, pacotesNaoConferidos: pacotes, nivel: overallLevel(achados) }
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
  const texts = new Map<string, string | 'big' | null>()
  const textOf = (p: string) => (texts.has(p) ? texts.get(p)! : readOne(root, real(p)))
  const cited = citedIn(tree, (p) => {
    const t = readOne(root, real(p))
    texts.set(p, t)
    return t
  })
  // In a skill every `.md` is already an instruction, and none of them is an agent.
  const found = skill ? undefined : findAgents(maybeAgents(tree), (p) => {
    const t = readOne(root, real(p))
    // Only what will be read again is kept.
    if (t !== null && t !== 'big' && isAgentText(t)) texts.set(p, t)
    return t
  })
  const r = readTree({ tree, links: walked.links, parcial: walked.parcial }, wantedFiles(tree, cited, found?.agents), cited, textOf, '', found)
  return { ...r, leitura: { ...r.leitura, lidos: r.leitura.lidos.map(real) }, achados: r.achados.map((a) => (a.file?.startsWith(prefix) ? { ...a, file: real(a.file) } : a)) }
}

/** Reads one agent file (R1), its front matter included. Null when it cannot be read, is over 300 KB or is not an agent. */
export function analisarAgente(file: string): AnaliseLocal | null {
  const name = basename(file)
  if (!/\.md$/i.test(name) || /^SKILL\.md$/i.test(name)) return null
  const text = readOne(dirname(file), name)
  if (text === null || text === 'big' || !isAgentText(text)) return null
  return readTree({ tree: [name], links: 0, parcial: false }, [name], new Set(), () => text, '', { agents: new Set([name]), big: 0, over: 0 })
}
