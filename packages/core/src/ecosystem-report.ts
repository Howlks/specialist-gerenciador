// The ecosystem report (docs/specs/operations/ecosystem-report.md): what the automatic reading of the catalog found, in
// numbers only. It never names an item: findings are patterns, not verdicts. The script counts, a person writes the
// summary and publishes, and the site shows only what was published.
import { runsPackage } from './security-layers.ts'
import { readReading } from './security-reading.ts'

export type ReportLevel = 'ok' | 'warning' | 'risk'
const FINDING_LEVELS = ['risk', 'warning', 'info'] as const
export interface FindingCount {
  id: string
  level: (typeof FINDING_LEVELS)[number]
  items: number
}

/** A wrong quarter, a file without its list, or a report published without its summary. */
export class ReportError extends Error {
  readonly code: 'quarter' | 'list' | 'summary'
  constructor(code: ReportError['code'], message: string) {
    super(message)
    this.name = 'ReportError'
    this.code = code
  }
}

/** `2026-Q4` */
export const QUARTER_RE = /^20\d{2}-Q[1-4]$/

export interface EcosystemReport {
  quarter: string
  published: boolean
  /** Written by a person before publishing; the script never fills them. */
  summary: string
  summaryEn: string
  /** The day of the last reading in the data, YYYY-MM-DD. */
  dataDate: string
  rulesVersion: number
  items: number
  /** Items per kind, and how many had code read. */
  kinds: { kind: string; items: number; read: number }[]
  coverage: { full: number; partial: number; none: number }
  /** Items per effective level: curation's review over the automatic one. */
  levels: Record<ReportLevel, number>
  /** Items whose level curation's review changed. */
  reviewed: number
  /** Those of them that the automatic reading had put at `risk` and that ended up lower. */
  loweredFromRisk: number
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

type Item = { id: string; kind: string; i?: unknown; security?: unknown }
type Security = { level?: string; checkedAt?: string | null; reviewed?: { level?: string }; reading?: unknown; findings?: { id?: unknown; level?: unknown }[] }

const isLevel = (v: unknown): v is ReportLevel => v === 'ok' || v === 'warning' || v === 'risk'
const RANK: Record<ReportLevel, number> = { ok: 0, warning: 1, risk: 2 }

/** Counts the public catalog items. `before` is the stored report of an earlier quarter, `kept` the one being redone. */
export function countReport(
  items: readonly Item[],
  { quarter, rulesVersion, before = null, kept = null }: { quarter: string; rulesVersion: number; before?: StoredReport | null; kept?: StoredReport | null },
): StoredReport {
  if (!QUARTER_RE.test(quarter)) throw new ReportError('quarter', `not a quarter: "${quarter}". Use the form 2026-Q4.`)
  const kinds = new Map<string, { kind: string; items: number; read: number }>()
  const coverage = { full: 0, partial: 0, none: 0 }
  const levels: Record<ReportLevel, number> = { ok: 0, warning: 0, risk: 0 }
  const findings = new Map<string, FindingCount>()
  const packages = { items: 0, flagged: 0 }
  const seals: Record<string, ReportLevel> = {}
  let reviewed = 0
  let loweredFromRisk = 0
  let dataDate = ''
  for (const m of items) {
    const s = (m.security ?? {}) as Security
    const covered = readReading(s.reading)?.coverage ?? 'none'
    const kind = kinds.get(m.kind) ?? { kind: m.kind, items: 0, read: 0 }
    kind.items++
    if (covered !== 'none') kind.read++
    kinds.set(m.kind, kind)
    coverage[covered]++
    const level = isLevel(s.reviewed?.level) ? s.reviewed.level : isLevel(s.level) ? s.level : null
    if (level) {
      levels[level]++
      seals[m.id] = level
      if (isLevel(s.reviewed?.level) && s.reviewed.level !== s.level) {
        reviewed++
        if (s.level === 'risk') loweredFromRisk++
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
    changes = { since: before.quarter, items: both.length, better: moved(-1), worse: moved(1), sameRules: before.rulesVersion === rulesVersion }
  }
  const order = (a: FindingCount, b: FindingCount) => FINDING_LEVELS.indexOf(a.level) - FINDING_LEVELS.indexOf(b.level) || b.items - a.items || (a.id < b.id ? -1 : 1)
  return {
    quarter,
    published: kept?.published === true,
    summary: kept?.summary ?? '',
    summaryEn: kept?.summaryEn ?? '',
    dataDate,
    rulesVersion,
    items: items.length,
    kinds: [...kinds.values()].sort((a, b) => b.items - a.items || (a.kind < b.kind ? -1 : 1)),
    coverage,
    levels,
    reviewed,
    loweredFromRisk,
    findings: [...findings.values()].sort(order),
    packages,
    changes,
    seals: Object.fromEntries(Object.entries(seals).sort(([a], [b]) => (a < b ? -1 : 1))),
  }
}

/**
 * The published reports, newest first, without the level of each item. Throws when one is published without a summary in
 * both languages, has a repeated or wrong quarter: the site build stops instead of publishing it.
 */
export function publishedReports(data: unknown): EcosystemReport[] {
  const list = (data as { reports?: unknown } | null)?.reports
  if (!Array.isArray(list)) throw new ReportError('list', 'data/ecosystem-reports.json: needs a "reports" list')
  const seen = new Set<string>()
  const out: EcosystemReport[] = []
  for (const r of list as StoredReport[]) {
    if (!QUARTER_RE.test(String(r?.quarter)) || seen.has(r.quarter)) throw new ReportError('quarter', `data/ecosystem-reports.json: wrong or repeated quarter "${r?.quarter}"`)
    seen.add(r.quarter)
    if (r.published !== true) continue
    if (!r.summary?.trim() || !r.summaryEn?.trim()) throw new ReportError('summary', `data/ecosystem-reports.json: ${r.quarter} is published without "summary" and "summaryEn"`)
    const { seals: _onlyToCompare, ...shown } = r
    out.push(shown)
  }
  return out.sort((a, b) => (a.quarter < b.quarter ? 1 : -1))
}
