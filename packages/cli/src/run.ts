// Dispatches the typed command to the right module and handles usage errors.
import { CatalogError, indexCatalog } from '@specialist-agent/core/catalog'
import { useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import { PolicyError } from '@specialist-agent/core/node/policy'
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
import { cmdPolicy } from './commands/policy.ts'
import { cmdPrivate } from './commands/private.ts'
import { cmdProfile } from './commands/profile.ts'
import { cmdProject } from './commands/project.ts'
import { cmdList } from './commands/list.ts'
import { cmdUpdate } from './commands/update.ts'
import { cmdRemove } from './commands/remove.ts'
import { cmdReport } from './commands/report.ts'
import { cmdGeo } from './commands/geo.ts'
import { cmdSkill } from './commands/skill.ts'
import { cmdAnalyze } from './commands/analyze.ts'
import { cmdSandbox } from './commands/sandbox.ts'
import { cmdRules } from './commands/rules.ts'
import { cmdOverlap } from './commands/overlap.ts'
import { cmdBackup } from './commands/backup.ts'
import { runPro } from './commands/pro.ts'
import { loadCliCatalog, readVersion } from './context.ts'
import { printHelp } from './help.ts'
import { langOf, say as tx, takeLang } from './lang.ts'
import { runMcp } from './mcp/server.ts'
import { printPolicyError } from './policy.ts'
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
  if (!flags.help && isInteractive() && isYes(await ask(tx(`  Abrir o gerenciador agora? [s/N] `, '  Open the manager now? [y/N] ')))) return cmdOpen([], {})
  return 0
}

function unknownCommand(first: string): number {
  fail(tx(`  Comando desconhecido: ${first}`, `  Unknown command: ${first}`))
  const catalog = catalogOrNull()
  if (catalog) {
    const index = indexCatalog(catalog)
    const id = first.toLowerCase()
    if (index.byId[id]) say(tx(`  Para ver esse projeto: ${CLI} catalog ${id}   Para instalar: ${CLI} install ${id}`, `  To see this project: ${CLI} catalog ${id}   To install it: ${CLI} install ${id}`))
    else if (index.packById[id]) say(tx(`  Para ver esse combo: ${CLI} combos ${id}`, `  To see this pack: ${CLI} combos ${id}`))
  }
  say(tx(`  Veja os comandos: ${CLI} help`, `  See the commands: ${CLI} help`))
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
    case 'list':
      return cmdList(rest, flags)
    case 'update':
      return cmdUpdate(rest, flags)
    case 'remove':
      return cmdRemove(rest, flags)
    case 'link':
      return cmdLink(rest, flags)
    case 'rollback':
      return cmdRollback(rest, flags)
    case 'pc':
      if (rest.length) throw new UsageError(tx(`O comando pc não recebe "${rest[0]}". Use as opções --gpu, --vram e --ram.`, `The pc command does not take "${rest[0]}". Use the --gpu, --vram and --ram options.`))
      return cmdPC(flags)
    case 'policy':
      return cmdPolicy(rest, flags)
    case 'private':
      return cmdPrivate(rest, flags)
    case 'pro':
      return runPro(rest[0], rest.slice(1), flags)
    case 'mcp':
      return runMcp(version, { compacto: !!flags.compact })
    case 'context':
      if (rest.length) throw new UsageError(tx(`O comando context não recebe "${rest[0]}". Use --ai, --measure e --all.`, `The context command does not take "${rest[0]}". Use --ai, --measure and --all.`))
      return cmdContext(rest, flags)
    case 'library':
      return cmdLibrary(rest, flags)
    case 'profile':
      return cmdProfile(rest, flags)
    case 'project':
      if (rest.length) throw new UsageError(tx(`O comando project não recebe "${rest[0]}". Ele lê o specialist.json da pasta atual.`, `The project command does not take "${rest[0]}". It reads specialist.json in the current folder.`))
      return cmdProject(flags)
    case 'report':
      if (rest.length) throw new UsageError(tx(`O comando report não recebe "${rest[0]}". Use --ai, --file, --json, --no-fail e --update.`, `The report command does not take "${rest[0]}". Use --ai, --file, --json, --no-fail and --update.`))
      return cmdReport(flags)
    case 'geo':
      return cmdGeo(rest)
    case 'skill':
      return cmdSkill(rest, flags)
    case 'analyze':
      return cmdAnalyze(rest, flags)
    case 'sandbox':
      return cmdSandbox(rest, flags)
    case 'rules':
      return cmdRules(rest, flags)
    case 'overlap':
      return cmdOverlap(rest, flags)
    case 'backup':
      return cmdBackup(rest, flags)
    default:
      return 1
  }
}

export async function run(typed: readonly string[]): Promise<number> {
  // --lang is global and comes out first: it also counts for the usage errors, for geo and for the agent started here.
  const { lang, rest: argv } = takeLang(typed)
  if (lang) process.env.SA_LANG = process.env.SPECIALIST_LANG = lang
  useManagerLanguage(process.env, langOf())
  // geo reads its own arguments and never shows them back: a key typed there by mistake reaches no error message.
  if (String(argv[0] ?? '').toLowerCase() === 'geo') return cmdGeo(argv.slice(1))
  let parsed
  try {
    parsed = parseArgs(argv)
  } catch (err) {
    fail('  ' + (err instanceof Error ? err.message : String(err)))
    say(tx(`  Veja a ajuda: ${CLI} help`, `  See the help: ${CLI} help`))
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
      say(tx(`  Veja a ajuda: ${CLI} help ${command}`, `  See the help: ${CLI} help ${command}`))
      return 1
    }
    if (err instanceof CatalogError) {
      fail(tx(`  Problema no catálogo: ${err.message}.`, `  Problem in the catalog: ${err.message}.`))
      err.details.slice(0, 5).forEach((d) => say(c.dim('    - ' + d)))
      return 1
    }
    if (err instanceof PolicyError) {
      printPolicyError(err)
      return 1
    }
    if (err instanceof Error && 'userInput' in err) {
      fail('  ' + err.message)
      return 1
    }
    throw err
  }
}
