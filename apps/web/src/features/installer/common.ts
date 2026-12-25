// Common pieces of the installer scripts (Windows and Mac). Everything comes out in ASCII, without curly quotes.
import { neededPrereqs } from '@specialist-agent/core/prereqs'
import { ruleCommand, STEP_TX_EN, TXT } from '@specialist-agent/core/plan'
import type { Installation, Item, OperatingSystem } from '@/lib/catalog'
import type { GpuBrand } from '@/lib/state'
import { ascii } from '@/lib/format'
import type { Translator } from '@/lib/i18n/translate'

export interface ScriptContext {
  T: Translator
  /** GPU brand: on Windows with NVIDIA, PyTorch comes with CUDA. */
  brand: GpuBrand
  /** Date printed in the header (fixed in the tests). */
  date: string
}

export const psQuote = (s: string) => ascii(s).replace(/"/g, "'").replace(/[$`]/g, '')
export const shq = (s: string) => ascii(s).replace(/"/g, "'").replace(/[$`\\]/g, '')
const SLOT = 'SAVARSLOT'
/** A screen text with a script variable (`$nome`, `$1`) in its {x}: the text is quoted, the variable survives. */
export const quoteWithVar = (quote: (s: string) => string, text: (x: string) => string, variable: string) => quote(text(SLOT)).split(SLOT).join(variable)
export const torch = (os: OperatingSystem, brand: GpuBrand) => (os === 'win' && brand === 'nvidia' ? 'cuda' : 'cpu')
export const howToUse = (m: Item, os: OperatingSystem, c: Pick<ScriptContext, 'T' | 'brand'>) =>
  String(c.T.tx(m, 'run')).replace(/\{TORCH\}/g, torch(os, c.brand))

/** Opening a page, a message only, or cloning and following the README count as a manual step. */
export const isManualInstall = (i: Installation) =>
  i.t === 'open' || i.t === 'info' || i.t === 'rulefile' || (i.t === 'repo' && !(i.all && i.all.length) && !i.pipLocal && !!(i.msg || i.msgWin || i.msgMac))

/** Git, uv, Node.js... in the right order, only for the items that have a version for the system (core package rule). */
export const prerequisites = (list: readonly Item[], os: OperatingSystem): string[] => neededPrereqs(list, os)

/** Manual step message in the page language (the English is in m.en). */
export function message(m: Item, os: OperatingSystem | '', T: Translator): string {
  const e = T.en && m.en ? m.en : {}
  const i = m.i
  if (i.t === 'rulefile') return (T.en ? STEP_TX_EN : TXT).rule(ruleCommand(m.id))
  const k = os === 'win' ? 'msgWin' : os === 'mac' ? 'msgMac' : ''
  const ok = (x: unknown) => (typeof x === 'string' && x.trim() ? x : '')
  return (k && ok(e[k])) || ok(e.msg) || (k && ok(i[k])) || ok(i.msg) || ''
}

/** "claude plugin marketplace add" only once: 0 = another command, 1 = first time, 2 = repeated. */
export function marketplace(c: string, seen: Set<string>): 0 | 1 | 2 {
  if (!/^claude plugin marketplace add /.test(c)) return 0
  if (seen.has(c)) return 2
  seen.add(c)
  return 1
}

/** On Windows, an MCP connector that runs with npx needs "cmd /c" in front (Claude Code recommendation, same as the CLI). */
export const winMcp = (c: string) => String(c).replace(/^(claude mcp add\b.*?\s--\s+)(npx\s)/, '$1cmd /c $2')

export interface FileNames {
  dir: string
  zip: string
  bat: string
  ps1: string
  sh: string
  cmd: string
  readme: string
  log: string
}

export const fileNames = (T: Translator): FileNames =>
  T.en
    ? { dir: 'specialist-agent-installer', zip: 'specialist-agent-installer.zip', bat: 'INSTALL-WINDOWS.bat', ps1: 'install-windows.ps1', sh: 'install-mac.sh', cmd: 'INSTALL-MAC.command', readme: 'README.txt', log: 'install.log' }
    : { dir: 'specialist-agent-instalador', zip: 'specialist-agent-instalador.zip', bat: 'INSTALAR-WINDOWS.bat', ps1: 'instalar-windows.ps1', sh: 'instalar-mac.sh', cmd: 'INSTALAR-MAC.command', readme: 'LEIA-ME.txt', log: 'instalacao.log' }

/** What keeps the installer's own score (which item it is on, what worked): it says nothing about what runs. */
const BOOKKEEPING = /^(?:passo|fim) "|^\$(?:manuais|pulados) \+= |^(?:MANUAIS|PULADOS)=/i
const FAILED = / ; if \(\$LASTEXITCODE -ne 0\) \{ \$erro = \$true \}|; if \(\$LASTEXITCODE -ne 0\) \{ \$erro = \$true \}| \|\| ERRO=1/g

/** The copy of an agent file, inside the check that leaves another agent of the same name alone (core/agents-in-catalog.md R2). */
const GUARDED_COPY = /^if .*; else (cp .+?)(?: \|\| ERRO=1)?; fi$|^if .*\} else \{ (Copy-Item .+) \}$/

/** The lines of an item as a person reads them: the commands, and what the script would say as a comment (site/scripts-and-zip.md R28). */
export function shownLines(lines: readonly string[]): string[] {
  return lines.flatMap((line) => {
    if (BOOKKEEPING.test(line)) return []
    const copy = GUARDED_COPY.exec(line)
    if (copy) return [copy[1] ?? copy[2]!]
    const said = /^(?:Write-Host|echo) "([^"]*)"/.exec(line) ?? /^(?:\$links \+= |LINKS\+=\()"([^"]*)"/.exec(line)
    return [said ? `# ${said[1]}` : line.replace(FAILED, '')]
  })
}
