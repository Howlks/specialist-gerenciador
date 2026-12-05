// The security report in the window (spec core/security-report.md R9, R10): the same report as the terminal's, from
// the context controller of packages/core, over the agent's home folder and catalog. Reading changes nothing;
// saving writes one new file in the folder the person picked and never replaces one.
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { homeTilde, inLanguage, reportCatalogDate, reportMarkdown, saveReportIn } from '@specialist-agent/core/node/security-report'
import type { Catalog } from '@specialist-agent/core/types'
import type { SecurityReport } from 'specialist-context'
import type { Lang } from '../shared/types.ts'
import type { Ctx } from './env.ts'

export interface SecurityReportsDeps {
  ctx: Ctx
  /** The catalog the agent has now (null before the first load). */
  catalog: () => Catalog | null
  /** The agent's version, shown in the header. */
  version: () => string
  /** Replaces the Claude Code managed policy files (tests). */
  managedSettings?: readonly string[]
}

export function createSecurityReports({ ctx, catalog, version, managedSettings }: SecurityReportsDeps) {
  /**
   * The report of the AIs on this computer, with the library's texts stored in it (the reasons of an unreadable file)
   * in the window's language. The agent has no open project: no project settings are read.
   */
  function read(lang: Lang): SecurityReport {
    const cat = catalog()
    const ctl = createContextController({ home: ctx.home, project: null, env: ctx.env, os: ctx.os, catalog: cat, ...(managedSettings ? { managedSettings } : {}) })
    return inLanguage(lang, () => ctl.securityReport({ version: version(), catalogDate: reportCatalogDate(cat) }))
  }
  /** Writes the report as Markdown, in the window's language, under a free name in `folder`; returns the file, with `~` under the home folder. */
  const save = (folder: string, lang: Lang): string => {
    const r = read(lang)
    return homeTilde(saveReportIn(folder, r.date, reportMarkdown(r, lang)), ctx.home)
  }
  return { read, save }
}

export type SecurityReports = ReturnType<typeof createSecurityReports>
