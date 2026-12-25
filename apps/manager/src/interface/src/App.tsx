import { useEffect } from 'react'
import type { PlanRequest } from '../../shared/types'
import { Toasts } from './components/Toasts'
import { ItemDrawer } from './features/drawer/ItemDrawer'
import { ModalRoot } from './features/modals/ModalRoot'
import { Layout } from './features/shell/Layout'
import { useActions, useApi, useStore, useUi } from './state/context'
import { connectEvents } from './state/events'
import { NO_KEY_EVENT } from './api/http'
import { NoKey } from './features/shell/NoKey'

/** Theme and language on <html>: the CSS uses data-theme. */
function useDocumentAttributes() {
  const theme = useUi((s) => s.settings.theme)
  const lang = useUi((s) => s.lang)
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'light' || theme === 'dark') root.dataset.theme = theme
    else delete root.dataset.theme
  }, [theme])
  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'pt-BR'
  }, [lang])
}

/** Esc closes the open window (or the drawer); Ctrl/Cmd+F goes to the screen search. */
function useShortcuts() {
  const store = useStore()
  const a = useActions()
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        const s = store.get()
        if (s.modal) a.closeModal()
        else if (s.drawer) a.closeDrawer()
        return
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'f') {
        const input = document.querySelector<HTMLInputElement>('main input[data-search]')
        if (input) {
          ev.preventDefault()
          input.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [store, a])
}

/** initialRequest: the request from the URL of this window. pendingRequest: the pending request of the agent, which came at boot. */
export function App({ initialRequest, pendingRequest }: { initialRequest?: PlanRequest | null; pendingRequest?: PlanRequest | null }) {
  const store = useStore()
  const api = useApi()
  const a = useActions()
  useDocumentAttributes()
  useShortcuts()
  useEffect(() => connectEvents(store, api, a), [store, api, a])
  // The modal closed (canceled or confirmed): the request that was waiting opens now, the pending one of the agent first.
  useEffect(
    () =>
      store.subscribe(() => {
        const s = store.get()
        if (s.modal || s.needWindow) return
        if (s.nextRequest) {
          store.set({ nextRequest: null })
          a.openRequest(s.nextRequest, a.openPlan, true)
        } else if (s.nextProfile) {
          store.set({ nextProfile: null })
          a.openProfileRequest(s.nextProfile, a.askProfile)
        }
      }),
    [store, a],
  )
  useEffect(() => {
    api.webList().then((web) => store.set({ web: web || [] }), () => undefined)
    // Install opens the plan; remove, disable, enable, update and roll back open the confirmation. Nothing runs before the click.
    if (initialRequest?.ids.length) a.openRequest(initialRequest, a.openPlan)
    // The URL request does not hide the pending one of the agent: both appear in this window.
    if (pendingRequest?.ids.length) a.receiveRequest(pendingRequest, a.openPlan)
  }, [api, store, a, initialRequest, pendingRequest])
  useEffect(() => {
    // A stored request stays pending: a 403 with no request after it does not undo the warning.
    const noKey = (e: Event) =>
      store.set((s) => ({
        needWindow: true,
        needSaved: (s.needWindow && s.needSaved) || (e as CustomEvent<{ stored?: boolean } | null>).detail?.stored === true,
        modal: null,
      }))
    window.addEventListener(NO_KEY_EVENT, noKey)
    return () => window.removeEventListener(NO_KEY_EVENT, noKey)
  }, [store])
  return (
    <>
      <NoKey />
      <Layout />
      <ItemDrawer />
      <ModalRoot />
      <Toasts />
    </>
  )
}
