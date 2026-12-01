import { useEffect } from 'react'
import type { PlanRequest } from '../../shared/types'
import { Toasts } from './components/Toasts'
import { ItemDrawer } from './features/drawer/ItemDrawer'
import { ModalRoot } from './features/modals/ModalRoot'
import { Layout } from './features/shell/Layout'
import { useActions, useApi, useStore, useUi } from './state/context'
import { connectEvents } from './state/events'
import { EVENTO_SEM_CHAVE } from './api/http'
import { SemChave } from './features/shell/SemChave'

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

/** initialRequest: o pedido da URL desta janela. pendingRequest: o pedido pendente do agente, que veio no boot. */
export function App({ initialRequest, pendingRequest }: { initialRequest?: PlanRequest | null; pendingRequest?: PlanRequest | null }) {
  const store = useStore()
  const api = useApi()
  const a = useActions()
  useDocumentAttributes()
  useShortcuts()
  useEffect(() => connectEvents(store, api, a), [store, api, a])
  // O modal fechou (cancelado ou confirmado): o pedido pendente que esperava abre agora.
  useEffect(
    () =>
      store.subscribe(() => {
        const s = store.get()
        if (s.modal || !s.nextRequest || s.needWindow) return
        store.set({ nextRequest: null })
        a.openRequest(s.nextRequest, a.openPlan, true)
      }),
    [store, a],
  )
  useEffect(() => {
    api.webList().then((web) => store.set({ web: web || [] }), () => undefined)
    // Instalar abre o plano; remover, desligar, ligar, atualizar e voltar versão abrem a confirmação. Nada roda antes do clique.
    if (initialRequest?.ids.length) a.openRequest(initialRequest, a.openPlan)
    // O pedido da URL não esconde o pendente do agente: os dois aparecem nesta janela.
    if (pendingRequest?.ids.length) a.receiveRequest(pendingRequest, a.openPlan)
  }, [api, store, a, initialRequest, pendingRequest])
  useEffect(() => {
    // Um pedido guardado continua pendente: um 403 sem pedido depois dele não desfaz o aviso.
    const semChave = (e: Event) =>
      store.set((s) => ({
        needWindow: true,
        needSaved: (s.needWindow && s.needSaved) || (e as CustomEvent<{ guardado?: boolean } | null>).detail?.guardado === true,
        modal: null,
      }))
    window.addEventListener(EVENTO_SEM_CHAVE, semChave)
    return () => window.removeEventListener(EVENTO_SEM_CHAVE, semChave)
  }, [store])
  return (
    <>
      <SemChave />
      <Layout />
      <ItemDrawer />
      <ModalRoot />
      <Toasts />
    </>
  )
}
