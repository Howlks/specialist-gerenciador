// What the install takes is fixed: an exact version for every package an install line downloads and runs right away
// (npx, bunx, pnpm dlx, uvx, uv tool install) and the analyzed commit for a cloned repository (`planned/security-phase-2.md` R2, R4).
// The build validation (scripts/validate.mjs) refuses a line without a version; the plan uses `seg.commit`.
import type { CatalogItem, InstallSpec, Step } from './types.ts'

/** A full git commit: 40 lowercase hex. Anything else in `seg.commit` is refused, since it becomes a `git` argument. */
export const COMMIT_RE = /^[0-9a-f]{40}$/

/** `<n.n.n>` with an optional prerelease suffix (`-rc.1`): no tag, range or wildcard. */
const NPM_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/
/** A PyPI version starts with a digit and has no wildcard or comparison. */
const PYPI_VERSION = /^\d[0-9A-Za-z.!+-]*$/
const PYPI_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\[[^\]]*\])?$/
/** A git address (in uv) ends with `@<40 hex>`; an npm one with `#<40 hex>`. */
const UV_GIT = /^git\+[a-z+]+:\/\/\S+@[0-9a-f]{40}$/
const NPM_GIT = /#[0-9a-f]{40}$/
const NPM_GIT_SOURCE = /^(?:git\+|git:|github:|gitlab:|bitbucket:|https?:|ssh:)|^[\w.-]+\/[\w.-]+/

export const npmPinned = (spec: string): boolean => {
  if (NPM_GIT_SOURCE.test(spec)) return NPM_GIT.test(spec)
  const at = spec.lastIndexOf('@')
  return at > 0 && NPM_VERSION.test(spec.slice(at + 1))
}

/** `sep` is `@` in uvx (`pacote@1.2.3`) and `==` in `--from` and `uv tool install` (`pacote==1.2.3`). */
export const pypiPinned = (spec: string, sep: '@' | '=='): boolean => {
  if (spec.startsWith('git+')) return UV_GIT.test(spec)
  const at = spec.indexOf(sep)
  return at > 0 && PYPI_NAME.test(spec.slice(0, at)) && PYPI_VERSION.test(spec.slice(at + sep.length))
}

const SEPARATORS = new Set(['&&', '||', ';', '|'])
const NPM_PACKAGE_OPTS = new Set(['-p', '--package'])
const NPM_VALUE_OPTS = new Set(['-c', '--call', '--node-options', '--registry', '--cache', '--userconfig', '--prefix', '-w', '--workspace'])
const UV_VALUE_OPTS = new Set(['--python', '-p', '--with', '-w', '--with-editable', '--with-requirements', '--index', '--index-url', '-i', '--extra-index-url', '--default-index', '--constraints', '-c', '--overrides', '--find-links', '-f'])

/** The words of a command line; a quoted text is one word, without the quotes. */
const words = (line: string) => [...line.matchAll(/"[^"]*"|'[^']*'|\S+/g)].map((m) => m[0].replace(/^(["'])(.*)\1$/, '$2'))

export interface Unpinned {
  /** `npx`, `bunx`, `pnpm dlx`, `uvx` or `uv tool install`. */
  runner: string
  /** The package as written, or empty when the line names none. */
  pkg: string
}

/** npx, bunx and pnpm dlx: the packages of `-p`/`--package`, or else the first word that is not an option. */
function npmPackages(w: string[], from: number): string[] {
  const pkgs: string[] = []
  for (let n = from; n < w.length; n++) {
    const t = w[n]!
    if (SEPARATORS.has(t)) break
    if (t === '--') continue
    const eq = /^(--package)=(.+)$/.exec(t)
    if (eq) pkgs.push(eq[2]!)
    else if (NPM_PACKAGE_OPTS.has(t)) pkgs.push(w[++n] ?? '')
    else if (NPM_VALUE_OPTS.has(t)) n++
    else if (t.startsWith('-')) continue
    else {
      // With -p, this word is the command to run, not a package.
      if (!pkgs.length) pkgs.push(t)
      break
    }
  }
  return pkgs.length ? pkgs : ['']
}

/** uvx and uv tool install: the `--from` source (with `==`) or else the first word that is not an option. */
function uvPackage(w: string[], from: number, sep: '@' | '=='): { pkg: string; ok: boolean } {
  let source: string | null = null
  for (let n = from; n < w.length; n++) {
    const t = w[n]!
    if (SEPARATORS.has(t)) break
    const eq = /^--from=(.+)$/.exec(t)
    if (eq) source = eq[1]!
    else if (t === '--from') source = w[++n] ?? ''
    else if (UV_VALUE_OPTS.has(t)) n++
    else if (t.startsWith('-')) continue
    else if (source == null) return { pkg: t, ok: pypiPinned(t, sep) }
    else break
  }
  if (source != null) return { pkg: source, ok: pypiPinned(source, '==') }
  return { pkg: '', ok: false }
}

/** The packages of a command line that run without an exact version (empty = every one is pinned, or there is none). */
export function unpinnedPackages(line: string): Unpinned[] {
  const w = words(line)
  const out: Unpinned[] = []
  for (let n = 0; n < w.length; n++) {
    const t = w[n]!
    if (t === 'npx' || t === 'bunx' || (t === 'pnpm' && w[n + 1] === 'dlx')) {
      const runner = t === 'pnpm' ? 'pnpm dlx' : t
      for (const pkg of npmPackages(w, n + (t === 'pnpm' ? 2 : 1))) if (!npmPinned(pkg)) out.push({ runner, pkg })
    } else if (t === 'uvx') {
      const r = uvPackage(w, n + 1, '@')
      if (!r.ok) out.push({ runner: 'uvx', pkg: r.pkg })
    } else if (t === 'uv' && w[n + 1] === 'tool' && w[n + 2] === 'install') {
      const r = uvPackage(w, n + 3, '==')
      if (!r.ok) out.push({ runner: 'uv tool install', pkg: r.pkg })
    }
  }
  return out
}

/** The command lines of an install: `cmd`, the `one` lines and the `repo` commands after cloning. */
export const installLines = (i: Partial<InstallSpec> | null | undefined): string[] =>
  [...(i?.c || []), ...(i?.all || []), i?.win, i?.mac].filter((x): x is string => typeof x === 'string' && !!x.trim())

const sameGitHub = (url: string, repo: string) => {
  const m = /^https:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/i.exec(url)
  return !!m && m[1]!.toLowerCase() === repo.toLowerCase()
}

/**
 * The analyzed commit a `repo` or `skilldir` item installs (`core/install-plan.md` R25): `seg.commit` in 40 hex, when the
 * install address is the scanned repository's (`https://github.com/<repo>`, any case, with or without `.git`). Otherwise null.
 */
export function pinnedCommit(m: Pick<CatalogItem, 'repo' | 'i'> & { seg?: unknown }): string | null {
  if (m.i?.t !== 'repo' && m.i?.t !== 'skilldir') return null
  const commit = (m.seg as { commit?: unknown } | null | undefined)?.commit
  if (typeof commit !== 'string' || !COMMIT_RE.test(commit)) return null
  return typeof m.i.url === 'string' && typeof m.repo === 'string' && sameGitHub(m.i.url, m.repo) ? commit : null
}

/**
 * Takes a folder to the commit: downloads only that commit and leaves the folder at it, detached. In the plan, `afterClone`
 * makes both run only when the clone of the folder ran in the same run, so a folder that already existed does not change.
 */
export function checkoutSteps(dir: string, commit: string, { afterClone = false }: { afterClone?: boolean } = {}): Step[] {
  const extra = afterClone ? { afterClone: dir } : {}
  return [
    { type: 'exec', file: 'git', args: ['fetch', '--depth', '1', 'origin', commit], cwd: dir, ...extra },
    { type: 'exec', file: 'git', args: ['checkout', '--detach', commit], cwd: dir, ...extra },
  ]
}
