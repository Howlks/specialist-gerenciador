// The team policy in the terminal (core/team-policy.md): which policies apply here, and what a refused request prints.
import { homedir } from 'node:os'
import { requirePolicy, type PolicyError } from '@specialist-agent/core/node/policy'
import { refusalText, refusedItems, type PolicySource, type RefusedItem } from '@specialist-agent/core/policy'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { resolveDeps } from '@specialist-agent/core/resolve'
import type { CatalogIndex, CatalogItem } from '@specialist-agent/core/types'
import { USER_DIR } from './context.ts'
import { say } from './lang.ts'
import { c, fail, say as print, tilde, wrap } from './ui.ts'

/** The policies of the open project and of this machine. Throws `PolicyError` when a file is there and is not valid. */
export const cliPolicy = (folder: string = process.cwd()): PolicySource[] => requirePolicy({ home: homedir(), root: USER_DIR, project: folder })

/** One refused item: name, id, reason, what pulled it in and the file that decided. */
export function refusalLine(r: RefusedItem, byId: Record<string, CatalogItem | undefined>): string {
  const why = refusalText(r)
  const via = r.via ? say(`, vem junto com ${r.via}`, `, comes with ${r.via}`) : ''
  return `${byId[r.id]?.name ?? r.id} (${r.id}): ${say(why.pt, why.en)}${via} [${tilde(r.file)}]`
}

/** The whole request stops: nothing is installed, not even the items the policy allows. */
export function printRefused(refused: readonly RefusedItem[], byId: Record<string, CatalogItem | undefined>): void {
  print()
  fail('  ' + say('Recusados pela política:', 'Refused by the policy:'))
  for (const r of refused) print(wrap('- ' + refusalLine(r, byId), 4))
  print('  ' + say('Nada foi instalado.', 'Nothing was installed.'))
}

/** An invalid policy is never ignored: the path and every problem. */
export function printPolicyError(err: PolicyError): void {
  fail('  ' + say('A política tem problemas, e nada instala até ela ser corrigida:', 'The policy has problems, and nothing installs until it is fixed:'))
  for (const f of err.files) {
    print('    ' + tilde(f.file))
    for (const p of f.problems) print(c.dim(wrap('- ' + say(p.pt, p.en), 6)))
  }
}

/**
 * Before a request goes to the manager, which does not know the project folder nor the private catalog yet: the reason
 * it cannot go, already printed (true), or false when it can.
 */
export function stopBeforeManager(ids: readonly string[], index: Pick<CatalogIndex, 'byId'>, sources: readonly PolicySource[] = cliPolicy()): boolean {
  const all = resolveDeps(ids, index.byId)
  const refused = refusedItems(all.ids, index.byId, sources, all.why)
  if (refused.length) {
    printRefused(refused, index.byId)
    return true
  }
  const own = all.ids.filter((id) => isPrivate(index.byId[id]))
  if (!own.length) return false
  fail('  ' + say(`O gerenciador ainda não mostra itens do catálogo privado: ${own.join(', ')}.`, `The manager does not show private catalog items yet: ${own.join(', ')}.`))
  print('  ' + say('Instale pelo terminal:', 'Install from the terminal:') + ` specialist-agent install ${ids.join(' ')}`)
  return true
}
