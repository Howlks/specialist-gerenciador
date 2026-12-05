// Demo: a sample security report (security-report.md R9), in the shape the agent sends. Paths come with ~, as in the
// real one; no value of any setting.
import type { SecurityReport } from '../../../../shared/types'

export function demoSecurityReport({ version, catalogDate, today = new Date().toISOString().slice(0, 10) }: { version: string; catalogDate: string | null; today?: string }): SecurityReport {
  return {
    date: today,
    version,
    catalogDate,
    fromCatalog: [
      { ai: 'claude', kind: 'plugin', name: 'superpowers@superpowers-marketplace', scope: 'user', catalogId: 'superpowers', seal: 'ok', checkedAt: '2026-11-30', findings: { info: 2 } },
      { ai: 'claude', kind: 'mcp', name: 'context7', scope: 'user', catalogId: 'context7', seal: 'atencao', checkedAt: '2026-11-28', findings: { atencao: 1 } },
      { ai: 'cursor', kind: 'mcp', name: 'playwright', scope: 'user', catalogId: 'playwright-mcp', seal: 'ok', checkedAt: '2026-11-29', findings: {} },
    ],
    atRisk: [],
    outside: [
      { ai: 'claude', kind: 'skill', name: 'relatorio-mensal', scope: 'user', seal: 'none', findings: {} },
      { ai: 'codex', kind: 'mcp', name: 'banco-local', scope: 'user', seal: 'none', findings: {} },
    ],
    signals: [
      { kind: 'unpinned', ai: 'cursor', file: '~/.cursor/mcp.json', item: 'playwright', field: '@playwright/mcp@latest' },
      { kind: 'http', ai: 'codex', file: '~/.codex/config.toml', item: 'banco-local' },
    ],
    hooks: [
      { event: 'PreToolUse', source: 'user', target: 'node', enabled: true, file: '~/.claude/settings.json', matcher: 'Bash', addsToContext: false },
      { event: 'SessionStart', source: 'plugin', target: 'bash', enabled: true, file: '~/.claude/plugins/cache/superpowers/hooks/hooks.json', item: 'superpowers@superpowers-marketplace', addsToContext: true },
    ],
    permissions: [
      { list: 'allow', source: 'user', rule: 'Bash(npm test:*)', file: '~/.claude/settings.json', broad: false },
      { list: 'allow', source: 'user', rule: 'WebFetch', file: '~/.claude/settings.json', broad: true },
      { list: 'deny', source: 'user', rule: 'Read(./.env)', file: '~/.claude/settings.json', broad: false },
    ],
    bypass: [],
    unreadable: [],
  }
}
