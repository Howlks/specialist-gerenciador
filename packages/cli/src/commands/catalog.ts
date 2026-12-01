// specialist-agent catalogo [search] [flags] and catalogo <id>
import { homedir } from 'node:os'
import { join } from 'node:path'
import { advancedPacksOf, advancedText, byStars, indexCatalog, isAdvanced, isAdvancedItem, isNew, kindLabel, licenseInfo, matchesSearch, resolveChoice, whereLong } from '@specialist-agent/core/catalog'
import { currentOS, OS_NAMES, parseOS, torchFor, verdict } from '@specialist-agent/core/hardware'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { commandExists } from '@specialist-agent/core/node/prereqs'
import type { LoadedCatalog } from '@specialist-agent/core/node/catalog'
import { hasTorch, itemSteps, runText } from '@specialist-agent/core/plan'
import type { Environment, Catalog, CatalogIndex, CatalogItem, OS } from '@specialist-agent/core/types'
import { UsageError, flagText, type Flags } from '../args.ts'
import { catalogNote, defaultBase, getCatalog } from '../context.ts'
import { printSteps } from '../install/print.ts'
import { BRAND, CLI, c, daysAgo, field, fmtStars, relTime, say, wrap } from '../ui.ts'
import { itemLines } from './item-lines.ts'
import { showCombo } from './combos.ts'

function choices(value: string | undefined, dict: Record<string, string | Environment>, key: string): string[] | null {
  if (value == null) return null
  const out: string[] = []
  for (const part of String(value).split(',').map((s) => s.trim()).filter(Boolean)) {
    const id = resolveChoice(part, dict, key)
    if (!id) throw new UsageError(`"${part}" não é um valor válido para --${key}. Use: ${Object.keys(dict).join(', ')}`)
    out.push(id)
  }
  return out.length ? out : null
}

function listCatalog(terms: string[], flags: Flags, res: LoadedCatalog): number {
  const cat = res.catalog
  const types = choices(flagText(flags, 'tipo'), cat.tipos, 'tipo')
  const cats = choices(flagText(flags, 'categoria'), cat.categorias, 'categoria')
  const locations = choices(flagText(flags, 'onde'), cat.ambientes, 'onde')
  const match = cat.itens.filter(
    (m) =>
      matchesSearch(m, terms, cat) &&
      (!types || types.includes(m.kind)) &&
      (!cats || m.cats.some((k) => cats.includes(k))) &&
      (!locations || m.env.some((e) => locations.includes(e))),
  )
  const hidden = flags.todos ? [] : match.filter((m) => isNew(m, cat) && m.kind !== 'mod')
  const list = match.filter((m) => !hidden.includes(m)).sort(byStars)
  say()
  say('  ' + c.bold(`Catálogo do ${BRAND}`) + c.dim(` · ${list.length} de ${cat.itens.length} projetos · ${catalogNote(res)}`))
  const filters = [
    terms.length && `busca "${terms.join(' ')}"`,
    types && `tipo ${types.map((t) => cat.tipos[t]).join(' ou ')}`,
    cats && `categoria ${cats.map((k) => cat.categorias[k]).join(' ou ')}`,
    locations && `onde ${locations.map((e) => cat.ambientes[e]?.curto).join(' ou ')}`,
  ].filter(Boolean)
  if (filters.length) say('  ' + c.dim('Filtro: ' + filters.join(' · ')))
  say()
  if (!list.length) {
    say(hidden.length ? `  Nada entre os projetos mais estrelados. Há ${hidden.length} projeto(s) novo(s) com esse filtro: use --todos.` : '  Nada encontrado. Tente outra palavra ou tire os filtros.')
    say()
    return 0
  }
  list.forEach((m) => itemLines(m, cat))
  say()
  if (hidden.length) {
    const n = hidden.length
    const what = n === 1 ? '1 projeto novo, com menos de X estrelas, ficou de fora' : `${n} projetos novos, com menos de X estrelas, ficaram de fora`
    say(c.dim(wrap(what.replace('X', String(cat.limiteEstrelas)) + '. Para ver: --todos', 2)))
  }
  say(`  Detalhes  ${CLI} catalogo <id>`)
  say(`  Instalar  ${CLI} instalar <id>`)
  say()
  return 0
}

function trustLines(m: CatalogItem, cat: Catalog) {
  const L = licenseInfo(m.gh.licenca)
  const trust = [`★ ${fmtStars(m.gh.estrelas)} estrelas`, `${m.gh.contribuidores} contribuidores`]
  if (m.gh.push) trust.push(`atualizado ${relTime(m.gh.push)}`)
  if (m.gh.criado) trust.push(`criado ${relTime(m.gh.criado)}`)
  if (m.gh.apoio) trust.push('aceita apoio')
  field('Confiança', trust.join(' · '))
  field('Licença', `${L.t}. ${L.d}`)
  if (m.house) say(c.yellow(wrap(`Projeto da casa: é do mesmo autor do ${BRAND}. Segue as mesmas regras da vitrine, inclusive o aviso de projeto novo.`, 2)))
  if (isNew(m, cat)) say(c.yellow(wrap(`Projeto novo: tem menos de ${cat.limiteEstrelas} estrelas. Confira o código antes de instalar.`, 2)))
  if (m.gh.push && daysAgo(m.gh.push) > 365) say(c.yellow('  Sem atualização há mais de um ano.'))
  if (m.gh.arquivado) say(c.yellow('  O autor arquivou este repositório.'))
}

function showItem(m: CatalogItem, cat: Catalog, index: CatalogIndex, targetOS: OS | null): number {
  const os = currentOS(process.platform)
  const showOS = targetOS || os
  const r = m.req
  const tags = [kindLabel(m, cat), m.official && 'Oficial', m.house && 'Da casa', isNew(m, cat) && 'Projeto novo'].filter(Boolean)
  say()
  say(`  ${c.bold(m.name)}  ${tags.map((t) => c.cyan(`[${t}]`)).join(' ')}${isAdvancedItem(m, cat.pacotes) ? ' ' + c.red('[Uso avançado]') : ''}`)
  say('  ' + c.dim('github.com/' + m.repo))
  if (m.sub) say('  ' + m.sub)
  say(wrap(m.what, 2))
  if (isAdvanced(m)) {
    say()
    say(c.yellow(wrap('Uso avançado: ' + advancedText(m, 'risco'), 2)))
    const network = advancedText(m, 'rede')
    if (network) say(c.yellow(wrap('Rede: ' + network, 2)))
  }
  for (const p of advancedPacksOf(m.id, cat.pacotes)) say(c.yellow(wrap(`Uso avançado (pack ${p.name}): ${advancedText(p, 'risco')}`, 2)))
  say()
  field('Onde funciona', whereLong(m.env, cat))
  field('Categorias', m.cats.map((k) => cat.categorias[k] || k).join(', '))
  if (m.lvl) field('Dificuldade', `${String(m.lvl)} de instalar`)
  field('Sistemas', (['win', 'mac', 'linux'] as const).filter((o) => m.os[o]).map((o) => OS_NAMES[o]).join(', '))
  if (r.r) {
    const brand = r.gpu === 'nvidia' ? 'NVIDIA' : r.gpu === 'nv+apple' ? 'NVIDIA ou Mac com chip Apple' : '(NVIDIA, AMD, Intel ou Mac)'
    field('Placa ideal', `${r.r} GB ${brand}${r.cpu ? '; também roda no processador, mais devagar' : ''}`)
    field('RAM ideal', `${r.ram} GB`)
  }
  if (m.models) field('Modelos de IA', 'Baixa alguns GB na primeira vez')
  if (m.need.length) field('Precisa de', m.need.map((n) => cat.prerequisitos[n] || n).join(', ') + ' (o instalador põe)')
  if (m.deps.length) field('Vem junto', m.deps.map((d) => `${index.byId[d]?.name} (${d})`).join(', '))
  const usedBy = cat.itens.filter((x) => x.deps.includes(m.id))
  if (usedBy.length) field('Usado por', usedBy.map((x) => `${x.name} (${x.id})`).join(', '))
  const needsPC = (m.env.includes('app') && (r.r || r.v)) || r.from || (hasTorch(m) && showOS === os)
  const pc = needsPC ? detectHardware({ os }) : null
  if (pc && (m.env.includes('app') || r.from)) {
    const v = verdict(m, pc, index.byId)
    field('No seu PC', `${v.t}. ${v.d}${v.k === 'none' ? ` Veja com: ${CLI} pc` : ''}`)
  }
  const torch = torchFor(showOS, showOS === os ? pc : null)
  if (m.run) field('Como usar', runText(m, torch))
  if (m.note) field('Bom saber', m.note)
  if (m.env.includes('chat')) {
    field('No navegador', m.chat === 'builtin' ? 'Já vem pronta no Claude do navegador.' : `Baixe a pasta da skill em github.com/${m.repo}, compacte em .zip com o SKILL.md dentro e envie em Configurações, Capacidades, Skills.`)
  }
  say()
  trustLines(m, cat)
  const has = showOS === os ? (cmd: string) => commandExists(cmd, os) : (cmd: string) => cmd === 'brew'
  const st = itemSteps(m, { os: showOS, base: defaultBase(), home: homedir(), torch, seen: new Set(), has, join })
  say()
  say('  ' + c.bold(`O que o instalador vai rodar no ${OS_NAMES[showOS]}`))
  if (st.status === 'skip') say(`    Nada: ${st.reason}.`)
  else printSteps(st.steps, '    ')
  say()
  say(`  Instalar  ${CLI} instalar ${m.id}`)
  say()
  return 0
}

export async function cmdCatalog(terms: string[], flags: Flags): Promise<number> {
  const res = await getCatalog(flags)
  const cat = res.catalog
  const index = indexCatalog(cat)
  if (terms.length === 1 && !flags.tipo && !flags.categoria && !flags.onde) {
    const id = terms[0]!.toLowerCase()
    const system = flagText(flags, 'sistema')
    if (index.byId[id]) return showItem(index.byId[id], cat, index, system ? parseOS(system) : null)
    const combo = id.replace(/^combo:/, '')
    if (index.packById[combo]) return showCombo(index.packById[combo], cat, index)
  }
  return listCatalog(terms, flags, res)
}
