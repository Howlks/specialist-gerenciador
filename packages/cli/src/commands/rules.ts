// specialist-agent rules: the instruction and rule files each AI reads and what they cost in every conversation, and
// `rules unify`, which creates the CLAUDE.md that reads AGENTS.md. The rules are in the core
// (`@specialist-agent/core/node/instructions`).
import { homedir } from 'node:os'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { InstructionsError, planUnify, readInstructions, writeUnify, type InstructionFile, type InstructionState } from '@specialist-agent/core/node/instructions'
import { KIND_SEGMENT, PROJECT_SEGMENT, formatTokens, type Ai } from 'specialist-context'
import { UsageError, flagName, flagText, type Flags } from '../args.ts'
import { aiNames, openController, readAi } from '../context-controller.ts'
import { say } from '../lang.ts'
import { CLI, ask, c, fail, isInteractive, isYes, say as print, tilde, wrap } from '../ui.ts'

const STATE: Record<InstructionState, () => string> = {
  on: () => say('ligado', 'on'),
  always: () => c.dim(say('sempre', 'always')),
  project: () => c.dim(say('projeto', 'project')),
  onDemand: () => c.dim(say('sob demanda', 'on demand')),
  library: () => c.cyan(say('biblioteca', 'library')),
  off: () => c.dim(say('desligado', 'off')),
  unreadable: () => c.yellow(say('ilegível', 'unreadable')),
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
  const tokens = f.state === 'library' ? c.dim(`(${formatTokens(f.cost)})`.padStart(8)) : formatTokens(f.tokens).padStart(8)
  const kind = f.kind === 'rule' ? say('regra', 'rule') : say('instruções', 'instructions')
  print(`    ${tokens}  ${kind.padEnd(14)}${short(f).padEnd(38)}  ${STATE[f.state]()}`)
  if (f.state === 'unreadable' && f.reason) print(c.yellow(`              ${f.reason}`))
  for (const i of f.imports) {
    const what = i.state === 'ok' ? `~${formatTokens(i.tokens)} tokens` : i.state === 'missing' ? c.yellow(say('faltando', 'missing')) : c.yellow(say('ilegível', 'unreadable'))
    print(c.dim(`              @ ${tilde(i.path)}: `) + what)
  }
  if (f.truncated) print(c.yellow(`              ${say('passa de 32 KB: o Codex só lê o começo', 'over 32 KB: Codex reads only the beginning')}`))
}

function list(ctl: ContextController, flags: Flags): number {
  const asked = readAi(flagText(flags, 'ai'))
  const ais: Ai[] = asked && asked !== 'all' ? [asked] : ctl.present()
  if (!ais.length) print(`  ${say(`Não achei ${aiNames('nem')} neste computador.`, 'No supported AI was found on this computer.')}`)
  const view = readInstructions(ctl, ais)
  if (ais.length) {
    print()
    print(`  ${c.bold(say('Instruções e regras que as IAs leem', 'Instructions and rules the AIs read'))} ${c.dim(say('(estimativa: ~4 caracteres por token)', '(estimate: ~4 characters per token)'))}`)
  }
  for (const r of view.ais) {
    print()
    print(`  ${c.bold(r.name)}`)
    if (r.files.length) print(c.dim(`    ${'tokens'.padStart(8)}  ${say('tipo', 'kind').padEnd(14)}${'item'.padEnd(40)}${say('estado', 'state')}`))
    else print(c.dim(`    ${say('Nenhum arquivo de instruções.', 'No instruction file.')}`))
    r.files.forEach(showFile)
    print(`    ${say('Instruções e regras sempre carregadas', 'Instructions and rules always loaded')}: ${c.bold(`~${formatTokens(r.total)} tokens`)}`)
  }
  if (view.others.length) {
    print()
    print(`  ${c.bold(say('Outros arquivos de instruções', 'Other instruction files'))} ${c.dim(say('(nenhuma das IAs acima lê)', '(read by none of the AIs above)'))}`)
    for (const o of view.others) print(`    ${o.unreadable ? c.yellow(say('ilegível', 'unreadable').padStart(8)) : formatTokens(o.tokens).padStart(8)}  ${tilde(o.path)}`)
  }
  print()
  if (view.ais.some((r) => r.files.some((f) => f.manageable))) print(c.dim(`  ${say('Guardar ou devolver uma regra sua', 'Store or return a rule of yours')}: ${CLI} library store <id>  |  ${CLI} library return <id>`))
  print(c.dim(`  ${say('Fazer o CLAUDE.md ler o AGENTS.md', 'Make CLAUDE.md read AGENTS.md')}: ${CLI} rules unify`))
  print()
  return 0
}

export interface UnifyDeps {
  folder: string
  home: string
  /** Asks for the confirmation; null when there is no terminal to ask in. */
  confirm: ((question: string) => Promise<boolean>) | null
}

export async function unify(flags: Flags, { folder, home, confirm }: UnifyDeps): Promise<number> {
  const nothing = say('Nada mudou.', 'Nothing changed.')
  try {
    const plan = planUnify(folder, home)
    if (plan.status === 'uses') {
      print(`  ${say(`${tilde(plan.file)} já lê o AGENTS.md. ${nothing}`, `${tilde(plan.file)} already reads AGENTS.md. ${nothing}`)}`)
      return 0
    }
    if (plan.status === 'exists') {
      print(wrap(say(`${tilde(plan.file)} já existe e não foi alterado. Para ele ler o AGENTS.md, coloque esta linha nele:`, `${tilde(plan.file)} already exists and was not changed. To make it read AGENTS.md, add this line to it:`), 2))
      print(`    ${c.bold(plan.text.trim())}`)
      return 0
    }
    print()
    print(`  ${c.bold(say('Vai criar', 'Will create'))} ${tilde(plan.file)} ${say('com', 'with')}:`)
    print(`    ${plan.text.trim()}`)
    print(wrap(c.dim(say('O Claude Code 2.1.277 ou mais novo já lê o AGENTS.md sozinho quando não há CLAUDE.md nem CLAUDE.local.md. Este arquivo serve para versões antigas, para quem tem CLAUDE.local.md e para juntar instruções só do Claude Code.', 'Claude Code 2.1.277 or newer already reads AGENTS.md by itself when there is no CLAUDE.md or CLAUDE.local.md. This file is for older versions, for when you have a CLAUDE.local.md, and for adding instructions only for Claude Code.')), 2))
    if (flags.dryRun) {
      print(`  ${say(`Simulação. ${nothing}`, `Dry run. ${nothing}`)}`)
      return 0
    }
    if (!flags.yes) {
      if (!confirm) {
        fail(`  ${say(`Sem um terminal para perguntar, use ${flagName('yes')}. ${nothing}`, `With no terminal to ask in, use ${flagName('yes')}. ${nothing}`)}`)
        return 1
      }
      if (!(await confirm(`  ${say('Criar agora? [s/N]', 'Create it now? [y/N]')} `))) {
        print(`  ${say(`Cancelado. ${nothing}`, `Canceled. ${nothing}`)}`)
        return 0
      }
    }
    writeUnify(plan)
    print(c.green(`  ✓ ${say(`Criado: ${tilde(plan.file)}. Vale numa sessão nova do Claude Code.`, `Created: ${tilde(plan.file)}. It applies in a new Claude Code session.`)}`))
    return 0
  } catch (e) {
    if (!(e instanceof InstructionsError)) throw e
    const why = {
      noAgents: say('Não há AGENTS.md com texto nesta pasta.', 'There is no AGENTS.md with text in this folder.'),
      unreadable: say(`Não deu para ler o AGENTS.md (${e.message}).`, `Could not read AGENTS.md (${e.message}).`),
      exists: say('Apareceu um CLAUDE.md agora; ele ficou como estava.', 'A CLAUDE.md showed up just now; it was left as it is.'),
      write: say(`Não deu para criar o CLAUDE.md (${e.message}).`, `Could not create CLAUDE.md (${e.message}).`),
    }[e.code]
    fail(`  ${why} ${nothing}`)
    return 1
  }
}

export async function rules(ctl: () => ContextController, rest: string[], flags: Flags, deps: UnifyDeps): Promise<number> {
  const [first, ...more] = rest
  const action = (first ?? 'list').toLowerCase()
  if (action !== 'list' && action !== 'unify') throw new UsageError(say(`Ação desconhecida: ${first}. Use list ou unify.`, `Unknown action: ${first}. Use list or unify.`))
  if (more.length) throw new UsageError(say(`O comando rules ${action} não recebe "${more[0]}".`, `The command rules ${action} does not take "${more[0]}".`))
  const wrong = (action === 'list' ? (['yes', 'dryRun'] as const) : (['ai'] as const)).find((f) => flags[f] !== undefined)
  if (wrong) throw new UsageError(say(`A opção ${flagName(wrong)} não serve para rules ${action}.`, `The option ${flagName(wrong)} does not work with rules ${action}.`))
  return action === 'list' ? list(ctl(), flags) : unify(flags, deps)
}

export const cmdRules = (rest: string[], flags: Flags) =>
  rules(() => openController(), rest, flags, { folder: process.cwd(), home: homedir(), confirm: isInteractive() ? async (q) => isYes(await ask(q)) : null })