// Finds and reads the policy files (core/team-policy.md R1, R4): the project's and the machine's, on every use, with no
// cache. A file that exists and cannot be used is never ignored: `requirePolicy` throws and nothing is installed.
import { createHash } from 'node:crypto'
import { closeSync, fstatSync, lstatSync, openSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Bilingual } from '../private-catalog.ts'
import { MACHINE_POLICY_FILE, MAX_POLICY_BYTES, PROJECT_POLICY_FILE, parsePolicy, type PolicyFileAudit, type PolicyScope, type PolicySource } from '../policy.ts'

export interface LoadedPolicy {
  /** The files found, valid or not. */
  files: PolicyFileAudit[]
  /** The valid ones, the project's before the machine's. */
  sources: PolicySource[]
}

/** There is something at this path, a broken link included. */
const present = (p: string): boolean => {
  try {
    return !!lstatSync(p)
  } catch (err) {
    // Only a path that is not there means "no policy": any other error is a file that cannot be read.
    return !['ENOENT', 'ENOTDIR'].includes((err as NodeJS.ErrnoException).code ?? '')
  }
}
const same = (a: string, b: string) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)

/**
 * The project's policy file: in `folder` or the nearest folder above, up to the one that has `.git`. The home folder is
 * never looked at, nor anything above it.
 */
export function findProjectPolicy(folder: string, home: string): string | null {
  const stop = resolve(home)
  for (let dir = resolve(folder); ; dir = dirname(dir)) {
    if (same(dir, stop)) return null
    const file = join(dir, PROJECT_POLICY_FILE)
    if (present(file)) return file
    if (present(join(dir, '.git')) || dirname(dir) === dir) return null
  }
}

function read(scope: PolicyScope, file: string): { audit: PolicyFileAudit; source: PolicySource | null } {
  const unreadable = (code: string) => ({
    audit: { scope, file, sha256: null, valid: false, problems: [{ pt: `não consegui ler o arquivo (${code})`, en: `could not read the file (${code})` }] },
    source: null,
  })
  let bytes: Buffer
  let fd: number | null = null
  try {
    // Size and content come from the same open file: it cannot be swapped in between.
    fd = openSync(file, 'r')
    if (fstatSync(fd).size > MAX_POLICY_BYTES) return unreadable('EFBIG')
    bytes = readFileSync(fd)
  } catch (err) {
    return unreadable((err as NodeJS.ErrnoException).code ?? 'error')
  } finally {
    if (fd !== null) closeSync(fd)
  }
  const { policy, problems } = parsePolicy(bytes.toString('utf8'))
  return { audit: { scope, file, sha256: createHash('sha256').update(bytes).digest('hex'), valid: !!policy, problems }, source: policy ? { scope, file, policy } : null }
}

/**
 * The policies that apply. `root` is the `~/.specialist-agent` folder; without `project` (the manager's agent, which
 * does not know the folder) only the machine's file counts.
 */
export function loadPolicy({ home, root = join(home, '.specialist-agent'), project }: { home: string; root?: string; project?: string | null }): LoadedPolicy {
  const found: [PolicyScope, string][] = []
  const inProject = project ? findProjectPolicy(project, home) : null
  if (inProject) found.push(['project', inProject])
  const machine = join(root, MACHINE_POLICY_FILE)
  if (present(machine)) found.push(['machine', machine])
  const all = found.map(([scope, file]) => read(scope, file))
  return { files: all.map((r) => r.audit), sources: all.flatMap((r) => (r.source ? [r.source] : [])) }
}

/** A policy file that exists and is not valid: whoever installs stops here. */
export class PolicyError extends Error {
  readonly code = 'policy'
  readonly files: PolicyFileAudit[]
  readonly problems: Bilingual[]
  constructor(files: PolicyFileAudit[]) {
    const line = (lang: keyof Bilingual) => files.map((f) => `${f.file}: ${f.problems.map((p) => p[lang]).join('; ')}`)
    super(`política inválida / invalid policy: ${line('en').join(' | ')}`)
    this.name = 'PolicyError'
    this.files = files
    this.problems = files.flatMap((f) => f.problems)
  }
}

/** The valid policies for an install; throws `PolicyError` when a file is there and cannot be used. */
export function requirePolicy(where: Parameters<typeof loadPolicy>[0]): PolicySource[] {
  const { files, sources } = loadPolicy(where)
  const bad = files.filter((f) => !f.valid)
  if (bad.length) throw new PolicyError(bad)
  return sources
}
