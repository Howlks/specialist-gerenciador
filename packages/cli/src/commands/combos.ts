// specialist-gerenciador combos [id]
import { advancedText, indexCatalog, packHasAdvanced } from '@specialist-agent/core/catalog'
import { encodeSetup } from '@specialist-agent/core/codes'
import { resolveDeps, suggest } from '@specialist-agent/core/resolve'
import type { Catalog, CatalogIndex, Pack } from '@specialist-agent/core/types'
import type { Flags } from '../args.ts'
import { getCatalog } from '../context.ts'
import { CLI, c, fail, say, wrap } from '../ui.ts'
import { itemLines } from './item-lines.ts'

function showCombos(cat: Catalog, index: CatalogIndex): number {
  say()
  say('  ' + c.bold(`Combos prontos (${cat.pacotes.length})`))
  for (const p of cat.pacotes) {
    say()
    say(`  ${c.bold(p.name)}  ${c.dim(p.id)}${p.house ? '  ' + c.cyan('da casa') : ''}${packHasAdvanced(p, index.byId) ? '  ' + c.red('uso avançado') : ''}`)
    if (p.goal) say(c.dim(wrap(p.goal, 4)))
    say(wrap(p.mods.map((id) => index.byId[id]?.name).join(', '), 4))
  }
  say()
  say(`  Ver um combo  ${CLI} combos <id>`)
  say(`  Instalar      ${CLI} instalar combo:<id>`)
  say()
  return 0
}

export function showCombo(p: Pack, cat: Catalog, index: CatalogIndex): number {
  const { ids, why } = resolveDeps(p.mods, index.byId)
  say()
  say(`  ${c.bold(p.name)}  ${c.dim(p.id)}${p.house ? '  ' + c.cyan('da casa') : ''}${packHasAdvanced(p, index.byId) ? '  ' + c.red('uso avançado') : ''}`)
  if (p.goal) say(wrap(p.goal, 2))
  const risco = advancedText(p, 'risco')
  if (risco) say(c.yellow(wrap('Uso avançado: ' + risco, 2)))
  say()
  say('  ' + c.bold(`Itens (${p.mods.length})`))
  p.mods.forEach((id) => itemLines(index.byId[id]!, cat))
  const extra = ids.filter((id) => !p.mods.includes(id))
  if (extra.length) {
    say()
    say('  ' + c.bold(`Vem junto (${extra.length})`))
    extra.forEach((id) => say(`  ${index.byId[id]?.name}  ${c.dim(`${id} · porque ${index.byId[why[id]!]?.name} precisa`)}`))
  }
  say()
  say(`  Instalar  ${CLI} instalar combo:${p.id}`)
  say(`  Simular   ${CLI} instalar combo:${p.id} --simular`)
  say(`  Código    ${encodeSetup(p.mods)}`)
  say()
  return 0
}

export async function cmdCombos(args: string[], flags: Flags): Promise<number> {
  const res = await getCatalog(flags)
  const index = indexCatalog(res.catalog)
  if (!args.length) return showCombos(res.catalog, index)
  const id = args[0]!.toLowerCase().replace(/^combo:/, '')
  if (index.packById[id]) return showCombo(index.packById[id], res.catalog, index)
  fail(`  Não achei o combo "${args[0]}".`)
  const tips = suggest(id, res.catalog).filter((s) => s.startsWith('combo:'))
  if (tips.length) say(`  Você quis dizer: ${tips.map((s) => s.slice(6)).join(', ')}?`)
  say(`  Veja todos com: ${CLI} combos`)
  return 1
}
