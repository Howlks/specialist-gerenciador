// The context controller in the terminal and in the MCP connector: the home folder, the open project and the catalog.
import { homedir } from 'node:os'
import { criarControlador, type Controlador } from '@specialist-agent/core/node/controlador/controlador'
import { IAS, type IA } from '@specialist-agent/core/controlador/tipos'
import type { Catalog } from '@specialist-agent/core/types'
import { UsageError, lookUp } from './args.ts'
import { loadCliCatalog } from './context.ts'
import { LEGACY_AI_VALUES } from './legacy-names.ts'

export function abrirControlador(): Controlador {
  let catalog: Catalog | null = null
  try {
    catalog = loadCliCatalog().catalog
  } catch {
    // without a catalog, the profiles use only the words
  }
  return criarControlador({ home: homedir(), projeto: process.cwd(), catalog })
}

/** --ai claude | cursor | codex | all (the Portuguese `todas` is a hidden alias of all) */
export function lerIa(valor: string | undefined): IA | 'all' | undefined {
  if (valor === undefined) return undefined
  const v = valor.toLowerCase().replace(/^claude-?code$/, 'claude')
  if (v === 'all' || lookUp(LEGACY_AI_VALUES, v) === 'all') return 'all'
  if ((IAS as readonly string[]).includes(v)) return v as IA
  throw new UsageError(`IA desconhecida: ${valor}. Use claude, cursor, codex ou all.`)
}

/** The MCP clients the controller supports, by the name they send in initialize. */
export const CLIENTES_MCP = 'claude-code (Claude Code), cursor (Cursor), codex (Codex)'

/**
 * The AI of an MCP client, only by the name it sends in initialize (claude-code, cursor-vscode, codex-mcp-client).
 * Without initialize, or with another name, returns null: the controller does not guess the AI and does not change any AI's disk.
 */
export function iaDoCliente(nome: string | undefined): IA | null {
  const n = String(nome || '').toLowerCase()
  if (n.includes('claude-code')) return 'claude'
  if (n.includes('cursor')) return 'cursor'
  if (n.includes('codex')) return 'codex'
  return null
}
