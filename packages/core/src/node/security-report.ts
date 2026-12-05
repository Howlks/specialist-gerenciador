// The security report's language, catalog date and file, shared by the terminal and the window (spec
// core/security-report.md). The report itself comes from `createContextController().securityReport`, the library's
// `buildSecurityReport`; the texts come from the library, in the language of SPECIALIST_LANG.
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { securityReportMarkdown, type SecurityReport } from 'specialist-context'
import type { Catalog } from '../types.ts'

export type ReportLanguage = 'pt' | 'en'

/**
 * Runs `fn` with the library's texts in `lang` and puts SPECIALIST_LANG back afterwards. Synchronous only: the
 * variable is the whole process's.
 */
export function inLanguage<T>(lang: ReportLanguage, fn: () => T, env: Record<string, string | undefined> = process.env): T {
  const before = env.SPECIALIST_LANG
  env.SPECIALIST_LANG = lang
  try {
    return fn()
  } finally {
    if (before === undefined) delete env.SPECIALIST_LANG
    else env.SPECIALIST_LANG = before
  }
}

/** The report as Markdown, in `lang` (security-report.md R6, R9). */
export const reportMarkdown = (r: SecurityReport, lang: ReportLanguage): string => inLanguage(lang, () => securityReportMarkdown(r))

/** The catalog date the header shows (YYYY-MM-DD), or null without a catalog or a date. */
export function reportCatalogDate(catalog: Pick<Catalog, 'atualizadoEm'> | null | undefined): string | null {
  const d = catalog?.atualizadoEm
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null
}

/** A path under the home folder with `~` and forward slashes, as the report writes paths (R5); any other path as is. */
export function homeTilde(path: string, home: string): string {
  const trim = (p: string) => resolve(p).replace(/[\\/]+$/, '')
  const [p, h] = [trim(path), trim(home)]
  const same = (a: string, b: string) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)
  if (same(p, h)) return '~'
  const head = p.slice(0, h.length + 1)
  return same(head.slice(0, h.length), h) && /[\\/]/.test(head.slice(h.length)) ? '~' + p.slice(h.length).replace(/\\/g, '/') : path
}

/** An error with the code of `fs` (EEXIST: the file is already there). */
const code = (e: unknown) => (e as NodeJS.ErrnoException | null)?.code

/**
 * Writes the report file. Without `overwrite`, a file already there is never replaced: the write fails with EEXIST
 * and the file stays as it was (R6).
 */
export function writeReportFile(file: string, text: string, { overwrite = false }: { overwrite?: boolean } = {}): void {
  writeFileSync(file, text, { encoding: 'utf8', flag: overwrite ? 'w' : 'wx' })
}

/** The file name the window saves: `specialist-agent-security-report-<date>.md`, then `-2`, `-3`... */
export const reportFileName = (date: string, n = 1): string => `specialist-agent-security-report-${date}${n > 1 ? `-${n}` : ''}.md`

/**
 * Saves the report in `folder` under the first free name of `reportFileName` and returns its path. Never replaces a
 * file (R9).
 */
export function saveReportIn(folder: string, date: string, text: string): string {
  for (let n = 1; n <= 100; n++) {
    const file = join(folder, reportFileName(date, n))
    try {
      writeReportFile(file, text)
      return file
    } catch (e) {
      if (code(e) !== 'EEXIST') throw e
    }
  }
  throw Object.assign(new Error('too many report files'), { code: 'EEXIST' })
}
