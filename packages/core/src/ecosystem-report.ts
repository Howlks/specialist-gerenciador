// The ecosystem report (docs/specs/operations/ecosystem-report.md): what the automatic reading of the catalog found, in
// numbers only. It never names an item: findings are patterns, not verdicts. The script counts and writes the summary from
// the numbers, a person publishes, and the site shows only what was published.
import { reportSummary } from './ecosystem-summary.ts'
import { PRODUCT_REPO } from './github-repo.ts'
import { runsPackage } from './security-layers.ts'
import { readReading } from './security-reading.ts'

export type ReportLevel = 'ok' | 'warning' | 'risk'
const FINDING_LEVELS = ['risk', 'warning', 'info'] as const
export interface FindingCount {
  id: string
  level: (typeof FINDING_LEVELS)[number]
  items: number
}

/** A wrong quarter, a file without its list, a summary that is not the one of the numbers, or a quarter published before its end. */
export class ReportError extends Error {
  readonly code: 'quarter' | 'list' | 'summary' | 'open'
  constructor(code: ReportError['code'], message: string) {
    super(message)
    this.name = 'ReportError'
    this.code = code
  }
}

/** `2026-Q4` */
export const QUARTER_RE = /^20\d{2}-Q[1-4]$/

/** The first instant of a quarter and the first one after it, in UTC. */
export function quarterSpan(quarter: string): { from: Date; end: Date } {
  if (!QUARTER_RE.test(quarter)) throw new ReportError('quarter', `not a quarter: "${quarter}". Use the form 2026-Q4.`)
  const month = (Number(quarter.slice(6)) - 1) * 3
  const year = Number(quarter.slice(0, 4))
  return { from: new Date(Date.UTC(year, month)), end: new Date(Date.UTC(year, month + 3)) }
}

/** The quarter that ended last before `now`. */
export function endedQuarter(now: Date): string {
  const before = new Date(Date.UTC(now.getUTCFullYear(), Math.floor(now.getUTCMonth() / 3) * 3 - 3))
  return `${before.getUTCFullYear()}-Q${before.getUTCMonth() / 3 + 1}`
}

export interface EcosystemReport {
  quarter: string
  published: boolean
  /** Counted from the data as it was when the quarter ended. Before that the numbers can still change. */
  closed: boolean
  /** Written from the numbers below by `reportSummary`, on every count. */
  summary: string
  summaryEn: string
  /** The day of the last reading in the data, YYYY-MM-DD. */
  dataDate: string
  /** The versions of the rules the items were read with, oldest first, and how many items each. */
  rules: { version: number; items: number }[]
  items: number
  /** Items per kind, and how many had code read. */
  kinds: { kind: string; items: number; read: number }[]
  coverage: { full: number; partial: number; none: number }
  /** Why the ones of `none` have no code read: over the size limit, a failed download, no file it reads, no reading yet. */
  unread: { size: number; clone: number; files: number; never: number }
  /** Items per effective level: curation's review over the automatic one. */
  levels: Record<ReportLevel, number>
  /** Items at `ok` with no code read. */
  okUnread: number
  /** Items whose level curation's review changed. */
  reviewed: number
  /** Those of them that the automatic reading had put at `risk` and that ended up lower. */
  loweredFromRisk: number
  /** Those of them that are skills of this repository, with the alert in a file outside `skills/`, the folder an install copies. */
  loweredOwn: number
  /** How many items have each finding, most severe first. */
  findings: FindingCount[]
  /** Items that run an npm or PyPI package, and how many of them have a package finding. */
  packages: { items: number; flagged: number }
  /** Against the report before it, among the items in both; null in the first one. */
  changes: { since: string; items: number; better: number; worse: number; sameRules: boolean } | null
}

/** What the file keeps: the report plus the level of each item, only to compare with the next quarter. The site never shows it. */
export interface StoredReport extends EcosystemReport {
  seals: Record<string, ReportLevel>
}

type Item = { id: string; kind: string; repo?: string; i?: unknown; security?: unknown }
type Security = { level?: string; checkedAt?: string | null; reviewed?: { level?: string }; reading?: unknown; findings?: { id?: unknown; level?: unknown; file?: unknown }[] }

const isLevel = (v: unknown): v is ReportLevel => v === 'ok' || v === 'warning' || v === 'risk'
const RANK: Record<ReportLevel, number> = { ok: 0, warning: 1, risk: 2 }

/** Counts the public catalog items. `before` is the stored report of an earlier quarter, `kept` the one being redone. */
export function countReport(
  items: readonly Item[],
  { quarter, rules, closed = false, before = null, kept = null }: { quarter: string; rules: EcosystemReport['rules']; closed?: boolean; before?: StoredReport | null; kept?: StoredReport | null },
): StoredReport {
  if (!QUARTER_RE.test(quarter)) throw new ReportError('quarter', `not a quarter: "${quarter}". Use the form 2026-Q4.`)
  const kinds = new Map<string, { kind: string; items: number; read: number }>()
  const coverage = { full: 0, partial: 0, none: 0 }
  const unread = { size: 0, clone: 0, files: 0, never: 0 }
  const levels: Record<ReportLevel, number> = { ok: 0, warning: 0, risk: 0 }
  const findings = new Map<string, FindingCount>()
  const packages = { items: 0, flagged: 0 }
  const seals: Record<string, ReportLevel> = {}
  let reviewed = 0
  let loweredFromRisk = 0
  let loweredOwn = 0
  let okUnread = 0
  let dataDate = ''
  for (const m of items) {
    const s = (m.security ?? {}) as Security
    const reading = readReading(s.reading)
    const covered = reading?.coverage ?? 'none'
    const kind = kinds.get(m.kind) ?? { kind: m.kind, items: 0, read: 0 }
    kind.items++
    if (covered !== 'none') kind.read++
    kinds.set(m.kind, kind)
    coverage[covered]++
    if (covered === 'none') unread[reading ? (reading.reason ?? 'files') : 'never']++
    const level = isLevel(s.reviewed?.level) ? s.reviewed.level : isLevel(s.level) ? s.level : null
    if (level) {
      levels[level]++
      seals[m.id] = level
      if (level === 'ok' && covered === 'none') okUnread++
      if (isLevel(s.reviewed?.level) && s.reviewed.level !== s.level) {
        reviewed++
        if (s.level === 'risk') {
          loweredFromRisk++
          const alerts = (s.findings ?? []).filter((f) => f?.level === 'risk')
          if (m.kind === 'skill' && m.repo === PRODUCT_REPO && alerts.every((f) => typeof f.file === 'string' && !f.file.startsWith('skills/'))) loweredOwn++
        }
      }
    }
    const own = (s.findings ?? []).filter((f): f is { id: string; level: unknown } => typeof f?.id === 'string')
    // One count per item, id and level, however many files have it.
    for (const key of new Set(own.map((f) => `${f.id} ${FINDING_LEVELS.includes(f.level as never) ? String(f.level) : 'warning'}`))) {
      const [id, findingLevel] = key.split(' ') as [string, FindingCount['level']]
      const n = findings.get(key) ?? { id, level: findingLevel, items: 0 }
      n.items++
      findings.set(key, n)
    }
    const flagged = own.some((f) => f.id.startsWith('pacote-'))
    if (flagged || runsPackage(m.i)) packages.items++
    if (flagged) packages.flagged++
    const day = String(s.checkedAt ?? '').slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day > dataDate) dataDate = day
  }
  let changes: EcosystemReport['changes'] = null
  if (before) {
    const both = Object.keys(seals).filter((id) => Object.hasOwn(before.seals, id))
    const moved = (sign: number) => both.filter((id) => Math.sign(RANK[seals[id]!] - RANK[before.seals[id]!]) === sign).length
    changes = { since: before.quarter, items: both.length, better: moved(-1), worse: moved(1), sameRules: rules.length === 1 && before.rules.length === 1 && before.rules[0]!.version === rules[0]!.version }
  }
  const order = (a: FindingCount, b: FindingCount) => FINDING_LEVELS.indexOf(a.level) - FINDING_LEVELS.indexOf(b.level) || b.items - a.items || (a.id < b.id ? -1 : 1)
  const counted = {
    quarter,
    published: kept?.published === true,
    closed,
    dataDate,
    rules,
    items: items.length,
    kinds: [...kinds.values()].sort((a, b) => b.items - a.items || (a.kind < b.kind ? -1 : 1)),
    coverage,
    unread,
    levels,
    okUnread,
    reviewed,
    loweredFromRisk,
    loweredOwn,
    findings: [...findings.values()].sort(order),
    packages,
    changes,
  }
  return {
    ...counted,
    summary: reportSummary(counted, 'pt'),
    summaryEn: reportSummary(counted, 'en'),
    seals: Object.fromEntries(Object.entries(seals).sort(([a], [b]) => (a < b ? -1 : 1))),
  }
}

/**
 * The published reports, newest first, without the level of each item. Throws, so the site build stops, when a quarter is
 * wrong or repeated, when a summary is not the one its numbers give (a draft too), or when a report is published with the
 * numbers of a quarter that had not ended.
 */
export function publishedReports(data: unknown): EcosystemReport[] {
  const list = (data as { reports?: unknown } | null)?.reports
  if (!Array.isArray(list)) throw new ReportError('list', 'data/ecosystem-reports.json: needs a "reports" list')
  const seen = new Set<string>()
  const out: EcosystemReport[] = []
  for (const r of list as StoredReport[]) {
    if (!QUARTER_RE.test(String(r?.quarter)) || seen.has(r.quarter)) throw new ReportError('quarter', `data/ecosystem-reports.json: wrong or repeated quarter "${r?.quarter}"`)
    seen.add(r.quarter)
    for (const [key, lang] of [['summary', 'pt'], ['summaryEn', 'en']] as const)
      if (r[key] !== reportSummary(r, lang)) throw new ReportError('summary', `data/ecosystem-reports.json: "${key}" of ${r.quarter} does not say the numbers of the report. Count the quarter again: node scripts/ecosystem-report.mjs --quarter ${r.quarter}`)
    if (r.published !== true) continue
    if (r.closed !== true) throw new ReportError('open', `data/ecosystem-reports.json: ${r.quarter} is published with numbers from before the quarter ended`)
    const { seals: _onlyToCompare, ...shown } = r
    out.push(shown)
  }
  return out.sort((a, b) => (a.quarter < b.quarter ? 1 : -1))
}
