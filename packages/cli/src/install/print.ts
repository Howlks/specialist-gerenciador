// Shows the install plan in the terminal, with all commands before running.
import { AI_LABEL } from '@specialist-agent/core/ai-recipe'
import { advancedText } from '@specialist-agent/core/catalog'
import { OS_NAMES } from '@specialist-agent/core/hardware'
import type { Plan } from '@specialist-agent/core/plan'
import type { CatalogItem, Pack, Step } from '@specialist-agent/core/types'
import { c, quoteArg, say, tilde, wrap } from '../ui.ts'

/** One step as text. Portuguese in the terminal; the connector passes its own language. */
export function stepText(s: Step, lang: 'pt' | 'en' = 'pt'): string {
  const en = lang === 'en'
  if (s.type === 'exec') return [s.file, ...s.args].map((a) => quoteArg(tilde(a))).join(' ')
  if (s.type === 'shell') return s.cmd
  if (s.type === 'open') return (en ? 'download page: ' : 'página para baixar: ') + s.url
  if (s.type === 'mkdir') return (en ? 'creates the folder ' : 'cria a pasta ') + tilde(s.path)
  if (s.type === 'agents') return s.label
  if (s.type === 'mcp') {
    const launch = 'url' in s.config ? s.config.url : [s.config.command, ...s.config.args].map(quoteArg).join(' ')
    if (en) return `registers the ${s.name} connector in ${AI_LABEL[s.ai]}: ${launch}`
    return `registra o conector ${s.name} no ${AI_LABEL[s.ai]}: ${launch}`
  }
  return s.text
}

function printStep(s: Step, indent: string) {
  if (s.type === 'exec' || s.type === 'shell') {
    const extra =
      s.type === 'exec' && s.unlessExists ? ' (se a pasta ainda não existir)'
      : s.type === 'exec' && s.afterClone ? ' (só num clone novo)'
      : s.type === 'shell' && s.lenient ? ' (se já estiver adicionado, segue)'
      : ''
    say(`${indent}$ ${stepText(s)}${c.dim(extra)}`)
  } else if (s.type === 'mkdir') say(c.dim(indent + stepText(s)))
  else if (s.type === 'open') say(`${indent}→ ${stepText(s)}`)
  else if (s.type === 'agents') say(wrap('+ ' + s.label, indent.length))
  else if (s.type === 'mcp') say(`${indent}+ ${stepText(s)}${c.dim(' (se ainda não existir)')}`)
  else say(c.yellow(wrap('i ' + s.text, indent.length)))
}

export function printSteps(steps: Step[], indent: string): void {
  let cwd: string | null = null
  for (const s of steps) {
    if ((s.type === 'exec' || s.type === 'shell') && s.cwd && s.cwd !== cwd) {
      cwd = s.cwd
      say(c.dim(`${indent}em ${tilde(cwd)}`))
    }
    printStep(s, indent)
  }
}

export function printPlan(plan: Plan, { catalogNote }: { catalogNote?: string } = {}): void {
  const active = plan.items.filter((it) => it.status !== 'skip')
  const skipped = plan.items.filter((it) => it.status === 'skip')
  say()
  say('  ' + c.bold('Plano de instalação') + c.dim(` · ${OS_NAMES[plan.os]} · pasta ${tilde(plan.base)}`))
  say('  ' + `Destino: ${c.bold(AI_LABEL[plan.ai])}`)
  if (catalogNote) say('  ' + c.dim(catalogNote))
  say()
  say('  ' + c.bold(`Vai instalar (${active.length})`))
  active.forEach((it, n) => {
    const tags = (it.why ? c.dim(` · vem junto porque ${it.why.name} precisa`) : '') + (it.status === 'manual' ? c.yellow(' · você termina') : '')
    say(`    ${n + 1}. ${it.m.name}  ${c.dim(it.m.id)}${it.ai ? c.dim(` · ${AI_LABEL[it.ai]}`) : ''}${tags}`)
  })
  if (skipped.length) {
    say()
    say('  ' + c.bold(plan.ai === 'claude' ? 'Pulados neste sistema' : 'Pulados'))
    skipped.forEach((it) => say(`    - ${it.m.name}${it.ai ? c.dim(` · ${AI_LABEL[it.ai]}`) : ''}: ${it.reason}`))
  }
  if (plan.prereqs.length) {
    say()
    say('  ' + c.bold('Antes, o que precisa estar no computador'))
    const mark = (found: boolean | null) => (found === true ? c.green('✓ ') : found === false ? c.red('✗ ') : c.yellow('? '))
    say('    ' + plan.prereqs.map((p) => mark(p.found) + p.label).join('   '))
    if (plan.prereqSteps.length) {
      say(c.dim('    Para o que falta, vou rodar:'))
      printSteps(plan.prereqSteps, '    ')
    }
  }
  if (plan.warnings.length) {
    say()
    say('  ' + c.bold('Avisos'))
    plan.warnings.forEach((w) => say(c.yellow('    ! ' + wrap(w, 6).slice(6))))
  }
  if (active.length) {
    say()
    say('  ' + c.bold('Comandos, na ordem'))
    active.forEach((it, n) => {
      say(`    ${c.cyan(`[${n + 1}/${active.length}]`)} ${it.m.name}${it.status === 'manual' ? c.dim(' (passo manual)') : ''}`)
      printSteps(it.steps, '      ')
    })
  }
  say()
  say(c.dim(wrap('Cada projeto vem direto do repositório original no GitHub. Estrelas não garantem segurança: confira os comandos acima. Você instala por sua conta e risco.', 2)))
}

/** Advanced use: the risk of each pack and of each flagged item, before the install question. */
export function printAdvanced(items: readonly CatalogItem[], packs: readonly Pack[]): void {
  if (!items.length && !packs.length) return
  say()
  say('  ' + c.bold(c.red('Uso avançado: leia antes de instalar')))
  for (const p of packs) say(c.yellow('    ! ' + wrap(`Pack ${p.name}: ${advancedText(p, 'risk')}`, 6).slice(6)))
  for (const m of items) {
    say(c.yellow('    ! ' + wrap(`${m.name}: ${advancedText(m, 'risk')}`, 6).slice(6)))
    const network = advancedText(m, 'network')
    if (network) say(c.yellow(wrap(`Rede: ${network}`, 6)))
  }
  say(c.dim(wrap('Esses projetos servem para segurança, estudo e compatibilidade, sempre com permissão. O uso errado pode estragar o seu computador, expor os seus dados ou ser crime.', 4)))
}
