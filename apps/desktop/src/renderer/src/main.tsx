// Entrada da janela: pega a ponte (window.sa no app, dados de exemplo no navegador) e desenha.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { loadApi } from './api/client'
import { AppProvider } from './state/context'
import { createStore, initialState } from './state/store'
import './styles/global.css'

async function start() {
  const root = document.getElementById('root')!
  const api = await loadApi()
  if (!api) {
    root.textContent = 'Specialist Agent: ponte indisponível.'
    return
  }
  const boot = await api.boot()
  const store = createStore(initialState(boot))
  createRoot(root).render(
    <StrictMode>
      <AppProvider store={store} api={api}>
        <App initialRequest={boot.request} />
      </AppProvider>
    </StrictMode>,
  )
}

void start()
