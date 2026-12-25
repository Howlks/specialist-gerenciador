// What the system tips look at in this window (manager/system-tips.md R4 to R11): Claude Code's entries with their usage,
// the verdict of this PC and the catalog's equivalents. The rules are the core's.
import { useMemo } from 'react'
import { verdictCode } from '@specialist-agent/core/hardware'
import { type SystemTip, type TipEntry, systemTips } from '@specialist-agent/core/system-tips'
import type { CatalogItem } from '../../../shared/catalog'
import type { Entry, PC, UsageByDays } from '../../../shared/types'
import { useUi } from './context'
import { idleEligible, isAgentEntry, isOtherAi, usageOf } from './derived'

interface Input {
  entries: readonly Entry[]
  usage: UsageByDays | null
  pc: PC | null
  byId: Readonly<Record<string, CatalogItem>>
  now?: number
}

export function tipsFor({ entries, usage, pc, byId, now = Date.now() }: Input): SystemTip[] {
  const list = entries.map((e): TipEntry | null => {
    // No usage and another weight: the other AIs are in "Peso por IA" (manage-cursor-and-codex.md R19).
    if (isOtherAi(e)) return null
    const u30 = usageOf(e, usage?.[30], entries)
    const u90 = usageOf(e, usage?.[90], entries)
    const item = e.itemId ? byId[e.itemId] : undefined
    return {
      key: e.key,
      itemId: e.itemId,
      source: isAgentEntry(e) ? 'agent' : e.source,
      enabled: e.enabled,
      canToggle: e.can.toggle,
      canRemove: e.can.remove,
      scope: e.scope,
      tokens: e.tokens,
      installedAt: e.installedAt,
      idle: idleEligible(e),
      uses30: u30 && u30.uses,
      uses90: u90 && u90.uses,
      last: u30?.last,
      folders: u90?.folders,
      // Without the PC read there is no verdict to give (R8).
      cannotRun: !!pc && !!item && verdictCode(item, pc, (id) => byId[id]).k === 'no',
    }
  })
  return systemTips({
    entries: list.filter((e): e is TipEntry => !!e),
    today: new Date(now).toISOString(),
    historyRead: !!usage?.[30]?.files,
    activeFolders: usage?.[90]?.folders ?? 0,
    equivalents: (id) => byId[id]?.equivalents ?? [],
  })
}

const NONE: readonly string[] = []

/** The tips of now: all, and the ones the user did not dismiss (R12, R13, R16). */
export function useSystemTips(): { tips: SystemTip[]; dismissed: number } {
  const entries = useUi((s) => s.scan.entries)
  const usage = useUi((s) => s.usage)
  const pc = useUi((s) => s.hw?.pc ?? null)
  const byId = useUi((s) => s.byId)
  const hidden = useUi((s) => s.settings.dismissedTips) ?? NONE
  const all = useMemo(() => tipsFor({ entries, usage, pc, byId }), [entries, usage, pc, byId])
  return useMemo(() => {
    const tips = all.filter((t) => !hidden.includes(t.id))
    return { tips, dismissed: all.length - tips.length }
  }, [all, hidden])
}
