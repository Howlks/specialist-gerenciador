// The agent installers (public/install.sh and install.ps1): what they must not do.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { app } from '@/lib/i18n/texts/app'

const read = (n: string) => readFileSync(join(__dirname, '..', 'public', n), 'utf8')

describe('install.sh', () => {
  const sh = read('install.sh')
  it('extracts Node next to the old one and swaps only after it runs (an interrupted tar leaves no broken Node)', () => {
    expect(sh).not.toMatch(/tar -xzf "\$TMP\/\$ARQUIVO" -C "\$RAIZ\/node"/)
    expect(sh).toContain('-C "$NOVO_NODE"')
    expect(sh.indexOf('"$NOVO_NODE/bin/node" -v')).toBeLessThan(sh.indexOf('mv "$NOVO_NODE" "$RAIZ/node"'))
    expect(sh).toMatch(/\[ -x "\$RAIZ\/node\/bin\/node" \]; then ATUAL="\$\("\$RAIZ\/node\/bin\/node" -v/)
    expect(sh).toContain('"$NOVO_NODE" "$NOVO_PKG"')
  })
  it('refuses the glibc Node on Alpine and does not use wget\'s --https-only', () => {
    expect(sh).toContain('/etc/alpine-release')
    expect(sh).toContain('musl')
    expect(sh).not.toContain('--https-only')
  })
  it('always uses its own Node: the system one only on musl, where the official build does not run (R3)', () => {
    const musl = sh.indexOf('/etc/alpine-release')
    const own = sh.indexOf('if [ -z "$NODE" ]; then', musl)
    expect(sh).not.toContain('SA_NODE_PROPRIO')
    expect([...sh.matchAll(/command -v node/g)].map((m) => m.index! > musl && m.index! < own)).toEqual([true])
    expect(sh).not.toMatch(/\.nvm|\.volta|fnm_multishells/)
  })
  it('downloads only https URLs, before choosing curl or wget, and asks wget for TLS 1.2 when it knows the option (R11)', () => {
    const fn = sh.slice(sh.indexOf('buscar() {'), sh.indexOf('baixar() {'))
    expect(fn.indexOf('case "$1" in https://*) ;;')).toBeGreaterThan(-1)
    expect(fn.indexOf('case "$1" in https://*) ;;')).toBeLessThan(fn.indexOf('command -v curl'))
    expect(fn).toContain("--proto '=https' --tlsv1.2")
    expect(fn).toContain("grep -q -- '--secure-protocol'; then wget -q --secure-protocol=TLSv1_2")
    expect(sh).toMatch(/baixar\(\) \{ buscar "\$1" "\$2" \|\| falha /)
  })
  it('each step that can fail has a message of its own (R14)', () => {
    const steps = ['tar -xzf "$PACOTE" -C "$TMP/pkg"', 'VERSAO="$("$NODE" -p', 'mv "$TMP/pkg/package" "$NOVO_PKG"', 'mv "$DESTINO" "$VELHO_PKG"', 'mv "$NOVO_PKG" "$DESTINO"', '"$NODE" "$DESTINO/dist/specialist-agent.mjs" "$@"', 'start.mjs" open --no-window', 'start.mjs" open ||', 'mv "$RAIZ/node" "$VELHO_NODE"', 'mv "$NOVO_NODE" "$RAIZ/node"']
    for (const step of steps) {
      const line = sh.split(/\r?\n/).find((l) => l.includes(step))
      expect(line, step).toMatch(/\|\| falha "[^"]+" "[^"]+"(; fi)?$/)
    }
  })
  it('"Nada foi instalado" only on the Node checks, which run before anything is written (the package one says the agent)', () => {
    const lines = sh.split(/\r?\n/).filter((l) => l.includes('Nada foi instalado'))
    expect(lines.every((l) => l.includes('Node.js'))).toBe(true)
    expect(sh).toContain('"O pacote baixado não confere com o publicado. O agente não foi instalado."')
  })
  it('the version of the package must be x.y.z and, when it came from app.json, the announced one (R7)', () => {
    expect(sh.indexOf('versao_valida "$VERSAO" "$VERSAO_APP" || falha')).toBeLessThan(sh.indexOf('DESTINO="$RAIZ/agent/versions/$VERSAO"'))
    expect(sh).toContain('console.log(g.url + " " + g.sha256 + " " + a.version)')
  })
  it('runs the English commands: agent stop, agent setup [--no-autostart] and open [--no-window]', () => {
    expect(sh).toContain('set -- agent setup')
    expect(sh).toContain('set -- "$@" --no-autostart; fi')
    expect(sh).toContain('start.mjs" open --no-window ||')
    expect(sh).not.toMatch(/start\.mjs" (?:abrir|agente)|agente (?:configurar|parar|remover)|--sem-/)
  })
  it('reads the English variables only: SA_PACKAGE, SA_NO_START and SA_NO_OPEN (english-names.md R27)', () => {
    for (const name of ['SA_PACKAGE', 'SA_NO_START', 'SA_NO_OPEN']) expect(sh).toContain(name)
    expect(sh).not.toMatch(/SA_(?:PACOTE|SEM_)/)
  })
  it('stops the agent before swapping the Node folder and the version folder', () => {
    expect(sh.indexOf('agent stop')).toBeLessThan(sh.indexOf('mv "$RAIZ/node" "$VELHO_NODE"'))
    expect(sh.lastIndexOf('agent stop')).toBeGreaterThan(sh.indexOf('mv "$TMP/pkg/package" "$NOVO_PKG"'))
    expect(sh.lastIndexOf('agent stop')).toBeLessThan(sh.indexOf('mv "$NOVO_PKG" "$DESTINO"'))
  })
  it('real sh: node_em_dia and versao_valida', () => {
    const fns = sh.slice(sh.indexOf('node_em_dia() {'), sh.indexOf("printf '\\n'"))
    const line = 'abc  node-v24.3.0-linux-x64.tar.gz'
    const cases: [string, boolean][] = [
      [`node_em_dia v24.3.0 '${line}'`, true],
      [`node_em_dia v24.2.0 '${line}'`, false],
      [`node_em_dia '' '${line}'`, false],
      [`node_em_dia v24.3.0 ''`, false],
      ['versao_valida 3.3.0 ""', true],
      ['versao_valida 3.3.0 3.3.0', true],
      ['versao_valida 3.3.0 3.4.0', false],
      ['versao_valida ../x ""', false],
      ['versao_valida 3.3 ""', false],
      ['versao_valida 3.3.0-beta ""', false],
      [`versao_valida "$(printf '3.3.0\\n../x')" ""`, false],
    ]
    const script = [fns, ...cases.map(([c]) => `if ${c}; then echo S; else echo N; fi`)].join('\n')
    const r = spawnSync('sh', ['-c', script], { encoding: 'utf8' })
    if (r.error) return // no sh on this machine
    expect(r.stdout.split('\n').filter(Boolean)).toEqual(cases.map(([, ok]) => (ok ? 'S' : 'N')))
  })
  it('INT and TERM exit (they do not go on to the next command) and the cleanup runs only on EXIT', () => {
    expect(sh).toContain('trap limpar EXIT')
    expect(sh).toContain("trap 'exit 130' INT")
    expect(sh).toContain("trap 'exit 143' TERM")
    expect(sh).not.toMatch(/trap [^\n]*EXIT INT/)
  })
  it('swaps the version in use by renaming, without deleting first', () => {
    expect(sh.indexOf('mv "$DESTINO" "$VELHO_PKG"')).toBeLessThan(sh.indexOf('mv "$NOVO_PKG" "$DESTINO"'))
    expect(sh.indexOf('mv "$NOVO_PKG" "$DESTINO"')).toBeLessThan(sh.lastIndexOf('rm -rf "$VELHO_PKG"'))
    expect(sh.indexOf('mv "$RAIZ/node" "$VELHO_NODE"')).toBeLessThan(sh.indexOf('mv "$NOVO_NODE" "$RAIZ/node"'))
  })
  it('a signal during the swap restores the version in use (real run of the trap and the cleanup)', () => {
    const ini = sh.indexOf('VELHO_NODE=')
    const end = sh.indexOf("trap 'exit 143' TERM") + "trap 'exit 143' TERM".length
    const dir = mkdtempSync(join(tmpdir(), 'sa-trap-'))
    try {
      const root = join(dir, 'raiz')
      mkdirSync(join(root, 'agent', 'versions', '1.0.0'), { recursive: true })
      writeFileSync(join(root, 'agent', 'versions', '1.0.0', 'marca'), 'x')
      const script = [
        'RAIZ="$1"; TMP="$1/tmp"; NOVO_NODE="$1/nn"; NOVO_PKG="$RAIZ/agent/versions/.new.$$"',
        sh.slice(ini, end),
        'DESTINO="$RAIZ/agent/versions/1.0.0"',
        'mkdir -p "$NOVO_PKG"',
        'mv "$DESTINO" "$VELHO_PKG"',
        'kill -INT $$',
        'sleep 0.2',
        'echo SEGUIU > "$1/seguiu"',
      ].join('\n')
      const r = spawnSync('sh', ['-c', script, 'sh', root], { encoding: 'utf8' })
      if (r.error) return // no sh on this machine
      expect(existsSync(join(root, 'seguiu'))).toBe(false)
      expect(existsSync(join(root, 'agent', 'versions', '1.0.0', 'marca'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('install.ps1', () => {
  const ps = read('install.ps1')
  it('stops the agent and fails if the old folder was not removed', () => {
    expect(ps).toContain('agent stop')
    expect(ps.indexOf('agent stop')).toBeLessThan(ps.indexOf('Move-Item -LiteralPath (Join-Path $pkg'))
    expect(ps.indexOf('Remove-Item -LiteralPath $destino')).toBeGreaterThan(ps.indexOf('Move-Item -LiteralPath (Join-Path $pkg'))
    expect(ps.indexOf('Rename-Item -LiteralPath $destino')).toBeLessThan(ps.indexOf('Move-Item -LiteralPath (Join-Path $pkg'))
    expect(ps).toContain('Rename-Item -LiteralPath $velho')
    expect([...ps].every((c) => c.charCodeAt(0) < 128)).toBe(true)
  })

  // The script's Portuguese messages: the first text of each Diga and Erro.
  const messages = [...ps.matchAll(/(?:Diga|Erro) '((?:[^']|'')*)' '/g)].map((m) => m[1]!)
  const convert = (s: string) => s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
  const powershell = (lines: string[]) => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(['[Console]::OutputEncoding = [Text.Encoding]::UTF8', "$ErrorActionPreference = 'Stop'", ...lines].join('\n'), 'utf16le').toString('base64')], { encoding: 'utf8', timeout: 60000 })
  const onWindows = process.platform === 'win32'

  it('the message with a path does not go through Unescape, which broke on \\logs (#128)', () => {
    expect(messages.length).toBeGreaterThan(10)
    expect(messages.some((m) => m.includes('\\.specialist-agent\\logs\\agent.log'))).toBe(true)
    expect(ps).not.toContain('[regex]::Unescape($p)')
    expect(ps).toContain("[regex]::Replace($p, '\\\\u([0-9a-fA-F]{4})'")
  })

  it.skipIf(!onWindows)('real PowerShell shows every message in Portuguese, with the path backslash in place', () => {
    const text = /^ *function Texto\(\$p, \$e\) \{.*\}$/m.exec(ps)![0]
    const r = powershell(['$pt = $true', text, ...messages.map((m) => `[Console]::Out.WriteLine((Texto '${m}' 'x'))`)])
    expect(r.status).toBe(0)
    expect(r.stdout.split(/\r?\n/).filter(Boolean)).toEqual(messages.map((m) => convert(m.replace(/''/g, "'"))))
    expect(r.stdout).toContain('%USERPROFILE%\\.specialist-agent\\logs\\agent.log')
  }, 60000)

  it('always uses its own Node, never the system one (R3), and stops the agent before swapping it', () => {
    expect(ps).not.toMatch(/Get-Command node\b/)
    expect(ps).not.toContain('SA_NODE_PROPRIO')
    expect(ps.indexOf('agent stop')).toBeLessThan(ps.indexOf("Rename-Item -LiteralPath $pastaNode -NewName 'node.old'"))
    expect(ps.indexOf("Rename-Item -LiteralPath $pastaNode -NewName 'node.old'")).toBeLessThan(ps.indexOf('Move-Item -LiteralPath $pasta.FullName -Destination $pastaNode'))
  })

  it('"Nada foi instalado" only on the Node checks; the sha256 checks are case-sensitive (R5)', () => {
    expect(messages.filter((m) => m.includes('Nada foi instalado')).every((m) => m.includes('Node.js'))).toBe(true)
    expect(ps).toContain("$sha -cnotmatch '^[0-9a-f]{64}$'")
    expect(ps).toContain('.Hash.ToLower() -cne $sha')
    expect(ps).not.toMatch(/ -(?:not)?match '\^\[0-9a-f\]\{64\}/)
  })

  it('runs the English commands: agent stop, agent setup [--no-autostart] and open [--no-window]', () => {
    expect(ps).toContain("$configurar = @('agent', 'setup')")
    expect(ps).toContain("$configurar += '--no-autostart'")
    expect(ps).toContain("$abrir = @('open')")
    expect(ps).toContain("$abrir += '--no-window'")
    expect(ps).not.toMatch(/'(?:abrir|agente|configurar)'|agente (?:configurar|parar|remover)|--sem-/)
    for (const name of ['SA_PACKAGE', 'SA_NO_START', 'SA_NO_OPEN']) expect(ps).toContain(name)
    expect(ps).not.toMatch(/SA_(?:PACOTE|SEM_)/)
  })

  it('native output goes to the host, so it does not pollute the result of Install-SpecialistAgent', () => {
    expect(ps).toContain('& $tar -xzf $pacote -C $pkg | Out-Host')
    // Windows' own, by its path: the tar Git puts in front in the PATH does not open C:\\...
    expect(ps).toContain("$tar = Join-Path $env:SystemRoot 'System32\\tar.exe'")
    expect(ps).not.toMatch(/& tar(\.exe)?\b/)
    expect(ps).toContain("@configurar | Out-Host")
    expect(ps).toContain('@abrir | Out-Host')
    expect([...ps.matchAll(/^\s*return\b(.*)$/gm)].map((m) => m[1]!.trim()).every((v) => v === '$false' || v === '$true')).toBe(true)
  })

  it.skipIf(!onWindows)('real PowerShell: NodeEmDia and VersaoValida', () => {
    const fn = (name: string) => new RegExp(`^ *function ${name}\\(.*\\}$`, 'm').exec(ps)![0]
    const line = 'abc  node-v24.3.0-win-x64.zip'
    const cases: [string, boolean][] = [
      [`NodeEmDia 'v24.3.0' '${line}'`, true],
      [`NodeEmDia "v24.3.0\`r\`n" '${line}'`, true],
      [`NodeEmDia 'v24.2.0' '${line}'`, false],
      [`NodeEmDia '' '${line}'`, false],
      [`NodeEmDia 'v24.3.0' $null`, false],
      ["VersaoValida '3.3.0' $null", true],
      ["VersaoValida '3.3.0' '3.3.0'", true],
      ["VersaoValida '3.3.0' '3.4.0'", false],
      ["VersaoValida '..\\x' $null", false],
      ["VersaoValida '3.3' $null", false],
      ["VersaoValida '3.3.0-beta' $null", false],
      ["VersaoValida \"3.3.0`n\" $null", false],
      ["VersaoValida '3.3.٣' $null", false],
    ]
    const r = powershell([fn('NodeEmDia'), fn('VersaoValida'), ...cases.map(([c]) => `[Console]::Out.WriteLine([bool](${c}))`)])
    expect(r.stderr).toBe('')
    expect(r.stdout.split(/\r?\n/).filter(Boolean)).toEqual(cases.map(([, ok]) => (ok ? 'True' : 'False')))
  }, 60000)

  it.skipIf(!onWindows)('real PowerShell: an unexpected error gets its own message and the run fails (file: exit 1; irm | iex: throws)', () => {
    const home = mkdtempSync(join(tmpdir(), 'sa-ps1-'))
    const file = join(__dirname, '..', 'public', 'install.ps1')
    // Offline and in a temporary home folder: nothing is downloaded and nothing reaches the real home.
    const offline = ["function Invoke-RestMethod { throw 'offline (test)' }", "function Invoke-WebRequest { throw 'offline (test)' }", `$env:USERPROFILE = '${home}'`]
    const friendly = /(Algo deu errado|Something went wrong): offline \(test\)/
    try {
      const asFile = powershell([...offline, `& '${file}'`, '[Console]::Out.WriteLine("exit=" + $LASTEXITCODE)'])
      expect(asFile.stdout).toMatch(friendly)
      expect(asFile.stdout).toContain('exit=1')
      const asIex = powershell([...offline, `Get-Content -Raw '${file}' | Invoke-Expression`, '[Console]::Out.WriteLine("continued")'])
      expect(asIex.stdout).toMatch(friendly)
      expect(asIex.stdout).not.toContain('continued')
      expect(asIex.status).not.toBe(0)
      expect(asIex.stderr).toContain('The installation failed.')
      expect(existsSync(join(home, '.specialist-agent'))).toBe(false)
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }, 60000)
})

describe('the site text about the installer', () => {
  it('says it always downloads its own Node, not only when Node is missing (R3)', () => {
    const [pt, en] = app['app.what1']
    expect(pt).toContain('nodejs.org')
    expect(en).toContain('nodejs.org')
    expect(pt).not.toMatch(/se faltar/i)
    expect(en).not.toMatch(/if node(\.js)? is missing/i)
    expect(pt).toMatch(/pasta só do agente/)
    expect(en).toMatch(/folder for the agent only/)
  })
})
