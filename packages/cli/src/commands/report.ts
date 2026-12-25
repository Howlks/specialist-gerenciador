// specialist-agent report: the security report of what is installed in the AIs on this computer (spec
// core/security-report.md). It only reads: no configuration is written and nothing leaves the computer. Only --update
// downloads the catalog, and only --file writes, the report itself.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { createContextController, type ContextController } from '@specialist-agent/core/node/context-controller'
import { homeTilde, reportCatalogDate, writeReportFile } from '@specialist-agent/core/node/security-report'
import type { Catalog } from '@specialist-agent/core/types'
import { AI_NAME, reportExitCode, securityReportJson, securityReportMarkdown, securityReportText, type Ai } from 'specialist-context'
import { UsageError, flagName, flagText, type Flags } from '../args.ts'
import { readAi } from '../context-controller.ts'
import { getCatalog, packageVersion } from '../context.ts'
import { c, say } from '../ui.ts'
import { say as tx } from '../lang.ts'

export interface ReportOptions {
  /** The home folder (tests: a fake one). */
  home?: string
  /** The current folder: the open project, when it is not the home folder. */
  cwd?: string
  /** The controller for this catalog (tests: with a fake managed policy). */
  open?: (catalog: Catalog | null, project: string | null) => ContextController
  /** Where the report goes (stdout). */
  out?: (text: string) => void
  /** Messages: stdout, or stderr with --json, so the JSON stays clean. */
  log?: (line: string) => void
  version?: string
}

const norm = (p: string) => {
  const r = resolve(p).replace(/[\\/]+$/, '')
  return process.platform === 'win32' ? r.toLowerCase() : r
}

/** An error that exits with 1 and only its message (run.ts). */
const userError = (message: string) => Object.assign(new Error(message), { userInput: true })

export async function report(flags: Flags, o: ReportOptions = {}): Promise<number> {
  const asked = readAi(flagText(flags, 'ai'))
  const file = flagText(flags, 'file')
  if (flags.overwrite && file === undefined) throw new UsageError(tx(`A opção ${flagName('overwrite')} só serve junto com ${flagName('file')}.`, `The ${flagName('overwrite')} option only works together with ${flagName('file')}.`))
  if (file !== undefined && flags.json) throw new UsageError(tx(`Use ${flagName('file')} (Markdown) ou ${flagName('json')}, não os dois juntos.`, `Use ${flagName('file')} (Markdown) or ${flagName('json')}, not both.`))
  if (file !== undefined && !file.trim()) throw new UsageError(tx(`Falta o nome do arquivo de ${flagName('file')}. Exemplo: ${flagName('file')} security-report.md`, `The file name for ${flagName('file')} is missing. Example: ${flagName('file')} security-report.md`))

  const home = o.home ?? homedir()
  const cwd = o.cwd ?? process.cwd()
  const target = file !== undefined ? resolve(cwd, file) : null
  // Before reading anything: a file that is already there stays as it is without --overwrite (R6).
  if (target && !flags.overwrite && existsSync(target)) throw userError(tx(`O arquivo ${homeTilde(target, home)} já existe. Para trocar, use ${flagName('overwrite')}; ou escolha outro nome. Não mudei nada.`, `The file ${homeTilde(target, home)} already exists. To replace it, use ${flagName('overwrite')}; or choose another name. Nothing was changed.`))

  const log = o.log ?? (flags.json ? (line: string) => console.error(line) : say)
  const out = o.out ?? ((text: string) => void process.stdout.write(text))

  let catalog: Catalog | null = null
  try {
    // The report is made to be shown to others: a private item counts as outside the catalog (core/private-catalog.md).
    catalog = (await getCatalog(flags, log)).publicCatalog
  } catch (err) {
    log(c.yellow(tx(`  Não consegui ler o catálogo (${err instanceof Error ? err.message : String(err)}): todos os itens saem como fora do catálogo.`, `  Could not read the catalog (${err instanceof Error ? err.message : String(err)}): every item shows as outside the catalog.`)))
  }

  // The current folder is the open project: its Claude Code settings are read too. The home folder is not a project.
  const project = norm(cwd) === norm(home) ? null : cwd
  const ctl = o.open ? o.open(catalog, project) : createContextController({ home, project, catalog })
  const ais: Ai[] | undefined = asked && asked !== 'all' ? [asked] : undefined
  if (ais && !ctl.present().includes(ais[0]!)) log(c.yellow(tx(`  Não achei o ${AI_NAME[ais[0]!]} neste computador: o relatório sai sem itens dele.`, `  Could not find ${AI_NAME[ais[0]!]} on this computer: the report has no items from it.`)))

  const r = ctl.securityReport({ ...(ais ? { ais } : {}), projects: project ? [project] : [], version: o.version ?? packageVersion(), catalogDate: reportCatalogDate(catalog) })
  const code = reportExitCode(r)

  if (flags.json) {
    out(securityReportJson(r))
  } else {
    out('\n' + securityReportText(r) + '\n')
    if (target) {
      try {
        writeReportFile(target, securityReportMarkdown(r), { overwrite: !!flags.overwrite })
      } catch (err) {
        const why = (err as NodeJS.ErrnoException).code === 'EEXIST' ? tx(`apareceu um arquivo com esse nome agora; use ${flagName('overwrite')} para trocar`, `a file with that name has just appeared; use ${flagName('overwrite')} to replace it`) : (err as NodeJS.ErrnoException).code || String(err)
        throw userError(tx(`Não consegui gravar ${homeTilde(target, home)} (${why}).`, `Could not write ${homeTilde(target, home)} (${why}).`))
      }
      log(c.green(tx(`  ✓ Relatório salvo em ${homeTilde(target, home)}. Ele fica só no seu computador: você decide a quem mostrar.`, `  ✓ Report saved in ${homeTilde(target, home)}. It stays only on your computer: you decide who sees it.`)))
    }
    if (code && !flags.noFail) log(c.yellow(tx(`  Saída 2: há item em risco ou segredo em texto puro. Com ${flagName('noFail')}, sai com 0.`, `  Exit code 2: there is an item at risk or a secret in plain text. With ${flagName('noFail')}, it exits with 0.`)))
  }
  return flags.noFail ? 0 : code
}

export const cmdReport = (flags: Flags) => report(flags)
