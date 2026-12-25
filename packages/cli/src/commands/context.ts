// specialist-agent context: what each AI loads in every conversation, how much it costs in tokens and where to save.
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { AIS, AI_NAME, KIND_SEGMENT, PROJECT_SEGMENT, formatTokens, t, type Ai, type ContextItem, type ItemKind, type Summary } from 'specialist-context'
import { flagText, type Flags } from '../args.ts'
import { aiNames, openController, readAi } from '../context-controller.ts'
import { CLI, c, say, tilde } from '../ui.ts'
import { say as tx } from '../lang.ts'

const ROWS = 12

const KIND: Record<ItemKind, string> = { skill: 'skill', get agent() { return tx('agente', 'agent') }, get command() { return tx('comando', 'command') }, plugin: 'plugin', mcp: 'mcp', get rule() { return tx('regra', 'rule') }, get instructions() { return tx('instruções', 'instructions') } }

/** The reasons the library gives to an item of a folder that another AI also reads (use --ai of that AI). */
const otherAiReasons = () => {
  const r = t().reason
  return [r.sharedFolder, r.claudeFolder, r.codexFolder]
}

function state(i: ContextItem): string {
  if (i.inLibrary) return c.cyan(tx('biblioteca', 'library'))
  if (!i.enabled) return c.dim(tx('desligado', 'off'))
  if (i.scope === 'project') return c.dim(tx('projeto', 'project'))
  if (i.kind === 'instructions') return c.dim(tx('sempre', 'always'))
  if (!i.manageable) return c.dim(otherAiReasons().includes(i.reason || '') ? tx('outra IA', 'other AI') : tx('fixo', 'fixed'))
  return tx('ligado', 'on')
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
  say(`  ${c.bold(r.name)}  ${c.dim(tilde(r.folder))}${r.profile ? `   ${tx('perfil', 'profile')}: ${c.cyan(r.profile)}` : ''}`)
  const visible = r.items.filter((i) => all || i.tokens > 0 || i.inLibrary)
  const shown = all ? visible : visible.slice(0, ROWS)
  if (!r.items.length) say(c.dim(tx('    Nada instalado.', '    Nothing installed.')))
  else {
    say(c.dim(tx(`    ${'tokens'.padStart(8)}  ${'tipo'.padEnd(13)}${'item'.padEnd(44)}estado`, `    ${'tokens'.padStart(8)}  ${'type'.padEnd(13)}${'item'.padEnd(44)}state`)))
    for (const i of shown) {
      const tokens = i.inLibrary ? c.dim(('(' + formatTokens(i.cost ?? 0) + ')').padStart(8)) : (i.estimated && i.tokens ? '~' : '') + formatTokens(i.tokens)
      say(`    ${i.inLibrary ? tokens : tokens.padStart(8)}  ${KIND[i.kind].padEnd(13)}${cut(short(i), 43).padEnd(44)}${state(i)}`)
    }
    const more = visible.length - shown.length
    const zero = r.items.length - visible.length
    if (more > 0 || zero > 0) say(c.dim(tx(`    ${[more > 0 ? `mais ${more} com custo` : '', zero > 0 ? `${zero} sem custo` : ''].filter(Boolean).join(' e ')}: veja com --all`, `    ${[more > 0 ? `${more} more with a cost` : '', zero > 0 ? `${zero} with no cost` : ''].filter(Boolean).join(' and ')}: see them with --all`)))
  }
  say(tx(`    Sempre carregado: ${c.bold('~' + formatTokens(r.total) + ' tokens')}${r.library.items ? c.dim(`   na biblioteca: ${r.library.items} (~${formatTokens(r.library.tokens)})`) : ''}`, `    Always loaded: ${c.bold('~' + formatTokens(r.total) + ' tokens')}${r.library.items ? c.dim(`   in the library: ${r.library.items} (~${formatTokens(r.library.tokens)})`) : ''}`))
}

export async function context(ctl: ContextController, flags: Flags): Promise<number> {
  const asked = readAi(flagText(flags, 'ai'))
  const ais: Ai[] = asked && asked !== 'all' ? [asked] : ctl.present()
  if (!ais.length) {
    say(tx(`  Não achei ${aiNames('nem')} neste computador (${AIS.map((ai) => tilde(ctl.folder(ai))).join(', ')}).`, `  Could not find ${aiNames('nem')} on this computer (${AIS.map((ai) => tilde(ctl.folder(ai))).join(', ')}).`))
    return 0
  }
  if (flags.measure) {
    say(c.dim(tx('  Medindo os conectores MCP (liga cada um, pede a lista de ferramentas e desliga)...', '  Measuring the MCP connectors (starts each one, asks for its list of tools and stops it)...')))
    for (const m of await ctl.measure(ais)) say(m.error ? c.yellow(`    ${m.name}: ${m.error}`) : tx(`    ${m.name}: ${m.tools} ferramentas`, `    ${m.name}: ${m.tools} tools`))
  }
  const summaries = ctl.context(ais)
  say()
  say(`  ${c.bold(tx('Contexto que carrega em toda conversa', 'Context that loads in every conversation'))} ${c.dim(tx('(estimativa: ~4 caracteres por token; ~ = conector ainda não medido)', '(estimate: ~4 characters per token; ~ = connector not measured yet)'))}`)
  for (const r of summaries) showSummary(r, { all: !!flags.all })
  const recs = ctl.recommendations(summaries)
  if (recs.length) {
    say()
    say('  ' + c.bold(tx('Para gastar menos', 'To spend less')))
    for (const r of recs.slice(0, 8)) {
      say(`    • ${AI_NAME[r.ai]}: ${r.text}`)
      if (r.command) say(c.dim(`      ${CLI} ${r.command}`))
    }
  }
  say()
  say(c.dim(tx(`  Perfis por tarefa (só o que a tarefa usa fica ligado): ${CLI} profile`, `  Profiles by task (only what the task uses stays on): ${CLI} profile`)))
  if (!flags.measure && summaries.some((r) => r.items.some((i) => i.estimated && i.enabled))) say(c.dim(tx(`  Custo real dos conectores MCP: ${CLI} context --measure`, `  Real cost of the MCP connectors: ${CLI} context --measure`)))
  say()
  return 0
}

export const cmdContext = (_rest: string[], flags: Flags) => context(openController(), flags)
