// What a command line runs (core/team-policy.md R21, core/analyze-outside-item.md R5): the npm and PyPI packages, the
// repositories and the addresses behind `npx`, `npm exec`, `pnpm dlx`, `yarn dlx`, `bunx`, `uvx`, `uv tool run`, `pipx run`,
// a shell or our own sandbox. The only reader of these commands: the analysis, the exact versions (`pinning.ts`) and the
// team policy all ask it, so what one of them judges is what the other shows. Pure: nothing runs and nothing is read.
import { githubRepoOf } from './github-repo.ts'

/** A package as the command writes it. `sep`: what comes before its version (`@` in npm and `uvx pkg@1`, `==` in `--from`). */
export interface PackageSpec {
  eco: 'npm' | 'PyPI'
  spec: string
  sep: '@' | '=='
}

/** One use of a package runner. */
export interface RunnerCall {
  /** `npx`, `npm exec`, `bunx`, `pnpm dlx`, `yarn dlx`, `uvx`, `uv tool run`, `uv tool install`, `uv run` or `pipx run`. */
  runner: string
  /** Everything it downloads, also the extra packages; `spec` is empty when the line names none. */
  packages: PackageSpec[]
  /** What goes to the program. */
  args: string[]
  /** A shell text it runs (`npx -c "..."`). */
  call: string | null
}

/** The words of a command line; a quoted text is one word, without the quotes. */
export const words = (line: string): string[] => [...line.matchAll(/"[^"]*"|'[^']*'|\S+/g)].map((m) => m[0].replace(/^(["'])(.*)\1$/, '$2'))

export const SEPARATORS = new Set(['&&', '||', ';', '|', '&'])

/** The words of a shell text: quotes may be in the middle of a word, and the signs between commands are words of their own. */
export function shellWords(text: string): string[] {
  const out: string[] = []
  let cur = ''
  let has = false
  let quote = ''
  const end = () => {
    if (has || cur) out.push(cur)
    cur = ''
    has = false
  }
  for (let n = 0; n < text.length; n++) {
    const ch = text[n]!
    if (quote) {
      if (ch === quote) quote = ''
      else cur += ch
    // One that never closes is an apostrophe of the text.
    } else if ((ch === '"' || ch === "'") && text.includes(ch, n + 1)) {
      quote = ch
      has = true
    } else if (ch === '\n' || ch === '\r' || ch === ';' || ch === '&' || ch === '|' || ch === '(' || ch === ')' || ch === '`') {
      end()
      if (out.length && out.at(-1) !== ';') out.push(';')
    } else if (/\s/.test(ch)) end()
    else cur += ch
  }
  end()
  return out
}

/** The program a word names: the last part of its path, in lower case, without the extension Windows gives it. */
export const programName = (word: string): string => (word.split(/[\\/]/).pop() ?? '').toLowerCase().replace(/\.(?:cmd|exe|bat|ps1)$/, '')

const NPM_PACKAGE_OPTS = new Set(['-p', '--package'])
/** The options of npm, pnpm, yarn and bun that take a value in the next word. */
const NPM_VALUE_OPTS = new Set([
  '-c', '--call', '-C', '--dir', '--prefix', '--cwd', '-w', '--workspace', '--filter', '-F', '--registry', '--cache', '--cache-dir', '--userconfig', '--globalconfig', '--node-options', '--script-shell',
  '--loglevel', '--reporter', '--scope', '--tag', '--before', '--min-release-age', '--proxy', '--https-proxy', '--noproxy', '--cafile', '--ca', '--cert', '--key', '--user-agent', '--otp', '--auth-type',
  '--fetch-timeout', '--fetch-retries', '--fetch-retry-factor', '--fetch-retry-maxtimeout', '--fetch-retry-mintimeout', '--maxsockets', '--location', '-L', '--omit', '--include', '--install-strategy', '--cpu', '--os', '--libc',
  '--local-address', '--logs-dir', '--logs-max', '--git', '--node-gyp', '--heading', '--umask', '--allow-build', '--config', '--store-dir',
])
const UV_VALUE_OPTS = new Set([
  '--python', '-p', '--with-requirements', '--index', '--index-url', '-i', '--extra-index-url', '--default-index', '--constraints', '-c', '--overrides', '--find-links', '-f', '--build-constraints', '-b', '--env-file',
  '--index-strategy', '--keyring-provider', '--resolution', '--prerelease', '--fork-strategy', '--config-setting', '-C', '--exclude-newer', '--link-mode', '--refresh-package', '--reinstall-package', '-P', '--upgrade-package',
  '--no-build-package', '--no-binary-package', '--cache-dir', '--color', '--directory', '--project', '--config-file', '--allow-insecure-host', '--python-platform', '--torch-backend', '--group', '--extra', '--only-group', '--no-group', '--package',
])
/** The extra packages uv downloads with the tool; a comma separates several. */
const UV_WITH_OPTS = new Set(['--with', '-w', '--with-editable'])
const PIPX_VALUE_OPTS = new Set(['--python', '--index-url', '-i', '--pip-args', '--fetch-missing-python', '--backend'])

interface Options {
  /** Options whose value is a package. */
  pkg: ReadonlySet<string>
  value: ReadonlySet<string>
}

/** Reads the options from `from` on: each one with its value, up to the first word that is not one (`at`; the end when there is none). */
function readOptions(w: readonly string[], from: number, { pkg, value }: Options): { found: { name: string; value: string }[]; at: number } {
  const found: { name: string; value: string }[] = []
  let n = from
  for (; n < w.length; n++) {
    const t = w[n]!
    if (SEPARATORS.has(t)) return { found, at: w.length }
    if (t === '--') continue
    if (!t.startsWith('-') || t === '-') break
    const eq = t.indexOf('=')
    const name = eq > 0 ? t.slice(0, eq) : t
    if (eq > 0) found.push({ name, value: t.slice(eq + 1) })
    else if (pkg.has(name) || value.has(name)) found.push({ name, value: w[++n] ?? '' })
    // A yes or no option may have its value written apart (`--yes true`).
    else if (/^(?:true|false)$/.test(w[n + 1] ?? '')) n++
  }
  return { found, at: n }
}

/** What follows, up to a sign between commands. */
function rest(w: readonly string[], from: number): string[] {
  const cut = w.findIndex((t, n) => n >= from && SEPARATORS.has(t))
  return w.slice(from, cut < 0 ? undefined : cut)
}

function npmCall(runner: string, w: readonly string[], from: number, options: Options = { pkg: NPM_PACKAGE_OPTS, value: NPM_VALUE_OPTS }): RunnerCall {
  const { found, at } = readOptions(w, from, options)
  const specs = found.filter((o) => NPM_PACKAGE_OPTS.has(o.name)).map((o) => o.value)
  const call = found.find((o) => o.name === '-c' || o.name === '--call')?.value ?? null
  const main = at < w.length ? w[at]! : null
  // With --package, the first word is the command to run, not a package.
  if (!specs.length && (main !== null || call === null)) specs.push(main ?? '')
  return { runner, packages: specs.map((spec) => ({ eco: 'npm', spec, sep: '@' })), args: rest(w, at + 1), call }
}

function uvCall(runner: string, w: readonly string[], from: number, sep: '@' | '=='): RunnerCall {
  const { found, at } = readOptions(w, from, { pkg: new Set(['--from', ...UV_WITH_OPTS]), value: UV_VALUE_OPTS })
  const install = runner === 'uv tool install'
  // `uv tool install` takes options after the package too.
  const more = install ? readOptions(w, at + 1, { pkg: UV_WITH_OPTS, value: UV_VALUE_OPTS }).found : []
  const source = found.find((o) => o.name === '--from')?.value
  const extra = [...found, ...more].filter((o) => UV_WITH_OPTS.has(o.name)).flatMap((o) => o.value.split(',').map((x) => x.trim()).filter(Boolean))
  const main: PackageSpec[] = source !== undefined ? [{ eco: 'PyPI', spec: source, sep: '==' }] : runner === 'uv run' ? [] : [{ eco: 'PyPI', spec: w[at] ?? '', sep }]
  return { runner, packages: [...main, ...extra.map((spec): PackageSpec => ({ eco: 'PyPI', spec, sep: '==' }))], args: rest(w, runner === 'uv run' ? at : at + 1), call: null }
}

/** The runner that starts at word `n`, or null. */
export function runnerAt(w: readonly string[], n: number): RunnerCall | null {
  const program = programName(w[n] ?? '')
  if (program === 'npx' || program === 'bunx' || program === 'pnpx') return npmCall(program, w, n + 1)
  if (program === 'uvx') return uvCall('uvx', w, n + 1, '@')
  /** The word of a subcommand, after the program's own options. */
  const sub = (from: number, value: ReadonlySet<string>) => readOptions(w, from, { pkg: new Set(), value }).at
  if (program === 'npm' || program === 'pnpm' || program === 'yarn' || program === 'bun') {
    const at = sub(n + 1, NPM_VALUE_OPTS)
    const name = w[at] ?? ''
    if (program === 'npm' && (name === 'exec' || name === 'x')) {
      // Here `-p` is npm's `--parseable`, with no value; only `npx` reads it as a package.
      return npmCall('npm exec', w, at + 1, { pkg: new Set(['--package']), value: NPM_VALUE_OPTS })
    }
    if ((program === 'pnpm' || program === 'yarn') && name === 'dlx') return npmCall(`${program} dlx`, w, at + 1)
    return program === 'bun' && name === 'x' ? npmCall('bunx', w, at + 1) : null
  }
  if (program === 'uv') {
    const at = sub(n + 1, UV_VALUE_OPTS)
    if (w[at] === 'tool' && w[at + 1] === 'run') return uvCall('uv tool run', w, at + 2, '@')
    if (w[at] === 'tool' && w[at + 1] === 'install') return uvCall('uv tool install', w, at + 2, '==')
    if (w[at] === 'run') {
      const call = uvCall('uv run', w, at + 1, '==')
      return call.packages.length ? call : null
    }
    return null
  }
  if (program === 'pipx' && w[n + 1] === 'run') {
    const { found, at } = readOptions(w, n + 2, { pkg: new Set(['--spec', '--with']), value: PIPX_VALUE_OPTS })
    const spec = found.find((o) => o.name === '--spec')?.value ?? w[at] ?? ''
    const extra = found.filter((o) => o.name === '--with').map((o) => o.value)
    return { runner: 'pipx run', packages: [spec, ...extra].map((x) => ({ eco: 'PyPI', spec: x, sep: '==' })), args: rest(w, at + 1), call: null }
  }
  return null
}

export interface RunPackage {
  eco: 'npm' | 'PyPI'
  /** The name in the registry, in lower case; a PyPI one with `-` for `_` and `.`, as the registry compares them. */
  name: string
  /** The name as written. */
  written: string
  /** What was asked after the name: a version or a tag; null without one, or with a PyPI comparison. */
  version: string | null
}

const NPM_NAME = '(?:@[\\w.~-]+/)?[A-Za-z0-9_~][\\w.~-]*'
const NPM_SPEC = new RegExp(`^(${NPM_NAME})(?:@(.*))?$`)
const PYPI_SPEC = /^([A-Za-z0-9](?:[\w.-]*[A-Za-z0-9])?)\s*(?:\[[^\]]*\])?\s*(?:(===?|[<>~!]=?|@)\s*(.*))?$/
const SOURCE = /^(?:git\+|git:|git@|github:|gitlab:|bitbucket:|gist:|https?:|ssh:|file:|link:|\.{0,2}[\\/]|~[\\/]|[A-Za-z]:[\\/])/

/** `owner/repo` on GitHub of a source, in lower case, or null. */
function repoOf(s: string, eco: PackageSpec['eco']): string | null {
  // To uv, `a/b` is a folder.
  const short = eco === 'npm' && /^(?:github:)?([\w-]+\/[\w.-]+?)(?:\.git)?(?:#.*)?$/.exec(s)
  if (short) return short[1]!.toLowerCase()
  const at = /^(?:git\+)?(?:https?|ssh|git):\/\/(?:[^@/]*@)?(?:www\.|codeload\.|api\.)?github\.com(?::\d+)?\/(?:repos\/)?([\w-]+)\/([\w.-]+)/i.exec(s) ?? /^(?:git\+ssh:\/\/)?git@github\.com[:/]([\w-]+)\/([\w.-]+)/i.exec(s)
  if (at) return `${at[1]}/${at[2]!.replace(/\.git$/i, '')}`.toLowerCase()
  return githubRepoOf(s)?.toLowerCase() ?? null
}

/** A package of a command: its name in the registry, the repository it comes from, or neither (a folder, another host). */
export function readSpec({ eco, spec }: Pick<PackageSpec, 'eco' | 'spec'>): { pkg?: RunPackage; repo?: string } {
  const s = spec.trim()
  if (eco === 'npm') {
    // `any-name@npm:real@1.0.0`: npm downloads the real one.
    const alias = /^(?:@?[^@]+@)?npm:(.+)$/.exec(s)
    if (alias) return readSpec({ eco, spec: alias[1]! })
    const tarball = /^https?:\/\/registry\.(?:npmjs\.org|yarnpkg\.com)\/((?:@[^/]+(?:\/|%2f))?[^/]+)\/-\//i.exec(s)
    if (tarball) return readSpec({ eco, spec: tarball[1]!.replace(/%2f/i, '/') })
    // `name@github:owner/repo` and `name@https://...`: the source is what counts.
    const from = new RegExp(`^${NPM_NAME}@(.+)$`).exec(s)?.[1]
    if (from && (SOURCE.test(from) || /^[\w-]+\/[\w.-]+/.test(from))) return readSpec({ eco, spec: from })
    const named = SOURCE.test(s) ? null : NPM_SPEC.exec(s)
    if (named) return { pkg: { eco, name: named[1]!.toLowerCase(), written: named[1]!, version: named[2] || null } }
  } else {
    const named = SOURCE.test(s) ? null : PYPI_SPEC.exec(s)
    // `name @ git+https://...`: the source is what counts.
    if (named?.[2] === '@' && SOURCE.test(named[3]!)) return readSpec({ eco, spec: named[3]! })
    if (named) return { pkg: { eco, name: named[1]!.toLowerCase().replace(/[-_.]+/g, '-'), written: named[1]!, version: (/^(?:===?|@)$/.test(named[2] ?? '') && named[3]!.trim()) || null } }
  }
  // `./folder/x` is not `owner/repo`.
  const repo = /^(?:file:|link:|\.{0,2}[\\/]|~[\\/]|[A-Za-z]:[\\/])/.test(s) ? null : repoOf(s, eco)
  return repo ? { repo } : {}
}

/** The shells whose next text, after an option that ends in `c`, is a command line. */
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'ash', 'fish'])
/** Programs that start the command after them, with the options that take a value. */
const LAUNCHERS: Record<string, ReadonlySet<string>> = {
  sudo: new Set(['-u', '--user', '-g', '--group', '-h', '--host', '-p', '--prompt']),
  doas: new Set(['-u']),
  env: new Set(['-u', '--unset', '-C', '--chdir']),
  nohup: new Set(),
  exec: new Set(['-a']),
  command: new Set(),
  setsid: new Set(),
  time: new Set(['-o', '-f']),
  nice: new Set(['-n']),
  start: new Set(),
}
const ASSIGNMENT = /^[A-Za-z_]\w*=/
const MAX_DEPTH = 8

/** A word that holds a whole command line, not the path of a program with a space in it. */
const isLine = (word: string) => /\s/.test(word) && !/^(?:npx|npm|pnpm|pnpx|yarn|bunx?|uvx?|pipx|node|cmd|powershell|pwsh)$/.test(programName(word)) && !/^(?:[A-Za-z]:)?[\\/][^"']*\.(?:exe|cmd|bat|ps1)$/i.test(word)

/**
 * The commands behind the ones that only start another: a shell (`sh -c`, `cmd /c`, `powershell -Command`), `env`, `sudo` and
 * the like, `node .../npx-cli.js` and our own `sandbox ... --`. Each one is a list of words that starts with its program.
 */
export function simpleCommands(command: readonly string[], depth = 0): string[][] {
  if (depth > MAX_DEPTH || !command.length) return []
  const cut = command.findIndex((t) => SEPARATORS.has(t))
  if (cut >= 0) return [...simpleCommands(command.slice(0, cut), depth), ...simpleCommands(command.slice(cut + 1), depth + 1)]
  const next = (w: readonly string[]) => simpleCommands(w, depth + 1)
  const text = (w: readonly string[]) => next(w.length === 1 || isLine(w[0] ?? '') ? shellWords(w.join(' ')) : w)
  const w = command
  if (isLine(w[0]!)) return next([...shellWords(w[0]!), ...w.slice(1)])
  if (ASSIGNMENT.test(w[0]!)) return next(w.slice(1))
  const program = programName(w[0]!)
  if (SHELLS.has(program)) {
    const at = w.findIndex((t, n) => n > 0 && /^-[a-z]*c$/i.test(t))
    if (at > 0) return next(shellWords(w[at + 1] ?? ''))
  } else if (program === 'cmd') {
    const at = w.findIndex((t, n) => n > 0 && /^\/[ckr]$/i.test(t))
    if (at > 0) return text(w.slice(at + 1))
  } else if (program === 'powershell' || program === 'pwsh') {
    const at = w.findIndex((t, n) => n > 0 && /^[-/]c(?:o(?:m(?:m(?:a(?:n(?:d)?)?)?)?)?)?$/i.test(t))
    if (at > 0) return next(shellWords(w.slice(at + 1).join(' ').replace(/^\s*&\s*/, '')))
  } else if (Object.hasOwn(LAUNCHERS, program)) {
    let n = 1
    for (; n < w.length; n++) {
      const t = w[n]!
      if (program === 'env' && (t === '-S' || t === '--split-string')) return next([...shellWords(w[n + 1] ?? ''), ...w.slice(n + 2)])
      if (LAUNCHERS[program]!.has(t)) n++
      else if (program === 'start' && t.startsWith('/')) continue
      else if (!t.startsWith('-') && !(program === 'env' && ASSIGNMENT.test(t))) break
    }
    return next(w.slice(n))
  } else if (program === 'node') {
    const script = programName(w[1] ?? '')
    if (script === 'npx-cli.js') return next(['npx', ...w.slice(2)])
    if (script === 'npm-cli.js') return next(['npm', ...w.slice(2)])
  } else if (/^python[\d.]*$|^py$/.test(program) && w[1] === '-m' && /^(?:uv|pipx)$/.test(w[2] ?? '')) return next(w.slice(2))
  const inner = w.indexOf('--')
  const runner = runnerAt(w, 0)
  const sandbox = (args: readonly string[]) => args[0] === 'sandbox' && inner > 0
  if ((program === 'specialist-agent' && sandbox(w.slice(1))) || (runner?.packages.some((p) => readSpec(p).pkg?.name === 'specialist-agent') && sandbox(runner.args))) return next(w.slice(inner + 1))
  return [[...w], ...(runner?.call ? next(shellWords(runner.call)) : [])]
}

export interface CommandRuns {
  packages: RunPackage[]
  /** `owner/repo` on GitHub, in lower case. */
  repos: string[]
  /** The addresses a bridge connects to (`npx mcp-remote https://...`). */
  urls: string[]
  /** The commands of no package runner: the program's name first, then its arguments. */
  programs: string[][]
}

/** The packages whose only work is to connect to the address they get. */
const BRIDGES = new Set(['mcp-remote', 'mcp-proxy', 'supergateway'])

/** Everything a command runs, read by its words (a program and its arguments, as an AI starts them). */
export function commandRuns(command: readonly string[]): CommandRuns {
  const out: CommandRuns = { packages: [], repos: [], urls: [], programs: [] }
  for (const w of simpleCommands(command)) {
    const call = runnerAt(w, 0)
    if (!call) {
      out.programs.push([programName(w[0]!), ...w.slice(1)])
      continue
    }
    for (const spec of call.packages) {
      const { pkg, repo } = readSpec(spec)
      if (pkg) out.packages.push(pkg)
      if (repo) out.repos.push(repo)
      if (pkg && BRIDGES.has(pkg.name)) out.urls.push(...call.args.filter((x) => /^https?:\/\//i.test(x)))
    }
  }
  return out
}

/**
 * Every use of a runner inside a text, wherever it is (a file's command, a line with several): what the analysis and the
 * check of exact versions read. A quoted command inside the line (`bash -c "npx foo"`) counts too.
 */
export function runnerCalls(w: readonly string[], depth = 0): RunnerCall[] {
  const out: RunnerCall[] = []
  if (depth > MAX_DEPTH) return out
  for (let n = 0; n < w.length; n++) {
    if (isLine(w[n]!)) out.push(...runnerCalls(shellWords(w[n]!), depth + 1))
    else {
      const call = runnerAt(w, n)
      if (call) out.push(call)
    }
  }
  return out
}
