// Specialist Agent Pro: downloads the private repository and copies the packages into the project.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { c, say, tilde } from '../ui.ts'
import { say as tx } from '../lang.ts'

/** Site support page: donations by Pix and GitHub Sponsors. Pro has not opened yet. */
export const SUPPORT_URL = 'https://specialistagent.com.br/support'

declare const __SA_SPONSORS__: string | undefined
/**
 * Owner of the Pro repository, written into the package at build time. It is only filled in with pro.enabled = true in
 * data/config.json (off by default), and then it is the sponsored account (funding.githubSponsors): GitHub Sponsors only gives
 * access to repositories of the sponsored account. Filling in Sponsors only for donations does not open Pro.
 */
const SPONSORS_OWNER = typeof __SA_SPONSORS__ === 'string' ? __SA_SPONSORS__ : ''
export const proRepoOf = (owner: string) => (owner ? `${owner}/specialist-agent-pro` : '')
export const DEFAULT_PRO_REPO = proRepoOf(SPONSORS_OWNER)
export const PRO_DIR = join(homedir(), '.specialist-agent', 'pro')
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

type Env = Record<string, string | undefined>

export function proRepo(env: Env = process.env): string {
  const repo = String(env.SPECIALIST_PRO_REPO || DEFAULT_PRO_REPO).trim()
  if (!repo) throw new Error(tx(`O Specialist Agent Pro ainda não abriu. Para apoiar o projeto: ${SUPPORT_URL}`, `Specialist Agent Pro is not open yet. To support the project: ${SUPPORT_URL}`))
  if (!REPO_RE.test(repo)) throw new Error(tx('SPECIALIST_PRO_REPO precisa estar no formato dono/repositorio, por exemplo Howlks/specialist-agent-pro.', 'SPECIALIST_PRO_REPO must look like owner/repository, for example Howlks/specialist-agent-pro.'))
  return repo
}

export function buyUrl(env: Env = process.env): string | null {
  const raw = String(env.SPECIALIST_PRO_URL || '').trim()
  if (!raw) return null
  try {
    const u = new URL(raw)
    // https only, like the catalog: a buy link never goes out in plain text.
    return u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

export type SyncResult = { ok: true; stale?: boolean; error?: string } | { ok: false; reason: 'notgit' | 'clone'; error?: string }

/** Downloads (or updates) the private repository. Never asks for a password in the terminal. */
export function syncProRepo(repo: string, dir: string, env: Env = process.env): SyncResult {
  const gitEnv = { ...env, GIT_TERMINAL_PROMPT: '0' }
  const opts = { stdio: ['ignore', 'inherit', 'pipe'] as ('ignore' | 'inherit' | 'pipe')[], env: gitEnv, encoding: 'utf8' as const, windowsHide: true }
  if (existsSync(dir)) {
    if (!existsSync(join(dir, '.git'))) return { ok: false, reason: 'notgit' }
    say(c.dim(tx(`  Atualizando o Pro em ${tilde(dir)}...`, `  Updating Pro in ${tilde(dir)}...`)))
    const r = spawnSync('git', ['-C', dir, 'pull', '--ff-only'], opts)
    return r.status === 0 ? { ok: true } : { ok: true, stale: true, error: r.stderr || '' }
  }
  mkdirSync(dirname(dir), { recursive: true })
  const url = `https://github.com/${repo}.git`
  say(c.dim(tx(`  Baixando ${url}...`, `  Downloading ${url}...`)))
  const r = spawnSync('git', ['clone', '--depth', '1', url, dir], opts)
  if (r.status === 0) return { ok: true }
  return { ok: false, reason: 'clone', error: r.stderr || r.error?.message || '' }
}

function packDescription(dir: string): string {
  try {
    const j = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8')) as { descricao?: unknown; description?: unknown }
    const d = j.descricao || j.description
    if (typeof d === 'string' && d.trim()) return d.trim()
  } catch {
    // no pack.json: tries the README
  }
  try {
    const line = readFileSync(join(dir, 'README.md'), 'utf8').split(/\r?\n/).map((l) => l.replace(/^#+\s*/, '').trim()).find(Boolean)
    if (line) return line
  } catch {
    // no README
  }
  return ''
}

export interface ProPack {
  name: string
  dir: string
  description: string
  parts: string[]
}

/** Packages = folders in packs/ that have agents/ or skills/. */
export function listPacks(proDir: string): ProPack[] {
  const root = join(proDir, 'packs')
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => {
      const dir = join(root, d.name)
      return { name: d.name, dir, description: packDescription(dir), parts: ['agents', 'skills'].filter((p) => existsSync(join(dir, p))) }
    })
    .filter((p) => p.parts.length)
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Only regular files; shortcuts (links) are left out. */
function walkFiles(dir: string, base = dir, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) walkFiles(p, base, out)
    else if (e.isFile()) out.push(relative(base, p))
  }
  return out
}

const sameFile = (a: string, b: string) => {
  try {
    return readFileSync(a).equals(readFileSync(b))
  } catch {
    return false
  }
}

export interface CopyFile {
  pack: string
  from: string
  to: string
  rel: string
  state: 'new' | 'same' | 'conflict'
}

/** Lists what will be copied and what already exists in the project. */
export function planPackCopy(packs: ProPack[], projectDir: string): CopyFile[] {
  const files: CopyFile[] = []
  const planned = new Set<string>()
  for (const p of packs) {
    for (const part of p.parts) {
      const src = join(p.dir, part)
      for (const rel of walkFiles(src)) {
        const from = join(src, rel)
        const to = join(projectDir, '.claude', part, rel)
        let state: CopyFile['state'] = 'new'
        if (planned.has(to)) state = 'conflict'
        else if (existsSync(to)) state = sameFile(from, to) ? 'same' : 'conflict'
        planned.add(to)
        files.push({ pack: p.name, from, to, rel: join('.claude', part, rel), state })
      }
    }
  }
  return files
}

export type Decision = 'yes' | 'no' | 'all' | 'none'

export interface CopyResult {
  copied: CopyFile[]
  kept: CopyFile[]
  same: CopyFile[]
  failed: (CopyFile & { error: string })[]
}

/**
 * Copies. When the file already exists with other content, asks first (decide).
 * decide returns 'yes', 'no', 'all' (yes to all) or 'none' (no to all).
 */
export async function copyPackFiles(files: CopyFile[], decide: (f: CopyFile) => Promise<Decision>): Promise<CopyResult> {
  const res: CopyResult = { copied: [], kept: [], same: [], failed: [] }
  let policy: 'yes' | 'no' | null = null
  for (const f of files) {
    if (existsSync(f.to)) {
      if (sameFile(f.from, f.to)) {
        res.same.push(f)
        continue
      }
      let answer: Decision = policy || (await decide(f))
      if (answer === 'all') policy = answer = 'yes'
      if (answer === 'none') policy = answer = 'no'
      if (answer !== 'yes') {
        res.kept.push(f)
        continue
      }
    }
    try {
      mkdirSync(dirname(f.to), { recursive: true })
      copyFileSync(f.from, f.to)
      res.copied.push(f)
    } catch (err) {
      res.failed.push({ ...f, error: err instanceof Error ? err.message : String(err) })
    }
  }
  return res
}
