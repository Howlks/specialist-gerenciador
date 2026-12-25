// The item guide in the connector (`core/item-guide.md` R14 to R18): the core's guide and sentences, as `get_item` and
// `install_plan` return them, in the connector's language.
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { InstallAi } from '@specialist-agent/core/ai-recipe'
import { itemGuide, type ItemGuide } from '@specialist-agent/core/guide'
import { guideText } from '@specialist-agent/core/guide-texts'
import type { PlannedItem } from '@specialist-agent/core/plan'
import { resolveDeps } from '@specialist-agent/core/resolve'
import { neverChecked } from '@specialist-agent/core/security-reading'
import type { CatalogIndex, CatalogItem, OS } from '@specialist-agent/core/types'
import { claudeDir, defaultBase } from '../context.ts'

type Lang = 'pt' | 'en'

/** What the analysis read, in sentences. Never null: an item without an analysis says so, also in compact mode. */
function analysis(g: ItemGuide, lang: Lang) {
  const { summary, coverage, read, notRead, version } = guideText(g, lang).security
  return { analyzed: !!g.read, summary, coverage, read, notRead, version }
}

/** The changes and what the item asks for. */
function changes(g: ItemGuide, lang: Lang) {
  const t = guideText(g, lang)
  return { summary: t.intro, changes: t.changes.map((c) => (c.detail ? { text: c.text, detail: c.detail } : { text: c.text })), asksFor: t.notes }
}

const guideOf = (m: CatalogItem, os: OS, lang: Lang, ai: InstallAi, plan?: PlannedItem) => itemGuide(m, { os, base: defaultBase(), home: homedir(), claudeDir: claudeDir(), join, lang, ai, plan })

/** The `guide` of `get_item`, for the AI that called. */
export function guideOfItem(m: CatalogItem, index: CatalogIndex, os: OS, lang: Lang, ai: InstallAi = 'claude') {
  const g = guideOf(m, os, lang, ai)
  const { whatItIs, howItWorks } = guideText(g, lang)
  return {
    whatItIs,
    howItWorks,
    comesWith: resolveDeps([m.id], index.byId).ids.filter((id) => id !== m.id),
    onThisComputer: changes(g, lang),
    analysis: analysis(g, lang),
    neverChecked: g.read ? neverChecked(lang) : null,
  }
}

/** The guides of `install_plan`, from the plan already built: one per item, and what is the same for all of them once. */
export function guideOfPlan(items: readonly PlannedItem[], os: OS, lang: Lang) {
  const guides = items.map((it) => guideOf(it.m, os, lang, it.ai ?? 'claude', it))
  const howItWorks: Record<string, string> = {}
  for (const g of guides) {
    const { whatItIs, howItWorks: how } = guideText(g, lang)
    if (g.status !== 'skip' && whatItIs) howItWorks[g.kind] = `${whatItIs} ${how}`
  }
  return {
    items: guides.map((g) => ({ ...changes(g, lang), analysis: analysis(g, lang) })),
    howItWorks,
    neverChecked: guides.some((g) => g.read) ? neverChecked(lang) : null,
  }
}
