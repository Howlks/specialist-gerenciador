// `specialist-agent rules install|remove`: a Markdown file of the person's as a rule of each AI, and out again
// (docs/specs/core/rules-and-instructions.md R14 to R21). The rules of the files are in the core
// (`@specialist-agent/core/node/rules-install`).
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { readInstructions } from '@specialist-agent/core/node/instructions'
import { RuleError, applyRule, planRuleInstall, planRuleRemoval, readRule, ruleName, type Rule, type RulePlan, type RuleProblem, type RuleTarget } from '@specialist-agent/core/node/rules-install'
import { heldItems, policyRefusal, refusalText } from '@specialist-agent/core/policy'
import type { CatalogItem } from '@specialist-agent/core/types'
import { AI_NAME, formatTokens, type Ai } from 'specialist-context'
import { UsageError, flagName, flagText, type Flags } from '../args.ts'
import { aiNames, listText, readAi } from '../context-controller.ts'
import { say as tx } from '../lang.ts'
import { cliPolicy } from '../policy.ts'
import { CLI, c, fail, say, tilde, wrap } from '../ui.ts'

export interface RuleDeps {
  /** The open project. */
  folder: string
  /** Asks for the confirmation; null when there is no terminal to ask in. */
  confirm: ((question: string) => Promise<boolean>) | null
}

const nothing = () => tx('Nada mudou.', 'Nothing changed.')
const names = (ais: readonly Ai[]) => listText(ais.map((ai) => AI_NAME[ai]), 'e')

const errorText = (e: RuleError): string =>
  ({
    noFile: () => tx(`Não achei o arquivo ${tilde(e.message)}.`, `The file ${tilde(e.message)} was not found.`),
    unreadable: () => tx(`Não deu para ler o arquivo (${e.message}).`, `Could not read the file (${e.message}).`),
    tooBig: () => tx('O arquivo passa de 64 KB: uma regra entra em toda conversa.', 'The file is over 64 KB: a rule goes into every conversation.'),
    empty: () => tx('O arquivo não tem texto.', 'The file has no text.'),
    name: () => tx(`O nome "${e.message}" não serve: use letras minúsculas, números, ponto, hífen e sublinhado, com até 64 caracteres.`, `The name "${e.message}" does not work: use lowercase letters, numbers, dot, hyphen and underscore, up to 64 characters.`),
    reserved: () => tx(`O nome "${e.message}" é do Specialist Agent. Use outro.`, `The name "${e.message}" belongs to Specialist Agent. Use another one.`),
    scoped: () => tx(`O campo "${e.message}" faz a regra valer só em alguns casos, e cada IA escreve isso de um jeito. Tire o campo para a regra valer sempre.`, `The field "${e.message}" makes the rule apply only in some cases, and each AI writes that in its own way. Remove the field to have the rule always apply.`),
    marks: () => tx('O arquivo já tem as marcas do Specialist Agent. Use o arquivo original da regra.', 'The file already has the marks of Specialist Agent. Use the original file of the rule.'),
    secret: () => tx('O arquivo parece ter uma chave ou senha. Tire-a antes: a regra vai em toda conversa.', 'The file seems to have a key or password. Remove it first: the rule goes into every conversation.'),
  })[e.code]()

function problemText({ ai, problem, file }: RulePlan['problems'][number], name: string): string {
  const at = tilde(file)
  const why: Record<RuleProblem, () => string> = {
    noUserFile: () => tx(`guarda as regras do usuário nas configurações dele, não num arquivo. Use ${flagName('project')} para a regra ir para o projeto`, `keeps the user's rules in its settings, not in a file. Use ${flagName('project')} to put the rule in the project`),
    noProject: () => tx('nenhum projeto aberto', 'no project is open'),
    link: () => tx(`${at} é um atalho, ou leva para fora do projeto`, `${at} is a link, or leads out of the project`),
    unreadable: () => tx(`não deu para ler ${at}`, `could not read ${at}`),
    taken: () => tx(`${at} já existe e não veio deste comando`, `${at} already exists and did not come from this command`),
    edited: () => tx(`a regra foi mudada à mão em ${at}. Guarde o que quiser e apague o trecho entre as marcas`, `the rule was changed by hand in ${at}. Keep what you want and delete the part between the marks`),
    damaged: () => tx(`as marcas da regra em ${at} estão incompletas ou repetidas. Arrume o arquivo à mão`, `the marks of the rule in ${at} are incomplete or repeated. Fix the file by hand`),
    absent: () => tx(`a regra ${name} não está em ${at}`, `the rule ${name} is not in ${at}`),
  }
  return `${AI_NAME[ai]}: ${why[problem]()}.`
}

const ACTION: Record<RuleTarget['action'], () => string> = {
  create: () => tx('cria o arquivo', 'creates the file'),
  add: () => tx('acrescenta no fim; o seu texto fica como está', 'adds at the end; your text stays as it is'),
  update: () => tx('troca só o trecho desta regra', 'replaces only the part of this rule'),
  same: () => tx('já está igual', 'already the same'),
  remove: () => tx('tira só o trecho desta regra', 'takes out only the part of this rule'),
  deleteFile: () => tx('apaga o arquivo, que só tem esta regra', 'deletes the file, which has only this rule'),
}

function showTarget(t: RuleTarget, project: boolean): void {
  say(`    ${c.bold(names(t.ais))}  ${tilde(t.file)}`)
  say(c.dim(`      ${ACTION[t.action]()}`))
  const warn = (text: string) => say(c.yellow(wrap(text, 6)))
  if (t.over) warn(tx(`O arquivo fica com mais de ${t.over} bytes, e a IA só lê até aí: a regra pode não ser lida inteira.`, `The file ends up over ${t.over} bytes, and the AI reads only up to there: the rule may not be read in full.`))
  if (t.hides) warn(tx(`Com este arquivo novo, a IA deixa de ler ${tilde(t.hides)}.`, `With this new file, the AI stops reading ${tilde(t.hides)}.`))
  if (!project && t.after !== null && t.ais.includes('vscode')) say(c.dim(wrap(tx('O VS Code e o Copilot CLI leem este arquivo nas sessões do Copilot. As sessões antigas do VS Code, do tipo "Local", não leem.', 'VS Code and Copilot CLI read this file in Copilot sessions. The older VS Code sessions, of the "Local" kind, do not.'), 6)))
  if (t.shared && t.action !== 'same') warn(tx('Outras IAs também leem o AGENTS.md do projeto: a mudança vale para elas.', 'Other AIs also read the AGENTS.md of the project: the change applies to them.'))
}

/** The team policy, which knows a rule only by its name: true when it stops the request, already printed. */
function stoppedByPolicy(name: string, action: 'install' | 'remove', folder: string): boolean {
  const sources = cliPolicy(folder)
  const item = { id: name, repo: '', i: { t: 'info' } } as CatalogItem
  if (action === 'install') {
    const r = policyRefusal(item, sources)
    if (!r) return false
    const why = refusalText(r)
    fail(wrap(tx(`A política recusa a regra ${name}: ${why.pt} [${tilde(r.file)}]. ${nothing()}`, `The policy refuses the rule ${name}: ${why.en} [${tilde(r.file)}]. ${nothing()}`), 2))
    return true
  }
  const [held] = heldItems([name], { [name]: item }, sources)
  if (!held) return false
  fail(wrap(tx(`A política exige a regra ${name} [${tilde(held.file)}]. ${nothing()}`, `The policy requires the rule ${name} [${tilde(held.file)}]. ${nothing()}`), 2))
  return true
}

/** The AIs asked for, that are on this computer; null when there is none, already printed. */
function chosenAis(ctl: ContextController, flags: Flags): { ais: Ai[]; all: boolean } | null {
  const asked = readAi(flagText(flags, 'ai')) ?? 'claude'
  const present = ctl.present()
  if (asked === 'all') {
    if (present.length) return { ais: present, all: true }
    fail(`  ${tx(`Não achei ${aiNames('nem')} neste computador.`, 'No supported AI was found on this computer.')} ${nothing()}`)
    return null
  }
  if (present.includes(asked)) return { ais: [asked], all: false }
  fail(`  ${tx(`Não achei o ${AI_NAME[asked]} neste computador. Escolha a IA com ${flagName('ai')}.`, `${AI_NAME[asked]} was not found on this computer. Choose the AI with ${flagName('ai')}.`)} ${nothing()}`)
  return null
}

export async function changeRule(open: () => ContextController, action: 'install' | 'remove', words: readonly string[], flags: Flags, { folder, confirm }: RuleDeps): Promise<number> {
  const install = action === 'install'
  const [word, extra] = words
  if (!word) throw new UsageError(install ? tx('Diga o arquivo da regra: rules install <arquivo.md>.', 'Give the file of the rule: rules install <file.md>.') : tx('Diga o nome da regra: rules remove <nome>.', 'Give the name of the rule: rules remove <name>.'))
  if (extra !== undefined) throw new UsageError(tx(`O comando rules ${action} não recebe "${extra}".`, `The command rules ${action} does not take "${extra}".`))
  let rule: Rule | null = null
  let name: string
  try {
    if (install) rule = readRule(word)
    name = rule?.name ?? ruleName(word)
  } catch (e) {
    if (!(e instanceof RuleError)) throw e
    fail(wrap(`${errorText(e)} ${nothing()}`, 2))
    return 1
  }
  if (stoppedByPolicy(name, action, folder)) return 1
  const ctl = open()
  const chosen = chosenAis(ctl, flags)
  if (!chosen) return 1
  const { ais, all } = chosen
  const project = !!flags.project

  const stored = !project && ais.includes('claude') && readInstructions(ctl, ['claude']).ais.some((r) => r.files.some((f) => f.id === `claude:rule:${name}` && f.state === 'library'))
  if (stored) {
    fail(wrap(tx(`A regra ${name} do Claude Code está guardada na biblioteca. Devolva antes com ${CLI} library return ${name}. ${nothing()}`, `The Claude Code rule ${name} is stored in the library. Return it first with ${CLI} library return ${name}. ${nothing()}`), 2))
    return 1
  }

  const env = { ...ctl.environment, project: folder }
  const plan = rule ? planRuleInstall(env, rule, { ais, project }) : planRuleRemoval(env, name, { ais, project })
  // With every AI, one that has no such file, or does not have the rule, does not stop the others.
  const skip = (p: RuleProblem) => all && plan.targets.length > 0 && (p === 'noUserFile' || p === 'absent')
  const stops = plan.problems.filter((p) => !skip(p.problem))
  if (stops.length) {
    for (const p of stops) fail(wrap(problemText(p, name), 2))
    say(`  ${nothing()}`)
    return 1
  }

  say()
  say(`  ${c.bold(install ? tx(`Vai instalar a regra ${name}`, `Will install the rule ${name}`) : tx(`Vai remover a regra ${name}`, `Will remove the rule ${name}`))}${rule ? c.dim(` (~${formatTokens(rule.tokens)} ${tx('tokens em toda conversa', 'tokens in every conversation')})`) : ''}`)
  for (const t of plan.targets) showTarget(t, project)
  for (const p of plan.problems) if (p.problem === 'noUserFile') say(c.dim(wrap(problemText(p, name), 4)))
  if (rule) {
    say()
    for (const line of rule.text.split('\n')) say(`    ${c.dim('|')} ${line}`)
    say()
  }
  if (plan.targets.every((t) => t.action === 'same')) {
    say(`  ${tx('A regra já está instalada.', 'The rule is already installed.')} ${nothing()}`)
    return 0
  }
  if (flags.dryRun) {
    say(`  ${tx('Simulação.', 'Dry run.')} ${nothing()}`)
    return 0
  }
  if (!flags.yes) {
    if (!confirm) {
      fail(`  ${tx(`Sem um terminal para perguntar, use ${flagName('yes')}.`, `With no terminal to ask in, use ${flagName('yes')}.`)} ${nothing()}`)
      return 1
    }
    if (!(await confirm(`  ${install ? tx('Instalar agora? [s/N]', 'Install it now? [y/N]') : tx('Remover agora? [s/N]', 'Remove it now? [y/N]')} `))) {
      say(`  ${tx('Cancelado.', 'Canceled.')} ${nothing()}`)
      return 0
    }
  }

  const results = applyRule(env, plan, { project })
  for (const r of results) {
    const who = names(r.target.ais)
    if (r.ok) say(c.green(`  ✓ ${who}: ${tilde(r.target.file)}`))
    else fail(wrap(`${who}: ${r.error === 'changed' ? tx(`${tilde(r.target.file)} mudou enquanto você lia o plano e ficou como estava.`, `${tilde(r.target.file)} changed while you read the plan and was left as it is.`) : tx(`não deu para gravar ${tilde(r.target.file)} (${r.error}).`, `could not write ${tilde(r.target.file)} (${r.error}).`)}`, 2))
    if (r.copy) say(c.dim(`    ${tx('cópia de como estava', 'copy of how it was')}: ${tilde(r.copy)}`))
  }
  if (results.some((r) => r.ok)) say(`  ${tx('Vale numa sessão nova da IA.', 'It applies in a new session of the AI.')}`)
  return results.every((r) => r.ok) ? 0 : 1
}
