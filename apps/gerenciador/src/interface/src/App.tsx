import { useEffect } from 'react'
import type { PlanRequest } from '../../shared/types'
import { Toasts } from './components/Toasts'
import { ItemDrawer } from './features/drawer/ItemDrawer'
import { ModalRoot } from './features/modals/ModalRoot'
import { Layout } from './features/shell/Layout'
import { useActions, useApi, useStore, useUi } from './state/context'
import { connectEvents } from './state/events'

/** Tema e idioma no <html>: o CSS usa data-theme. */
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

/** Esc fecha a janela aberta (ou a gaveta); Ctrl/Cmd+F vai para a busca da tela. */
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

export function App({ initialRequest }: { initialRequest?: PlanRequest | null }) {
  const store = useStore()
  const api = useApi()
  const a = useActions()
  useDocumentAttributes()
  useShortcuts()
  useEffect(() => connectEvents(store, api, a), [store, api, a])
  useEffect(() => {
    api.webList().then((web) => store.set({ web: web || [] }), () => undefined)
    if (!initialRequest?.ids.length) return
    // Remover e desligar (links do site) abrem a confirmação; instalar abre o plano. Nada roda antes do clique.
    if (initialRequest.action === 'remove' || initialRequest.action === 'disable') a.openBulk(initialRequest.action, initialRequest.ids, initialRequest.from)
    else void a.openPlan(initialRequest.ids, initialRequest.from)
  }, [api, store, a, initialRequest])
  return (
    <>
      <Layout />
      <ItemDrawer />
      <ModalRoot />
      <Toasts />
    </>
  )
}
