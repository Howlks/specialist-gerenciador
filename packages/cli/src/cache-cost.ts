// The cache warning in the terminal and in the MCP connector (core/profile-requests.md R5): how many open Claude Code
// sessions read everything again when a change of profile applies. The rule and the reading are the window's.
import { costsCache } from '@specialist-agent/core/cache-cost'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { openSessions } from '@specialist-agent/core/node/open-sessions'
import { claudePaths, type ChangeResult } from 'specialist-context'
import { say as tx } from './lang.ts'
import { locale } from './ui.ts'

export interface CacheCost {
  count: number
  tokens: number
}

/** Null when the change costs no open session its cache. Reads only the Claude Code history, and only when the change may cost it. */
export function cacheCost(ctl: ContextController, r: Pick<ChangeResult, 'ai' | 'enable' | 'store'>): CacheCost | null {
  if (!costsCache(r.ai, [...r.enable, ...r.store].map((i) => i.kind))) return null
  const { count, tokens } = openSessions({ claudeDir: claudePaths(ctl.environment).dir })
  return count ? { count, tokens } : null
}

/** The window's text (`cache.warn`). */
export function cacheText({ count, tokens }: CacheCost): string {
  const n = tokens.toLocaleString(locale())
  return tx(
    `${count === 1 ? '1 sessão aberta' : `${count} sessões abertas`} no Claude Code: a mudança faz reler até ${n} tokens uma vez, sem o cache.`,
    `${count === 1 ? '1 open Claude Code session' : `${count} open Claude Code sessions`}: the change makes ${count === 1 ? 'it' : 'them'} read up to ${n} tokens again once, without the cache.`,
  )
}
