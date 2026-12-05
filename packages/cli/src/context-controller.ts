// The context controller in the terminal and in the MCP connector: the home folder, the open project and the catalog.
// The controller is the specialist-context library with the manager's router and connector
// (`@specialist-agent/core/node/context-controller`).
import { homedir } from 'node:os'
import { createContextController, type ContextController } from '@specialist-agent/core/node/context-controller'
import type { Catalog } from '@specialist-agent/core/types'
import { AIS, AI_NAME, type Ai } from 'specialist-context'
import { UsageError, lookUp } from './args.ts'
import { loadCliCatalog } from './context.ts'
import { LEGACY_AI_VALUES } from './legacy-names.ts'

/** The catalog the terminal has (the program's or the downloaded copy), or null when none can be read. */
export function cliCatalogOrNull(): Catalog | null {
  try {
    return loadCliCatalog().catalog
  } catch {
    return null
  }
}

/**
 * The controller for this home folder and project. `catalog` is the one already loaded (`profile import --update`
 * passes the downloaded one); without it, the terminal's. Without any catalog, the profiles use only the words.
 */
export function openController(catalog: Catalog | null = cliCatalogOrNull()): ContextController {
  return createContextController({ home: homedir(), project: process.cwd(), catalog })
}

/** A list in Portuguese: "a, b ou c" (or "a, b e c"). */
export const listText = (words: readonly string[], last: 'ou' | 'e' | 'nem' = 'ou'): string =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}` : words.join('')

/** The values of --ai, from AIS: "claude, cursor, codex ou all" (`all: false` leaves all out). */
export const aiValues = ({ all = true, last = 'ou' }: { all?: boolean; last?: 'ou' | 'e' } = {}): string => listText(all ? [...AIS, 'all'] : AIS, last)

/** The names of the AIs, from AI_NAME: "Claude Code, Cursor nem Codex". */
export const aiNames = (last: 'ou' | 'e' | 'nem' = 'e'): string => listText(AIS.map((ai) => AI_NAME[ai]), last)

/** --ai with an id of AIS or all (the Portuguese `todas` is a hidden alias of all) */
export function readAi(value: string | undefined): Ai | 'all' | undefined {
  if (value === undefined) return undefined
  const v = value.toLowerCase().replace(/^claude-?code$/, 'claude')
  if (v === 'all' || lookUp(LEGACY_AI_VALUES, v) === 'all') return 'all'
  if ((AIS as readonly string[]).includes(v)) return v as Ai
  throw new UsageError(`IA desconhecida: ${value}. Use ${aiValues()}.`)
}

/** The MCP clients the controller supports, by the name they send in initialize. */
export const MCP_CLIENTS = 'claude-code (Claude Code), cursor (Cursor), codex (Codex)'

/**
 * The AI of an MCP client, only by the name it sends in initialize (claude-code, cursor-vscode, codex-mcp-client).
 * Without initialize, or with another name, returns null: the controller does not guess the AI and does not change any AI's disk.
 */
export function aiOfClient(name: string | undefined): Ai | null {
  const n = String(name || '').toLowerCase()
  if (n.includes('claude-code')) return 'claude'
  if (n.includes('cursor')) return 'cursor'
  if (n.includes('codex')) return 'codex'
  return null
}
