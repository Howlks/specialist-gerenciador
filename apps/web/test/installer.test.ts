import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { ITEMS, itemById } from '@/lib/catalog'
import { psQuote, quoteWithVar, shq, winMcp } from '@/features/installer/common'
import { genMac, macLines } from '@/features/installer/mac'
import { packageFiles, readme, batText } from '@/features/installer/package'
import { genWin, winLines } from '@/features/installer/windows'
import { EN, PT } from './support'

const ctxPT = { T: PT, marca: 'nvidia' as const, data: '02/11/2026' }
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
    expect(winLines(withTorch, { ...ctxPT, marca: 'amd' }).join('\n')).not.toContain('cuda')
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
  it('.bat, LEIA-ME and the .zip in the page language', () => {
    expect(batText(EN)).toContain('install-windows.ps1')
    expect(readme([itemById('ollama')!], [], ctxEN).startsWith('SPECIALIST AGENT - INSTALLER')).toBe(true)
    expect(readme([itemById('ollama')!], [], ctxPT)).not.toContain('PLUGA')
    const files = packageFiles([itemById('ollama')!], [], ctxPT)
    expect(files.map((a) => a.nome)).toEqual(['INSTALAR-WINDOWS.bat', 'instalar-windows.ps1', 'instalar-mac.sh', 'INSTALAR-MAC.command', 'LEIA-ME.txt'])
    expect(files[1].conteudo.startsWith('﻿') && files[1].conteudo.includes('\r\n')).toBe(true)
    expect(files.filter((a) => a.executavel).map((a) => a.nome)).toEqual(['instalar-mac.sh', 'INSTALAR-MAC.command'])
  })
})
