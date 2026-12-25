// specialist-agent catalog [search] [flags] and catalog <id>
import { homedir } from 'node:os'
import { join } from 'node:path'
import { advancedPacksOf, advancedText, byStars, indexCatalog, isAdvanced, isAdvancedItem, isNew, kindLabel, licenseInfo, matchesSearch, resolveChoice, whereLong } from '@specialist-agent/core/catalog'
import { currentOS, OS_NAMES, parseOS, torchFor, verdict } from '@specialist-agent/core/hardware'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { commandExists } from '@specialist-agent/core/node/prereqs'
import type { LoadedCatalog } from '@specialist-agent/core/node/catalog'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { hasTorch, itemSteps, runText, STEP_TX_EN } from '@specialist-agent/core/plan'
import type { Environment, Catalog, CatalogIndex, CatalogItem, OS } from '@specialist-agent/core/types'
import { UsageError, flagText, type Flags } from '../args.ts'
import { catalogNote, claudeDir, defaultBase, getCatalog, needsNewerText } from '../context.ts'
import { printSteps } from '../install/print.ts'
import { BRAND, CLI, c, daysAgo, fail, field, fmtStars, relTime, say, wrap } from '../ui.ts'
import { itemLines } from './item-lines.ts'
import { showCombo } from './combos.ts'
import { langOf, say as tx } from '../lang.ts'

function choices(value: string | undefined, dict: Record<string, string | Environment>, key: string): string[] | null {
  if (value == null) return null
  const out: string[] = []
  for (const part of String(value).split(',').map((s) => s.trim()).filter(Boolean)) {
    const id = resolveChoice(part, dict, key)
    if (!id) throw new UsageError(tx(`"${part}" não é um valor válido para --${key}. Use: ${Object.keys(dict).join(', ')}`, `"${part}" is not a valid value for --${key}. Use: ${Object.keys(dict).join(', ')}`))
    out.push(id)
  }
  return out.length ? out : null
}

function listCatalog(terms: string[], flags: Flags, res: LoadedCatalog): number {
  const cat = res.catalog
  const types = choices(flagText(flags, 'type'), cat.kinds, 'type')
  const cats = choices(flagText(flags, 'category'), cat.categories, 'category')
  const locations = choices(flagText(flags, 'where'), cat.environments, 'where')
  const match = cat.items.filter(
    (m) =>
      matchesSearch(m, terms, cat) &&
      (!types || types.includes(m.kind)) &&
      (!cats || m.cats.some((k) => cats.includes(k))) &&
      (!locations || m.env.some((e) => locations.includes(e))),
  )
  const hidden = flags.all ? [] : match.filter((m) => isNew(m, cat) && m.kind !== 'mod')
  const list = match.filter((m) => !hidden.includes(m)).sort(byStars)
  say()
  say('  ' + c.bold(tx(`Catálogo do ${BRAND}`, `${BRAND} catalog`)) + c.dim(tx(` · ${list.length} de ${cat.items.length} projetos · ${catalogNote(res)}`, ` · ${list.length} of ${cat.items.length} projects · ${catalogNote(res)}`)))
  const filters = [
    terms.length && tx(`busca "${terms.join(' ')}"`, `search "${terms.join(' ')}"`),
    types && tx(`tipo ${types.map((t) => cat.kinds[t]).join(' ou ')}`, `type ${types.map((t) => cat.kinds[t]).join(' or ')}`),
    cats && `${tx('categoria', 'category')} ${cats.map((k) => cat.categories[k]).join(tx(' ou ', ' or '))}`,
    locations && `${tx('onde', 'where')} ${locations.map((e) => cat.environments[e]?.short).join(tx(' ou ', ' or '))}`,
  ].filter(Boolean)
  if (filters.length) say('  ' + c.dim(tx('Filtro: ', 'Filter: ') + filters.join(' · ')))
  say()
  if (!list.length) {
    say(hidden.length ? tx(`  Nada entre os projetos mais estrelados. Há ${hidden.length} projeto(s) novo(s) com esse filtro: use --all.`, `  Nothing among the most starred projects. There are ${hidden.length} new project(s) with this filter: use --all.`) : tx('  Nada encontrado. Tente outra palavra ou tire os filtros.', '  Nothing found. Try another word or remove the filters.'))
    say()
    return 0
  }
  list.forEach((m) => itemLines(m, cat))
  say()
  if (hidden.length) {
    const n = hidden.length
    const what = n === 1 ? tx('1 projeto novo, com menos de X estrelas, ficou de fora', '1 new project, with fewer than X stars, was left out') : tx(`${n} projetos novos, com menos de X estrelas, ficaram de fora`, `${n} new projects, with fewer than X stars, were left out`)
    say(c.dim(wrap(what.replace('X', String(cat.starThreshold)) + tx('. Para ver: --all', '. To see them: --all'), 2)))
  }
  say(tx(`  Detalhes  ${CLI} catalog <id>`, `  Details  ${CLI} catalog <id>`))
  say(tx(`  Instalar  ${CLI} install <id>`, `  Install  ${CLI} install <id>`))
  say()
  return 0
}

/** The name of the difficulty level, from the catalog, in lowercase. */
const levelName = (m: CatalogItem, cat: Catalog) => String((cat.levels as Record<string, string> | undefined)?.[String(m.lvl)] ?? m.lvl).toLowerCase()

function trustLines(m: CatalogItem, cat: Catalog) {
  if (isPrivate(m)) {
    say(c.yellow(wrap(tx('Item do seu catálogo privado: o Specialist Agent não leu nem verificou o código dele. Confira antes de instalar.', 'An item of your private catalog: Specialist Agent did not read or check its code. Check it before installing.'), 2)))
    return
  }
  const L = licenseInfo(m.gh.license, langOf())
  const trust = [tx(`★ ${fmtStars(m.gh.stars)} estrelas`, `★ ${fmtStars(m.gh.stars)} stars`), tx(`${m.gh.contributors} contribuidores`, `${m.gh.contributors} contributors`)]
  if (m.gh.push) trust.push(tx(`atualizado ${relTime(m.gh.push)}`, `updated ${relTime(m.gh.push)}`))
  if (m.gh.created) trust.push(tx(`criado ${relTime(m.gh.created)}`, `created ${relTime(m.gh.created)}`))
  if (m.gh.funding) trust.push(tx('aceita apoio', 'accepts support'))
  field(tx('Confiança', 'Trust'), trust.join(' · '))
  field(tx('Licença', 'License'), `${L.t}. ${L.d}`)
  if (m.house) say(c.yellow(wrap(tx(`Projeto da casa: é do mesmo autor do ${BRAND}. Segue as mesmas regras da vitrine, inclusive o aviso de projeto novo.`, `House project: by the same author as ${BRAND}. It follows the same rules as the others, including the new project warning.`), 2)))
  if (isNew(m, cat)) say(c.yellow(wrap(tx(`Projeto novo: tem menos de ${cat.starThreshold} estrelas. Confira o código antes de instalar.`, `New project: it has fewer than ${cat.starThreshold} stars. Check the code before installing.`), 2)))
  if (m.gh.push && daysAgo(m.gh.push) > 365) say(c.yellow(tx('  Sem atualização há mais de um ano.', '  No updates for more than a year.')))
  if (m.gh.archived) say(c.yellow(tx('  O autor arquivou este repositório.', '  The author archived this repository.')))
}

function showItem(m: CatalogItem, cat: Catalog, index: CatalogIndex, targetOS: OS | null): number {
  const os = currentOS(process.platform)
  const showOS = targetOS || os
  const r = m.req
  const tags = [kindLabel(m, cat), isPrivate(m) && tx('Privado', 'Private'), m.official && tx('Oficial', 'Official'), m.house && tx('Da casa', 'House'), isNew(m, cat) && tx('Projeto novo', 'New project')].filter(Boolean)
  say()
  say(`  ${c.bold(m.name)}  ${tags.map((t) => c.cyan(`[${t}]`)).join(' ')}${isAdvancedItem(m, cat.packs) ? ' ' + c.red(tx('[Uso avançado]', '[Advanced use]')) : ''}`)
  say('  ' + c.dim(isPrivate(m) ? m.i.url || m.repo : 'github.com/' + m.repo))
  if (m.sub) say('  ' + m.sub)
  say(wrap(m.what, 2))
  if (isAdvanced(m)) {
    say()
    say(c.yellow(wrap(tx('Uso avançado: ', 'Advanced use: ') + advancedText(m, 'risk'), 2)))
    const network = advancedText(m, 'network')
    if (network) say(c.yellow(wrap(tx('Rede: ', 'Network: ') + network, 2)))
  }
  for (const p of advancedPacksOf(m.id, cat.packs)) say(c.yellow(wrap(tx(`Uso avançado (pack ${p.name}): ${advancedText(p, 'risk')}`, `Advanced use (pack ${p.name}): ${advancedText(p, 'risk')}`), 2)))
  say()
  field(tx('Onde funciona', 'Works in'), whereLong(m.env, cat))
  field(tx('Categorias', 'Categories'), m.cats.map((k) => cat.categories[k] || k).join(', '))
  if (m.lvl) field(tx('Dificuldade', 'Difficulty'), tx(`${levelName(m, cat)} de instalar`, `${levelName(m, cat)} to install`))
  field(tx('Sistemas', 'Systems'), (['win', 'mac', 'linux'] as const).filter((o) => m.os[o]).map((o) => OS_NAMES[o]).join(', '))
  if (r.r) {
    const brand = r.gpu === 'nvidia' ? 'NVIDIA' : r.gpu === 'nv+apple' ? tx('NVIDIA ou Mac com chip Apple', 'NVIDIA or Mac with an Apple chip') : tx('(NVIDIA, AMD, Intel ou Mac)', '(NVIDIA, AMD, Intel or Mac)')
    field(tx('Placa ideal', 'Ideal card'), `${r.r} GB ${brand}${r.cpu ? tx('; também roda no processador, mais devagar', '; also runs on the processor, more slowly') : ''}`)
    field(tx('RAM ideal', 'Ideal RAM'), `${r.ram} GB`)
  }
  if (m.models) field(tx('Modelos de IA', 'AI models'), tx('Baixa alguns GB na primeira vez', 'Downloads a few GB the first time'))
  if (m.need.length) field(tx('Precisa de', 'Needs'), m.need.map((n) => cat.prerequisites[n] || n).join(', ') + tx(' (o instalador põe)', ' (the installer adds it)'))
  if (m.deps.length) field(tx('Vem junto', 'Comes along'), m.deps.map((d) => `${index.byId[d]?.name} (${d})`).join(', '))
  const usedBy = cat.items.filter((x) => x.deps.includes(m.id))
  if (usedBy.length) field(tx('Usado por', 'Used by'), usedBy.map((x) => `${x.name} (${x.id})`).join(', '))
  const needsPC = (m.env.includes('app') && (r.r || r.v)) || r.from || (hasTorch(m) && showOS === os)
  const pc = needsPC ? detectHardware({ os }) : null
  if (pc && (m.env.includes('app') || r.from)) {
    const v = verdict(m, pc, index.byId, langOf())
    field(tx('No seu PC', 'On your PC'), `${v.t}. ${v.d}${v.k === 'none' ? tx(` Veja com: ${CLI} pc`, ` Check with: ${CLI} pc`) : ''}`)
  }
  const torch = torchFor(showOS, showOS === os ? pc : null)
  if (m.run) field(tx('Como usar', 'How to use'), runText(m, torch))
  if (m.note) field(tx('Bom saber', 'Good to know'), m.note)
  if (m.env.includes('chat')) {
    field(tx('No navegador', 'In the browser'), m.chat === 'builtin' ? tx('Já vem pronta no Claude do navegador.', 'Already built into Claude in the browser.') : tx(`Baixe a pasta da skill em github.com/${m.repo}, compacte em .zip com o SKILL.md dentro e envie em Configurações, Capacidades, Skills.`, `Download the skill folder from github.com/${m.repo}, zip it with SKILL.md inside and upload it in Settings, Capabilities, Skills.`))
  }
  say()
  trustLines(m, cat)
  const has = showOS === os ? (cmd: string) => commandExists(cmd, os) : (cmd: string) => cmd === 'brew'
  const st = itemSteps(m, { os: showOS, base: defaultBase(), home: homedir(), claudeDir: claudeDir(), torch, seen: new Set(), has, join, tx: langOf() === 'en' ? STEP_TX_EN : undefined })
  say()
  say('  ' + c.bold(tx(`O que o instalador vai rodar no ${OS_NAMES[showOS]}`, `What the installer will run on ${OS_NAMES[showOS]}`)))
  if (st.status === 'skip') say(tx(`    Nada: ${st.reason}.`, `    Nothing: ${st.reason}.`))
  else printSteps(st.steps, '    ')
  say()
  say(tx(`  Instalar  ${CLI} install ${m.id}`, `  Install  ${CLI} install ${m.id}`))
  say()
  return 0
}

export async function cmdCatalog(terms: string[], flags: Flags): Promise<number> {
  const res = await getCatalog(flags)
  const cat = res.catalog
  const index = indexCatalog(cat)
  if (terms.length === 1 && !flags.type && !flags.category && !flags.where) {
    const id = terms[0]!.toLowerCase()
    const system = flagText(flags, 'os')
    if (index.byId[id]) return showItem(index.byId[id], cat, index, system ? parseOS(system, langOf()) : null)
    const newer = cat.newer?.find((m) => m.id === id)
    if (newer) {
      fail('  ' + needsNewerText(newer))
      return 1
    }
    const combo = id.replace(/^combo:/, '')
    if (index.packById[combo]) return showCombo(index.packById[combo], cat, index)
  }
  return listCatalog(terms, flags, res)
}
