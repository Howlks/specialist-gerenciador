// The item guide as the connectors return it (docs/specs/core/item-guide.md R14 to R18), one copy for the local connector
// and the hosted one: the core's guide and sentences, in the connector's language. No `node:*`: it also runs in a Worker.
import type { InstallAi } from './ais.ts'
import { itemGuide, type ItemGuide } from './guide.ts'
import { guideText } from './guide-texts.ts'
import type { CoreLang as Lang } from './lang.ts'
import type { JoinPath, PlannedItem } from './plan.ts'
import { resolveDeps } from './resolve.ts'
import { neverChecked } from './security-reading.ts'
import type { CatalogIndex, CatalogItem, OS } from './types.ts'

/** Where the install would happen: the system and the folders the sentences name. */
export interface GuidePlace {
  os: OS
  base: string
  home: string
  /** Where Claude Code keeps its files, when it is not `<home>/.claude`. */
  claudeDir?: string
  join?: JoinPath
}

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

/** The `guide` of `get_item`, for the AI that called. */
export function guideOfItem(m: CatalogItem, index: CatalogIndex, place: GuidePlace, lang: Lang, ai: InstallAi = 'claude') {
  const g = itemGuide(m, { ...place, lang, ai })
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
export function guideOfPlan(items: readonly PlannedItem[], place: GuidePlace, lang: Lang) {
  const guides = items.map((it) => itemGuide(it.m, { ...place, lang, ai: it.ai ?? 'claude', plan: it }))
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
