// Window entry: connects to the local agent (or to the demo), reads requests that came in the URL and draws.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { SaApi } from '../../shared/api'
import { App } from './App'
import { loadApi } from './api/client'
import { ErroAgente, reivindicarJanela } from './api/http'
import { pedidoDaUrl } from './pedido-da-url'
import { ouvirInstalacao, registrarServiceWorker } from './pwa'
import { AppProvider } from './state/context'
import { createStore, initialState } from './state/store'
import { telaSemAgente } from './tela-sem-agente'
import './styles/global.css'

async function start() {
  const root = document.getElementById('root')!
  // The window is always a browser page (the title bar belongs to it): the CSS uses the "web" design.
  document.documentElement.dataset.os = 'web'
  ouvirInstalacao()
  if (!__SA_DEMO__) registrarServiceWorker()
  let api: SaApi
  let boot
  try {
    api = await loadApi()
    // The window key arrives in the # of the entry URL: exchange it before anything else clears the URL.
    if (!__SA_DEMO__) await reivindicarJanela()
    boot = await api.boot()
  } catch (e) {
    telaSemAgente(root, e instanceof ErroAgente ? e.codigo : 'sem-agente')
    return
  }
  const pedido = await pedidoDaUrl(api)
  const store = createStore(initialState(boot))
  createRoot(root).render(
    <StrictMode>
      <AppProvider store={store} api={api}>
        <App initialRequest={pedido} pendingRequest={boot.request} />
      </AppProvider>
    </StrictMode>,
  )
}

void start()
