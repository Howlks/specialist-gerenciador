'use client'
// Where an item's tab panel is shown: in the drawer or on the item page (site/item-page.md R2). Both can be on screen at
// once (`?item=` opens the drawer over the page), so every element id inside a panel carries the panel's prefix, and the
// section headings sit one level below the item name: h3 under the drawer's h2, h2 under the page's h1.
import { createContext, useContext } from 'react'

export interface PanelScope {
  /** Prefix of every element id inside the panel. */
  prefix: string
  /** Level of the section headings. */
  level: 2 | 3
  /** True on the item page, false in the drawer. */
  page: boolean
}

export const DRAWER_SCOPE: PanelScope = { prefix: 'dr-', level: 3, page: false }
export const PAGE_SCOPE: PanelScope = { prefix: 'item-', level: 2, page: true }

const Context = createContext<PanelScope>(DRAWER_SCOPE)
export const PanelScopeProvider = Context.Provider

/** The panel's scope, with `id(name)` for its element ids and `H` for its section heading tag. */
export function usePanelScope() {
  const scope = useContext(Context)
  return { ...scope, id: (name: string) => `${scope.prefix}${name}`, H: `h${scope.level}` as const }
}
