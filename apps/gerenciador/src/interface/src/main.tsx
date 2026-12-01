// Entrada da janela: conecta ao agente local (ou à demonstração), lê pedidos que vieram na URL e desenha.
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
  // A janela é sempre uma página do navegador (a barra de título é dele): o CSS usa o desenho "web".
  document.documentElement.dataset.os = 'web'
  ouvirInstalacao()
  if (!__SA_DEMO__) registrarServiceWorker()
  let api: SaApi
  let boot
  try {
    api = await loadApi()
    // A chave da janela chega no # da URL de entrada: troca antes de qualquer outra coisa limpar a URL.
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
