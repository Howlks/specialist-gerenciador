// Liga o estado, a ponte e as ações aos componentes.
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import type { SaApi } from '../../../shared/api'
import { translator } from '../i18n'
import { catalogText } from '../lib/catalog'
import { fmtNum, fmtSize, localeOf, rel, relDay } from '../lib/format'
import { createActions } from './actions'
import { createRequestActions } from './request-actions'
import { createSyncActions } from './sync-actions'
import type { Store, UiState } from './store'

function buildActions(store: Store, api: SaApi) {
  const items = createActions(store, api)
  return { ...items, ...createSyncActions(store, api, items.toast), ...createRequestActions(store, api, items.toast) }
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

/** Lê um pedaço do estado. O seletor deve devolver algo que já está no estado (não um objeto novo). */
export function useUi<T>(select: (s: UiState) => T): T {
  const { store } = useCtx()
  return useSyncExternalStore(store.subscribe, () => select(store.get()))
}

export const useActions = () => useCtx().actions
export const useApi = () => useCtx().api
export const useStore = () => useCtx().store

/** Textos, catálogo e formatos no idioma da janela. */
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
      rel: (iso: string | null | undefined) => rel(iso, lang),
      relDay: (day: string | null | undefined) => relDay(day, lang),
      fmtNum: (n: unknown) => fmtNum(n, lang),
      fmtSize: (n: number) => fmtSize(n, lang),
    }),
    [lang, catalog],
  )
}

export type I18n = ReturnType<typeof useI18n>
