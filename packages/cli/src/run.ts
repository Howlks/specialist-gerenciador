// Dispatches the typed command to the right module and handles usage errors.
import { CatalogError, indexCatalog } from '@specialist-agent/core/catalog'
import type { Catalog } from '@specialist-agent/core/types'
import { COMMANDS, UsageError, checkFlags, parseArgs, type Command, type Flags } from './args.ts'
import { cmdOpen } from './commands/open.ts'
import { cmdAgent } from './commands/agent.ts'
import { cmdBiblioteca } from './commands/biblioteca.ts'
import { cmdCatalog } from './commands/catalog.ts'
import { cmdCombos } from './commands/combos.ts'
import { cmdContexto } from './commands/contexto.ts'
import { cmdInstall } from './commands/install.ts'
import { cmdLink } from './commands/link.ts'
import { cmdRollback } from './commands/rollback.ts'
import { cmdPC } from './commands/pc.ts'
import { cmdPerfil } from './commands/perfil.ts'
import { runPro } from './commands/pro.ts'
import { loadCliCatalog, readVersion } from './context.ts'
import { printHelp } from './help.ts'
import { runMcp } from './mcp/server.ts'
import { BRAND, CLI, ask, c, fail, isInteractive, isYes, say } from './ui.ts'

function catalogOrNull(): Catalog | null {
  try {
    return loadCliCatalog().catalog
  } catch {
    return null
  }
}

/** No command: in a real terminal, offers to open the manager; otherwise, shows the help. */
async function noCommand(flags: Flags, version: string): Promise<number> {
  if (flags.versao && !flags.ajuda) {
    say(`${BRAND} ${version}`)
    return 0
  }
  printHelp(null, { version })
  if (!flags.ajuda && isInteractive() && isYes(await ask(`  Abrir o gerenciador agora? [s/N] `))) return cmdOpen([], {})
  return 0
}

function unknownCommand(first: string): number {
  fail(`  Comando desconhecido: ${first}`)
  const catalog = catalogOrNull()
  if (catalog) {
    const index = indexCatalog(catalog)
    const id = first.toLowerCase()
    if (index.byId[id]) say(`  Para ver esse projeto: ${CLI} catalogo ${id}   Para instalar: ${CLI} instalar ${id}`)
    else if (index.packById[id]) say(`  Para ver esse combo: ${CLI} combos ${id}`)
  }
  say(`  Veja os comandos: ${CLI} ajuda`)
  return 1
}

async function execute(command: Command, rest: string[], flags: Flags, version: string): Promise<number> {
  switch (command) {
    case 'versao':
      say(`${BRAND} ${version}`)
      return 0
    case 'app':
      return cmdOpen(rest, flags)
    case 'agente':
      return cmdAgent(rest, flags)
    case 'catalogo':
      return cmdCatalog(rest, flags)
    case 'combos':
      return cmdCombos(rest, flags)
    case 'instalar':
      return cmdInstall(rest, flags)
    case 'link':
      return cmdLink(rest, flags)
    case 'voltar':
      return cmdRollback(rest, flags)
    case 'pc':
      if (rest.length) throw new UsageError(`O comando pc não recebe "${rest[0]}". Use as opções --gpu, --vram e --ram.`)
      return cmdPC(flags)
    case 'pro':
      return runPro(rest[0], rest.slice(1), flags)
    case 'mcp':
      return runMcp(version, { compacto: !!flags.compacto })
    case 'contexto':
      if (rest.length) throw new UsageError(`O comando contexto não recebe "${rest[0]}". Use --ia, --medir e --todos.`)
      return cmdContexto(rest, flags)
    case 'biblioteca':
      return cmdBiblioteca(rest, flags)
    case 'perfil':
      return cmdPerfil(rest, flags)
    default:
      return 1
  }
}

export async function run(argv: readonly string[]): Promise<number> {
  let parsed
  try {
    parsed = parseArgs(argv)
  } catch (err) {
    fail('  ' + (err instanceof Error ? err.message : String(err)))
    say(`  Veja a ajuda: ${CLI} ajuda`)
    return 1
  }
  const { positional, flags } = parsed
  const [first, ...rest] = positional
  const version = readVersion()
  if (!first) return noCommand(flags, version)
  const command = COMMANDS[first.toLowerCase()]
  if (!command) return unknownCommand(first)
  if (command === 'ajuda' || flags.ajuda) {
    const topic = command === 'ajuda' ? COMMANDS[String(rest[0] || '').toLowerCase()] : command
    printHelp(topic, { version, catalog: catalogOrNull() })
    return 0
  }
  // --versao together with a command shows only the version, as with no command: the command does not run.
  if (flags.versao) {
    say(`${BRAND} ${version}`)
    return 0
  }
  try {
    checkFlags(command, flags)
    return await execute(command, rest, flags, version)
  } catch (err) {
    if (err instanceof UsageError) {
      fail('  ' + err.message)
      say(`  Veja a ajuda: ${CLI} ajuda ${command}`)
      return 1
    }
    if (err instanceof CatalogError) {
      fail(`  Problema no catálogo: ${err.message}.`)
      err.details.slice(0, 5).forEach((d) => say(c.dim('    - ' + d)))
      return 1
    }
    if (err instanceof Error && 'userInput' in err) {
      fail('  ' + err.message)
      return 1
    }
    throw err
  }
}
