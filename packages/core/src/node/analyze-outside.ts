// The analysis of a folder or a GitHub repository from outside the catalog (spec core/analyze-outside-item.md R1, R6
// to R15): the same rules as the catalog, on this computer. Nothing of what is read runs. An address is cloned without
// checkout into a temporary folder that is deleted at the end. Nothing leaves but what the caller confirmed: the address,
// and the name and version of each package. The result is returned and written nowhere.
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PACKAGES_TOTAL_MS, RULES_VERSION, buildSecurity, checkPackages, githubAddress, queryPackage, type FoundPackage } from '../../../../scripts/security-read.mjs'
import { packagesOf, securityLayers, type SecurityLayer } from '../security-layers.ts'
import { MAX_ENTRIES, MAX_FILES, analisarAgente, analisarPasta, citedIn, findAgents, maybeAgents, readTree, wantedFiles, type AnaliseLocal, type Leitura } from './analise.ts'
import { FILE_MAX_BYTES } from './skill-draft.ts'

export { githubAddress }

/** The clone stops after this long (R6). */
export const CLONE_TIMEOUT_MS = 180000
const FACTS_TIMEOUT_MS = 15000
/** A git that was asked to stop has this long before it is killed. */
const STOP_MS = 3000
const EXCERPT_MAX = 160

export interface OutsideFinding {
  id: string
  level: 'info' | 'warning' | 'risk'
  file?: string
  line?: number
  excerpt?: string
  package?: string
  advisories?: string[]
}

/** The public facts of a GitHub repository (R9). */
export interface RepoFacts {
  stars?: number
  license?: string
  push?: string
  archived?: boolean
}

export interface OutsideAnalysis {
  /** The day of the analysis, YYYY-MM-DD. */
  date: string
  repo: string | null
  /** The commit read (40 hex), for an address. */
  commit: string | null
  reading: Leitura
  level: 'ok' | 'warning' | 'risk'
  /** Never `blocked` or `pinned`: curation did not see it and nothing is installed (R12). */
  label: 'risk' | 'not-analyzed' | 'analyzed'
  layers: { id: SecurityLayer; read: boolean; findings: number }[]
  checks: { id: string; ok: boolean | null }[]
  findings: OutsideFinding[]
  /** Packages the registries were not asked about, or did not answer (R8). */
  unchecked: { eco: string; name: string; version: string | null }[]
  /** Null for a folder, or when GitHub did not answer. */
  facts: RepoFacts | null
}

/** What was read, before any package query: `repo` and `commit` only for an address. */
export interface OutsideReading extends AnaliseLocal {
  repo: string | null
  commit: string | null
  /** The command line of a connector (R5): what `finishAnalysis` checks as an install line. It is not in the result. */
  command?: string
}

const hidden = (c: number) =>
  c < 0x20 || (c >= 0x7f && c <= 0x9f) || c === 0x061c || c === 0x200e || c === 0x200f || (c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069)

/** Control and text direction characters as `?` (R14): a file name or a line from a repository never writes to the terminal. */
export const cleanText = (s: string): string => Array.from(s, (ch) => (hidden(ch.codePointAt(0)!) ? '?' : ch)).join('')

/** Reads a folder (R2 to R4); `skill`: it is the folder of a skill. Synchronous, without network. */
export const readFolder = (folder: string, { skill = false }: { skill?: boolean } = {}): OutsideReading => ({ ...analisarPasta(folder, { rede: false, skill }), repo: null, commit: null })

/** Reads one agent file (R1); null when it is not one. Synchronous, without network. */
export const readAgent = (file: string): OutsideReading | null => {
  const read = analisarAgente(file)
  return read && { ...read, repo: null, commit: null }
}

/**
 * What the command line of a connector says (R5): the packages it runs and, in `finishAnalysis`, the `comandos` check. No file
 * is read. On Windows the runner often has its extension (`npx.cmd`), which the rules do not expect.
 */
export function readCommand(line: string): OutsideReading {
  const command = line.replace(/\b(npx|bunx|pnpm|uvx)\.(?:cmd|exe|ps1)\b/gi, '$1')
  const pacotes: FoundPackage[] = packagesOf(command)
  const leitura: Leitura = { lidos: [], maisLidos: 0, grandes: 0, limite: 0, binarios: 0, fonte: 0, ignorados: 0, links: 0, parcial: false, agentes: [] }
  return { leitura, achados: [], pacotes, pacotesNaoConferidos: pacotes, nivel: 'ok', repo: null, commit: null, command }
}

interface GitOptions {
  cwd: string
  protocol: string
  timeout: number
  input?: string
  signal?: AbortSignal
}

/** Stops git and what it started: the download runs in a process of its own, which would keep the folder in use. */
function stopGit(p: ChildProcess) {
  if (process.platform === 'win32' && p.pid) spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => p.kill('SIGKILL'))
  else p.kill('SIGTERM')
}

/** Runs git without questions, without the user's saved accounts and only through `protocol`. Null when it fails, times out or is stopped. */
function git(args: readonly string[], { cwd, protocol, timeout, input, signal }: GitOptions): Promise<Buffer | null> {
  return new Promise((done) => {
    if (signal?.aborted) return done(null)
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_ALLOW_PROTOCOL: protocol, GIT_NO_LAZY_FETCH: '1' }
    const p = spawn('git', ['-c', 'credential.helper=', '-c', 'core.quotePath=false', ...args], { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    const out: Buffer[] = []
    const finish = (value: Buffer | null) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
      done(value)
    }
    const kill = () => {
      p.kill('SIGKILL')
      p.stdout.destroy()
      finish(null)
    }
    let timer = setTimeout(kill, timeout)
    const stop = () => {
      stopGit(p)
      clearTimeout(timer)
      timer = setTimeout(kill, STOP_MS)
    }
    signal?.addEventListener('abort', stop, { once: true })
    p.stdout.on('data', (d: Buffer) => void out.push(d))
    p.on('error', () => finish(null))
    p.on('close', (code) => finish(code === 0 ? Buffer.concat(out) : null))
    // git may end before reading everything: the exit code says what happened.
    p.stdin.on('error', () => {})
    p.stdin.end(input ?? '')
  })
}

/** The blobs of `git cat-file --batch`, by hash: `<sha> blob <size>\n<bytes>\n`, or `<sha> missing\n`. */
function parseBatch(out: Buffer): Map<string, string> {
  const texts = new Map<string, string>()
  const decoder = new TextDecoder('utf-8')
  let at = 0
  while (at < out.length) {
    const end = out.indexOf(10, at)
    if (end < 0) break
    const m = /^([0-9a-f]+) blob (\d+)$/.exec(out.toString('latin1', at, end))
    at = end + 1
    if (!m) continue
    const size = Number(m[2])
    texts.set(m[1]!, decoder.decode(out.subarray(at, at + size)))
    at += size + 1
  }
  return texts
}

/**
 * Clones the repository without checkout and reads its files as the catalog does (R6, R2 to R4). Null when it cannot be read:
 * no git, no such repository, a private one, or more than 180 s. `base` replaces https://github.com in the tests. With `signal`,
 * git stops, the temporary folder goes away and the call throws the signal's reason.
 */
export async function readAddress(repo: string, { base = 'https://github.com', timeout = CLONE_TIMEOUT_MS, signal }: { base?: string; timeout?: number; signal?: AbortSignal } = {}): Promise<OutsideReading | null> {
  const dir = mkdtempSync(join(tmpdir(), 'sa-analyze-'))
  const protocol = new URL(base).protocol.slice(0, -1)
  try {
    if (!(await git(['clone', '--quiet', '--depth', '1', `--filter=blob:limit=${FILE_MAX_BYTES + 1}`, '--no-checkout', `${base}/${repo}`, 'r'], { cwd: dir, protocol, timeout, signal }))) return null
    const run = (args: readonly string[], input?: string) => git(args, { cwd: join(dir, 'r'), protocol, timeout, signal, ...(input === undefined ? {} : { input }) })
    const commit = /^([0-9a-f]{40})\s*$/.exec((await run(['rev-parse', 'HEAD']))?.toString() ?? '')?.[1]
    if (!commit) return null
    const list = await run(['ls-tree', '-r', '-z', commit])
    if (!list) return null
    const blobs = new Map<string, string>()
    let links = 0
    let entries = 0
    let parcial = false
    for (const line of list.toString('utf8').split('\0')) {
      const m = /^(\d+) blob ([0-9a-f]+)\t(.+)$/s.exec(line)
      if (!m) continue
      if (++entries > MAX_ENTRIES) {
        parcial = true
        break
      }
      if (m[1] === '120000') links++
      else blobs.set(m[3]!, m[2]!)
    }
    const tree = [...blobs.keys()].sort()
    // The sizes first: a blob over the limit was left out of the clone, or is not read.
    const sizes = new Map<string, number>()
    if (tree.length) {
      const checked = await run(['cat-file', '--batch-check'], [...new Set(blobs.values())].join('\n') + '\n')
      if (!checked) return null
      for (const line of checked.toString('latin1').split('\n')) {
        const m = /^([0-9a-f]+) blob (\d+)$/.exec(line)
        if (m) sizes.set(m[1]!, Number(m[2]))
      }
    }
    const small = (p: string) => (sizes.get(blobs.get(p)!) ?? Infinity) <= FILE_MAX_BYTES
    const texts = new Map<string, string>()
    const load = async (paths: readonly string[]) => {
      const need = [...new Set(paths.filter(small).map((p) => blobs.get(p)!))].filter((h) => !texts.has(h))
      if (!need.length) return true
      const out = await run(['cat-file', '--batch'], need.join('\n') + '\n')
      if (out) for (const [h, text] of parseBatch(out)) texts.set(h, text)
      return !!out
    }
    const textOf = (p: string) => (small(p) ? (texts.get(blobs.get(p)!) ?? null) : 'big')
    if (!(await load(tree.filter((p) => /(^|\/)package\.json$/.test(p))))) return null
    const cited = citedIn(tree, textOf)
    const candidates = maybeAgents(tree)
    if (!(await load(candidates.slice(0, MAX_FILES)))) return null
    const found = findAgents(candidates, textOf)
    const wanted = wantedFiles(tree, cited, found.agents)
    if (!(await load(wanted.filter(small).slice(0, MAX_FILES)))) return null
    return { ...readTree({ tree, links, parcial }, wanted, cited, textOf, repo, found), repo, commit }
  } finally {
    try {
      // A git that was stopped can hold a file for a moment on Windows.
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    } catch {
      // still held: it stays in the system's temporary folder
    }
    signal?.throwIfAborted()
  }
}

/** The public facts of the repository, one request without account or token (R9). Null without an answer. */
async function repoFacts(repo: string, fetchImpl: typeof fetch): Promise<RepoFacts | null> {
  try {
    const r = await fetchImpl(`https://api.github.com/repos/${repo}`, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(FACTS_TIMEOUT_MS) })
    if (!r.ok) return null
    const d = (await r.json()) as { stargazers_count?: unknown; license?: { spdx_id?: unknown } | null; pushed_at?: unknown; archived?: unknown }
    const facts: RepoFacts = {}
    if (typeof d.stargazers_count === 'number') facts.stars = d.stargazers_count
    if (typeof d.license?.spdx_id === 'string') facts.license = d.license.spdx_id
    if (typeof d.pushed_at === 'string') facts.push = d.pushed_at
    if (typeof d.archived === 'boolean') facts.archived = d.archived
    return Object.keys(facts).length ? facts : null
  } catch {
    return null
  }
}

export interface FinishOptions {
  /** The user confirmed the queries: packages in npm, PyPI and OSV, and the facts of an address on GitHub. */
  network: boolean
  starThreshold?: number
  fetch?: typeof fetch
  now?: () => number
  /** Stops the queries; the call throws the signal's reason. */
  signal?: AbortSignal
}

/** The same fetch, which `signal` also stops. */
const stoppable = (fetchImpl: typeof fetch, signal: AbortSignal): typeof fetch => (url, init) => fetchImpl(url, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal })

/** The result of a reading (R8 to R12, R14): the packages, the facts, the 8 checks, the layers and the label. */
export async function finishAnalysis(read: OutsideReading, { network, starThreshold = 500, fetch: anyFetch = globalThis.fetch, now = Date.now, signal }: FinishOptions): Promise<OutsideAnalysis> {
  signal?.throwIfAborted()
  const fetchImpl = signal ? stoppable(anyFetch, signal) : anyFetch
  const facts = network && read.repo ? await repoFacts(read.repo, fetchImpl) : null
  const packages = network
    ? await checkPackages(read.pacotes, { query: (p) => queryPackage(p, { fetch: fetchImpl }), totalMs: PACKAGES_TOTAL_MS, now })
    : { findings: [], unanswered: read.pacotes }
  signal?.throwIfAborted()
  const today = now()
  const date = new Date(today).toISOString().slice(0, 10)
  const i = read.command ? { t: 'cmd', c: [read.command] } : null
  const security = buildSecurity({
    item: { repo: read.repo ?? '', i },
    ...(facts ? { stats: facts } : {}),
    conteudo: { regras: RULES_VERSION, read: read.leitura.lidos.length, checkedAt: date, ...(read.commit ? { commit: read.commit } : {}), findings: read.achados },
    dePacotes: packages.findings,
    hoje: today,
    starThreshold,
    outsideCatalog: true,
  })
  const asked = network && packages.unanswered.length < read.pacotes.length
  const layers = securityLayers({ i, security }, { packagesRead: asked, agents: new Set(read.leitura.agentes) })!.map((l) => ({ id: l.id, read: l.read, findings: l.findings.length }))
  // The layer also shows when the packages gave no finding or were not asked (R11).
  if (read.pacotes.length && !layers.some((l) => l.id === 'pacotes')) layers.splice(layers.length - 1, 0, { id: 'pacotes', read: asked, findings: 0 })
  return {
    date,
    repo: read.repo,
    commit: read.commit,
    reading: { ...read.leitura, lidos: read.leitura.lidos.map(cleanText), agentes: read.leitura.agentes.map(cleanText) },
    level: security.level,
    label: security.level === 'risk' ? 'risk' : read.leitura.lidos.length ? 'analyzed' : 'not-analyzed',
    layers,
    checks: security.checks,
    findings: security.findings.map((f) => ({
      id: f.id,
      level: f.level,
      ...(f.file ? { file: cleanText(f.file) } : {}),
      ...(f.linha ? { line: f.linha } : {}),
      ...(f.trecho ? { excerpt: cleanText(f.trecho).slice(0, EXCERPT_MAX) } : {}),
      ...(f.package ? { package: cleanText(f.package) } : {}),
      ...(f.advisories ? { advisories: f.advisories.map((a) => cleanText(String(a))) } : {}),
    })),
    unchecked: packages.unanswered.map((p: FoundPackage) => ({ eco: p.eco, name: cleanText(p.nome), version: p.versao && cleanText(p.versao) })),
    facts,
  }
}
