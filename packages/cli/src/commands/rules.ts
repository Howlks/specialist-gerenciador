// specialist-agent rules: the instruction and rule files each AI reads and what they cost in every conversation, and
// `rules unify`, which creates the CLAUDE.md that reads AGENTS.md; install and remove are in rules-install.ts. The rules are in the core
// (`@specialist-agent/core/node/instructions`).
import { homedir } from 'node:os'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { InstructionsError, planUnify, readInstructions, writeUnify, type InstructionFile, type InstructionState } from '@specialist-agent/core/node/instructions'
import { AI_NAME, KIND_SEGMENT, PROJECT_SEGMENT, formatTokens, type Ai } from 'specialist-context'
import { UsageError, flagName, flagText, type Flag, type Flags } from '../args.ts'
import { aiNames, openController, readAi } from '../context-controller.ts'
import { say as tx } from '../lang.ts'
import { CLI, ask, c, fail, isInteractive, isYes, say, tilde, wrap } from '../ui.ts'
import { changeRule } from './rules-install.ts'

const STATE: Record<InstructionState, () => string> = {
  on: () => tx('ligado', 'on'),
  always: () => c.dim(tx('sempre', 'always')),
  project: () => c.dim(tx('projeto', 'project')),
  onDemand: () => c.dim(tx('sob demanda', 'on demand')),
  library: () => c.cyan(tx('biblioteca', 'library')),
  off: () => c.dim(tx('desligado', 'off')),
  unreadable: () => c.yellow(tx('ilegível', 'unreadable')),
}

/** An instruction file by its path; a rule by the id `library store` takes, without the AI and the kind. */
const short = (f: InstructionFile) => {
  if (f.kind === 'instructions') return f.name
  const rest = f.id.slice(f.ai.length + 1)
  const project = PROJECT_SEGMENT + ':'
  const kind = KIND_SEGMENT[f.kind].length + 1
  return rest.startsWith(project) ? project + rest.slice(project.length + kind) : rest.slice(kind)
}

function showFile(f: InstructionFile): void {
  const limit = f.ai === 'antigravity' ? '24 KB' : '32 KB'
  const tokens = f.state === 'library' ? c.dim(`(${formatTokens(f.cost)})`.padStart(8)) : formatTokens(f.tokens).padStart(8)
  const kind = f.kind === 'rule' ? tx('regra', 'rule') : tx('instruções', 'instructions')
  say(`    ${tokens}  ${kind.padEnd(14)}${short(f).padEnd(38)}  ${STATE[f.state]()}`)
  if (f.state === 'unreadable' && f.reason) say(c.yellow(`              ${f.reason}`))
  for (const i of f.imports) {
    const what = i.state === 'ok' ? `~${formatTokens(i.tokens)} tokens` : i.state === 'missing' ? c.yellow(tx('faltando', 'missing')) : c.yellow(tx('ilegível', 'unreadable'))
    say(c.dim(`              @ ${tilde(i.path)}: `) + what)
  }
  if (f.truncated) say(c.yellow(`              ${tx(`passa de ${limit}: o ${AI_NAME[f.ai]} só lê o começo`, `over ${limit}: ${AI_NAME[f.ai]} reads only the beginning`)}`))
}

function list(ctl: ContextController, flags: Flags): number {
  const asked = readAi(flagText(flags, 'ai'))
  const ais: Ai[] = asked && asked !== 'all' ? [asked] : ctl.present()
  if (!ais.length) say(`  ${tx(`Não achei ${aiNames('nem')} neste computador.`, 'No supported AI was found on this computer.')}`)
  const view = readInstructions(ctl, ais)
  if (ais.length) {
    say()
    say(`  ${c.bold(tx('Instruções e regras que as IAs leem', 'Instructions and rules the AIs read'))} ${c.dim(tx('(estimativa: ~4 caracteres por token)', '(estimate: ~4 characters per token)'))}`)
  }
  for (const r of view.ais) {
    say()
    say(`  ${c.bold(r.name)}`)
    if (r.files.length) say(c.dim(`    ${'tokens'.padStart(8)}  ${tx('tipo', 'kind').padEnd(14)}${'item'.padEnd(40)}${tx('estado', 'state')}`))
    else say(c.dim(`    ${tx('Nenhum arquivo de instruções.', 'No instruction file.')}`))
    r.files.forEach(showFile)
    say(`    ${tx('Instruções e regras sempre carregadas', 'Instructions and rules always loaded')}: ${c.bold(`~${formatTokens(r.total)} tokens`)}`)
  }
  if (view.others.length) {
    say()
    say(`  ${c.bold(tx('Outros arquivos de instruções', 'Other instruction files'))} ${c.dim(tx('(nenhuma das IAs acima lê)', '(read by none of the AIs above)'))}`)
    for (const o of view.others) say(`    ${o.unreadable ? c.yellow(tx('ilegível', 'unreadable').padStart(8)) : formatTokens(o.tokens).padStart(8)}  ${tilde(o.path)}`)
  }
  say()
  if (view.ais.some((r) => r.files.some((f) => f.manageable))) say(c.dim(`  ${tx('Guardar ou devolver uma regra sua', 'Store or return a rule of yours')}: ${CLI} library store <id>  |  ${CLI} library return <id>`))
  say(c.dim(`  ${tx('Instalar uma regra em cada IA', 'Install a rule in each AI')}: ${CLI} rules install ${tx('<arquivo.md>', '<file.md>')} --ai all`))
  say(c.dim(`  ${tx('Fazer o CLAUDE.md ler o AGENTS.md', 'Make CLAUDE.md read AGENTS.md')}: ${CLI} rules unify`))
  say()
  return 0
}

export interface UnifyDeps {
  folder: string
  home: string
  /** Asks for the confirmation; null when there is no terminal to ask in. */
  confirm: ((question: string) => Promise<boolean>) | null
}

export async function unify(flags: Flags, { folder, home, confirm }: UnifyDeps): Promise<number> {
  const nothing = tx('Nada mudou.', 'Nothing changed.')
  try {
    const plan = planUnify(folder, home)
    if (plan.status === 'uses') {
      say(`  ${tx(`${tilde(plan.file)} já lê o AGENTS.md. ${nothing}`, `${tilde(plan.file)} already reads AGENTS.md. ${nothing}`)}`)
      return 0
    }
    if (plan.status === 'exists') {
      say(wrap(tx(`${tilde(plan.file)} já existe e não foi alterado. Para ele ler o AGENTS.md, coloque esta linha nele:`, `${tilde(plan.file)} already exists and was not changed. To make it read AGENTS.md, add this line to it:`), 2))
      say(`    ${c.bold(plan.text.trim())}`)
      return 0
    }
    say()
    say(`  ${c.bold(tx('Vai criar', 'Will create'))} ${tilde(plan.file)} ${tx('com', 'with')}:`)
    say(`    ${plan.text.trim()}`)
    say(wrap(c.dim(tx('O Claude Code 2.1.277 ou mais novo já lê o AGENTS.md sozinho quando não há CLAUDE.md nem CLAUDE.local.md. Este arquivo serve para versões antigas, para quem tem CLAUDE.local.md e para juntar instruções só do Claude Code.', 'Claude Code 2.1.277 or newer already reads AGENTS.md by itself when there is no CLAUDE.md or CLAUDE.local.md. This file is for older versions, for when you have a CLAUDE.local.md, and for adding instructions only for Claude Code.')), 2))
    if (flags.dryRun) {
      say(`  ${tx(`Simulação. ${nothing}`, `Dry run. ${nothing}`)}`)
      return 0
    }
    if (!flags.yes) {
      if (!confirm) {
        fail(`  ${tx(`Sem um terminal para perguntar, use ${flagName('yes')}. ${nothing}`, `With no terminal to ask in, use ${flagName('yes')}. ${nothing}`)}`)
        return 1
      }
      if (!(await confirm(`  ${tx('Criar agora? [s/N]', 'Create it now? [y/N]')} `))) {
        say(`  ${tx(`Cancelado. ${nothing}`, `Canceled. ${nothing}`)}`)
        return 0
      }
    }
    writeUnify(plan)
    say(c.green(`  ✓ ${tx(`Criado: ${tilde(plan.file)}. Vale numa sessão nova do Claude Code.`, `Created: ${tilde(plan.file)}. It applies in a new Claude Code session.`)}`))
    return 0
  } catch (e) {
    if (!(e instanceof InstructionsError)) throw e
    const why = {
      noAgents: tx('Não há AGENTS.md com texto nesta pasta.', 'There is no AGENTS.md with text in this folder.'),
      unreadable: tx(`Não deu para ler o AGENTS.md (${e.message}).`, `Could not read AGENTS.md (${e.message}).`),
      exists: tx('Apareceu um CLAUDE.md agora; ele ficou como estava.', 'A CLAUDE.md showed up just now; it was left as it is.'),
      write: tx(`Não deu para criar o CLAUDE.md (${e.message}).`, `Could not create CLAUDE.md (${e.message}).`),
    }[e.code]
    fail(`  ${why} ${nothing}`)
    return 1
  }
}

const FLAGS: Record<'list' | 'unify' | 'install' | 'remove', readonly Flag[]> = {
  list: ['ai'],
  unify: ['yes', 'dryRun'],
  install: ['ai', 'project', 'yes', 'dryRun'],
  remove: ['ai', 'project', 'yes', 'dryRun'],
}
const isAction = (a: string): a is keyof typeof FLAGS => Object.hasOwn(FLAGS, a)

export async function rules(ctl: () => ContextController, rest: string[], flags: Flags, deps: UnifyDeps): Promise<number> {
  const [first, ...more] = rest
  const action = (first ?? 'list').toLowerCase()
  if (!isAction(action)) throw new UsageError(tx(`Ação desconhecida: ${first}. Use list, install, remove ou unify.`, `Unknown action: ${first}. Use list, install, remove or unify.`))
  const wrong = (['ai', 'yes', 'dryRun', 'project'] as const).find((f) => flags[f] !== undefined && !FLAGS[action].includes(f))
  if (wrong) throw new UsageError(tx(`A opção ${flagName(wrong)} não serve para rules ${action}.`, `The option ${flagName(wrong)} does not work with rules ${action}.`))
  if (action === 'install' || action === 'remove') return changeRule(ctl, action, more, flags, deps)
  if (more.length) throw new UsageError(tx(`O comando rules ${action} não recebe "${more[0]}".`, `The command rules ${action} does not take "${more[0]}".`))
  return action === 'list' ? list(ctl(), flags) : unify(flags, deps)
}

export const cmdRules = (rest: string[], flags: Flags) =>
  rules(() => openController(), rest, flags, { folder: process.cwd(), home: homedir(), confirm: isInteractive() ? async (q) => isYes(await ask(q)) : null })