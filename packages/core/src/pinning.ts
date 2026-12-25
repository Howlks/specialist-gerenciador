// What the install takes is fixed: an exact version for every package an install line downloads and runs right away
// (npx, bunx, pnpm dlx, uvx, uv tool install) and the analyzed commit for a cloned repository (`planned/security-phase-2.md` R2, R4).
// The build validation (scripts/validate.mjs) refuses a line without a version; the plan uses `security.commit`.
import { runnerCalls, shellWords } from './command-runs.ts'
import type { CatalogItem, InstallSpec, Step } from './types.ts'

/**
 * Whether the plan takes a fresh clone to `security.commit` (`core/install-plan.md` R25). On since the manager's status and
 * update follow the released commit too (`manager/update-check.md` R23, `manager/install-update-toggle-remove.md` R6).
 */
export const PIN_COMMITS: boolean = true

/** A full git commit: 40 lowercase hex. Anything else in `security.commit` is refused, since it becomes a `git` argument. */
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

export interface Unpinned {
  /** `npx`, `npm exec`, `bunx`, `pnpm dlx`, `uvx`, `uv tool install`... (`command-runs.ts`). */
  runner: string
  /** The package as written, or empty when the line names none. */
  pkg: string
}

/** The packages of a command line that run without an exact version (empty = every one is pinned, or there is none). */
export const unpinnedPackages = (line: string): Unpinned[] => unpinnedWords(shellWords(line))

/** The same, on words already split: a command and its `args`, as the item's `mcp` field keeps them. */
export const unpinnedWords = (w: readonly string[]): Unpinned[] =>
  runnerCalls(w).flatMap(({ runner, packages }) => packages.filter(({ eco, spec, sep }) => !(eco === 'npm' ? npmPinned(spec) : pypiPinned(spec, sep))).map(({ spec }) => ({ runner, pkg: spec })))

/** The command lines of an install: `cmd`, the `one` lines and the `repo` commands after cloning. */
export const installLines = (i: Partial<InstallSpec> | null | undefined): string[] =>
  [...(i?.c || []), ...(i?.all || []), i?.win, i?.mac].filter((x): x is string => typeof x === 'string' && !!x.trim())

type Texts = { run?: unknown; note?: unknown; msg?: unknown; msgWin?: unknown; msgMac?: unknown }

/**
 * The texts that tell the person to run a command (`run`, `note`, `i.msg`, `i.msgWin`, `i.msgMac` and their `en`
 * versions): a package named there needs the exact version too, since the person copies it (`operations/catalog-validation.md` R16).
 */
export const shownTexts = (m: Texts & { i?: Texts | null; en?: Texts | null }): string[] =>
  [m.run, m.note, m.i?.msg, m.i?.msgWin, m.i?.msgMac, m.en?.run, m.en?.note, m.en?.msg, m.en?.msgWin, m.en?.msgMac].filter((x): x is string => typeof x === 'string' && !!x.trim())

/** The exact version the item's own lines install a global npm package in, or null: then it follows the newest one. */
export function pinnedNpm(m: { i?: Partial<InstallSpec> | null } | null | undefined, pkg: string): string | null {
  for (const line of installLines(m?.i)) {
    const w = line.split(/\s+/)
    for (let n = 0; n < w.length; n++) {
      if (w[n] !== 'npm' || (w[n + 1] !== 'install' && w[n + 1] !== 'i') || !(w.includes('-g', n) || w.includes('--global', n))) continue
      const found = w.slice(n + 2).find((x) => x.startsWith(`${pkg}@`))
      if (found && /^\d+\.\d+\.\d+[\w.+-]*$/.test(found.slice(pkg.length + 1))) return found.slice(pkg.length + 1)
    }
  }
  return null
}

const sameGitHub =(url: string, repo: string) => {
  const m = /^https:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/i.exec(url)
  return !!m && m[1]!.toLowerCase() === repo.toLowerCase()
}

/** Kinds of install that download the repository itself: what they take is fixed only by the commit. */
export const clonesRepo = (i: Pick<InstallSpec, 't'> | null | undefined): boolean => i?.t === 'repo' || i?.t === 'skilldir' || i?.t === 'agentfile'

/**
 * The analyzed commit a `repo`, `skilldir` or `agentfile` item installs (`core/install-plan.md` R25): `security.commit` in 40 hex, when the
 * install address is the scanned repository's (`https://github.com/<repo>`, any case, with or without `.git`). A `rulefile`
 * carries its own commit. Otherwise null.
 */
export function pinnedCommit(m: Pick<CatalogItem, 'repo' | 'i'> & { security?: unknown }): string | null {
  if (m.i?.t === 'rulefile') return typeof m.i.commit === 'string' && COMMIT_RE.test(m.i.commit) ? m.i.commit : null
  if (!clonesRepo(m.i)) return null
  const commit = (m.security as { commit?: unknown } | null | undefined)?.commit
  if (typeof commit !== 'string' || !COMMIT_RE.test(commit)) return null
  return typeof m.i.url === 'string' && typeof m.repo === 'string' && sameGitHub(m.i.url, m.repo) ? commit : null
}

/**
 * Takes a folder to the commit: downloads that commit and leaves the folder at it, detached. In the plan, `afterClone`
 * makes both run only when the clone of the folder ran in the same run, so a folder that already existed does not change.
 * `shallow` (the default, as the plan's clone is `--depth 1`) downloads only that commit; a full clone (`shallow: false`)
 * fetches it without `--depth`, which would turn the clone shallow and hide its history.
 */
export function checkoutSteps(dir: string, commit: string, { afterClone = false, shallow = true }: { afterClone?: boolean; shallow?: boolean } = {}): Step[] {
  const extra = afterClone ? { afterClone: dir } : {}
  return [
    { type: 'exec', file: 'git', args: shallow ? ['fetch', '--depth', '1', 'origin', commit] : ['fetch', 'origin', commit], cwd: dir, ...extra },
    { type: 'exec', file: 'git', args: ['checkout', '--detach', commit], cwd: dir, ...extra },
  ]
}
