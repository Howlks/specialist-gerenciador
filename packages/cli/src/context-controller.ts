// The context controller in the terminal and in the MCP connector: the home folder, the open project and the catalog.
// The controller is the specialist-context library with the manager's router and connector
// (`@specialist-agent/core/node/context-controller`).
import { homedir } from 'node:os'
import { createContextController, type ContextController } from '@specialist-agent/core/node/context-controller'
import type { Catalog } from '@specialist-agent/core/types'
import { AIS, AI_NAME, CLIENT_NAMES, aiOfClientName, type Ai } from 'specialist-context'
import { UsageError } from './args.ts'
import { loadCliCatalog } from './context.ts'
import { langOf, say as tx } from './lang.ts'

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

/** Whether Claude Code already has a connector with this name. A configuration that cannot be read says nothing: `claude` gives its own error. */
export const claudeHas = (name: string) => {
  try {
    return openController().hasClaudeConnector(name)
  } catch {
    return false
  }
}

const LAST_EN = { ou: 'or', e: 'and', nem: 'or' }

/** A list as text: "a, b ou c" (or "a, b e c"); in English, "a, b or c" (or "a, b and c"). */
export const listText = (words: readonly string[], last: 'ou' | 'e' | 'nem' = 'ou'): string =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} ${langOf() === 'pt' ? last : LAST_EN[last]} ${words[words.length - 1]}` : words.join('')

/** The values of --ai, from AIS: "claude, cursor, codex ou all" (`all: false` leaves all out). */
export const aiValues = ({ all = true, last = 'ou' }: { all?: boolean; last?: 'ou' | 'e' } = {}): string => listText(all ? [...AIS, 'all'] : AIS, last)

/** The names of the AIs, from AI_NAME: "Claude Code, Cursor nem Codex". */
export const aiNames = (last: 'ou' | 'e' | 'nem' = 'e'): string => listText(AIS.map((ai) => AI_NAME[ai]), last)

/** --ai with an id of AIS or all */
export function readAi(value: string | undefined): Ai | 'all' | undefined {
  if (value === undefined) return undefined
  const v = value.toLowerCase().replace(/^claude-?code$/, 'claude')
  if (v === 'all') return 'all'
  if ((AIS as readonly string[]).includes(v)) return v as Ai
  throw new UsageError(tx(`IA desconhecida: ${value}. Use ${aiValues()}.`, `Unknown AI: ${value}. Use ${aiValues()}.`))
}

/** The `clientInfo.name` substring of each AI, in the order they are checked: the library's table (more-ais-and-manifest.md R16). */
export const CLIENT_SUBSTRINGS = CLIENT_NAMES

/** The MCP clients the controller supports, by the name they send in initialize. */
export const MCP_CLIENTS = CLIENT_SUBSTRINGS.map(([sub, ai]) => `${sub} (${AI_NAME[ai]})`).join(', ')

/**
 * The AI of an MCP client, only by the name it sends in initialize (claude-code, cursor-vscode, codex-mcp-client).
 * Without initialize, or with another name, returns null: the controller does not guess the AI and does not change any AI's disk.
 */
export function aiOfClient(name: string | undefined): Ai | null {
  return aiOfClientName(name)
}
