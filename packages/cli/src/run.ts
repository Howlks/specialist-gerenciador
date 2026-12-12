// Dispatches the typed command to the right module and handles usage errors.
import { CatalogError, indexCatalog } from '@specialist-agent/core/catalog'
import { useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import type { Catalog } from '@specialist-agent/core/types'
import { COMMANDS, UsageError, checkFlags, lookUp, parseArgs, type Command, type Flags } from './args.ts'
import { cmdOpen } from './commands/open.ts'
import { cmdAgent } from './commands/agent.ts'
import { cmdLibrary } from './commands/library.ts'
import { cmdCatalog } from './commands/catalog.ts'
import { cmdCombos } from './commands/combos.ts'
import { cmdContext } from './commands/context.ts'
import { cmdInstall } from './commands/install.ts'
import { cmdLink } from './commands/link.ts'
import { cmdRollback } from './commands/rollback.ts'
import { cmdPC } from './commands/pc.ts'
import { cmdProfile } from './commands/profile.ts'
import { cmdProject } from './commands/project.ts'
import { cmdRemove } from './commands/remove.ts'
import { cmdReport } from './commands/report.ts'
import { cmdGeo } from './commands/geo.ts'
import { cmdSkill } from './commands/skill.ts'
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
  if (flags.version && !flags.help) {
    say(`${BRAND} ${version}`)
    return 0
  }
  printHelp(null, { version })
  if (!flags.help && isInteractive() && isYes(await ask(`  Abrir o gerenciador agora? [s/N] `))) return cmdOpen([], {})
  return 0
}

function unknownCommand(first: string): number {
  fail(`  Comando desconhecido: ${first}`)
  const catalog = catalogOrNull()
  if (catalog) {
    const index = indexCatalog(catalog)
    const id = first.toLowerCase()
    if (index.byId[id]) say(`  Para ver esse projeto: ${CLI} catalog ${id}   Para instalar: ${CLI} install ${id}`)
    else if (index.packById[id]) say(`  Para ver esse combo: ${CLI} combos ${id}`)
  }
  say(`  Veja os comandos: ${CLI} help`)
  return 1
}

async function execute(command: Command, rest: string[], flags: Flags, version: string): Promise<number> {
  switch (command) {
    case 'version':
      say(`${BRAND} ${version}`)
      return 0
    case 'open':
      return cmdOpen(rest, flags)
    case 'agent':
      return cmdAgent(rest, flags)
    case 'catalog':
      return cmdCatalog(rest, flags)
    case 'combos':
      return cmdCombos(rest, flags)
    case 'install':
      return cmdInstall(rest, flags)
    case 'remove':
      return cmdRemove(rest, flags)
    case 'link':
      return cmdLink(rest, flags)
    case 'rollback':
      return cmdRollback(rest, flags)
    case 'pc':
      if (rest.length) throw new UsageError(`O comando pc não recebe "${rest[0]}". Use as opções --gpu, --vram e --ram.`)
      return cmdPC(flags)
    case 'pro':
      return runPro(rest[0], rest.slice(1), flags)
    case 'mcp':
      return runMcp(version, { compacto: !!flags.compact })
    case 'context':
      if (rest.length) throw new UsageError(`O comando context não recebe "${rest[0]}". Use --ai, --measure e --all.`)
      return cmdContext(rest, flags)
    case 'library':
      return cmdLibrary(rest, flags)
    case 'profile':
      return cmdProfile(rest, flags)
    case 'project':
      if (rest.length) throw new UsageError(`O comando project não recebe "${rest[0]}". Ele lê o specialist.json da pasta atual.`)
      return cmdProject(flags)
    case 'report':
      if (rest.length) throw new UsageError(`O comando report não recebe "${rest[0]}". Use --ai, --file, --json, --no-fail e --update.`)
      return cmdReport(flags)
    case 'geo':
      return cmdGeo(rest)
    case 'skill':
      return cmdSkill(rest, flags)
    default:
      return 1
  }
}

export async function run(argv: readonly string[]): Promise<number> {
  useManagerLanguage()
  // geo reads its own arguments and never shows them back: a key typed there by mistake reaches no error message.
  if (String(argv[0] ?? '').toLowerCase() === 'geo') return cmdGeo(argv.slice(1))
  let parsed
  try {
    parsed = parseArgs(argv)
  } catch (err) {
    fail('  ' + (err instanceof Error ? err.message : String(err)))
    say(`  Veja a ajuda: ${CLI} help`)
    return 1
  }
  const { positional, flags } = parsed
  const [first, ...rest] = positional
  const version = readVersion()
  if (!first) return noCommand(flags, version)
  const command = lookUp(COMMANDS, first)
  if (!command) return unknownCommand(first)
  if (command === 'help' || flags.help) {
    const topic = command === 'help' ? lookUp(COMMANDS, String(rest[0] || '')) : command
    printHelp(topic, { version, catalog: catalogOrNull() })
    return 0
  }
  // --version together with a command shows only the version, as with no command: the command does not run.
  if (flags.version) {
    say(`${BRAND} ${version}`)
    return 0
  }
  try {
    checkFlags(command, flags)
    return await execute(command, rest, flags, version)
  } catch (err) {
    if (err instanceof UsageError) {
      fail('  ' + err.message)
      say(`  Veja a ajuda: ${CLI} help ${command}`)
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
