import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { ITENS, itemPorId } from '@/lib/catalogo'
import { winMcp } from '@/features/instalador/comum'
import { genMac, linhasMac } from '@/features/instalador/mac'
import { arquivosDoPacote, leiaMe, textoBat } from '@/features/instalador/pacote'
import { genWin, linhasWin } from '@/features/instalador/windows'
import { EN, PT } from './apoio'

const ctxPT = { T: PT, marca: 'nvidia' as const, data: '02/11/2026' }
const ctxEN = { ...ctxPT, T: EN }
const soAscii = (s: string) => ![...s].some((c) => c.charCodeAt(0) > 127)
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
const temBash = (() => {
  try {
    execFileSync('bash', ['-c', 'exit 0'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

describe('scripts do instalador', () => {
  const todos = [...ITENS]
  it('só ASCII, com a pasta SpecialistAgent, nos dois idiomas', () => {
    for (const ctx of [ctxPT, ctxEN]) {
      const win = genWin(todos, ctx)
      const mac = genMac(todos, ctx)
      expect(soAscii(win) && soAscii(mac)).toBe(true)
      expect(win).toContain('Join-Path $HOME "SpecialistAgent"')
      expect(mac).toContain('BASE="$HOME/SpecialistAgent"')
      if (temBash) expect(bashOk(mac)).toBe(true)
    }
    expect(genWin([itemPorId('ollama')!], ctxPT)).toContain('instalador para Windows')
    expect(genWin(todos, ctxEN)).toContain('installer for Windows')
    expect(genWin(todos, ctxEN)).toContain('==== Summary ====')
    expect(genMac(todos, ctxEN)).toContain('installer for Mac')
  })
  it('marketplace não repete e já existente não conta como erro', () => {
    const mkt = genWin(todos, ctxPT).split('\n').filter((l) => l.startsWith('claude plugin marketplace add'))
    expect(mkt.length).toBe(new Set(mkt).size)
    expect(mkt.some((l) => l.includes('LASTEXITCODE'))).toBe(false)
  })
  it('conector MCP com npx no Windows ganha cmd /c, igual ao CLI', () => {
    expect(winMcp('claude mcp add --scope user playwright -- npx @playwright/mcp@latest')).toBe('claude mcp add --scope user playwright -- cmd /c npx @playwright/mcp@latest')
    expect(winMcp('claude mcp add --scope user blender -- uvx mcp-for-blender')).toBe('claude mcp add --scope user blender -- uvx mcp-for-blender')
    expect(winMcp('npx -y skills add x')).toBe('npx -y skills add x')
    const comNpx = ITENS.filter((m) => (m.i.c || []).some((c) => /^claude mcp add .* -- npx /.test(c)))
    expect(comNpx.length).toBeGreaterThan(0)
    for (const m of comNpx) expect(linhasWin(m, ctxPT).some((l) => l.includes(' -- cmd /c npx '))).toBe(true)
    expect(comNpx.flatMap((m) => linhasMac(m, ctxPT)).some((l) => l.includes('cmd /c'))).toBe(false)
  })
  it('PyTorch com CUDA só no Windows com NVIDIA', () => {
    const comTorch = ITENS.find((m) => (m.i.all || []).some((c) => c.includes('{TORCH}')))
    if (!comTorch) return
    expect(linhasWin(comTorch, ctxPT).join('\n')).toContain('cuda')
    expect(linhasWin(comTorch, { ...ctxPT, marca: 'amd' }).join('\n')).not.toContain('cuda')
  })
  it('.bat, LEIA-ME e o .zip no idioma da página', () => {
    expect(textoBat(EN)).toContain('install-windows.ps1')
    expect(leiaMe([itemPorId('ollama')!], [], ctxEN).startsWith('SPECIALIST AGENT - INSTALLER')).toBe(true)
    expect(leiaMe([itemPorId('ollama')!], [], ctxPT)).not.toContain('PLUGA')
    const arquivos = arquivosDoPacote([itemPorId('ollama')!], [], ctxPT)
    expect(arquivos.map((a) => a.nome)).toEqual(['INSTALAR-WINDOWS.bat', 'instalar-windows.ps1', 'instalar-mac.sh', 'INSTALAR-MAC.command', 'LEIA-ME.txt'])
    expect(arquivos[1].conteudo.startsWith('﻿') && arquivos[1].conteudo.includes('\r\n')).toBe(true)
    expect(arquivos.filter((a) => a.executavel).map((a) => a.nome)).toEqual(['instalar-mac.sh', 'INSTALAR-MAC.command'])
  })
})
