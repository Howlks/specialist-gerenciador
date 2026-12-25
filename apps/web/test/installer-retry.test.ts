// The downloads of the installers (site/installers.md R16 to R18): the whole install.sh and install.ps1, with the real curl,
// wget and PowerShell, against a real server on this machine and a home folder that is thrown away. The scripts only accept
// https addresses of nodejs.org, the site and github.com: here those go to the local server, and nothing else changes.
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { createHash } from 'node:crypto'
import { drop, half, hiccupServer, ok, silent, status, type Answer } from '@specialist-agent/core/test/hiccup-server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const WIN = process.platform === 'win32'
const read = (name: string) => readFileSync(join(__dirname, '..', 'public', name), 'utf8').replace(/\r\n/g, '\n')
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
const which = (name: string) => (process.env.PATH ?? '').split(delimiter).map((d) => join(d, WIN ? `${name}.exe` : name)).find((f) => existsSync(f)) ?? null

const nodeName = WIN ? `node-${process.version}-win-${process.arch}` : `node-${process.version}-${process.platform}-${process.arch}`
const nodeFile = nodeName + (WIN ? '.zip' : '.tar.gz')
const SUMS = '/nodejs.org/dist/latest-v24.x/SHASUMS256.txt'
const NODE = `/nodejs.org/dist/latest-v24.x/${nodeFile}`
const APP = '/specialistagent.com.br/app.json'
const PKG = '/github.com/Howlks/specialist-gerenciador/releases/download/v9.9.9/specialist-agent-9.9.9.tgz'

let work = ''
let good: Record<string, Answer> = {}
const run = (command: string, args: string[], cwd: string) => {
  const r = spawnSync(command, args, { cwd, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`${command}: ${r.stderr || r.error}`)
}

beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'sa-installer-'))
  const tar = WIN ? join(process.env.SystemRoot!, 'System32', 'tar.exe') : 'tar'
  // A package whose agent only leaves marks: no shortcut, no registry key and no process.
  const dist = join(work, 'package', 'dist')
  mkdirSync(dist, { recursive: true })
  writeFileSync(join(work, 'package', 'package.json'), '{"version":"9.9.9"}')
  writeFileSync(
    join(dist, 'specialist-agent.mjs'),
    `import { writeFileSync } from 'node:fs'
const agent = ${JSON.stringify(WIN)} ? process.env.USERPROFILE + '\\\\.specialist-agent\\\\agent' : process.env.HOME + '/.specialist-agent/agent'
writeFileSync(agent + '/start.mjs', "import { writeFileSync } from 'node:fs'\\nif (process.argv[2] === 'open') writeFileSync(import.meta.dirname + '/opened', '')\\n")
`,
  )
  run(tar, ['-czf', 'pkg.tgz', 'package'], work)
  if (WIN) {
    mkdirSync(join(work, nodeName))
    copyFileSync(process.execPath, join(work, nodeName, 'node.exe'))
    run(tar, ['-a', '-cf', nodeFile, nodeName], work)
  } else {
    mkdirSync(join(work, nodeName, 'bin'), { recursive: true })
    writeFileSync(join(work, nodeName, 'bin', 'node'), `#!/bin/sh\nexec "${process.execPath}" "$@"\n`)
    chmodSync(join(work, nodeName, 'bin', 'node'), 0o755)
    run(tar, ['-czf', nodeFile, nodeName], work)
  }
  const node = readFileSync(join(work, nodeFile))
  const pkg = readFileSync(join(work, 'pkg.tgz'))
  good = {
    [SUMS]: ok(`${sha(node)}  ${nodeFile}\n`),
    [NODE]: ok(node),
    [APP]: ok(JSON.stringify({ app: { version: '9.9.9', agent: { url: `https:/${PKG}`, sha256: sha(pkg) } } })),
    [PKG]: ok(pkg),
  }
}, 120_000)
afterAll(() => rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }))

interface Options {
  /** The answers before the good one, by path; `final`: there is no good one. */
  before?: Record<string, Answer[]>
  final?: boolean
  /** Its own Node is already there, in the version nodejs.org has. */
  withNode?: boolean
  lang?: 'pt' | 'en'
  /** The server is gone before the script starts; the limits are the real ones, because Windows takes 2 s to refuse. */
  closed?: boolean
}
interface Result {
  code: number | null
  out: string
  hits: (path: string) => number
  opened: boolean
  /** What is left in the home folder and in the temporary one. */
  versions: string[]
  temp: string[]
  ms: number
}
type Installer = (home: string, temp: string, base: string, lang: 'pt' | 'en', short: boolean) => { command: string; args: string[]; env: NodeJS.ProcessEnv }

async function install(tool: Installer, { before = {}, final = false, withNode = false, lang = 'en', closed = false }: Options = {}): Promise<Result> {
  const box = mkdtempSync(join(work, 'run-'))
  const home = join(box, 'home')
  const temp = join(box, 'temp')
  const root = join(home, '.specialist-agent')
  for (const d of [home, temp]) mkdirSync(d)
  if (withNode) {
    mkdirSync(join(root, 'node', 'bin'), { recursive: true })
    if (!WIN) copyFileSync(join(work, nodeName, 'bin', 'node'), join(root, 'node', 'bin', 'node'))
    else linkSync(join(work, nodeName, 'node.exe'), join(root, 'node', 'node.exe'))
  }
  const server = await hiccupServer(Object.fromEntries(Object.entries(good).map(([path, answer]) => [path, final && before[path] ? before[path] : [...(before[path] ?? []), answer]])))
  if (closed) await server.close()
  const { command, args, env } = tool(home, temp, server.base, lang, !closed)
  const start = performance.now()
  let out = ''
  const code = await new Promise<number | null>((done, fail) => {
    const child = spawn(command, args, { cwd: box, env: { ...env, SA_NO_OPEN: '1', SA_NO_START: '1' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    child.stdout.on('data', (d: Buffer) => (out += d))
    child.stderr.on('data', (d: Buffer) => (out += d))
    child.on('error', fail)
    child.on('close', done)
  })
  const ms = performance.now() - start
  if (!closed) await server.close()
  const versions = join(root, 'agent', 'versions')
  return {
    code,
    out: out.replace(/\s+/g, ' '),
    hits: (path) => server.hits.filter((h) => h === path).length,
    opened: existsSync(join(root, 'agent', 'opened')),
    versions: existsSync(versions) ? readdirSync(versions) : [],
    temp: readdirSync(temp).filter((n) => /^(tmp\.|specialist-agent)/.test(n)),
    ms,
  }
}

/**
 * Every case, for one way to download. `readsWait`: it shows the Retry-After of an error. `resends`: how many times the
 * program itself sends a request whose connection closed without a byte (.NET does, and has no way to turn it off).
 */
function cases(tool: Installer, { readsWait = true, resends = 1 } = {}) {
  const nothing = (r: Result) => {
    expect(r.code, r.out).not.toBe(0)
    expect({ opened: r.opened, versions: r.versions, temp: r.temp }).toEqual({ opened: false, versions: [], temp: [] })
  }

  it('a hiccup in each download does not stop the install: 429, half a file, a dropped connection, 502', async () => {
    const r = await install(tool, { before: { [SUMS]: [status(429)], [NODE]: [half('x'.repeat(5000))], [APP]: [drop], [PKG]: [status(502)] } })
    expect(r.code, r.out).toBe(0)
    expect([SUMS, NODE, APP, PKG].map(r.hits)).toEqual([2, 2, 2, 2])
    expect(r).toMatchObject({ opened: true, versions: ['9.9.9'], temp: [] })
  }, 180_000)

  it('503 with a wait, then 504, then the file; and a server that stays silent once', async () => {
    const r = await install(tool, { withNode: true, before: { [APP]: [silent], [PKG]: [status(503, { 'retry-after': '3' }), status(504)] } })
    expect(r.code, r.out).toBe(0)
    expect([APP, PKG].map(r.hits)).toEqual([2, 3])
    // The silent try (2 s) and its wait (1 s), the 3 s asked for and the second wait (2 s).
    expect(r.ms).toBeGreaterThan(readsWait ? 7900 : 5900)
  }, 180_000)

  it.each([['503', [status(503)]], ['a dropped connection', [drop]], ['silence', [silent]]] as [string, Answer[]][])('three times %s: says that the server did not answer and that later is enough', async (_, answers) => {
    for (const lang of ['pt', 'en'] as const) {
      const r = await install(tool, { withNode: true, lang, final: true, before: { [APP]: answers } })
      nothing(r)
      expect(r.hits(APP)).toBeGreaterThanOrEqual(3)
      expect(r.hits(APP)).toBeLessThanOrEqual(answers[0] === drop ? 3 * resends : 3)
      if (lang === 'pt') expect(r.out).toMatch(/O servidor n.{1,3}o respondeu \(.*app\.json.* Basta tentar de novo mais tarde\./)
      else expect(r.out).toMatch(/The server did not answer \(.*app\.json.* Trying again later is enough\./)
    }
  }, 180_000)

  it.skipIf(!readsWait)('a Retry-After over 10 s, in seconds or as a date, ends it at once', async () => {
    for (const wait of ['3600', new Date(Date.now() + 3600_000).toUTCString()]) {
      const r = await install(tool, { withNode: true, final: true, before: { [APP]: [status(503, { 'retry-after': wait })] } })
      nothing(r)
      expect(r.hits(APP)).toBe(1)
      expect(r.out).toContain('Trying again later is enough.')
    }
  }, 180_000)

  it.each([403, 404, 500])('%i is final', async (code) => {
    const r = await install(tool, { withNode: true, before: { [PKG]: [status(code)] } })
    nothing(r)
    expect(r.hits(PKG)).toBe(1)
    expect(r.out).not.toContain('did not answer')
  }, 180_000)

  it('a file with another hash is final, also when it comes after a hiccup', async () => {
    for (const [before, asked] of [[[ok('other')], 1], [[status(503), ok('other')], 2]] as [Answer[], number][]) {
      const r = await install(tool, { withNode: true, before: { [PKG]: before } })
      nothing(r)
      expect(r.hits(PKG)).toBe(asked)
      expect(r.out).toContain('does not match the published checksum')
    }
  }, 180_000)

  it('a refused connection is final, and the Node already there stays when nodejs.org does not answer', async () => {
    const refused = await install(tool, { closed: true })
    nothing(refused)
    expect(refused.out).not.toContain('did not answer')
    const kept = await install(tool, { withNode: true, final: true, before: { [SUMS]: [status(503)] } })
    expect(kept.code, kept.out).toBe(0)
    expect(kept).toMatchObject({ opened: true, versions: ['9.9.9'] })
  }, 180_000)
}

const once = (text: string, from: string, to: string) => {
  expect(text.split(from)).toHaveLength(2)
  return text.replace(from, to)
}

describe.skipIf(WIN)('install.sh', () => {
  const TOOLS = ['sh', 'awk', 'cat', 'cp', 'cut', 'date', 'grep', 'gzip', 'head', 'mkdir', 'mktemp', 'mv', 'rm', 'sed', 'sha256sum', 'shasum', 'sleep', 'tail', 'tar', 'timeout', 'touch', 'tr', 'true', 'uname', 'wc', 'perl']
  /** A PATH with the system tools and only this downloader, whose https addresses go to the local server. */
  const bin = (dir: string, name: 'curl' | 'wget', real: string, base: string) => {
    mkdirSync(dir)
    for (const t of TOOLS) {
      const at = which(t)
      if (at) symlinkSync(at, join(dir, t))
    }
    writeFileSync(
      join(dir, name),
      `#!/bin/sh
n=$#
while [ "$n" -gt 0 ]; do
  a="$1"; shift; n=$((n - 1))
  case "$a" in
    --proto) shift; n=$((n - 1)); continue ;;
    https://*) a="${base}/\${a#https://}" ;;
  esac
  set -- "$@" "$a"
done
exec ${real} "$@"
`,
    )
    chmodSync(join(dir, name), 0o755)
    return dir
  }
  const short = once(read('install.sh'), 'CADA=30 TOTAL=60', 'CADA=2 TOTAL=60')
  const withTool =
    (name: 'curl' | 'wget', real: string): Installer =>
    (home, temp, base, lang, quick) => {
      const script = join(home, '..', 'install.sh')
      writeFileSync(script, quick ? short : read('install.sh'))
      return { command: '/bin/sh', args: [script], env: { HOME: home, TMPDIR: temp, PATH: bin(join(home, '..', 'bin'), name, real, base), LANG: lang === 'pt' ? 'pt_BR.UTF-8' : 'C' } }
    }

  const curl = which('curl')
  const wget = which('wget')
  const busybox = which('busybox')
  describe.skipIf(!curl)('with curl', () => cases(withTool('curl', curl!)))
  describe.skipIf(!wget)('with wget', () => cases(withTool('wget', wget!)))
  describe.skipIf(!busybox)('with the wget of BusyBox', () => cases(withTool('wget', `${busybox} wget`), { readsWait: false }))

  it('curl gets only options that old versions know (7.12 for all but the two of TLS, already used before)', () => {
    const line = read('install.sh').split('\n').find((l) => l.includes('$(curl '))!
    expect([...line.matchAll(/ (--?[a-zA-Z][\w.-]*)/g)].map((m) => m[1])).toEqual(['-sSL', '--proto', '--tlsv1.2', '--connect-timeout', '--speed-limit', '--speed-time', '--max-time', '-D', '-w', '-o'])
  })

  it('half of the script runs nothing, wherever the pipe is cut', () => {
    const script = read('install.sh')
    const box = mkdtempSync(join(work, 'cut-'))
    const stubs = join(box, 'bin')
    mkdirSync(stubs)
    // Any program the script calls leaves a mark.
    for (const t of [...TOOLS.filter((x) => x !== 'sh'), 'curl', 'wget', 'node', 'ldd', 'ln']) {
      writeFileSync(join(stubs, t), `#!/bin/sh\necho ${t} >>"${box}/ran"\n`)
      chmodSync(join(stubs, t), 0o755)
    }
    const end = script.lastIndexOf('\ninstalar "$@"')
    expect(script.slice(end)).toBe('\ninstalar "$@"\n')
    const cuts: number[] = []
    for (let i = script.indexOf('\n'); i !== -1 && i <= end; i = script.indexOf('\n', i + 1)) cuts.push(i, i + 1, i + 9)
    // Every byte of the last line, up to the whole name of the function (from there on the script is complete).
    for (let i = end; i < end + '\ninstalar'.length; i++) cuts.push(i)
    for (const cut of cuts.filter((c) => c < end + '\ninstalar'.length)) {
      const r = spawnSync('/bin/sh', { input: script.slice(0, cut), encoding: 'utf8', env: { HOME: box, TMPDIR: box, PATH: stubs } })
      expect(r.stdout, `cut at ${cut}`).toBe('')
      expect(readdirSync(box), `cut at ${cut}`).toEqual(['bin'])
    }
    // The stubs do leave marks when the script is whole.
    spawnSync('/bin/sh', { input: script, env: { HOME: box, TMPDIR: box, PATH: stubs } })
    expect(readdirSync(box)).toContain('ran')
  }, 120_000)
})

describe.skipIf(!WIN)('install.ps1', () => {
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`
  const withShell =
    (command: string): Installer =>
    (home, temp, base, lang, quick) => {
      const box = join(home, '..')
      writeFileSync(join(box, 'install.ps1'), quick ? once(read('install.ps1'), '$cada = 30, $total = 60', '$cada = 2, $total = 60') : read('install.ps1'))
      const culture = lang === 'pt' ? 'pt-BR' : 'en-US'
      writeFileSync(
        join(box, 'test.ps1'),
        `Add-Type -IgnoreWarnings -WarningAction SilentlyContinue -TypeDefinition 'using System; using System.Net; public class ToLocal : IWebRequestCreate { public static string Base; public WebRequest Create(Uri u) { return WebRequest.CreateHttp(new Uri(Base + "/" + u.Host + u.PathAndQuery)); } }'
[ToLocal]::Base = ${q(base)}
foreach ($h in 'nodejs.org', 'specialistagent.com.br', 'github.com') { [void][Net.WebRequest]::RegisterPrefix("https://$h/", (New-Object ToLocal)) }
[Console]::OutputEncoding = [Text.Encoding]::UTF8
function Get-UICulture { [pscustomobject]@{ Name = '${culture}' } }
function Get-Culture { [pscustomobject]@{ Name = '${culture}' } }
function Get-TimeZone { [pscustomobject]@{ Id = 'UTC' } }
& ${q(join(box, 'install.ps1'))}
exit $LASTEXITCODE
`,
      )
      // PowerShell 5.1 must not read the modules of the PowerShell 7 that started the tests.
      const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toLowerCase() !== 'psmodulepath'))
      return { command, args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(box, 'test.ps1')], env: { ...env, USERPROFILE: home, TEMP: temp, TMP: temp } }
    }

  const pwsh = which('pwsh')
  describe('in Windows PowerShell 5.1', () => cases(withShell('powershell.exe'), { resends: 2 }))
  describe.skipIf(!pwsh)('in PowerShell 7', () => cases(withShell(pwsh!), { resends: 4 }))

  it('half of the script runs nothing, wherever it is cut', () => {
    const box = mkdtempSync(join(work, 'cut-'))
    writeFileSync(
      join(box, 'cut.ps1'),
      `$text = [IO.File]::ReadAllText(${q(join(box, 'install.ps1'))})
$bad = @(); $n = 0
for ($cut = 0; $cut -lt $text.TrimEnd().Length; $cut += $(if ($cut -gt $text.LastIndexOf('# These last lines')) { 1 } else { 97 })) {
  $errors = $null
  $ast = [Management.Automation.Language.Parser]::ParseInput($text.Substring(0, $cut), [ref]$null, [ref]$errors)
  $n++
  # Invoke-Expression runs nothing of a text that does not parse; of one that does, only a function may be there, or the first letter of the last line, which is no command.
  if (-not $errors -and @($ast.EndBlock.Statements | Where-Object { $_ -isnot [Management.Automation.Language.FunctionDefinitionAst] -and $_.Extent.Text -cne 'i' }).Count) { $bad += $cut }
}
[Console]::Out.WriteLine("cuts=$($n -gt 500) bad=$($bad -join ',')")
`,
    )
    writeFileSync(join(box, 'install.ps1'), read('install.ps1'))
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(box, 'cut.ps1')], { encoding: 'utf8' })
    expect(r.stdout.trim(), r.stderr).toBe('cuts=True bad=')
  }, 120_000)
})
