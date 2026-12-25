// The team policy in the terminal (core/team-policy.md): which policies apply here, and what a refused request prints.
import { homedir } from 'node:os'
import { requirePolicy, type PolicyError } from '@specialist-agent/core/node/policy'
import { UNREAD, checkChange } from '@specialist-agent/core/change-check'
import { policyRefusal, refusalText, refusedItems, type PolicySource, type RefusedItem } from '@specialist-agent/core/policy'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { withNewer } from '@specialist-agent/core/newer-types'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { resolveDeps } from '@specialist-agent/core/resolve'
import { commandRuns } from '@specialist-agent/core/command-runs'
import { connectorItems, itemsBehind, type RunsItems } from '@specialist-agent/core/connector-items'
import type { CatalogIndex, CatalogItem } from '@specialist-agent/core/types'
import type { ContextItem } from 'specialist-context'
import { USER_DIR } from './context.ts'
import { cliCatalogOrNull } from './context-controller.ts'
import { say as tx } from './lang.ts'
import { c, fail, say, tilde, wrap } from './ui.ts'

/** The policies of the open project and of this machine. Throws `PolicyError` when a file is there and is not valid. */
export const cliPolicy = (folder: string = process.cwd()): PolicySource[] => requirePolicy({ home: homedir(), root: USER_DIR, project: folder })

/** One refused item: name, id, reason, what pulled it in and the file that decided. */
export function refusalLine(r: RefusedItem & { as?: string }, byId: Record<string, CatalogItem | undefined>): string {
  const why = refusalText(r)
  const as = r.as ? tx(`, instalado aqui como "${r.as}"`, `, installed here as "${r.as}"`) : ''
  const via = r.via ? tx(`, vem junto com ${r.via}`, `, comes with ${r.via}`) : ''
  return `${byId[r.id]?.name ?? r.id} (${r.id}): ${tx(why.pt, why.en)}${via}${as} [${tilde(r.file)}]`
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
 * judged by its own name and the owner it is downloaded from, so a list of what is allowed also covers it. With several items for one program, a forbidden
 * one refuses, and one that is allowed is enough.
 */
export function commandRefusal(command: readonly string[], sources: readonly PolicySource[] = cliPolicy()): string | null {
  if (!sources.length) return null
  const catalog = cliCatalogOrNull()
  if (!catalog) return tx('há uma política da equipe, e não consegui ler o catálogo para conferir este conector', 'there is a team policy, and the catalog to check this connector with could not be read')
  const runs = commandRuns(command)
  // What only a newer app installs is judged too (core/catalog-validate-download.md R26).
  const known = withNewer(catalog).items
  const ids = connectorItems({ command: command[0], args: command.slice(1) }, known)
  const items = known.filter((m) => ids.includes(m.id))
  const outside = ids.filter((id) => !items.some((m) => m.id === id)).map((repo) => ({ id: repo, repo, i: { t: 'info' as const } }))
  const name = runs.packages[0]?.name ?? runs.programs[0]?.[0] ?? command[0]!
  const refused = (items.length || outside.length ? [...items, ...outside] : [{ id: name, repo: '', i: { t: 'info' as const } }]).map((m) => policyRefusal(m, sources))
  const r = refused.find((x) => x && x.reason !== 'not-allowed') ?? (refused.every(Boolean) ? refused[0] : null)
  if (!r) return null
  const why = refusalText(r)
  return tx(`a política da equipe não deixa abrir ${r.id}: ${why.pt} [${tilde(r.file)}]`, `the team policy does not let ${r.id} start: ${why.en} [${tilde(r.file)}]`)
}

type Touched = Pick<ContextItem, 'id' | 'name' | 'catalogId'> & RunsItems

/** What the policies do not let happen: turning on a refused item or one nobody can read before it is here, and taking a required one out (stash or removal). */
export function contextRefusals({ enable = [], leave = [] }: { enable?: readonly Touched[]; leave?: readonly Touched[] }, { sources, byId }: ContextPolicy) {
  // A connector under another name (R21): the reason names the catalog item, so it also says which one here it is.
  const as = (id: string) => (enable.some((i) => i.catalogId === id) ? undefined : enable.find((i) => i.runs?.includes(id))?.name)
  const check = checkChange({ enable, leave }, sources, byId)
  const refused = check.refused.map((r) => {
    const name = as(r.id)
    return name === undefined ? r : { ...r, as: name }
  })
  return { ...check, refused }
}

/**
 * Before a change of what the AI loads (core/team-policy.md R15): the reason it cannot happen, already printed (true), or
 * false when it can. Nothing of the change is done, not even the part the policy allows. `pinHint` is for a profile,
 * where pinning the item keeps it on.
 */
export function stopContextChange(change: Parameters<typeof contextRefusals>[0], policy: ContextPolicy, { pinHint = false } = {}): boolean {
  if (!policy.sources.length) return false
  const { refused, required, unread } = contextRefusals(change, policy)
  if (!refused.length && !required.length && !unread.length) return false
  say()
  if (refused.length || unread.length) {
    fail('  ' + tx('A política não deixa ligar:', 'The policy does not let these turn on:'))
    for (const r of refused) say(wrap('- ' + refusalLine(r, policy.byId), 4))
    for (const i of unread) say(wrap(`- ${i.name} (${i.id}): ${tx(UNREAD.pt, UNREAD.en)}`, 4))
  }
  if (required.length) {
    fail('  ' + tx('A política exige estes itens, e eles não podem sair:', 'The policy requires these items, so they cannot leave:'))
    for (const r of required) say(wrap(`- ${policy.byId[r.id]?.name ?? r.id} (${r.id}): ${tx('exigido por', 'required by')} ${tilde(r.file)}`, 4))
    if (pinHint) {
      const held = new Set(required.map((r) => r.id))
      const pins = [...new Set((change.leave ?? []).filter((i) => itemsBehind(i).some((id) => held.has(id))).map((i) => i.id))]
      say(wrap(tx('Para o perfil deixar esses itens ligados', 'To have the profile keep them on') + `: specialist-agent profile pin ${pins.join(' ')}`, 2))
    }
  }
  say('  ' + tx('Nada mudou.', 'Nothing changed.'))
  return true
}
