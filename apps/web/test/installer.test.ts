import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { ITEMS, itemById } from '@/lib/catalog'
import { psQuote, quoteWithVar, shownLines, shq, winMcp } from '@/features/installer/common'
import { genMac, macLines, MAC_CLAUDE_DIR } from '@/features/installer/mac'
import { packageFiles, readme, batText } from '@/features/installer/package'
import { genWin, winLines, WIN_CLAUDE_DIR } from '@/features/installer/windows'
import { EN, PT } from './support'

const ctxPT = { T: PT, brand: 'nvidia' as const, date: '02/11/2026' }
const ctxEN = { ...ctxPT, T: EN }
const asciiOnly = (s: string) => ![...s].some((c) => c.charCodeAt(0) > 127)
const bashOk = (script: string) => {
  try {
    execFileSync('bash', ['-n'], { input: script })
    return true
  } catch {
    return false
  }
}
// On Windows, `bash` may be the WSL launcher with no distro installed: then the syntax check
// cannot run here, and the Mac and Linux CI runners make it.
const hasBash = (() => {
  try {
    execFileSync('bash', ['-c', 'exit 0'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

describe('installer scripts', () => {
  it('the lines shown on an item are its commands: no bookkeeping of the script, and what it would print comes as a comment (R28)', () => {
    for (const m of ITEMS) {
      for (const lines of [shownLines(winLines(m, ctxPT)), shownLines(macLines(m, ctxPT))]) {
        const text = lines.join('\n')
        expect(text, m.id).not.toMatch(/\$erro\b|ERRO=1|MANUAIS|PULADOS|\$pulados|\$manuais|^(?:Write-Host|echo) "|\$links \+=|LINKS\+=/m)
      }
    }
    expect(shownLines(['echo "Abra o app"', 'claude mcp add x || ERRO=1'])).toEqual(['# Abra o app', 'claude mcp add x'])
  })
  const all = [...ITEMS]
  it('ASCII only, with the SpecialistAgent folder, in both languages', () => {
    for (const ctx of [ctxPT, ctxEN]) {
      const win = genWin(all, ctx)
      const mac = genMac(all, ctx)
      expect(asciiOnly(win) && asciiOnly(mac)).toBe(true)
      expect(win).toContain('Join-Path $HOME "SpecialistAgent"')
      expect(mac).toContain('BASE="$HOME/SpecialistAgent"')
      if (hasBash) expect(bashOk(mac)).toBe(true)
    }
    expect(genWin([itemById('ollama')!], ctxPT)).toContain('instalador para Windows')
    expect(genWin(all, ctxEN)).toContain('installer for Windows')
    expect(genWin(all, ctxEN)).toContain('==== Summary ====')
    expect(genMac(all, ctxEN)).toContain('installer for Mac')
  })
  it('a marketplace is not repeated and an existing one does not count as an error', () => {
    const mkt = genWin(all, ctxPT).split('\n').filter((l) => l.startsWith('claude plugin marketplace add'))
    expect(mkt.length).toBe(new Set(mkt).size)
    expect(mkt.some((l) => l.includes('LASTEXITCODE'))).toBe(false)
  })
  it('a rule prints the terminal command and downloads nothing by itself (core/rules-in-catalog)', () => {
    const m = ITEMS.find((x) => x.i.t === 'rulefile')!
    for (const [ctx, words] of [[ctxPT, 'terminal'], [ctxEN, 'terminal']] as const)
      for (const lines of [winLines(m, ctx), macLines(m, ctx)]) {
        const text = lines.join('\n')
        expect(text).toContain(`rules install ${m.id}`)
        expect(text).toContain(words)
        expect(text).not.toMatch(/curl|Invoke-WebRequest|git clone/)
      }
  })
  it('an agent item copies each agent and never writes over another one (core/agents-in-catalog R2)', () => {
    const m = ITEMS.find((x) => x.i.t === 'agentfile')!
    const file = m.i.agents![0]!.file
    const name = file.split('/').pop()
    const win = winLines(m, ctxPT).join('\n')
    const mac = macLines(m, ctxPT).join('\n')
    expect(win).toContain(`"${m.i.dir}/${file}"`)
    expect(win).toContain(`"agents\\${name}"`)
    expect(win).toContain('Get-FileHash')
    expect(mac).toContain(`! cmp -s "${m.i.dir}/${file}" "${MAC_CLAUDE_DIR}/agents/${name}"`)
    expect(mac).toContain(`cp "${m.i.dir}/${file}" "${MAC_CLAUDE_DIR}/agents/${name}"`)
  })
  it('agents and skill folders go to CLAUDE_CONFIG_DIR when it is set, else to ~/.claude (core/agents-in-catalog R10)', () => {
    expect(MAC_CLAUDE_DIR).toBe('${CLAUDE_CONFIG_DIR:-$HOME/.claude}')
    expect(WIN_CLAUDE_DIR).toBe('$(if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME ".claude" })')
    const agent = ITEMS.find((x) => x.i.t === 'agentfile')!
    const name = agent.i.agents![0]!.file.split('/').pop()
    const skill = { ...itemById('ollama')!, os: { win: 1, mac: 1, linux: 1 }, i: { t: 'skilldir' as const, url: 'https://github.com/acme/tool.git', dir: 'tool' } }
    const mac = [...macLines(agent, ctxPT), ...macLines(skill, ctxPT)]
    const win = [...winLines(agent, ctxPT), ...winLines(skill, ctxPT)]
    expect(mac).toContain(`mkdir -p "${MAC_CLAUDE_DIR}/agents"`)
    expect(win).toContain(`New-Item -ItemType Directory -Force -Path (Join-Path ${WIN_CLAUDE_DIR} "agents") | Out-Null`)
    expect(win).toContain(`$destino = Join-Path ${WIN_CLAUDE_DIR} "agents\\${name}"`)
    expect(win).toContain(`$destino = Join-Path ${WIN_CLAUDE_DIR} "skills\\tool"`)
    // No path of either script skips the choice.
    const all = (lines: string[], dir: string) => lines.join('\n').replaceAll(dir, '')
    expect(all(mac, MAC_CLAUDE_DIR)).not.toContain('.claude')
    expect(all(win, WIN_CLAUDE_DIR)).not.toContain('.claude')
    // What the shell makes of the generated destination, with the variable set, empty and absent.
    if (!hasBash) return
    const to = /cp "[^"]+" ("[^"]+")/.exec(mac.join('\n'))![1]
    const at = (set: string) => execFileSync('bash', ['-c', `HOME=/home/u; unset CLAUDE_CONFIG_DIR; ${set}printf %s ${to}`]).toString()
    expect(at('CLAUDE_CONFIG_DIR="/data/my claude"; ')).toBe(`/data/my claude/agents/${name}`)
    expect(at('CLAUDE_CONFIG_DIR=; ')).toBe(`/home/u/.claude/agents/${name}`)
    expect(at('')).toBe(`/home/u/.claude/agents/${name}`)
  })
  it('an MCP connector with npx on Windows gets cmd /c, like the CLI', () => {
    expect(winMcp('claude mcp add --scope user playwright -- npx @playwright/mcp@latest')).toBe('claude mcp add --scope user playwright -- cmd /c npx @playwright/mcp@latest')
    expect(winMcp('claude mcp add --scope user blender -- uvx mcp-for-blender')).toBe('claude mcp add --scope user blender -- uvx mcp-for-blender')
    expect(winMcp('npx -y skills add x')).toBe('npx -y skills add x')
    const withNpx = ITEMS.filter((m) => (m.i.c || []).some((c) => /^claude mcp add .* -- npx /.test(c)))
    expect(withNpx.length).toBeGreaterThan(0)
    for (const m of withNpx) expect(winLines(m, ctxPT).some((l) => l.includes(' -- cmd /c npx '))).toBe(true)
    expect(withNpx.flatMap((m) => macLines(m, ctxPT)).some((l) => l.includes('cmd /c'))).toBe(false)
  })
  it('PyTorch with CUDA only on Windows with NVIDIA', () => {
    const withTorch = ITEMS.find((m) => (m.i.all || []).some((c) => c.includes('{TORCH}')))
    if (!withTorch) return
    expect(winLines(withTorch, ctxPT).join('\n')).toContain('cuda')
    expect(winLines(withTorch, { ...ctxPT, brand: 'amd' }).join('\n')).not.toContain('cuda')
  })
  it('texts with the item name variable are quoted and keep the variable (R16)', () => {
    const text = (x: string) => `Falhou "${x}" em $HOME com \`x\` e \\`
    expect(quoteWithVar(psQuote, text, '$nome')).toBe("Falhou '$nome' em HOME com x e \\")
    expect(quoteWithVar(shq, text, '$1')).toBe("Falhou '$1' em HOME com x e ")
    const win = genWin([itemById('ollama')!], ctxEN)
    for (const key of ['sw.installingX', 'sw.failX', 'sw.doneX']) expect(win).toContain(EN.t(key, { x: '$nome' }))
    const mac = genMac([itemById('ollama')!], ctxEN)
    for (const key of ['sw.failX', 'sw.doneX']) expect(mac).toContain(EN.t(key, { x: '$1' }))
  })
  it('uv on Windows comes from winget when there is one, otherwise from its official installer, like the core plan (R20)', () => {
    const withUv = ITEMS.find((m) => m.need.includes('uv'))!
    const line = genWin([withUv], ctxPT).split('\n').find((l) => l.startsWith('if (-not (Tem uv))'))!
    expect(line).toMatch(/if \(Tem winget\) \{ winget install -e --id astral-sh\.uv [^}]*--accept-package-agreements \} else \{ powershell [^}]*irm https:\/\/astral\.sh\/uv\/install\.ps1 \| iex" \}; Atualizar-Path \}$/)
  })
  it('a one-line item with no command for the system is skipped, not run empty (R9)', () => {
    const base = itemById('ollama')!
    const noWin = { ...base, os: { win: 1, mac: 1, linux: 1 }, i: { t: 'one' as const, win: ' ', mac: 'brew install x' } }
    const win = winLines(noWin, ctxPT)
    expect(win.some((l) => l.startsWith('$pulados += '))).toBe(true)
    expect(win.some((l) => l.includes('powershell'))).toBe(false)
    expect(win.some((l) => l.startsWith('Fim '))).toBe(false)
    const noMac = { ...noWin, i: { t: 'one' as const, win: 'winget install x', mac: '' } }
    const mac = macLines(noMac, ctxPT)
    expect(mac.some((l) => l.startsWith('PULADOS='))).toBe(true)
    expect(mac.some((l) => l.trim().startsWith('|| ERRO=1'))).toBe(false)
    expect(mac.some((l) => l.startsWith('fim '))).toBe(false)
  })
  it('an existing skilldir or repo folder goes to the remote HEAD on a branch and detached, like the manager (R21)', () => {
    const base = itemById('ollama')!
    const os = { win: 1, mac: 1, linux: 1 }
    const url = 'https://github.com/acme/tool.git'
    const skill = { ...base, os, i: { t: 'skilldir' as const, url, dir: 'tool' } }
    const repo = { ...base, os, i: { t: 'repo' as const, url, dir: 'tool' } }
    const cases = [
      { m: skill, mac: `"${MAC_CLAUDE_DIR}/skills/tool"`, win: '$destino' },
      { m: repo, mac: '"tool"', win: '"tool"' },
    ]
    for (const { m, mac: md, win: wd } of cases) {
      const mac = macLines(m, ctxPT).find((l) => l.includes('git clone'))!
      expect(mac).toContain(`if [ -d ${md} ]; then if git -C ${md} symbolic-ref -q HEAD >/dev/null; then git -C ${md} pull --ff-only --quiet origin HEAD; `)
      expect(mac).toContain(`elif [ "$(git -C ${md} rev-parse --is-shallow-repository)" = true ]; then git -C ${md} fetch --quiet --depth 1 origin HEAD && git -C ${md} checkout --quiet --detach FETCH_HEAD; `)
      expect(mac).toContain(`else git -C ${md} fetch --quiet origin HEAD && git -C ${md} checkout --quiet --detach FETCH_HEAD; fi; else git clone --depth 1 ${url} ${md} || ERRO=1; fi`)
      const win = winLines(m, ctxPT).find((l) => l.includes('git clone'))!
      expect(win).toContain(`} else { git -C ${wd} symbolic-ref -q HEAD | Out-Null; if ($LASTEXITCODE -eq 0) { git -C ${wd} pull --ff-only --quiet origin HEAD } `)
      expect(win).toContain(`elseif ((git -C ${wd} rev-parse --is-shallow-repository) -eq "true") { git -C ${wd} fetch --quiet --depth 1 origin HEAD; if ($LASTEXITCODE -eq 0) { git -C ${wd} checkout --quiet --detach FETCH_HEAD } } `)
      expect(win).toContain(`else { git -C ${wd} fetch --quiet origin HEAD; if ($LASTEXITCODE -eq 0) { git -C ${wd} checkout --quiet --detach FETCH_HEAD } } }`)
      // A plain `pull` fails on a detached HEAD; the update stays out of the error flag, as before.
      for (const line of [mac, win]) {
        expect(line).not.toMatch(/pull --ff-only --quiet(?! origin HEAD)/)
        expect(line.match(/ERRO=1|\$erro = \$true/g)).toHaveLength(1)
        expect(asciiOnly(line)).toBe(true)
      }
      if (hasBash) expect(bashOk(mac)).toBe(true)
    }
  })
  it('an item with security.commit from its own repository is cloned at that commit; an existing folder is left as it is (R27)', () => {
    const base = itemById('ollama')!
    const os = { win: 1, mac: 1, linux: 1 }
    const commit = 'a'.repeat(40)
    const url = 'https://github.com/Acme/Tool.git'
    const security = { ...(base.security || {}), commit }
    const skill = { ...base, repo: 'acme/tool', security, os, i: { t: 'skilldir' as const, url, dir: 'tool' } }
    const repo = { ...base, repo: 'acme/tool', security, os, i: { t: 'repo' as const, url, dir: 'tool' } }
    const cases = [
      { m: skill, mac: `"${MAC_CLAUDE_DIR}/skills/tool"`, win: '$destino' },
      { m: repo, mac: '"tool"', win: '"tool"' },
    ]
    for (const { m, mac: md, win: wd } of cases) {
      const mac = macLines(m, ctxPT).find((l) => l.includes('git clone'))!
      expect(mac).toBe(`if [ ! -d ${md} ]; then { git clone --depth 1 ${url} ${md} && git -C ${md} fetch --quiet --depth 1 origin ${commit} && git -C ${md} checkout --quiet --detach ${commit}; } || ERRO=1; fi`)
      const win = winLines(m, ctxPT).find((l) => l.includes('git clone'))!
      expect(win).toBe(
        `if (-not (Test-Path ${wd})) { git clone --depth 1 ${url} ${wd}; if ($LASTEXITCODE -eq 0) { git -C ${wd} fetch --quiet --depth 1 origin ${commit} }; ` +
          `if ($LASTEXITCODE -eq 0) { git -C ${wd} checkout --quiet --detach ${commit} }; if ($LASTEXITCODE -ne 0) { $erro = $true } }`,
      )
      // Never the remote HEAD: no pull and no FETCH_HEAD for a pinned item.
      for (const line of [mac, win]) {
        expect(line.includes('pull')).toBe(false)
        expect(line.includes('FETCH_HEAD')).toBe(false)
        expect(asciiOnly(line)).toBe(true)
      }
      if (hasBash) expect(bashOk(mac)).toBe(true)
    }
    // Another install address than the scanned repository: HEAD, as before.
    const other = { ...repo, i: { ...repo.i, url: 'https://github.com/someone/fork.git' } }
    expect(macLines(other, ctxPT).find((l) => l.includes('git clone'))!.includes(commit)).toBe(false)
    expect(winLines(other, ctxPT).find((l) => l.includes('git clone'))!.includes(commit)).toBe(false)
  })
  it('.bat, LEIA-ME and the .zip in the page language', () => {
    expect(batText(EN)).toContain('install-windows.ps1')
    expect(readme([itemById('ollama')!], [], ctxEN).startsWith('SPECIALIST AGENT - INSTALLER')).toBe(true)
    expect(readme([itemById('ollama')!], [], ctxPT)).not.toContain('PLUGA')
    const files = packageFiles([itemById('ollama')!], [], ctxPT)
    expect(files.map((a) => a.name)).toEqual(['INSTALAR-WINDOWS.bat', 'instalar-windows.ps1', 'instalar-mac.sh', 'INSTALAR-MAC.command', 'LEIA-ME.txt'])
    expect(files[1].content.startsWith('﻿') && files[1].content.includes('\r\n')).toBe(true)
    expect(files.filter((a) => a.executable).map((a) => a.name)).toEqual(['instalar-mac.sh', 'INSTALAR-MAC.command'])
  })
})
