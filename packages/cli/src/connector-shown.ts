// What a connector runs, for whoever decides whether it comes back or goes back a version (core/cli-update-and-list.md R12,
// core/cli-rollback.md R6): the command or the address and every other field, with each secret left out and a hidden character as its code.
import { cleanConnector, connectorRuns } from '@specialist-agent/core/backup/secrets'
import { showHidden } from '@specialist-agent/core/private-catalog'
import type { Entry } from '@specialist-agent/manager/shared/types'
import { maskSecrets } from 'specialist-context'
import { say as tx } from './lang.ts'

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** A connector's own configuration in one line; the fields whose value is not shown are named. */
export function shownConfig(config: unknown, home: string): string {
  if (!isObj(config)) return tx('não consegui ler o que ele roda', 'could not read what it runs')
  const { value, fields } = cleanConnector(config, home)
  const hidden = fields.length ? tx(` (valor não mostrado: ${fields.join(', ')})`, ` (value not shown: ${fields.join(', ')})`) : ''
  return connectorRuns(value) + showHidden(hidden, { exact: true })
}

/** What the connectors of an installed item run, one line each: the item itself or the ones of the same catalog item. */
export function shownConnectors(e: Entry, entries: readonly Entry[]): string[] {
  const mine = entries.filter((x) => x.source === 'mcp' && x.description && (x.key === e.key || (!!e.itemId && x.itemId === e.itemId) || (!!e.itemId && !!x.runs?.includes(e.itemId))))
  const lines = mine.map((x) => tx(`Conector ${x.id} roda: `, `Connector ${x.id} runs: `) + maskSecrets(x.description!))
  // A plugin says only which catalog items its connectors are.
  if (e.runs?.length) lines.push(tx('Os conectores dele rodam o mesmo que: ', 'Its connectors run the same as: ') + e.runs.join(', '))
  return lines.map((x) => showHidden(x, { line: true }))
}