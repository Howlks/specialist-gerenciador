// specialist-agent combos [id]
import { advancedText, indexCatalog, packHasAdvanced } from '@specialist-agent/core/catalog'
import { encodeSetup } from '@specialist-agent/core/codes'
import { resolveDeps, suggest } from '@specialist-agent/core/resolve'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import type { Catalog, CatalogIndex, Pack } from '@specialist-agent/core/types'
import type { Flags } from '../args.ts'
import { getCatalog } from '../context.ts'
import { CLI, c, fail, say, wrap } from '../ui.ts'
import { itemLines } from './item-lines.ts'
import { say as tx } from '../lang.ts'

/** The mark of a pack from the private catalog. */
const privateTag = (p: Pack) => (isPrivate(p) ? '  ' + c.cyan(tx('privado', 'private')) : '')

/** The SA- code never carries a private id: it is made to be shared. */
function codeLines(p: Pack, index: CatalogIndex): void {
  const shared = p.mods.filter((id) => !isPrivate(index.byId[id]))
  const left = p.mods.length - shared.length
  if (shared.length) say(tx(`  Código    ${encodeSetup(shared)}`, `  Code      ${encodeSetup(shared)}`))
  if (left) say(c.dim(wrap(tx(`O código não leva ${left} do catálogo privado.`, `The code leaves out ${left} from the private catalog.`), 2)))
}

function showCombos(cat: Catalog, index: CatalogIndex): number {
  say()
  say('  ' + c.bold(tx(`Combos prontos (${cat.packs.length})`, `Ready-made packs (${cat.packs.length})`)))
  for (const p of cat.packs) {
    say()
    say(`  ${c.bold(p.name)}  ${c.dim(p.id)}${privateTag(p)}${p.house ? '  ' + c.cyan(tx('da casa', 'house')) : ''}${packHasAdvanced(p, index.byId) ? '  ' + c.red(tx('uso avançado', 'advanced use')) : ''}`)
    if (p.goal) say(c.dim(wrap(p.goal, 4)))
    say(wrap(p.mods.map((id) => index.byId[id]?.name).join(', '), 4))
  }
  say()
  say(tx(`  Ver um combo  ${CLI} combos <id>`, `  See a pack    ${CLI} combos <id>`))
  say(tx(`  Instalar      ${CLI} install combo:<id>`, `  Install       ${CLI} install combo:<id>`))
  say()
  return 0
}

export function showCombo(p: Pack, cat: Catalog, index: CatalogIndex): number {
  const { ids, why } = resolveDeps(p.mods, index.byId)
  say()
  say(`  ${c.bold(p.name)}  ${c.dim(p.id)}${privateTag(p)}${p.house ? '  ' + c.cyan(tx('da casa', 'house')) : ''}${packHasAdvanced(p, index.byId) ? '  ' + c.red(tx('uso avançado', 'advanced use')) : ''}`)
  if (p.goal) say(wrap(p.goal, 2))
  const risk = advancedText(p, 'risk')
  if (risk) say(c.yellow(wrap(tx('Uso avançado: ', 'Advanced use: ') + risk, 2)))
  say()
  say('  ' + c.bold(tx(`Itens (${p.mods.length})`, `Items (${p.mods.length})`)))
  p.mods.forEach((id) => itemLines(index.byId[id]!, cat))
  const extra = ids.filter((id) => !p.mods.includes(id))
  if (extra.length) {
    say()
    say('  ' + c.bold(tx(`Vem junto (${extra.length})`, `Comes along (${extra.length})`)))
    extra.forEach((id) => say(`  ${index.byId[id]?.name}  ${c.dim(tx(`${id} · porque ${index.byId[why[id]!]?.name} precisa`, `${id} · because ${index.byId[why[id]!]?.name} needs it`))}`))
  }
  say()
  say(tx(`  Instalar  ${CLI} install combo:${p.id}`, `  Install   ${CLI} install combo:${p.id}`))
  say(tx(`  Simular   ${CLI} install combo:${p.id} --dry-run`, `  Simulate  ${CLI} install combo:${p.id} --dry-run`))
  codeLines(p, index)
  say()
  return 0
}

export async function cmdCombos(args: string[], flags: Flags): Promise<number> {
  const res = await getCatalog(flags)
  const index = indexCatalog(res.catalog)
  if (!args.length) return showCombos(res.catalog, index)
  const id = args[0]!.toLowerCase().replace(/^combo:/, '')
  if (index.packById[id]) return showCombo(index.packById[id], res.catalog, index)
  fail(tx(`  Não achei o combo "${args[0]}".`, `  Could not find the pack "${args[0]}".`))
  const tips = suggest(id, res.catalog).filter((s) => s.startsWith('combo:'))
  if (tips.length) say(tx(`  Você quis dizer: ${tips.map((s) => s.slice(6)).join(', ')}?`, `  Did you mean: ${tips.map((s) => s.slice(6)).join(', ')}?`))
  say(tx(`  Veja todos com: ${CLI} combos`, `  See all of them with: ${CLI} combos`))
  return 1
}
