// What the install takes is fixed: an exact version for every package an install line downloads and runs right away
// (npx, bunx, pnpm dlx, uvx, uv tool install) and the analyzed commit for a cloned repository (`planned/security-phase-2.md` R2, R4).
// The build validation (scripts/validate.mjs) refuses a line without a version; the plan uses `security.commit`.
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

const SEPARATORS = new Set(['&&', '||', ';', '|'])
const NPM_PACKAGE_OPTS = new Set(['-p', '--package'])
const NPM_VALUE_OPTS = new Set(['-c', '--call', '--node-options', '--registry', '--cache', '--userconfig', '--prefix', '-w', '--workspace'])
const UV_VALUE_OPTS = new Set(['--python', '-p', '--with-requirements', '--index', '--index-url', '-i', '--extra-index-url', '--default-index', '--constraints', '-c', '--overrides', '--find-links', '-f'])
/** The extra packages uv downloads with the tool: each one needs `==<versão>` too (a comma separates several). */
const UV_WITH_OPTS = new Set(['--with', '-w', '--with-editable'])

/** The words of a command line; a quoted text is one word, without the quotes. */
export const words = (line: string) => [...line.matchAll(/"[^"]*"|'[^']*'|\S+/g)].map((m) => m[0].replace(/^(["'])(.*)\1$/, '$2'))

export interface Unpinned {
  /** `npx`, `bunx`, `pnpm dlx`, `uvx` or `uv tool install`. */
  runner: string
  /** The package as written, or empty when the line names none. */
  pkg: string
}

/** npx, bunx and pnpm dlx: the packages of `-p`/`--package`, or else the first word that is not an option. */
function npmPackages(w: readonly string[], from: number): string[] {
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

/**
 * uvx and uv tool install: the `--from` source (with `==`) or else the first word that is not an option, plus every
 * `--with` package (with `==`). Returns the ones without an exact version.
 */
function uvUnpinned(w: readonly string[], from: number, sep: '@' | '=='): string[] {
  const bad: string[] = []
  const withValue = (value: string) => {
    for (const pkg of value.split(',').map((x) => x.trim()).filter(Boolean)) if (!pypiPinned(pkg, '==')) bad.push(pkg)
  }
  let source: string | null = null
  let main: string | null = null
  for (let n = from; n < w.length; n++) {
    const t = w[n]!
    if (SEPARATORS.has(t)) break
    const eq = /^--from=(.+)$/.exec(t)
    const withEq = /^(--with|--with-editable)=(.+)$/.exec(t)
    if (eq) source = eq[1]!
    else if (t === '--from') source = w[++n] ?? ''
    else if (withEq) withValue(withEq[2]!)
    else if (UV_WITH_OPTS.has(t)) withValue(w[++n] ?? '')
    else if (UV_VALUE_OPTS.has(t)) n++
    else if (t.startsWith('-')) continue
    else if (main == null) {
      main = t
      // In uvx, what follows the package (or, with --from, the command) is the tool's own; `uv tool install` takes options after it.
      if (sep === '@') break
    }
  }
  if (source != null) {
    if (!pypiPinned(source, '==')) bad.unshift(source)
  } else if (main == null || !pypiPinned(main, sep)) bad.unshift(main ?? '')
  return bad
}

/** The packages of a command line that run without an exact version (empty = every one is pinned, or there is none). */
export const unpinnedPackages = (line: string): Unpinned[] => unpinnedWords(words(line))

/** The same, on words already split: a command and its `args`, as the item's `mcp` field keeps them. */
export function unpinnedWords(w: readonly string[]): Unpinned[] {
  const out: Unpinned[] = []
  for (let n = 0; n < w.length; n++) {
    const t = w[n]!
    // A quoted command inside the line (`bash -c "npx foo"`, `powershell -Command '…'`) is read too.
    if (/\s/.test(t)) out.push(...unpinnedPackages(t))
    else if (t === 'npx' || t === 'bunx' || (t === 'pnpm' && w[n + 1] === 'dlx')) {
      const runner = t === 'pnpm' ? 'pnpm dlx' : t
      for (const pkg of npmPackages(w, n + (t === 'pnpm' ? 2 : 1))) if (!npmPinned(pkg)) out.push({ runner, pkg })
    } else if (t === 'uvx') {
      for (const pkg of uvUnpinned(w, n + 1, '@')) out.push({ runner: 'uvx', pkg })
    } else if (t === 'uv' && w[n + 1] === 'tool' && w[n + 2] === 'install') {
      for (const pkg of uvUnpinned(w, n + 3, '==')) out.push({ runner: 'uv tool install', pkg })
    }
  }
  return out
}

/** The command lines of an install: `cmd`, the `one` lines and the `repo` commands after cloning. */
export const installLines = (i: Partial<InstallSpec> | null | undefined): string[] =>
  [...(i?.c || []), ...(i?.all || []), i?.win, i?.mac].filter((x): x is string => typeof x === 'string' && !!x.trim())

/** What a command line downloads: one fixed thing, whatever is newest that day, or nothing (a remote server, a program already here). */
export type LineState = 'pinned' | 'unpinned' | 'none'

/** Installers that are packages themselves and download something else: the argument that fixes what they bring. */
const FETCHERS: Record<string, (args: readonly string[]) => boolean> = {
  skills: (a) => a[0] !== 'add' || /^[\w.-]+\/[\w.-]+#[0-9a-f]{40}$/.test(a.slice(1).find((x) => !x.startsWith('-')) ?? ''),
  img2threejs: (a) => !['install', 'update'].includes(a[0] ?? '') || COMMIT_RE.test(a[a.indexOf('--ref') + 1] ?? ''),
}
const packageName = (spec: string) => spec.replace(/(.)(?:@|==|\[).*$/, '$1')
const SCRIPT_FROM_WEB = /\b(?:curl|wget|irm|iwr|invoke-restmethod|invoke-webrequest)\b/i
/** A folder of the address that is an exact version or a full commit (`/v/v0.19.0`, `/owner/repo/<40 hex>/install.sh`). */
const VERSION_IN_URL = /\/(?:v?\d+\.\d+\.\d+|[0-9a-f]{40})(?=\/|$)/
/** A script taken from the web: fixed only when every address of the command names a version. */
const scriptState = (text: string): LineState => {
  const urls = text.match(/https?:\/\/[^\s"'|;)]+/g) ?? []
  return urls.length && urls.every((u) => VERSION_IN_URL.test(u)) ? 'pinned' : 'unpinned'
}
/** What runs the script of the command before it. */
const SHELLS = new Set(['bash', 'sh', 'zsh', 'iex'])

/** One command, without `&&` or `|`. `programs` holds the ones earlier commands of the item installed at a fixed version. */
function commandState(w: readonly string[], programs: Set<string>, local: Set<'marketplace'>): LineState {
  const at = (...head: string[]) => head.every((x, n) => w[n] === x)
  const all = (specs: readonly string[], ok: (s: string) => boolean): LineState => {
    if (!specs.length || !specs.every(ok)) return 'unpinned'
    for (const s of specs) programs.add(packageName(s).split('/').pop()!)
    return 'pinned'
  }
  if (at('claude', 'mcp', 'add')) {
    const launch = w.indexOf('--')
    const run = launch < 0 ? [] : w.slice(launch + 1)
    return ['npx', 'bunx', 'pnpm', 'uvx'].includes(run[0] ?? '') ? commandState(run, programs, local) : 'none'
  }
  if (at('claude', 'plugin', 'marketplace', 'add')) {
    if (!/^\.{1,2}\//.test(w[4] ?? '')) return 'unpinned'
    local.add('marketplace')
    return 'none'
  }
  if (at('claude', 'plugin', 'install')) return local.has('marketplace') ? 'none' : 'unpinned'
  if (['npx', 'bunx', 'uvx'].includes(w[0]!) || at('pnpm', 'dlx') || at('uv', 'tool', 'install')) {
    if (unpinnedWords(w).length) return 'unpinned'
    if (w[0] === 'uv') return all(w.slice(3).filter((x, n, a) => !x.startsWith('-') && !UV_VALUE_OPTS.has(a[n - 1] ?? '') && !UV_WITH_OPTS.has(a[n - 1] ?? '')).slice(0, 1), () => true)
    const n = w.findIndex((x) => FETCHERS[packageName(x)])
    return n < 0 || FETCHERS[packageName(w[n]!)]!(w.slice(n + 1)) ? 'pinned' : 'unpinned'
  }
  if (w[0] === 'npm' && (w[1] === 'install' || w[1] === 'i')) {
    const specs = w.slice(2).filter((x) => !x.startsWith('-'))
    // With no package named, npm reads the package.json of the folder already cloned.
    return specs.length ? all(specs, npmPinned) : 'none'
  }
  if (at('uv', 'sync')) return 'none'
  return programs.has(w[0] ?? '') ? 'none' : 'unpinned'
}

/**
 * What each install line of an item downloads, in order. A command this does not know counts as `unpinned`: a new way to
 * install says so until it is taught here (`operations/catalog-validation.md` R20).
 */
export function lineStates(i: Partial<InstallSpec> | null | undefined): { line: string; state: LineState }[] {
  const programs = new Set<string>()
  const local = new Set<'marketplace'>()
  if (i?.t === 'open' || i?.t === 'info') return []
  const pip = i?.t === 'pip' ? words(i.pkgs || '').map((line) => ({ line, state: (pypiPinned(line, '==') ? 'pinned' : 'unpinned') as LineState })) : []
  return [
    ...pip,
    ...installLines(i).map((line) => {
      const parts: string[][] = [[]]
      for (const x of words(line)) SEPARATORS.has(x) ? parts.push([]) : parts.at(-1)!.push(x)
      const fromWeb = (p: readonly string[] | undefined) => !!p && SCRIPT_FROM_WEB.test(p.join(' '))
      const states = parts.filter((p) => p.length).map((p, n, a): LineState => {
        if (fromWeb(p)) return scriptState(p.join(' '))
        return SHELLS.has(p[0]!) && fromWeb(a[n - 1]) ? 'none' : commandState(p, programs, local)
      })
      return { line, state: states.includes('unpinned') ? 'unpinned' : states.includes('pinned') ? 'pinned' : ('none' as LineState) }
    }),
  ]
}

/** The kinds of install `unpinnedInstall` knows how to read. */
const KINDS = new Set(['cmd', 'one', 'open', 'info', 'pip', 'repo', 'skilldir', 'agentfile'])

/**
 * The install lines that bring whatever is newest that day, and the clone of a repository other than the item's. A kind of
 * install this does not know counts, unless it names a full `commit` of its own.
 */
export function unpinnedInstall(m: { repo?: unknown; i?: Partial<InstallSpec> | null }): string[] {
  const other = clonesRepo(m.i as InstallSpec) && !(typeof m.i?.url === 'string' && typeof m.repo === 'string' && sameGitHub(m.i.url, m.repo))
  const kind = String(m.i?.t)
  const unknown = !KINDS.has(kind) && !COMMIT_RE.test(String((m.i as { commit?: unknown } | null | undefined)?.commit))
  return [...(unknown ? [kind] : []), ...(other ? [`git clone ${m.i?.url}`] : []), ...lineStates(m.i).filter((x) => x.state === 'unpinned').map((x) => x.line)]
}

/** The install brings the newest version there is that day: an unfixed line, or a clone without an analyzed commit to go to. */
export const installsNewest = (m: Pick<CatalogItem, 'repo' | 'i'> & { security?: unknown }): boolean => unpinnedInstall(m).length > 0 || (clonesRepo(m.i) && !pinnedCommit(m))

/** The exact version of an npm package the item's commands install (`<package>@1.2.3`); null when no command names one. */
export function installedVersionOf(i: Partial<InstallSpec> | null | undefined, pkg: string): string | null {
  const spec = installLines(i).flatMap(words).find((x) => x.startsWith(pkg + '@') && npmPinned(x))
  return spec ? spec.slice(pkg.length + 1) : null
}

type Texts = { run?: unknown; note?: unknown; msg?: unknown; msgWin?: unknown; msgMac?: unknown }

/**
 * The texts that tell the person to run a command (`run`, `note`, `i.msg`, `i.msgWin`, `i.msgMac` and their `en`
 * versions): a package named there needs the exact version too, since the person copies it (`operations/catalog-validation.md` R16).
 */
export const shownTexts = (m: Texts & { i?: Texts | null; en?: Texts | null }): string[] =>
  [m.run, m.note, m.i?.msg, m.i?.msgWin, m.i?.msgMac, m.en?.run, m.en?.note, m.en?.msg, m.en?.msgWin, m.en?.msgMac].filter((x): x is string => typeof x === 'string' && !!x.trim())

const sameGitHub = (url: string, repo: string) => {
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
