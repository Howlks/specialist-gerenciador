// Connects the state, the bridge and the actions to the components.
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import type { SaApi } from '../../../shared/api'
import { translator } from '../i18n'
import { catalogText } from '../lib/catalog'
import { fmtDay, fmtNum, fmtSize, localeOf, rel, relDay } from '../lib/format'
import { createActions } from './actions'
import { createRequestActions } from './request-actions'
import { createAnalysisActions } from './analysis-actions'
import { createGitActions } from './git-actions'
import { createRulesActions } from './rules-actions'
import { createSyncActions } from './sync-actions'
import type { Store, UiState } from './store'

function buildActions(store: Store, api: SaApi) {
  const items = createActions(store, api)
  return { ...items, ...createSyncActions(store, api, items.toast), ...createRequestActions(store, api, items.toast), ...createRulesActions(store, api, items.toast), ...createGitActions(store, api), ...createAnalysisActions(store, api) }
}

export type AllActions = ReturnType<typeof buildActions>

interface Ctx {
  store: Store
  api: SaApi
  actions: AllActions
}

const AppContext = createContext<Ctx | null>(null)

export function AppProvider({ store, api, children }: { store: Store; api: SaApi; children: ReactNode }) {
  const value = useMemo(() => ({ store, api, actions: buildActions(store, api) }), [store, api])
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

function useCtx(): Ctx {
  const c = useContext(AppContext)
  if (!c) throw new Error('AppProvider ausente')
  return c
}

/** Reads a slice of the state. The selector must return something that is already in the state (not a new object). */
export function useUi<T>(select: (s: UiState) => T): T {
  const { store } = useCtx()
  return useSyncExternalStore(store.subscribe, () => select(store.get()))
}

export const useActions = () => useCtx().actions
export const useApi = () => useCtx().api
export const useStore = () => useCtx().store

/** Texts, catalog and formats in the window language. */
export function useI18n() {
  const lang = useUi((s) => s.lang)
  const catalog = useUi((s) => s.catalog)
  return useMemo(
    () => ({
      lang,
      en: lang === 'en',
      locale: localeOf(lang),
      ...translator(lang),
      ...catalogText(catalog, lang),
      rel: (iso: string | null | undefined, now?: number) => rel(iso, lang, now),
      relDay: (day: string | null | undefined) => relDay(day, lang),
      fmtNum: (n: unknown) => fmtNum(n, lang),
      fmtDay: (day: string | null | undefined) => fmtDay(day, lang),
      fmtSize: (n: number) => fmtSize(n, lang),
    }),
    [lang, catalog],
  )
}
