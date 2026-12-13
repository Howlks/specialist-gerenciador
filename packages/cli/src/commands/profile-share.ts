// specialist-agent profile export <id> and profile import <code>: a context controller profile as a SAP- code.
// Export only reads and prints. Import shows the preview first (what it installs, what it enables and stashes, the
// context and the seal of each item), asks [s/N] and only then writes the profile, runs the install plan and applies
// it. Only Claude Code for now. Neither talks to the local agent or the window: the question is the terminal's.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { AI_KINDS } from '@specialist-agent/core/ai-recipe'
import { advancedItems, advancedPacksFor, indexCatalog } from '@specialist-agent/core/catalog'
import { decodeProfile, encodeProfile, encodeSetup, isSetupCode, sharedProfileProblem, type SharedProfile, type SharedProfileProblem } from '@specialist-agent/core/codes'
import { contextCatalog, contextItem, fromLibrarySeal, type CatalogSeal } from '@specialist-agent/core/context-catalog'
import { currentOS } from '@specialist-agent/core/hardware'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { commandExists, hasPrereq } from '@specialist-agent/core/node/prereqs'
import { buildPlan, type Plan } from '@specialist-agent/core/plan'
import type { Catalog, CatalogItem, OS } from '@specialist-agent/core/types'
import {
  AI_NAME,
  PROFILES_FILE,
  catalogWeight,
  findProfile,
  formatTokens,
  freeProfileId,
  itemSeal,
  profileFromShared,
  sharedFromProfile,
  sharedSides,
  type ContextItem,
  type ControllerOptions,
  type Seal,
} from 'specialist-context'
import { UsageError, flagText, type Flags } from '../args.ts'
import { defaultBase } from '../context.ts'
import { readAi } from '../context-controller.ts'
import { executePlan, type Summary } from '../install/execute.ts'
import { printAdvanced, printPlan } from '../install/print.ts'
import { CLI, ask as askTerminal, c, fail, isYes, say, tilde, wrap } from '../ui.ts'
import { showChange } from './library.ts'

/** The library reads only the catalog fields its own (looser) type lists, under its own names. */
type LibraryCatalog = ControllerOptions['catalog']
const forLibrary = (catalog: Catalog): LibraryCatalog => contextCatalog(catalog)
/** The item's seal in the catalog's values (`warning`, `risk`). */
type ItemSeal = CatalogSeal<Seal>
const seal = (m: CatalogItem | undefined): ItemSeal => fromLibrarySeal(itemSeal(contextItem(m) as unknown as Parameters<typeof itemSeal>[0]))

/** A profile only enables and stashes what goes into the AI: skills, plugins, mods and MCP connectors. */
const inContext = (m: CatalogItem | undefined) => !!m && AI_KINDS.includes(m.kind)

export type ShareFormat = 'sap' | 'sa'

/** `--format`: `sap` (the default, the whole profile) or `sa` (only the list of items). */
export function readFormat(value: string | undefined): ShareFormat {
  if (value === undefined) return 'sap'
  const v = value.toLowerCase()
  if (v === 'sap' || v === 'sa') return v
  throw new UsageError(`Formato desconhecido: ${value}. Use sap (o padrão) ou sa.`)
}

const PROBLEM_TEXT: Record<SharedProfileProblem, string> = {
  id: 'o id precisa ter letras minúsculas, números e hífens, até 32',
  nome: 'o nome precisa ter de 1 a 40 letras',
  nota: 'a descrição precisa ter de 1 a 280 letras',
  palavras: 'são no máximo 60 palavras, cada uma com até 24 caracteres, sem espaço nem caractere de controle',
  categorias: 'são no máximo 20 categorias, cada uma com até 24 caracteres, sem espaço nem caractere de controle',
  items: 'o código leva de 1 a 100 itens do catálogo, sem repetir',
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** `profile export <id>`: prints the profile's code. Writes nothing and makes no network request. */
export function exportProfile(ctl: ContextController, catalog: Catalog | null, args: readonly string[], flags: Flags): number {
  const [name, ...extra] = args
  if (!name) throw new UsageError(`Diga qual perfil exportar: ${CLI} profile export <id>`)
  if (extra.length) throw new UsageError(`Um perfil por vez. Sobrou: ${extra.join(' ')}`)
  const format = readFormat(flagText(flags, 'format'))
  const all = ctl.profiles()
  const p = findProfile(all, name)
  if (!p) throw Object.assign(new Error(`Perfil desconhecido: ${name}. Perfis: ${all.map((x) => x.id).join(', ')}`), { userInput: true })
  if (!catalog) {
    fail('  Não consegui ler o catálogo: sem ele não dá para saber quais itens do perfil são do catálogo.')
    say('  Nenhum código foi gerado.')
    return 1
  }
  if (!p.description.trim()) {
    fail(`  O perfil ${p.id} não tem descrição.`)
    say(wrap(`Escreva uma em "descricao" no ~/.specialist-agent/${PROFILES_FILE}: ela vai junto no código, para quem recebe saber para que o perfil serve. Nenhum código foi gerado.`, 2))
    return 1
  }
  const { shared, leftOut } = sharedFromProfile(p, forLibrary(catalog))
  const byId = indexCatalog(catalog).byId
  const programs = [...shared.ligados, ...shared.guardados].filter((x) => !inContext(byId[x]))
  const out: SharedProfile = { ...shared, ligados: shared.ligados.filter((x) => inContext(byId[x])), guardados: shared.guardados.filter((x) => inContext(byId[x])) }
  const total = out.ligados.length + out.guardados.length
  if (!total || total > 100) {
    fail(total ? `  O perfil ${p.id} tem ${total} itens do catálogo, e o código leva no máximo 100.` : `  O perfil ${p.id} não tem nenhum item do catálogo para compartilhar.`)
    say('  Nenhum código foi gerado.')
    return 1
  }
  const problem = sharedProfileProblem(out)
  if (problem) {
    fail(`  O perfil ${p.id} não cabe num código: ${PROBLEM_TEXT[problem]}.`)
    say('  Nenhum código foi gerado.')
    return 1
  }
  say()
  if (format === 'sa') {
    say(encodeSetup([...out.ligados, ...out.guardados]))
    say()
    say(c.dim(wrap(`Este código SA- leva só a lista de ${plural(total, 'item', 'itens')}, para o site e a vitrine: não leva a nota nem o que fica ligado ou guardado. Para mandar o perfil inteiro, rode sem --format.`, 2)))
  } else {
    say(encodeProfile(out))
    say()
    say(c.dim(wrap(`Perfil ${p.id}: ${out.ligados.length} ${out.ligados.length === 1 ? 'fica ligado' : 'ficam ligados'} e ${out.guardados.length} na biblioteca. Quem recebe vê tudo antes e confirma com: ${CLI} profile import <código>`, 2)))
  }
  if (leftOut.length) say(c.dim(wrap(`${plural(leftOut.length, 'nome ficou', 'nomes ficaram')} de fora porque não ${leftOut.length === 1 ? 'é item' : 'são itens'} do catálogo (itens locais ou nomes soltos): ${leftOut.join(', ')}.`, 2)))
  if (programs.length) say(c.dim(wrap(`${plural(programs.length, 'programa ficou', 'programas ficaram')} de fora porque não ${programs.length === 1 ? 'entra' : 'entram'} no contexto da IA: ${programs.join(', ')}.`, 2)))
  say()
  return 0
}

/** What `profile import` uses from the computer; the tests replace them. */
export interface ImportDeps {
  execute?: (plan: Plan) => Summary
  ask?: (question: string) => Promise<string>
  os?: OS
  home?: string
  has?: (cmd: string) => boolean
  hasPrereq?: (id: string) => boolean | null
}

const SEAL_TEXT: Record<ItemSeal, string> = { ok: 'analisado', warning: 'atenção', risk: 'risco', none: 'sem selo' }
const SEAL_COLOR: Record<ItemSeal, (s: string) => string> = { ok: c.green, warning: c.yellow, risk: c.red, none: c.dim }

const names = (list: readonly string[], max = 12) => (list.length > max ? `${list.slice(0, max).join(', ')} e mais ${list.length - max}` : list.join(', '))
const itemNames = (list: readonly ContextItem[]) => names(list.map((i) => i.name))
const catalogIds = (items: readonly ContextItem[]) => new Set(items.flatMap((i) => (i.catalogId ? [i.catalogId.toLowerCase()] : [])))

/**
 * `profile import <code>`: the preview, the question and then, in order, write the profile, run the plan and apply it.
 * Nothing in the code becomes a command or a path: the plan comes only from catalog items, by id.
 */
export async function importProfile(ctl: ContextController, catalog: Catalog | null, args: readonly string[], flags: Flags, deps: ImportDeps = {}): Promise<number> {
  const [code, ...extra] = args
  if (!code) throw new UsageError(`Cole o código do perfil: ${CLI} profile import SAP-...`)
  if (extra.length) throw new UsageError(`Um código por vez. Sobrou: ${extra.join(' ')}`)
  const asked = readAi(flagText(flags, 'ai'))
  if (asked !== undefined && asked !== 'claude') throw new UsageError('Por enquanto, o profile import só funciona no Claude Code: use --ai claude ou deixe sem --ai.')
  const ai = 'claude' as const
  const shared = decodeProfile(code)
  if ('error' in shared) {
    if (shared.error === 'version') {
      fail('  Este código foi feito por uma versão mais nova do Specialist Agent.')
      say(`  Atualize e rode de novo: npx ${CLI}@latest profile import <código>`)
    } else if (isSetupCode(code)) {
      const prefix = String(code).trim().split('-')[0]!.toUpperCase()
      fail(`  Este é um código ${prefix}-: ele traz uma lista de itens, não um perfil.`)
      say(`  Para instalar os itens: ${CLI} install <código>`)
    } else fail('  Este código de perfil não é válido. Confira se copiou ele inteiro (começa com SAP-).')
    say('  Nada mudou.')
    return 1
  }
  if (!catalog) {
    fail('  Não consegui ler o catálogo: sem ele não dá para saber o que o perfil instala.')
    say('  Nada mudou.')
    return 1
  }
  const libraryCatalog = forLibrary(catalog)
  const sides = sharedSides(shared, libraryCatalog)
  if (sides.missing.length) {
    fail(`  O código tem ${plural(sides.missing.length, 'item que não está', 'itens que não estão')} neste catálogo: ${sides.missing.join(', ')}.`)
    say(wrap(`Baixe o catálogo mais novo e tente de novo: ${CLI} profile import <código> --update. Nada mudou.`, 2))
    return 1
  }
  // A profile only enables and stashes what goes into the AI (R9): a code that lists a program is refused.
  const index = indexCatalog(catalog)
  const programs = [...shared.ligados, ...shared.guardados].filter((x) => !inContext(index.byId[x]))
  if (programs.length) {
    fail(`  O código pede para ligar ou guardar ${plural(programs.length, 'programa', 'programas')}: ${programs.join(', ')}.`)
    say(wrap('Um perfil só liga e guarda o que entra no contexto da IA (skills, plugins, mods e conectores MCP). Nada mudou.', 2))
    return 1
  }

  // What the profile would do: the id it gets, what is already in Claude Code and what the plan installs.
  const id =freeProfileId(shared.id, ctl.profiles().map((p) => p.id))
  const profile = profileFromShared(shared, id, libraryCatalog)
  const installed = catalogIds(ctl.items(ai))
  const isInstalled = (x: string) => installed.has(x.toLowerCase())
  const everything = [...sides.enabled, ...sides.stashed]
  const toInstall = everything.filter((x) => !isInstalled(x))
  // A program that comes as a dependency is installed but never enabled or stashed: it does not enter the context.
  const enabledNew = sides.enabled.filter((x) => !isInstalled(x) && inContext(index.byId[x]))
  const stashedNew = sides.stashed.filter((x) => !isInstalled(x) && inContext(index.byId[x]))
  const programsNew = toInstall.filter((x) => !inContext(index.byId[x]))
  const change = ctl.applyProfile(profile, ai, { simulate: true })
  let plan: Plan | null = null
  if (toInstall.length) {
    const os = deps.os ?? currentOS(process.platform)
    const home = deps.home ?? homedir()
    const built = buildPlan(toInstall, catalog, index, {
      os,
      ai,
      pc: null,
      base: defaultBase(home),
      home,
      join,
      has: deps.has ?? ((cmd) => commandExists(cmd, os)),
      hasPrereq: deps.hasPrereq ?? ((x) => hasPrereq(x, os)),
      isRoot: typeof process.getuid === 'function' && process.getuid() === 0,
    })
    // buildPlan brings back every dependency: one already in Claude Code is not installed again.
    const wanted = new Set(toInstall)
    plan = { ...built, items: built.items.filter((it) => wanted.has(it.m.id)) }
  }
  const active = plan ? plan.items.filter((it) => it.status !== 'skip').map((it) => it.m.id) : []
  const advItems = advancedItems(toInstall, index.byId)
  const advPacks = advancedPacksFor(toInstall, catalog.packs)
  const advanced = new Set([...advItems.map((m) => m.id), ...advPacks.flatMap((p) => p.mods)])
  const nameOf = (x: string) => index.byId[x]?.name ?? x

  // Preview: it only reads.
  say()
  say(`  ${c.bold(`Perfil ${shared.nome}`)}${c.dim(` · id ${id}${id !== shared.id ? ` (já existe um ${shared.id})` : ''} · ${AI_NAME[ai]}`)}`)
  say(wrap(shared.nota, 4))
  if (shared.palavras.length) say(c.dim(wrap(`Palavras: ${shared.palavras.join(', ')}`, 4)))
  if (plan) printPlan(plan, { catalogNote: 'Só o que ainda não está no Claude Code.' })
  else {
    say()
    say('  ' + c.bold('Instala'))
    say(c.dim('    Nada: tudo o que o perfil usa já está instalado.'))
  }
  say()
  say('  ' + c.bold('Liga e guarda'))
  if (change.enable.length) say(wrap(`${c.green('Liga')} (${change.enable.length}): ${itemNames(change.enable)}`, 4))
  if (enabledNew.length) say(wrap(`${c.green('Instala e deixa ligado')} (${enabledNew.length}): ${names(enabledNew.map(nameOf))}`, 4))
  if (change.store.length) say(wrap(`${c.cyan('Guarda na biblioteca')} (${change.store.length}): ${itemNames(change.store)}`, 4))
  if (stashedNew.length) say(wrap(`${c.cyan('Instala e guarda na biblioteca')} (${stashedNew.length}): ${names(stashedNew.map(nameOf))}`, 4))
  if (programsNew.length) say(wrap(`${c.dim('Instala, programa fora do contexto da IA')} (${programsNew.length}): ${names(programsNew.map(nameOf))}`, 4))
  if (change.pinned.length) say(wrap(c.dim(`Ficam (fixos ou com hooks): ${itemNames(change.pinned)}`), 4))
  if (!change.enable.length && !change.store.length && !toInstall.length) say(c.dim('    Nada a mudar.'))
  say()
  say('  ' + c.bold('Contexto'))
  const savings = change.savings
  say(`    Com o que você já tem: ${savings > 0 ? c.green(`~${formatTokens(savings)} tokens a menos`) : savings < 0 ? `~${formatTokens(-savings)} tokens a mais` : 'o mesmo de agora'} por conversa.`)
  if (enabledNew.length) {
    const weight = catalogWeight(enabledNew, libraryCatalog)
    const without = weight.withoutEstimate.length
    say(wrap(`Os novos que ficam ligados pesam ~${formatTokens(weight.tokens)} tokens por conversa${without ? ` (${plural(without, 'item sem estimativa, contado', 'itens sem estimativa, contados')} como 0)` : ''}.`, 4))
  }
  say()
  say('  ' + c.bold('Segurança dos itens a instalar'))
  if (!toInstall.length) say(c.dim('    Nada a instalar.'))
  for (const x of toInstall) {
    const s = seal(index.byId[x])
    say(`    ${nameOf(x)}  ${c.dim(x)} · ${SEAL_COLOR[s](SEAL_TEXT[s])}${advanced.has(x) ? c.yellow(' · uso avançado') : ''}`)
  }
  printAdvanced(advItems, advPacks)

  // A code from another person never installs an item at risk: no answer or flag unlocks it.
  const risky = toInstall.filter((x) => seal(index.byId[x]) === 'risk')
  if (risky.length) {
    say()
    fail(`  Com selo risco: ${risky.join(', ')}.`)
    say(wrap('Um código de outra pessoa não instala item com selo risco. Nada foi gravado nem instalado.', 2))
    return 1
  }
  if (flags.dryRun) {
    say()
    say(c.bold('  Simulação: nada mudou.') + c.dim(' Para gravar o perfil, rode sem --dry-run.'))
    return 0
  }

  // The question always comes: there is no --yes in profile.
  const what = active.length ? `gravar o perfil ${id}, instalar ${plural(active.length, 'item', 'itens')} e aplicar` : `gravar o perfil ${id} e aplicar`
  say()
  const answer = await (deps.ask ?? askTerminal)(advItems.length + advPacks.length ? `  Leu os avisos de uso avançado e quer ${what} agora? [s/N] ` : `  Quer ${what} agora? [s/N] `)
  if (!isYes(answer)) {
    say('  Cancelado. Nada mudou.')
    return 0
  }

  // (1) the profile, (2) the plan, (3) apply, only with everything in Claude Code.
  const saved = ctl.saveProfile(profile)
  say(c.green(`  ✓ Perfil ${id} gravado em ${tilde(saved.file)}.`))
  if (plan && active.length) {
    const summary = (deps.execute ?? executePlan)(plan)
    const unfinished = [...summary.failed, ...summary.manual].map((it) => it.m.name)
    if (unfinished.length) {
      say()
      fail(`  O perfil não foi aplicado: ${names(unfinished)} ${unfinished.length === 1 ? 'não terminou' : 'não terminaram'} de instalar.`)
      say(wrap(`Quando terminar, aplique com: ${CLI} profile ${id}`, 2))
      return 1
    }
  }
  const after = catalogIds(ctl.items(ai))
  const missing = everything.filter((x) => inContext(index.byId[x]) && !after.has(x.toLowerCase()))
  if (missing.length) {
    say()
    fail(`  O perfil não foi aplicado: não achei no ${AI_NAME[ai]} ${names(missing.map(nameOf))}.`)
    say(wrap(`Quando ${missing.length === 1 ? 'ele estiver instalado' : 'eles estiverem instalados'}, aplique com: ${CLI} profile ${id}`, 2))
    return 1
  }
  const r = ctl.applyProfile(id, ai)
  showChange(r)
  say(c.dim(`\n  Para voltar: ${CLI} profile --restore`))
  say()
  return r.errors.length ? 1 : 0
}
