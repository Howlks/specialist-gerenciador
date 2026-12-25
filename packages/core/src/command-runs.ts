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
  /** `npx`, `npm exec`, `bunx`, `pnpm dlx`, `yarn dlx`, `deno run`, `deno x`, `uvx`, `uv tool run`, `uv tool install`, `uv run` or `pipx run`. */
  runner: string
  /** Everything it downloads, also the extra packages; `spec` is empty when the line names none. */
  packages: PackageSpec[]
  /** How many of the last packages only come along with what runs (`uvx --with x tool`). */
  along: number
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
  '--python-preference', '--python-fetch', '--index-strategy', '--keyring-provider', '--resolution', '--prerelease', '--fork-strategy', '--config-setting', '-C', '--exclude-newer', '--link-mode', '--refresh-package', '--reinstall-package', '-P', '--upgrade-package',
  '--no-build-package', '--no-binary-package', '--cache-dir', '--color', '--directory', '--project', '--config-file', '--allow-insecure-host', '--python-platform', '--torch-backend', '--group', '--extra', '--only-group', '--no-group', '--package',
])
/** The extra packages uv downloads with the tool; a comma separates several. */
const UV_WITH_OPTS = new Set(['--with', '-w', '--with-editable'])
const DENO_VALUE_OPTS = new Set(['-c', '--config', '--import-map', '--env-file', '-L', '--log-level', '--location', '--seed', '--cert', '--ext', '--preload', '--require', '--lock'])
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

/** `before`: the packages named before the subcommand (`pnpm --package=x dlx y`). */
function npmCall(runner: string, w: readonly string[], from: number, options: Options = { pkg: NPM_PACKAGE_OPTS, value: NPM_VALUE_OPTS }, before: readonly string[] = []): RunnerCall {
  const { found, at } = readOptions(w, from, options)
  const specs = [...before, ...found.filter((o) => NPM_PACKAGE_OPTS.has(o.name)).map((o) => o.value)]
  const call = found.find((o) => o.name === '-c' || o.name === '--call')?.value ?? null
  const main = at < w.length ? w[at]! : null
  // With --package, the first word is the command to run, not a package.
  if (!specs.length && (main !== null || call === null)) specs.push(main ?? '')
  return { runner, packages: specs.map((spec) => ({ eco: 'npm', spec, sep: '@' })), along: 0, args: rest(w, at + 1), call }
}

const PYTHON = /^(?:python[\d.]*w?|py)$/
const PYTHON_FILE = /\.pyw?$/i

function uvCall(runner: string, w: readonly string[], from: number, sep: '@' | '=='): RunnerCall {
  const { found, at } = readOptions(w, from, { pkg: new Set(['--from', ...UV_WITH_OPTS]), value: UV_VALUE_OPTS })
  const install = runner === 'uv tool install'
  // `uv tool install` takes options after the package too.
  const more = install ? readOptions(w, at + 1, { pkg: UV_WITH_OPTS, value: UV_VALUE_OPTS }).found : []
  const source = found.find((o) => o.name === '--from')?.value
  const extra = [...found, ...more].filter((o) => UV_WITH_OPTS.has(o.name)).flatMap((o) => o.value.split(',').map((x) => x.trim()).filter(Boolean))
  const main: PackageSpec[] = source !== undefined ? [{ eco: 'PyPI', spec: source, sep: '==' }] : runner === 'uv run' ? [] : [{ eco: 'PyPI', spec: w[at] ?? '', sep }]
  const args = rest(w, runner === 'uv run' ? at : at + 1)
  // With python or, in `uv run`, a program's name, what runs may be in the extra package; with a file of the person, it is the file.
  const started = runner === 'uv run' ? args : [w[at] ?? '', ...args]
  const python = PYTHON.test(programName(started[0] ?? ''))
  const alone = python ? started.slice(1).some((x) => PYTHON_FILE.test(x)) : runner !== 'uv run' || source !== undefined || PYTHON_FILE.test(started[0] ?? '')
  return { runner, packages: [...main, ...extra.map((spec): PackageSpec => ({ eco: 'PyPI', spec, sep: '==' }))], along: alone ? extra.length : 0, args, call: null }
}

/**
 * `deno run npm:<package>` and `deno x <package>`. The program inside the package (`npm:pkg@1/bin`) is not part of its name. Null for
 * a file, an address or a JSR package.
 */
function denoCall(w: readonly string[], from: number): RunnerCall | null {
  const sub = /^(?:run|x)$/.test(w[from] ?? '') ? w[from]! : null
  const { found, at } = readOptions(w, sub ? from + 1 : from, { pkg: sub === 'x' ? NPM_PACKAGE_OPTS : new Set(), value: DENO_VALUE_OPTS })
  const named = found.filter((o) => sub === 'x' && NPM_PACKAGE_OPTS.has(o.name)).map((o) => o.value)
  const specs = (named.length ? named : [w[at] ?? '']).flatMap((x) => {
    const spec = /^npm:\/?((?:@[^/]+\/)?[^/]+)/.exec(x)?.[1] ?? (sub === 'x' && !/^[a-z]+:|^[./\\]/i.test(x) ? x : '')
    return spec ? [spec] : []
  })
  return specs.length ? { runner: `deno ${sub ?? 'run'}`, packages: specs.map((spec) => ({ eco: 'npm', spec, sep: '@' })), along: 0, args: rest(w, at + 1), call: null } : null
}

/** The runner that starts at word `n`, or null. */
export function runnerAt(w: readonly string[], n: number): RunnerCall | null {
  const program = programName(w[n] ?? '')
  if (program === 'npx' || program === 'bunx' || program === 'pnpx') return npmCall(program, w, n + 1)
  if (program === 'uvx') return uvCall('uvx', w, n + 1, '@')
  if (program === 'deno') return denoCall(w, n + 1)
  /** The word of a subcommand, after the program's own options. */
  const sub = (from: number, value: ReadonlySet<string>) => readOptions(w, from, { pkg: new Set(), value }).at
  if (program === 'npm' || program === 'pnpm' || program === 'yarn' || program === 'bun') {
    const { at, found } = readOptions(w, n + 1, { pkg: new Set(['--package']), value: NPM_VALUE_OPTS })
    const before = found.filter((o) => o.name === '--package').map((o) => o.value)
    const name = w[at] ?? ''
    if (program === 'npm' && (name === 'exec' || name === 'x')) {
      // Here `-p` is npm's `--parseable`, with no value; only `npx` reads it as a package.
      return npmCall('npm exec', w, at + 1, { pkg: new Set(['--package']), value: NPM_VALUE_OPTS }, before)
    }
    if ((program === 'pnpm' || program === 'yarn') && name === 'dlx') return npmCall(`${program} dlx`, w, at + 1, undefined, before)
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
    return { runner: 'pipx run', packages: [spec, ...extra].map((x) => ({ eco: 'PyPI', spec: x, sep: '==' })), along: extra.length, args: rest(w, at + 1), call: null }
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
  call: new Set(),
  busybox: new Set(),
  arch: new Set(),
  caffeinate: new Set(['-t', '-w']),
  stdbuf: new Set(['-i', '-o', '-e']),
  timeout: new Set(['-k', '--kill-after', '-s', '--signal']),
  wsl: new Set(['-d', '--distribution', '--distribution-id', '-u', '--user', '--cd', '--shell-type']),
}
/** Words of a shell that come before a command. */
const SHELL_WORDS = new Set(['{', '!', 'if', 'then', 'else', 'elif', 'while', 'until', 'do'])
const SHELL_VALUE_OPTS = new Set(['-o', '+o', '-O', '+O', '--rcfile', '--init-file'])
/** The options of PowerShell with no value, whole or cut short. */
const POWERSHELL_FLAGS = /^[-/](?:nop\w*|nol\w*|noni\w*|noe\w*|sta|mta|l|login|i|interactive)$/i
/** The options of node that take the next word. */
const NODE_VALUE_OPTS = new Set(['-r', '--require', '--import', '--loader', '--experimental-loader', '-C', '--conditions', '--title', '--env-file'])
const ASSIGNMENT = /^[A-Za-z_]\w*=/
const MAX_DEPTH = 8

/** What `bun run`, `pnpm exec`, `yarn exec` and `uv run` start: a program they find, not a package they download. Null for anything else. */
function startedBy(w: readonly string[]): string[] | null {
  const program = programName(w[0]!)
  const [names, value] = program === 'uv' ? [['run'], UV_VALUE_OPTS] : program === 'bun' ? [['run'], NPM_VALUE_OPTS] : program === 'pnpm' || program === 'yarn' ? [['exec'], NPM_VALUE_OPTS] : [[], NPM_VALUE_OPTS]
  const at = names.length ? readOptions(w, 1, { pkg: new Set(), value }).at : w.length
  if (!names.includes(w[at] ?? '')) return null
  const inner = rest(w, readOptions(w, at + 1, { pkg: program === 'uv' ? new Set(['--from', ...UV_WITH_OPTS]) : new Set(), value }).at)
  return inner.length ? inner : null
}

const CONTAINERS = /^(?:docker|podman|nerdctl)$/
/** The options of `docker run` with no value; every other one takes the next word, unless it comes with `=`. */
const CONTAINER_FLAGS = new Set([
  '--detach', '--init', '--interactive', '--tty', '--privileged', '--publish-all', '--quiet', '--read-only', '--rm', '--rmi', '--replace', '--no-healthcheck', '--no-hostname', '--no-hosts', '--oom-kill-disable', '--sig-proxy',
  '--disable-content-trust', '--env-host', '--http-proxy', '--tls-verify', '--tls', '--tlsverify', '--debug', '--help', '--use-api-socket',
])
const CONTAINER_LETTERS = 'ditPqD'

/** The first word from `from` on that is not an option of docker, and the value of `--entrypoint`. */
function containerOptions(w: readonly string[], from: number): { at: number; entrypoint: string | null } {
  let entrypoint: string | null = null
  let n = from
  for (; n < w.length && w[n]!.startsWith('-'); n++) {
    const t = w[n]!
    if (t === '--') return { at: n + 1, entrypoint }
    if (t.startsWith('--')) {
      const eq = t.indexOf('=')
      if (eq < 0 && CONTAINER_FLAGS.has(t)) continue
      const value = eq < 0 ? w[++n] : t.slice(eq + 1)
      if (t === '--entrypoint' || t.startsWith('--entrypoint=')) entrypoint = value || null
      continue
    }
    // `-it` is two; in `-p80:80` the value comes together.
    const letters = [...t.slice(1)]
    const value = letters.findIndex((x) => !CONTAINER_LETTERS.includes(x))
    if (value === letters.length - 1) n++
  }
  return { at: n, entrypoint }
}

/** The image of a `docker run` or `docker create` and what runs in it, when the line says it; null for any other command. */
export function containerRun(w: readonly string[]): { image: string; command: string[] } | null {
  if (!CONTAINERS.test(programName(w[0] ?? ''))) return null
  let { at } = containerOptions(w, 1)
  if (w[at] === 'container') at++
  if (w[at] !== 'run' && w[at] !== 'create') return null
  const options = containerOptions(w, at + 1)
  const image = imageName(w[options.at] ?? '')
  return image ? { image, command: [...(options.entrypoint ? [options.entrypoint] : []), ...rest(w, options.at + 1)] } : null
}

/** An image as the registries compare it: without the tag, the digest and Docker Hub's own address. Empty when it is not one. */
export function imageName(written: string): string {
  const name = written.trim().toLowerCase().replace(/^docker:\/\//, '').replace(/^([^/]+):443\//, '$1/').replace(/@sha256:[0-9a-f]*$/, '').replace(/:[\w.-]*$/, '').replace(/^(?:(?:index|registry-1|registry)\.)?docker\.io\//, '').replace(/^library\//, '')
  return /^[a-z0-9][\w.:-]*(?:\/[\w.-]+)*$/.test(name) ? name : ''
}

/** Where the script is in a `node` command: the first word that is not an option. */
function nodeScript(w: readonly string[]): number {
  let n = 1
  while (n < w.length && w[n]!.startsWith('-')) n += NODE_VALUE_OPTS.has(w[n]!) ? 2 : 1
  return n
}

/** The npm package a `node` command starts from its own folder (`node .../node_modules/@a/b/dist/x.js`), or null. */
function packageFolder(w: readonly string[]): string | null {
  if (programName(w[0] ?? '') !== 'node') return null
  return /^.*[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(w[nodeScript(w)] ?? '')?.[1]?.replace('\\', '/') ?? null
}

/** Whether the words start with something that runs another thing by its name: a runner, a container or a shell. */
const startsAnother = (w: readonly string[]) => !!runnerAt(w, 0)?.packages.some((p) => p.spec) || !!containerRun(w) || /^(?:cmd|powershell|pwsh)$/.test(programName(w[0] ?? '')) || SHELLS.has(programName(w[0] ?? ''))

/** A word that holds a whole command line, not the path of a program with a space in it. */
const isLine = (word: string) => /\s/.test(word) && !/^(?:npx|npm|pnpm|pnpx|yarn|bunx?|uvx?|pipx|node|cmd|powershell|pwsh)$/.test(programName(word)) && !/^(?:[A-Za-z]:)?[\\/][^"']*\.(?:exe|cmd|bat|ps1)$/i.test(word)

/**
 * The commands behind the ones that only start another: a shell (`sh -c`, `cmd /c`, `powershell -Command`), `env`, `sudo` and
 * the like, `node .../npx-cli.js` and our own `sandbox ... --`. Each one is a list of words that starts with its program.
 */
export function simpleCommands(command: readonly string[], depth = 0): string[][] {
  if (depth > MAX_DEPTH || !command.length) return []
  if (command.some((t) => SEPARATORS.has(t))) {
    const parts: string[][] = [[]]
    for (const t of command) {
      if (SEPARATORS.has(t)) parts.push([])
      else parts.at(-1)!.push(t)
    }
    return parts.flatMap((p) => simpleCommands(p, depth))
  }
  const next = (w: readonly string[]) => simpleCommands(w, depth + 1)
  const text = (w: readonly string[]) => next(w.length === 1 || isLine(w[0] ?? '') ? shellWords(w.join(' ')) : w)
  const w = command
  if (isLine(w[0]!)) return next([...shellWords(w[0]!), ...w.slice(1)])
  if (ASSIGNMENT.test(w[0]!) || SHELL_WORDS.has(w[0]!)) return next(w.slice(1))
  const program = programName(w[0]!)
  if (SHELLS.has(program)) {
    // After a script file, a `-c` is the script's.
    let at = 1
    while (at < w.length && /^[-+]./.test(w[at]!) && !/^-[a-z]*c$/i.test(w[at]!)) at += SHELL_VALUE_OPTS.has(w[at]!) ? 2 : 1
    if (/^-[a-z]*c$/i.test(w[at] ?? '')) {
      const given = w.slice(at + 2)
      // `sh -c 'exec "$@"' _ npx x`: what comes after the text is what it calls `$0`, `$1`...
      return next(shellWords(w[at + 1] ?? '').flatMap((t) => (t === '$@' || t === '$*' ? given.slice(1) : /^\$(?:\d|\{\d+\})$/.test(t) ? (given[Number(t.replace(/\D/g, ''))] ?? []) : t)))
    }
  } else if (program === 'cmd') {
    const at = w.findIndex((t, n) => n > 0 && /^\/[ckr]$/i.test(t))
    // `n^px`: the sign only takes away the meaning of the next letter.
    if (at > 0) return text(w.slice(at + 1).map((t) => t.replace(/\^(.)/g, '$1')))
  } else if (program === 'powershell' || program === 'pwsh') {
    const isCommand = (t: string) => /^[-/]c(?:o(?:m(?:m(?:a(?:n(?:d)?)?)?)?)?)?$/i.test(t)
    let at = 1
    while (at < w.length && /^[-/]./.test(w[at]!) && !isCommand(w[at]!)) {
      if (/^[-/]f(?:i(?:l(?:e)?)?)?$/i.test(w[at]!)) return [[...w]]
      at += POWERSHELL_FLAGS.test(w[at]!) || /^-/.test(w[at + 1] ?? '') ? 1 : 2
    }
    // With no option, the text is a command to Windows PowerShell and a file to `pwsh`.
    const from = isCommand(w[at] ?? '') ? at + 1 : program === 'powershell' ? at : w.length
    if (from < w.length) return next(shellWords(w.slice(from).join(' ').replace(/^\s*&\s*/, '')))
  } else if (Object.hasOwn(LAUNCHERS, program)) {
    let n = 1
    for (; n < w.length; n++) {
      const t = w[n]!
      const split = program === 'env' ? /^(?:-[iv0]*S|--split-string(?:=|$))(.*)$/s.exec(t) : null
      if (split) return next([...shellWords(split[1] || (w[n + 1] ?? '')), ...w.slice(split[1] ? n + 1 : n + 2)])
      if (LAUNCHERS[program]!.has(t)) n++
      else if ((program === 'start' && t.startsWith('/')) || (program === 'wsl' && t === '~')) continue
      else if (!t.startsWith('-') && !(program === 'env' && ASSIGNMENT.test(t))) break
    }
    // The first word of `timeout` is the time.
    return next(w.slice(program === 'timeout' ? n + 1 : n))
  } else if (program === 'corepack') {
    const n = w.findIndex((t, k) => k > 0 && !t.startsWith('-'))
    // `corepack pnpm@9.1.0 dlx x`.
    if (n > 0) return next([w[n]!.replace(/(.)@.*$/, '$1'), ...w.slice(n + 1)])
  } else if (program === 'node') {
    const at = nodeScript(w)
    const script = programName(w[at] ?? '')
    if (script === 'npx-cli.js') return next(['npx', ...w.slice(at + 1)])
    if (script === 'npm-cli.js') return next(['npm', ...w.slice(at + 1)])
  } else if (PYTHON.test(program) && w[1] === '-m' && /^(?:uv|pipx)$/.test(w[2] ?? '')) return next(w.slice(2))
  const inner = w.indexOf('--')
  const runner = runnerAt(w, 0)
  const sandbox = (args: readonly string[]) => args[0] === 'sandbox' && inner > 0
  if ((program === 'specialist-agent' && sandbox(w.slice(1))) || (runner?.packages.some((p) => readSpec(p).pkg?.name === 'specialist-agent') && sandbox(runner.args))) return next(w.slice(inner + 1))
  const started = startedBy(w)
  if (started && !runner) return next(started)
  // A tool that starts what comes after `--` (`dotenv-cli -- npx x`, `mcp-proxy -- npx x`).
  const behind = inner > 0 && startsAnother(w.slice(inner + 1)) ? next(w.slice(inner + 1)) : []
  return [[...w], ...behind, ...(runner?.call ? next(shellWords(runner.call)) : []), ...(started ? next(started) : [])]
}

export interface CommandRuns {
  packages: RunPackage[]
  /** `owner/repo` on GitHub, in lower case. */
  repos: string[]
  /** The addresses a bridge connects to (`npx mcp-remote https://...`). */
  urls: string[]
  /** The images a `docker run` starts, without the tag. */
  images: string[]
  /** The commands of no package runner: the program's name first, then its arguments. */
  programs: string[][]
}

/** The packages whose only work is to connect to the address they get. */
const BRIDGES = new Set(['mcp-remote', 'mcp-proxy', 'supergateway'])

type Downloads = Pick<CommandRuns, 'packages' | 'repos' | 'urls'>

/** What a bridge gets: the addresses, alone or in an option (`--sse=https://...`), and the command `supergateway --stdio` starts. */
function bridged(args: readonly string[], depth: number): Downloads {
  const stdio = args.flatMap((x, n) => (x === '--stdio' ? (args[n + 1] ?? []) : x.startsWith('--stdio=') ? x.slice(8) : []))
  const inside = stdio.map((x) => commandRuns(shellWords(x), depth + 1))
  return {
    urls: [...args.flatMap((x) => /^(?:--[\w-]+=)?(https?:\/\/.*)$/i.exec(x)?.[1] ?? []), ...inside.flatMap((x) => x.urls)],
    packages: inside.flatMap((x) => x.packages),
    repos: inside.flatMap((x) => x.repos),
  }
}

/** Everything a command runs, read by its words (a program and its arguments, as an AI starts them). */
export function commandRuns(command: readonly string[], depth = 0): CommandRuns {
  const out: CommandRuns = { packages: [], repos: [], urls: [], images: [], programs: [] }
  if (depth > MAX_DEPTH) return out
  for (const w of simpleCommands(command)) {
    const call = runnerAt(w, 0)
    const add = (x: Downloads) => {
      for (const k of ['packages', 'repos', 'urls'] as const) out[k].push(...(x[k] as never[]))
    }
    if (!call) {
      const folder = packageFolder(w)
      const pkg = folder ? readSpec({ eco: 'npm', spec: folder }).pkg : undefined
      if (pkg) out.packages.push(pkg)
      if (BRIDGES.has(pkg?.name ?? programName(w[0]!))) add(bridged(w.slice(1), depth))
      out.programs.push([programName(w[0]!), ...w.slice(1)])
      const box = containerRun(w)
      if (box) {
        // What a container runs is of the image, so a program's name in it says nothing; a package it downloads does.
        const inside = commandRuns(box.command, depth + 1)
        out.images.push(box.image, ...inside.images)
        add(inside)
      }
      continue
    }
    for (const [n, spec] of call.packages.entries()) {
      const { pkg, repo } = readSpec(spec)
      // A package that only comes along is a dependency of what runs; the repository it comes from still has an owner to judge.
      if (pkg && n < call.packages.length - call.along) out.packages.push(pkg)
      if (repo) out.repos.push(repo)
      if (pkg && BRIDGES.has(pkg.name)) add(bridged(call.args, depth))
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
