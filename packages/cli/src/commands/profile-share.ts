// specialist-agent profile export <id> and profile import <code>: a context controller profile as a SAP- code.
// Export only reads and prints. Import shows the preview first (what it installs, what it enables and stashes, the
// context and the seal of each item), asks [s/N] and only then writes the profile, runs the install plan and applies
// it. Only Claude Code for now. Neither talks to the local agent or the window: the question is the terminal's.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { AI_KINDS } from '@specialist-agent/core/ai-recipe'
import { advancedItems, advancedPacksFor, indexCatalog, localizeCatalog } from '@specialist-agent/core/catalog'
import { decodeProfile, encodeProfile, encodeSetup, isSetupCode, sharedProfileProblem, type SharedProfile, type SharedProfileProblem } from '@specialist-agent/core/codes'
import { sealMarks } from '@specialist-agent/core/filters'
import { currentOS } from '@specialist-agent/core/hardware'
import { withNewer } from '@specialist-agent/core/newer-types'
import { type ContextController, judged } from '@specialist-agent/core/node/context-controller'
import { commandExists, hasPrereq } from '@specialist-agent/core/node/prereqs'
import { buildPlan, type Plan } from '@specialist-agent/core/plan'
import type { PolicySource } from '@specialist-agent/core/policy'
import { sealWords } from '@specialist-agent/core/seal-texts'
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
import { claudeDir, defaultBase } from '../context.ts'
import { readAi } from '../context-controller.ts'
import { executePlan, type Summary } from '../install/execute.ts'
import { printAdvanced, printPlan } from '../install/print.ts'
import { cliPolicy, printRefused, stopContextChange } from '../policy.ts'
import { CLI, ask as askTerminal, c, fail, isYes, say, tilde, wrap } from '../ui.ts'
import { showChange } from './library.ts'
import { langOf, say as tx } from '../lang.ts'

/** The library reads only the catalog fields its own (looser) type lists. */
type LibraryCatalog = ControllerOptions['catalog']
const forLibrary = (catalog: Catalog): LibraryCatalog => catalog as unknown as LibraryCatalog
type ItemSeal = Seal
const seal = (m: CatalogItem | undefined): ItemSeal => itemSeal(m as unknown as Parameters<typeof itemSeal>[0])

/** A profile only enables and stashes what goes into the AI: skills, plugins, mods and MCP connectors. */
const inContext = (m: CatalogItem | undefined) => !!m && AI_KINDS.includes(m.kind)

export type ShareFormat = 'sap' | 'sa'

/** `--format`: `sap` (the default, the whole profile) or `sa` (only the list of items). */
export function readFormat(value: string | undefined): ShareFormat {
  if (value === undefined) return 'sap'
  const v = value.toLowerCase()
  if (v === 'sap' || v === 'sa') return v
  throw new UsageError(tx(`Formato desconhecido: ${value}. Use sap (o padrão) ou sa.`, `Unknown format: ${value}. Use sap (the default) or sa.`))
}

const PROBLEM_TEXT: Record<SharedProfileProblem, string> = {
  get id() { return tx('o id precisa ter letras minúsculas, números e hífens, até 32', 'the id needs lowercase letters, numbers and hyphens, up to 32') },
  get name() { return tx('o nome precisa ter de 1 a 40 letras', 'the name needs 1 to 40 characters') },
  get note() { return tx('a descrição precisa ter de 1 a 280 letras', 'the description needs 1 to 280 characters') },
  get keywords() { return tx('são no máximo 60 palavras, cada uma com até 24 caracteres, sem espaço nem caractere de controle', 'at most 60 keywords, each up to 24 characters, with no spaces or control characters') },
  get categories() { return tx('são no máximo 20 categorias, cada uma com até 24 caracteres, sem espaço nem caractere de controle', 'at most 20 categories, each up to 24 characters, with no spaces or control characters') },
  get items() { return tx('o código leva de 1 a 100 itens do catálogo, sem repetir', 'the code takes 1 to 100 catalog items, with no repeats') },
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** `profile export <id>`: prints the profile's code. Writes nothing and makes no network request. */
export function exportProfile(ctl: ContextController, catalog: Catalog | null, args: readonly string[], flags: Flags): number {
  const [name, ...extra] = args
  if (!name) throw new UsageError(tx(`Diga qual perfil exportar: ${CLI} profile export <id>`, `Say which profile to export: ${CLI} profile export <id>`))
  if (extra.length) throw new UsageError(tx(`Um perfil por vez. Sobrou: ${extra.join(' ')}`, `One profile at a time. Left over: ${extra.join(' ')}`))
  const format = readFormat(flagText(flags, 'format'))
  const all = ctl.profiles()
  const p = findProfile(all, name)
  if (!p) throw Object.assign(new Error(tx(`Perfil desconhecido: ${name}. Perfis: ${all.map((x) => x.id).join(', ')}`, `Unknown profile: ${name}. Profiles: ${all.map((x) => x.id).join(', ')}`)), { userInput: true })
  if (!catalog) {
    fail(tx('  Não consegui ler o catálogo: sem ele não dá para saber quais itens do perfil são do catálogo.', '  Could not read the catalog: without it there is no way to know which items of the profile are in the catalog.'))
    say(tx('  Nenhum código foi gerado.', '  No code was made.'))
    return 1
  }
  if (!p.description.trim()) {
    fail(tx(`  O perfil ${p.id} não tem descrição.`, `  The profile ${p.id} has no description.`))
    say(wrap(tx(`Escreva uma em "description" no ~/.specialist-agent/${PROFILES_FILE}: ela vai junto no código, para quem recebe saber para que o perfil serve. Nenhum código foi gerado.`, `Write one in "description" in ~/.specialist-agent/${PROFILES_FILE}: it goes in the code, so whoever gets it knows what the profile is for. No code was made.`), 2))
    return 1
  }
  const { shared, leftOut } = sharedFromProfile(p, forLibrary(catalog))
  const byId = indexCatalog(catalog).byId
  const programs = [...shared.enabled, ...shared.stashed].filter((x) => !inContext(byId[x]))
  const out: SharedProfile = { ...shared, enabled: shared.enabled.filter((x) => inContext(byId[x])), stashed: shared.stashed.filter((x) => inContext(byId[x])) }
  const total = out.enabled.length + out.stashed.length
  if (!total || total > 100) {
    fail(total ? tx(`  O perfil ${p.id} tem ${total} itens do catálogo, e o código leva no máximo 100.`, `  The profile ${p.id} has ${total} catalog items, and the code takes at most 100.`) : tx(`  O perfil ${p.id} não tem nenhum item do catálogo para compartilhar.`, `  The profile ${p.id} has no catalog item to share.`))
    say(tx('  Nenhum código foi gerado.', '  No code was made.'))
    return 1
  }
  const problem = sharedProfileProblem(out)
  if (problem) {
    fail(tx(`  O perfil ${p.id} não cabe num código: ${PROBLEM_TEXT[problem]}.`, `  The profile ${p.id} does not fit in a code: ${PROBLEM_TEXT[problem]}.`))
    say(tx('  Nenhum código foi gerado.', '  No code was made.'))
    return 1
  }
  say()
  if (format === 'sa') {
    say(encodeSetup([...out.enabled, ...out.stashed]))
    say()
    say(c.dim(wrap(tx(`Este código SA- leva só a lista de ${plural(total, 'item', 'itens')}, para o site e a vitrine: não leva a nota nem o que fica ligado ou guardado. Para mandar o perfil inteiro, rode sem --format.`, `This SA- code carries only the list of ${plural(total, 'item', 'items')}, for the site and the showcase: it does not carry the note or what stays on or stored. To send the whole profile, run without --format.`), 2)))
  } else {
    say(encodeProfile(out))
    say()
    say(c.dim(wrap(tx(`Perfil ${p.id}: ${out.enabled.length} ${out.enabled.length === 1 ? 'fica ligado' : 'ficam ligados'} e ${out.stashed.length} na biblioteca. Quem recebe vê tudo antes e confirma com: ${CLI} profile import <código>`, `Profile ${p.id}: ${out.enabled.length} ${out.enabled.length === 1 ? 'stays on' : 'stay on'} and ${out.stashed.length} in the library. Whoever gets it sees everything first and confirms with: ${CLI} profile import <code>`), 2)))
  }
  if (leftOut.length) say(c.dim(wrap(tx(`${plural(leftOut.length, 'nome ficou', 'nomes ficaram')} de fora porque não ${leftOut.length === 1 ? 'é item' : 'são itens'} do catálogo (itens locais ou nomes soltos): ${leftOut.join(', ')}.`, `${plural(leftOut.length, 'name was', 'names were')} left out because it ${leftOut.length === 1 ? 'is not' : 'are not'} in the catalog (local items or loose names): ${leftOut.join(', ')}.`), 2)))
  if (programs.length) say(c.dim(wrap(tx(`${plural(programs.length, 'programa ficou', 'programas ficaram')} de fora porque não ${programs.length === 1 ? 'entra' : 'entram'} no contexto da IA: ${programs.join(', ')}.`, `${plural(programs.length, 'program was', 'programs were')} left out because it ${programs.length === 1 ? 'entra' : 'entram'} in the AI's context: ${programs.join(', ')}.`), 2)))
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
  policy?: readonly PolicySource[]
}

const SEAL_COLOR: Record<ItemSeal | 'not-analyzed', (s: string) => string> = { ok: c.green, warning: c.yellow, risk: c.red, none: c.dim, 'not-analyzed': c.yellow }
/** The seal in the site's words (site/security-and-seals.md R3): code nobody read never says "Analisado". */
function sealText(m: (CatalogItem & { security?: unknown }) | undefined): string {
  const level = seal(m)
  if (level === 'none') return SEAL_COLOR.none(tx('Sem selo', 'No seal'))
  return sealMarks(m, level).map((mark) => SEAL_COLOR[mark](sealWords(mark, langOf() === 'en' ? 1 : 0).join(''))).join(' · ')
}

const names = (list: readonly string[], max = 12) => (list.length > max ? tx(`${list.slice(0, max).join(', ')} e mais ${list.length - max}`, `${list.slice(0, max).join(', ')} and ${list.length - max} more`) : list.join(', '))
const itemNames = (list: readonly ContextItem[]) => names(list.map((i) => i.name))
const catalogIds = (items: readonly ContextItem[]) => new Set(items.flatMap((i) => (i.catalogId ? [i.catalogId.toLowerCase()] : [])))

/**
 * `profile import <code>`: the preview, the question and then, in order, write the profile, run the plan and apply it.
 * Nothing in the code becomes a command or a path: the plan comes only from catalog items, by id.
 */
export async function importProfile(ctl: ContextController, given: Catalog | null, args: readonly string[], flags: Flags, deps: ImportDeps = {}): Promise<number> {
  const catalog = given && localizeCatalog(given, langOf())
  const [code, ...extra] = args
  if (!code) throw new UsageError(tx(`Cole o código do perfil: ${CLI} profile import SAP-...`, `Paste the profile code: ${CLI} profile import SAP-...`))
  if (extra.length) throw new UsageError(tx(`Um código por vez. Sobrou: ${extra.join(' ')}`, `One code at a time. Left over: ${extra.join(' ')}`))
  const asked = readAi(flagText(flags, 'ai'))
  if (asked !== undefined && asked !== 'claude') throw new UsageError(tx('Por enquanto, o profile import só funciona no Claude Code: use --ai claude ou deixe sem --ai.', 'For now, profile import only works in Claude Code: use --ai claude or leave --ai out.'))
  const ai = 'claude' as const
  const shared = decodeProfile(code)
  if ('error' in shared) {
    if (shared.error === 'version') {
      fail(tx('  Este código foi feito por uma versão mais nova do Specialist Agent.', '  This code was made by a newer version of Specialist Agent.'))
      say(tx(`  Atualize e rode de novo: npx ${CLI}@latest profile import <código>`, `  Update and run again: npx ${CLI}@latest profile import <code>`))
    } else if (isSetupCode(code)) {
      const prefix = String(code).trim().split('-')[0]!.toUpperCase()
      fail(tx(`  Este é um código ${prefix}-: ele traz uma lista de itens, não um perfil.`, `  This is a ${prefix}- code: it carries a list of items, not a profile.`))
      say(tx(`  Para instalar os itens: ${CLI} install <código>`, `  To install the items: ${CLI} install <code>`))
    } else fail(tx('  Este código de perfil não é válido. Confira se copiou ele inteiro (começa com SAP-).', '  This profile code is not valid. Check that you copied all of it (it starts with SAP-).'))
    say(tx('  Nada mudou.', '  Nothing changed.'))
    return 1
  }
  if (!catalog) {
    fail(tx('  Não consegui ler o catálogo: sem ele não dá para saber o que o perfil instala.', '  Could not read the catalog: without it there is no way to know what the profile installs.'))
    say(tx('  Nada mudou.', '  Nothing changed.'))
    return 1
  }
  const libraryCatalog = forLibrary(catalog)
  const sides = sharedSides(shared, libraryCatalog)
  if (sides.missing.length) {
    fail(tx(`  O código tem ${plural(sides.missing.length, 'item que não está', 'itens que não estão')} neste catálogo: ${sides.missing.join(', ')}.`, `  The code has ${plural(sides.missing.length, 'item that is not', 'items that are not')} in this catalog: ${sides.missing.join(', ')}.`))
    say(wrap(tx(`Baixe o catálogo mais novo e tente de novo: ${CLI} profile import <código> --update. Nada mudou.`, `Download the newest catalog and try again: ${CLI} profile import <code> --update. Nothing changed.`), 2))
    return 1
  }
  // A profile only enables and stashes what goes into the AI (R9): a code that lists a program is refused.
  const index = indexCatalog(catalog)
  const programs = [...shared.enabled, ...shared.stashed].filter((x) => !inContext(index.byId[x]))
  if (programs.length) {
    fail(tx(`  O código pede para ligar ou guardar ${plural(programs.length, 'programa', 'programas')}: ${programs.join(', ')}.`, `  The code asks to turn on or store ${plural(programs.length, 'program', 'programs')}: ${programs.join(', ')}.`))
    say(wrap(tx('Um perfil só liga e guarda o que entra no contexto da IA (skills, plugins, mods e conectores MCP). Nada mudou.', "A profile only turns on and stores what goes into the AI's context (skills, plugins, mods and MCP connectors). Nothing changed."), 2))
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
  const policy = deps.policy ?? cliPolicy()
  /** The policy also judges what only a newer app installs (core/catalog-validate-download.md R26). */
  const judgedBy = { sources: policy, byId: indexCatalog(withNewer(catalog)).byId }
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
      claudeDir: claudeDir(home),
      join,
      lang: langOf(),
      has: deps.has ?? ((cmd) => commandExists(cmd, os)),
      hasPrereq: deps.hasPrereq ?? ((x) => hasPrereq(x, os)),
      isRoot: typeof process.getuid === 'function' && process.getuid() === 0,
      policy,
    })
    // Before the preview: nothing was written, and nothing of the profile goes in without its items.
    if (built.refused.length) {
      printRefused(built.refused, index.byId)
      return 1
    }
    // buildPlan brings back every dependency: one already in Claude Code is not installed again.
    const wanted = new Set(toInstall)
    plan = { ...built, items: built.items.filter((it) => wanted.has(it.m.id)) }
  }
  // What it turns on and stashes answers to the policy too: the items already here and the ones it would install and stash.
  const newlyStashed = stashedNew.map((x) => ({ id: x, name: index.byId[x]?.name ?? x, catalogId: x }))
  if (stopContextChange({ enable: change.enable, leave: [...change.store, ...newlyStashed] }, judgedBy, { pinHint: true })) return 1
  const active = plan ? plan.items.filter((it) => it.status !== 'skip').map((it) => it.m.id) : []
  const advItems = advancedItems(toInstall, index.byId)
  const advPacks = advancedPacksFor(toInstall, catalog.packs)
  const advanced = new Set([...advItems.map((m) => m.id), ...advPacks.flatMap((p) => p.mods)])
  const nameOf = (x: string) => index.byId[x]?.name ?? x

  // Preview: it only reads.
  say()
  say(`  ${c.bold(tx(`Perfil ${shared.name}`, `Profile ${shared.name}`))}${c.dim(tx(` · id ${id}${id !== shared.id ? ` (já existe um ${shared.id})` : ''} · ${AI_NAME[ai]}`, ` · id ${id}${id !== shared.id ? ` (there is already a ${shared.id})` : ''} · ${AI_NAME[ai]}`))}`)
  say(wrap(shared.note, 4))
  if (shared.keywords.length) say(c.dim(wrap(tx(`Palavras: ${shared.keywords.join(', ')}`, `Keywords: ${shared.keywords.join(', ')}`), 4)))
  if (plan) printPlan(plan, { catalogNote: tx('Só o que ainda não está no Claude Code.', 'Only what is not in Claude Code yet.') })
  else {
    say()
    say('  ' + c.bold(tx('Instala', 'Installs')))
    say(c.dim(tx('    Nada: tudo o que o perfil usa já está instalado.', '    Nothing: everything the profile uses is already installed.')))
  }
  say()
  say('  ' + c.bold(tx('Liga e guarda', 'Turns on and stores')))
  if (change.enable.length) say(wrap(`${c.green(tx('Liga', 'Turns on'))} (${change.enable.length}): ${itemNames(change.enable)}`, 4))
  if (enabledNew.length) say(wrap(`${c.green(tx('Instala e deixa ligado', 'Installs and leaves on'))} (${enabledNew.length}): ${names(enabledNew.map(nameOf))}`, 4))
  if (change.store.length) say(wrap(`${c.cyan(tx('Guarda na biblioteca', 'Stores in the library'))} (${change.store.length}): ${itemNames(change.store)}`, 4))
  if (stashedNew.length) say(wrap(`${c.cyan(tx('Instala e guarda na biblioteca', 'Installs and stores in the library'))} (${stashedNew.length}): ${names(stashedNew.map(nameOf))}`, 4))
  if (programsNew.length) say(wrap(`${c.dim(tx('Instala, programa fora do contexto da IA', "Installs, program outside the AI's context"))} (${programsNew.length}): ${names(programsNew.map(nameOf))}`, 4))
  if (change.pinned.length) say(wrap(c.dim(tx(`Ficam (fixos ou com hooks): ${itemNames(change.pinned)}`, `Stay (pinned or with hooks): ${itemNames(change.pinned)}`)), 4))
  if (!change.enable.length && !change.store.length && !toInstall.length) say(c.dim(tx('    Nada a mudar.', '    Nothing to change.')))
  say()
  say('  ' + c.bold(tx('Contexto', 'Context')))
  const savings = change.savings
  say(tx(`    Com o que você já tem: ${savings > 0 ? c.green(`~${formatTokens(savings)} tokens a menos`) : savings < 0 ? `~${formatTokens(-savings)} tokens a mais` : 'o mesmo de agora'} por conversa.`, `    With what you already have: ${savings > 0 ? c.green(`~${formatTokens(savings)} fewer tokens`) : savings < 0 ? `~${formatTokens(-savings)} more tokens` : 'the same as now'} per conversation.`))
  if (enabledNew.length) {
    const weight = catalogWeight(enabledNew, libraryCatalog)
    const without = weight.withoutEstimate.length
    say(wrap(tx(`Os novos que ficam ligados pesam ~${formatTokens(weight.tokens)} tokens por conversa${without ? ` (${plural(without, 'item sem estimativa, contado', 'itens sem estimativa, contados')} como 0)` : ''}.`, `The new ones that stay on weigh ~${formatTokens(weight.tokens)} tokens per conversation${without ? ` (${plural(without, 'item with no estimate, counted', 'items with no estimate, counted')} as 0)` : ''}.`), 4))
  }
  say()
  say('  ' + c.bold(tx('Segurança dos itens a instalar', 'Security of the items to install')))
  if (!toInstall.length) say(c.dim(tx('    Nada a instalar.', '    Nothing to install.')))
  for (const x of toInstall) {
    say(`    ${nameOf(x)}  ${c.dim(x)} · ${sealText(index.byId[x])}${advanced.has(x) ? c.yellow(tx(' · uso avançado', ' · advanced use')) : ''}`)
  }
  printAdvanced(advItems, advPacks)

  // A code from another person never installs an item at risk: no answer or flag unlocks it.
  const risky = toInstall.filter((x) => seal(index.byId[x]) === 'risk')
  if (risky.length) {
    say()
    fail(tx(`  Com selo risco: ${risky.join(', ')}.`, `  With the risk seal: ${risky.join(', ')}.`))
    say(wrap(tx('Um código de outra pessoa não instala item com selo risco. Nada foi gravado nem instalado.', 'A code from someone else does not install items with the risk seal. Nothing was saved or installed.'), 2))
    return 1
  }
  if (flags.dryRun) {
    say()
    say(c.bold(tx('  Simulação: nada mudou.', '  Simulation: nothing changed.')) + c.dim(tx(' Para gravar o perfil, rode sem --dry-run.', ' To save the profile, run without --dry-run.')))
    return 0
  }

  // The question always comes: there is no --yes in profile.
  const what = active.length ? tx(`gravar o perfil ${id}, instalar ${plural(active.length, 'item', 'itens')} e aplicar`, `save the profile ${id}, install ${plural(active.length, 'item', 'items')} and apply it`) : tx(`gravar o perfil ${id} e aplicar`, `save the profile ${id} and apply it`)
  say()
  const answer = await (deps.ask ?? askTerminal)(advItems.length + advPacks.length ? tx(`  Leu os avisos de uso avançado e quer ${what} agora? [s/N] `, `  Did you read the advanced use warnings and want to ${what} now? [y/N] `) : tx(`  Quer ${what} agora? [s/N] `, `  Do you want to ${what} now? [y/N] `))
  if (!isYes(answer)) {
    say(tx('  Cancelado. Nada mudou.', '  Canceled. Nothing changed.'))
    return 0
  }

  // (1) the profile, (2) the plan, (3) apply, only with everything in Claude Code.
  const saved = ctl.saveProfile(profile)
  say(c.green(tx(`  ✓ Perfil ${id} gravado em ${tilde(saved.file)}.`, `  ✓ Profile ${id} saved in ${tilde(saved.file)}.`)))
  if (plan && active.length) {
    const summary = (deps.execute ?? executePlan)(plan)
    const unfinished = [...summary.failed, ...summary.manual].map((it) => it.m.name)
    if (unfinished.length) {
      say()
      fail(tx(`  O perfil não foi aplicado: ${names(unfinished)} ${unfinished.length === 1 ? 'não terminou' : 'não terminaram'} de instalar.`, `  The profile was not applied: ${names(unfinished)} ${unfinished.length === 1 ? 'did not finish' : 'did not finish'} installing.`))
      say(wrap(tx(`Quando terminar, aplique com: ${CLI} profile ${id}`, `When it finishes, apply it with: ${CLI} profile ${id}`), 2))
      return 1
    }
  }
  const after = catalogIds(ctl.items(ai))
  const missing = everything.filter((x) => inContext(index.byId[x]) && !after.has(x.toLowerCase()))
  if (missing.length) {
    say()
    fail(tx(`  O perfil não foi aplicado: não achei no ${AI_NAME[ai]} ${names(missing.map(nameOf))}.`, `  The profile was not applied: could not find ${names(missing.map(nameOf))} in ${AI_NAME[ai]}.`))
    say(wrap(tx(`Quando ${missing.length === 1 ? 'ele estiver instalado' : 'eles estiverem instalados'}, aplique com: ${CLI} profile ${id}`, `When ${missing.length === 1 ? 'it is installed' : 'they are installed'}, apply it with: ${CLI} profile ${id}`), 2))
    return 1
  }
  // Judged again: installing took its time, and what comes back is what is on the disk now.
  const now = ctl.applyProfile(id, ai, { simulate: true })
  if (stopContextChange({ enable: now.enable, leave: now.store }, judgedBy, { pinHint: true })) return 1
  const r = ctl.applyProfile(id, ai, judged(now))
  showChange(r)
  say(c.dim(tx(`\n  Para voltar: ${CLI} profile --restore`, `\n  To go back: ${CLI} profile --restore`)))
  say()
  return r.errors.length ? 1 : 0
}
