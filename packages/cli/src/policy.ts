// The team policy in the terminal (core/team-policy.md): which policies apply here, and what a refused request prints.
import { homedir } from 'node:os'
import { requirePolicy, type PolicyError } from '@specialist-agent/core/node/policy'
import { heldItems, policyRefusal, refusalText, refusedItems, type PolicySource, type RefusedItem } from '@specialist-agent/core/policy'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { withNewer } from '@specialist-agent/core/newer-types'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { resolveDeps } from '@specialist-agent/core/resolve'
import { itemsOfCommand, npxCommand } from '@specialist-agent/core/sandbox'
import type { CatalogIndex, CatalogItem } from '@specialist-agent/core/types'
import type { ContextItem } from 'specialist-context'
import { USER_DIR } from './context.ts'
import { cliCatalogOrNull } from './context-controller.ts'
import { say as tx } from './lang.ts'
import { c, fail, say, tilde, wrap } from './ui.ts'

/** The policies of the open project and of this machine. Throws `PolicyError` when a file is there and is not valid. */
export const cliPolicy = (folder: string = process.cwd()): PolicySource[] => requirePolicy({ home: homedir(), root: USER_DIR, project: folder })

/** One refused item: name, id, reason, what pulled it in and the file that decided. */
export function refusalLine(r: RefusedItem, byId: Record<string, CatalogItem | undefined>): string {
  const why = refusalText(r)
  const via = r.via ? tx(`, vem junto com ${r.via}`, `, comes with ${r.via}`) : ''
  return `${byId[r.id]?.name ?? r.id} (${r.id}): ${tx(why.pt, why.en)}${via} [${tilde(r.file)}]`
}

/** The whole request stops: nothing is installed, not even the items the policy allows. */
export function printRefused(refused: readonly RefusedItem[], byId: Record<string, CatalogItem | undefined>): void {
  say()
  fail('  ' + tx('Recusados pela política:', 'Refused by the policy:'))
  for (const r of refused) say(wrap('- ' + refusalLine(r, byId), 4))
  say('  ' + tx('Nada foi instalado.', 'Nothing was installed.'))
}

/** An invalid policy is never ignored: the path and every problem. */
export function printPolicyError(err: PolicyError): void {
  fail('  ' + tx('A política tem problemas, e nada instala nem muda até ela ser corrigida:', 'The policy has problems, and nothing installs or changes until it is fixed:'))
  for (const f of err.files) {
    say('    ' + tilde(f.file))
    for (const p of f.problems) say(c.dim(wrap('- ' + tx(p.pt, p.en), 6)))
  }
}

/**
 * Before a request goes to the manager, which does not know the project folder and takes no request with a private item: the reason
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
  fail('  ' + tx(`Um item do catálogo privado não vai em um pedido ao gerenciador: ${own.join(', ')}.`, `A private catalog item does not go in a request to the manager: ${own.join(', ')}.`))
  say('  ' + tx('Instale em "Descobrir", na janela, ou pelo terminal:', 'Install it in "Discover", in the window, or from the terminal:') + ` specialist-agent install ${ids.join(' ')}`)
  return true
}

/** The policies and the catalog items they judge by. */
export interface ContextPolicy {
  sources: readonly PolicySource[]
  byId: CatalogIndex['byId']
}

/** The policies for a change of what is on, stashed or installed; the catalog is read only when there is one. */
export function contextPolicy(sources: readonly PolicySource[] = cliPolicy()): ContextPolicy {
  const catalog = sources.length ? cliCatalogOrNull() : null
  return { sources, byId: catalog ? indexCatalog(withNewer(catalog)).byId : {} }
}

/**
 * Why the policies do not let this connector start, or null (core/team-policy.md R20). A program in no catalog item is
 * judged by its own name, so a list of what is allowed also covers it. With several items for one program, a forbidden
 * one refuses, and one that is allowed is enough.
 */
export function commandRefusal(command: readonly string[], sources: readonly PolicySource[] = cliPolicy()): string | null {
  if (!sources.length) return null
  const catalog = cliCatalogOrNull()
  if (!catalog) return tx('há uma política da equipe, e não consegui ler o catálogo para conferir este conector', 'there is a team policy, and the catalog to check this connector with could not be read')
  const name = npxCommand(command)?.name ?? command[0]!
  const items = itemsOfCommand(command, withNewer(catalog).items)
  const refused = (items.length ? items : [{ id: name, repo: '', i: { t: 'info' as const } }]).map((m) => policyRefusal(m, sources))
  const r = refused.find((x) => x && x.reason !== 'not-allowed') ?? (refused.every(Boolean) ? refused[0] : null)
  if (!r) return null
  const why = refusalText(r)
  return tx(`a política da equipe não deixa abrir ${r.id}: ${why.pt} [${tilde(r.file)}]`, `the team policy does not let ${r.id} start: ${why.en} [${tilde(r.file)}]`)
}

type Touched = Pick<ContextItem, 'id' | 'name' | 'catalogId'>
const idsOf = (items: readonly Touched[]) => [...new Set(items.flatMap((i) => (i.catalogId ? [i.catalogId] : [])))]

/** What the policies do not let happen: turning on a refused item, and taking a required one out (stash or removal). */
export function contextRefusals({ enable = [], leave = [] }: { enable?: readonly Touched[]; leave?: readonly Touched[] }, { sources, byId }: ContextPolicy) {
  return { refused: refusedItems(idsOf(enable), byId, sources), required: heldItems(idsOf(leave), byId, sources) }
}

/**
 * Before a change of what the AI loads (core/team-policy.md R15): the reason it cannot happen, already printed (true), or
 * false when it can. Nothing of the change is done, not even the part the policy allows. `pinHint` is for a profile,
 * where pinning the item keeps it on.
 */
export function stopContextChange(change: Parameters<typeof contextRefusals>[0], policy: ContextPolicy, { pinHint = false } = {}): boolean {
  const { refused, required } = contextRefusals(change, policy)
  if (!refused.length && !required.length) return false
  say()
  if (refused.length) {
    fail('  ' + tx('A política não deixa ligar:', 'The policy does not let these turn on:'))
    for (const r of refused) say(wrap('- ' + refusalLine(r, policy.byId), 4))
  }
  if (required.length) {
    fail('  ' + tx('A política exige estes itens, e eles não podem sair:', 'The policy requires these items, so they cannot leave:'))
    for (const r of required) say(wrap(`- ${policy.byId[r.id]?.name ?? r.id} (${r.id}): ${tx('exigido por', 'required by')} ${tilde(r.file)}`, 4))
    if (pinHint) {
      const held = new Set(required.map((r) => r.id))
      const pins = [...new Set((change.leave ?? []).filter((i) => i.catalogId && held.has(i.catalogId)).map((i) => i.id))]
      say(wrap(tx('Para o perfil deixar esses itens ligados', 'To have the profile keep them on') + `: specialist-agent profile pin ${pins.join(' ')}`, 2))
    }
  }
  say('  ' + tx('Nada mudou.', 'Nothing changed.'))
  return true
}
