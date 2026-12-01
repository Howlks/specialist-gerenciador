// Common pieces of the installer scripts (Windows and Mac). Everything comes out in ASCII, without curly quotes.
import { neededPrereqs } from '@specialist-agent/core/prereqs'
import type { Instalacao, Item, SistemaOperacional } from '@/lib/catalogo'
import type { MarcaGPU } from '@/lib/estado'
import { ascii } from '@/lib/formato'
import type { Tradutor } from '@/lib/i18n/traduzir'

export interface ContextoScript {
  T: Tradutor
  /** GPU brand: on Windows with NVIDIA, PyTorch comes with CUDA. */
  marca: MarcaGPU
  /** Date printed in the header (fixed in the tests). */
  data: string
}

export const psq = (s: string) => ascii(s).replace(/"/g, "'").replace(/[$`]/g, '')
export const shq = (s: string) => ascii(s).replace(/"/g, "'").replace(/[$`\\]/g, '')
export const torch = (os: SistemaOperacional, marca: MarcaGPU) => (os === 'win' && marca === 'nvidia' ? 'cuda' : 'cpu')
export const comoUsar = (m: Item, os: SistemaOperacional, c: Pick<ContextoScript, 'T' | 'marca'>) =>
  String(c.T.tx(m, 'run')).replace(/\{TORCH\}/g, torch(os, c.marca))

/** Opening a page, a message only, or cloning and following the README count as a manual step. */
export const ehManual = (i: Instalacao) =>
  i.t === 'open' || i.t === 'info' || (i.t === 'repo' && !(i.all && i.all.length) && !i.pipLocal && !!(i.msg || i.msgWin || i.msgMac))

/** Git, uv, Node.js... in the right order, only for the items that have a version for the system (core package rule). */
export const preRequisitos = (lista: readonly Item[], os: SistemaOperacional): string[] => neededPrereqs(lista, os)

/** Manual step message in the page language (the English is in m.en). */
export function mensagem(m: Item, os: SistemaOperacional | '', T: Tradutor): string {
  const e = T.en && m.en ? m.en : {}
  const i = m.i
  const k = os === 'win' ? 'msgWin' : os === 'mac' ? 'msgMac' : ''
  const ok = (x: unknown) => (typeof x === 'string' && x.trim() ? x : '')
  return (k && ok(e[k])) || ok(e.msg) || (k && ok(i[k])) || ok(i.msg) || ''
}

/** "claude plugin marketplace add" only once: 0 = another command, 1 = first time, 2 = repeated. */
export function marketplace(c: string, vistos: Set<string>): 0 | 1 | 2 {
  if (!/^claude plugin marketplace add /.test(c)) return 0
  if (vistos.has(c)) return 2
  vistos.add(c)
  return 1
}

/** On Windows, an MCP connector that runs with npx needs "cmd /c" in front (Claude Code recommendation, same as the CLI). */
export const winMcp = (c: string) => String(c).replace(/^(claude mcp add\b.*?\s--\s+)(npx\s)/, '$1cmd /c $2')

export interface NomesArquivos {
  dir: string
  zip: string
  bat: string
  ps1: string
  sh: string
  cmd: string
  readme: string
  log: string
}

export const nomesArquivos = (T: Tradutor): NomesArquivos =>
  T.en
    ? { dir: 'specialist-agent-installer', zip: 'specialist-agent-installer.zip', bat: 'INSTALL-WINDOWS.bat', ps1: 'install-windows.ps1', sh: 'install-mac.sh', cmd: 'INSTALL-MAC.command', readme: 'README.txt', log: 'install.log' }
    : { dir: 'specialist-agent-instalador', zip: 'specialist-agent-instalador.zip', bat: 'INSTALAR-WINDOWS.bat', ps1: 'instalar-windows.ps1', sh: 'instalar-mac.sh', cmd: 'INSTALAR-MAC.command', readme: 'LEIA-ME.txt', log: 'instalacao.log' }
