// Shows the install plan in the terminal, with all commands before running.
import { AI_LABEL } from '@specialist-agent/core/ai-recipe'
import { advancedText } from '@specialist-agent/core/catalog'
import { OS_NAMES } from '@specialist-agent/core/hardware'
import { textsIn } from '@specialist-agent/core/lang'
import { planWeight, type Plan } from '@specialist-agent/core/plan'
import type { CatalogItem, Pack, Step } from '@specialist-agent/core/types'
import { c, fmtStars as fmtCompact, quoteArg, say, tilde, wrap } from '../ui.ts'
import { langOf, say as tx, type Lang } from '../lang.ts'

export function stepText(s: Step, lang: Lang = langOf()): string {
  const tx = textsIn(lang)
  if (s.type === 'exec') return [s.file, ...s.args].map((a) => quoteArg(tilde(a))).join(' ')
  if (s.type === 'shell') return s.cmd
  if (s.type === 'open') return tx('página para baixar: ', 'page to download from: ') + s.url
  if (s.type === 'mkdir') return tx('cria a pasta ', 'creates the folder ') + tilde(s.path)
  if (s.type === 'agents') return s.label
  if (s.type === 'mcp') {
    const launch = 'url' in s.config ? s.config.url : [s.config.command, ...s.config.args].map(quoteArg).join(' ')
    return tx(`registra o conector ${s.name} no ${AI_LABEL[s.ai]}: ${launch}`, `registers the connector ${s.name} in ${AI_LABEL[s.ai]}: ${launch}`)
  }
  return s.text
}

function printStep(s: Step, indent: string) {
  if (s.type === 'exec' || s.type === 'shell') {
    const extra =
      s.type === 'exec' && s.unlessExists ? tx(' (se a pasta ainda não existir)', ' (if the folder does not exist yet)')
      : s.type === 'exec' && s.afterClone ? tx(' (só num clone novo)', ' (only in a new clone)')
      : s.type === 'shell' && s.lenient ? tx(' (se já estiver adicionado, segue)', ' (goes on if it is already added)')
      : ''
    say(`${indent}$ ${stepText(s)}${c.dim(extra)}`)
  } else if (s.type === 'mkdir') say(c.dim(indent + stepText(s)))
  else if (s.type === 'open') say(`${indent}→ ${stepText(s)}`)
  else if (s.type === 'agents') say(wrap('+ ' + s.label, indent.length))
  else if (s.type === 'mcp') say(`${indent}+ ${stepText(s)}${c.dim(tx(' (se ainda não existir)', ' (if it does not exist yet)'))}`)
  else say(c.yellow(wrap('i ' + s.text, indent.length)))
}

export function printSteps(steps: Step[], indent: string): void {
  let cwd: string | null = null
  for (const s of steps) {
    if ((s.type === 'exec' || s.type === 'shell') && s.cwd && s.cwd !== cwd) {
      cwd = s.cwd
      say(c.dim(tx(`${indent}em ${tilde(cwd)}`, `${indent}in ${tilde(cwd)}`)))
    }
    printStep(s, indent)
  }
}

/** What each connector is limited to, before the commands and the question (`core/sandboxed-connector.md` R15). */
function printLimits(active: Plan['items'], note: string | null): void {
  const list = (label: string, values: string[], extra = '') => say(`        ${label}: ${values.length ? values.join(', ') + extra : tx('nenhuma', 'none')}`)
  say()
  say('  ' + c.bold(tx('Limites', 'Limits')))
  if (note) say(c.yellow('    ! ' + wrap(note, 6).slice(6)))
  for (const it of active) {
    if (!it.limits) continue
    say(`    ${it.m.name}`)
    list(tx('rede', 'network'), it.limits.network)
    list(tx('pastas', 'folders'), it.limits.folders.map(tilde), tx(' (lê e escreve)', ' (reads and writes)'))
    list(tx('variáveis', 'variables'), it.limits.env)
  }
  const open = active.filter((it) => !it.limits).map((it) => it.m.name)
  if (open.length) say(wrap(tx(`Sem limites: ${open.join(', ')}`, `No limits: ${open.join(', ')}`), 4))
  if (open.length < active.length) say(c.dim(wrap(tx('Um conector que usa a internet, outro programa deste computador ou uma chave só funciona com o endereço, a pasta ou a variável na lista. Os programas do sistema, em /usr, ficam visíveis para ele, sem escrita.', 'A connector that uses the internet, another program on this computer or a key only works with the address, the folder or the variable on the list. It sees the system programs, in /usr, and cannot write there.'), 4)))
}

export function printPlan(plan: Plan, { catalogNote, sandbox }: { catalogNote?: string; sandbox?: { note: string | null } | null } = {}): void {
  const active = plan.items.filter((it) => it.status !== 'skip')
  const skipped = plan.items.filter((it) => it.status === 'skip')
  say()
  say('  ' + c.bold(tx('Plano de instalação', 'Install plan')) + c.dim(tx(` · ${OS_NAMES[plan.os]} · pasta ${tilde(plan.base)}`, ` · ${OS_NAMES[plan.os]} · folder ${tilde(plan.base)}`)))
  say('  ' + tx(`Destino: ${c.bold(AI_LABEL[plan.ai])}`, `Target: ${c.bold(AI_LABEL[plan.ai])}`))
  if (catalogNote) say('  ' + c.dim(catalogNote))
  say()
  say('  ' + c.bold(tx(`Vai instalar (${active.length})`, `Will install (${active.length})`)))
  active.forEach((it, n) => {
    const weight = it.m.tok ? c.dim(` · ~${fmtCompact(it.m.tok)} tokens`) : ''
    const tags = weight + (it.why ? c.dim(tx(` · vem junto porque ${it.why.name} precisa`, ` · comes along because ${it.why.name} needs it`)) : '') + (it.status === 'manual' ? c.yellow(tx(' · você termina', ' · you finish it')) : '')
    say(`    ${n + 1}. ${it.m.name}  ${c.dim(it.m.id)}${it.ai ? c.dim(` · ${AI_LABEL[it.ai]}`) : ''}${tags}`)
  })
  // What it costs in every conversation, before the question (R35).
  const { tokens, unknown } = planWeight(active)
  if (tokens > 0) {
    say()
    const some = !unknown ? '' : unknown === 1 ? tx(' (1 item não tem estimativa.)', ' (1 item has no estimate.)') : tx(` (${unknown} itens não têm estimativa.)`, ` (${unknown} items have no estimate.)`)
    const more = fmtCompact(tokens)
    say(wrap(tx(`Peso na conversa: cerca de ${more} tokens a mais em cada conversa, enquanto estes itens estiverem ligados.`, `Weight in the conversation: about ${more} more tokens in every conversation, while these items are on.`) + some, 4))
  }
  if (skipped.length) {
    say()
    say('  ' + c.bold(plan.ai === 'claude' ? tx('Pulados neste sistema', 'Skipped on this system') : tx('Pulados', 'Skipped')))
    skipped.forEach((it) => say(`    - ${it.m.name}${it.ai ? c.dim(` · ${AI_LABEL[it.ai]}`) : ''}: ${it.reason}`))
  }
  if (plan.prereqs.length) {
    say()
    say('  ' + c.bold(tx('Antes, o que precisa estar no computador', 'First, what this computer needs')))
    const mark = (found: boolean | null) => (found === true ? c.green('✓ ') : found === false ? c.red('✗ ') : c.yellow('? '))
    say('    ' + plan.prereqs.map((p) => mark(p.found) + p.label).join('   '))
    if (plan.prereqSteps.length) {
      say(c.dim(tx('    Para o que falta, vou rodar:', '    For what is missing, this will run:')))
      printSteps(plan.prereqSteps, '    ')
    }
  }
  if (plan.warnings.length) {
    say()
    say('  ' + c.bold(tx('Avisos', 'Warnings')))
    plan.warnings.forEach((w) => say(c.yellow('    ! ' + wrap(w, 6).slice(6))))
  }
  if (sandbox) printLimits(active, sandbox.note)
  if (active.length) {
    say()
    say('  ' + c.bold(tx('Comandos, na ordem', 'Commands, in order')))
    active.forEach((it, n) => {
      say(`    ${c.cyan(`[${n + 1}/${active.length}]`)} ${it.m.name}${it.status === 'manual' ? c.dim(tx(' (passo manual)', ' (manual step)')) : ''}`)
      printSteps(it.steps, '      ')
    })
  }
  say()
  say(c.dim(wrap(tx('Cada projeto vem direto do repositório original no GitHub. Estrelas não garantem segurança: confira os comandos acima. Você instala por sua conta e risco.', 'Each project comes straight from its original repository on GitHub. Stars do not guarantee security: check the commands above. You install at your own risk.'), 2)))
}

/** Advanced use: the risk of each pack and of each flagged item, before the install question. */
export function printAdvanced(items: readonly CatalogItem[], packs: readonly Pack[]): void {
  if (!items.length && !packs.length) return
  say()
  say('  ' + c.bold(c.red(tx('Uso avançado: leia antes de instalar', 'Advanced use: read before installing'))))
  for (const p of packs) say(c.yellow('    ! ' + wrap(`Pack ${p.name}: ${advancedText(p, 'risk')}`, 6).slice(6)))
  for (const m of items) {
    say(c.yellow('    ! ' + wrap(`${m.name}: ${advancedText(m, 'risk')}`, 6).slice(6)))
    const network = advancedText(m, 'network')
    if (network) say(c.yellow(wrap(tx(`Rede: ${network}`, `Network: ${network}`), 6)))
  }
  say(c.dim(wrap(tx('Esses projetos servem para segurança, estudo e compatibilidade, sempre com permissão. O uso errado pode estragar o seu computador, expor os seus dados ou ser crime.', 'These projects are for security, study and compatibility, always with permission. Misuse can damage your computer, expose your data or be a crime.'), 4)))
}
