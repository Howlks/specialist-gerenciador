// specialist-agent context: what each AI loads in every conversation, how much it costs in tokens and where to save.
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { AIS, AI_NAME, KIND_SEGMENT, PROJECT_SEGMENT, formatTokens, t, type Ai, type ContextItem, type ItemKind, type Summary } from 'specialist-context'
import { flagText, type Flags } from '../args.ts'
import { aiNames, openController, readAi } from '../context-controller.ts'
import { CLI, c, say, tilde } from '../ui.ts'

const ROWS = 12

const KIND: Record<ItemKind, string> = { skill: 'skill', agent: 'agente', command: 'comando', plugin: 'plugin', mcp: 'mcp', rule: 'regra', instructions: 'instruções' }

/** The reasons the library gives to an item of a folder that another AI also reads (use --ai of that AI). */
const otherAiReasons = () => {
  const r = t().reason
  return [r.sharedFolder, r.claudeFolder, r.codexFolder]
}

function state(i: ContextItem): string {
  if (i.inLibrary) return c.cyan('biblioteca')
  if (!i.enabled) return c.dim('desligado')
  if (i.scope === 'project') return c.dim('projeto')
  if (i.kind === 'instructions') return c.dim('sempre')
  if (!i.manageable) return c.dim(otherAiReasons().includes(i.reason || '') ? 'outra IA' : 'fixo')
  return 'ligado'
}

/** The id without the AI and the kind (which already appear in the table); the commands accept it this way. */
const short = (i: ContextItem) => {
  const rest = i.id.slice(i.ai.length + 1)
  const kind = KIND_SEGMENT[i.kind]
  const project = PROJECT_SEGMENT + ':'
  return rest.startsWith(project) ? project + rest.slice(project.length + kind.length + 1) : rest.slice(kind.length + 1)
}
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

export function showSummary(r: Summary, { all = false }: { all?: boolean } = {}): void {
  say()
  say(`  ${c.bold(r.name)}  ${c.dim(tilde(r.folder))}${r.profile ? `   perfil: ${c.cyan(r.profile)}` : ''}`)
  const visible = r.items.filter((i) => all || i.tokens > 0 || i.inLibrary)
  const shown = all ? visible : visible.slice(0, ROWS)
  if (!r.items.length) say(c.dim('    Nada instalado.'))
  else {
    say(c.dim(`    ${'tokens'.padStart(8)}  ${'tipo'.padEnd(11)}${'item'.padEnd(44)}estado`))
    for (const i of shown) {
      const tokens = i.inLibrary ? c.dim(('(' + formatTokens(i.cost ?? 0) + ')').padStart(8)) : (i.estimated && i.tokens ? '~' : '') + formatTokens(i.tokens)
      say(`    ${i.inLibrary ? tokens : tokens.padStart(8)}  ${KIND[i.kind].padEnd(11)}${cut(short(i), 43).padEnd(44)}${state(i)}`)
    }
    const more = visible.length - shown.length
    const zero = r.items.length - visible.length
    if (more > 0 || zero > 0) say(c.dim(`    ${[more > 0 ? `mais ${more} com custo` : '', zero > 0 ? `${zero} sem custo` : ''].filter(Boolean).join(' e ')}: veja com --all`))
  }
  say(`    Sempre carregado: ${c.bold('~' + formatTokens(r.total) + ' tokens')}${r.library.items ? c.dim(`   na biblioteca: ${r.library.items} (~${formatTokens(r.library.tokens)})`) : ''}`)
}

export async function context(ctl: ContextController, flags: Flags): Promise<number> {
  const asked = readAi(flagText(flags, 'ai'))
  const ais: Ai[] = asked && asked !== 'all' ? [asked] : ctl.present()
  if (!ais.length) {
    say(`  Não achei ${aiNames('nem')} neste computador (${AIS.map((ai) => tilde(ctl.folder(ai))).join(', ')}).`)
    return 0
  }
  if (flags.measure) {
    say(c.dim('  Medindo os conectores MCP (liga cada um, pede a lista de ferramentas e desliga)...'))
    for (const m of await ctl.measure(ais)) say(m.error ? c.yellow(`    ${m.name}: ${m.error}`) : `    ${m.name}: ${m.tools} ferramentas`)
  }
  const summaries = ctl.context(ais)
  say()
  say(`  ${c.bold('Contexto que carrega em toda conversa')} ${c.dim('(estimativa: ~4 caracteres por token; ~ = conector ainda não medido)')}`)
  for (const r of summaries) showSummary(r, { all: !!flags.all })
  const recs = ctl.recommendations(summaries)
  if (recs.length) {
    say()
    say('  ' + c.bold('Para gastar menos'))
    for (const r of recs.slice(0, 8)) {
      say(`    • ${AI_NAME[r.ai]}: ${r.text}`)
      if (r.command) say(c.dim(`      ${CLI} ${r.command}`))
    }
  }
  say()
  say(c.dim(`  Perfis por tarefa (só o que a tarefa usa fica ligado): ${CLI} profile`))
  if (!flags.measure && summaries.some((r) => r.items.some((i) => i.estimated && i.enabled))) say(c.dim(`  Custo real dos conectores MCP: ${CLI} context --measure`))
  say()
  return 0
}

export const cmdContext = (_rest: string[], flags: Flags) => context(openController(), flags)
