// A made-up ecosystem report for the tests of its pages (docs/specs/operations/ecosystem-report.md).
import type { EcosystemReport } from '@specialist-agent/core/ecosystem-report'

export const REPORT: EcosystemReport = {
  quarter: '2026-Q4', published: true, closed: true, summary: 'Resumo escrito por uma pessoa.', summaryEn: 'Summary written by a person.',
  dataDate: '2026-12-20', rules: [{ version: 4, items: 10 }], items: 10,
  kinds: [{ kind: 'skill', items: 6, read: 6 }, { kind: 'app', items: 4, read: 2 }],
  coverage: { full: 5, partial: 3, none: 2 }, unread: { size: 1, clone: 0, files: 1, never: 0 }, levels: { ok: 7, warning: 2, risk: 1 }, okUnread: 1, reviewed: 1, loweredFromRisk: 1, loweredOwn: 0,
  findings: [{ id: 'ofuscado', level: 'risk', items: 1 }, { id: 'hooks', level: 'info', items: 3 }],
  packages: { items: 4, flagged: 1 },
  changes: { since: '2026-Q3', items: 9, better: 2, worse: 1, sameRules: false },
}
