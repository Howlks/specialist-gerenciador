// The agent installers (public/instalar.sh and instalar.ps1): what they must not do.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (n: string) => readFileSync(join(__dirname, '..', 'public', n), 'utf8')

describe('instalar.sh', () => {
  const sh = read('instalar.sh')
  it('extracts Node next to the old one and swaps only after it runs (an interrupted tar leaves no broken Node)', () => {
    expect(sh).not.toMatch(/tar -xzf "\$TMP\/\$ARQUIVO" -C "\$RAIZ\/node"/)
    expect(sh).toContain('-C "$NOVO_NODE"')
    expect(sh.indexOf('"$NOVO_NODE/bin/node" -v')).toBeLessThan(sh.indexOf('mv "$NOVO_NODE" "$RAIZ/node"'))
    expect(sh).toMatch(/\[ -x "\$RAIZ\/node\/bin\/node" \] && "\$RAIZ\/node\/bin\/node" -v/)
    expect(sh).toContain('"$NOVO_NODE" "$NOVO_PKG"')
  })
  it('refuses the glibc Node on Alpine and does not use wget\'s --https-only', () => {
    expect(sh).toContain('/etc/alpine-release')
    expect(sh).toContain('musl')
    expect(sh).not.toContain('--https-only')
  })
  it('stops the agent before swapping the version folder', () => {
    expect(sh.indexOf('agente parar')).toBeGreaterThan(sh.indexOf('mv "$TMP/pkg/package" "$NOVO_PKG"'))
    expect(sh.indexOf('agente parar')).toBeLessThan(sh.indexOf('mv "$NOVO_PKG" "$DESTINO"'))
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
      mkdirSync(join(root, 'agente', 'versoes', '1.0.0'), { recursive: true })
      writeFileSync(join(root, 'agente', 'versoes', '1.0.0', 'marca'), 'x')
      const script = [
        'RAIZ="$1"; TMP="$1/tmp"; NOVO_NODE="$1/nn"; NOVO_PKG="$RAIZ/agente/versoes/.novo.$$"',
        sh.slice(ini, end),
        'DESTINO="$RAIZ/agente/versoes/1.0.0"',
        'mkdir -p "$NOVO_PKG"',
        'mv "$DESTINO" "$VELHO_PKG"',
        'kill -INT $$',
        'sleep 0.2',
        'echo SEGUIU > "$1/seguiu"',
      ].join('\n')
      const r = spawnSync('sh', ['-c', script, 'sh', root], { encoding: 'utf8' })
      if (r.error) return // no sh on this machine
      expect(existsSync(join(root, 'seguiu'))).toBe(false)
      expect(existsSync(join(root, 'agente', 'versoes', '1.0.0', 'marca'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('instalar.ps1', () => {
  const ps = read('instalar.ps1')
  it('stops the agent and fails if the old folder was not removed', () => {
    expect(ps).toContain('agente parar')
    expect(ps.indexOf('agente parar')).toBeLessThan(ps.indexOf('Move-Item -LiteralPath (Join-Path $pkg'))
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
    expect(messages.some((m) => m.includes('\\.specialist-agent\\logs\\agente.log'))).toBe(true)
    expect(ps).not.toContain('[regex]::Unescape($p)')
    expect(ps).toContain("[regex]::Replace($p, '\\\\u([0-9a-fA-F]{4})'")
  })

  it.skipIf(!onWindows)('real PowerShell shows every message in Portuguese, with the path backslash in place', () => {
    const text = /^ *function Texto\(\$p, \$e\) \{.*\}$/m.exec(ps)![0]
    const r = powershell(['$pt = $true', text, ...messages.map((m) => `[Console]::Out.WriteLine((Texto '${m}' 'x'))`)])
    expect(r.status).toBe(0)
    expect(r.stdout.split(/\r?\n/).filter(Boolean)).toEqual(messages.map((m) => convert(m.replace(/''/g, "'"))))
    expect(r.stdout).toContain('%USERPROFILE%\\.specialist-agent\\logs\\agente.log')
  }, 60000)

  it('a Node from a version manager is not used: mise counts, and so does a link target (nvm for Windows)', () => {
    expect(ps).toContain('\\\\mise\\\\')
    expect(ps).toContain('$i.LinkType')
    expect(ps).toContain('-not (NodeDeGerenciador $cmd.Source)')
  })

  it.skipIf(!onWindows)('the NodeDeGerenciador function runs in real PowerShell', () => {
    const ini = ps.indexOf('function NodeDeGerenciador($caminho) {')
    const fnBody = ps.slice(ini, ps.indexOf('$node = $null', ini))
    const paths = ['C:\\Users\\x\\AppData\\Local\\mise\\installs\\node\\24.1.0\\node.exe', 'C:\\Users\\x\\AppData\\Local\\mise\\shims\\node.exe', 'C:\\Users\\x\\AppData\\Roaming\\nvm\\v22.18.0\\node.exe', 'C:\\Users\\x\\scoop\\apps\\nvm\\current\\node.exe', 'C:\\Windows\\System32\\cmd.exe', 'C:\\Program Files\\Outro\\node.exe']
    const r = powershell([fnBody, ...paths.map((c) => `[Console]::Out.WriteLine((NodeDeGerenciador '${c}'))`)])
    expect(r.status).toBe(0)
    expect(r.stdout.split(/\r?\n/).filter(Boolean)).toEqual(['True', 'True', 'True', 'True', 'False', 'False'])
  }, 60000)
})
