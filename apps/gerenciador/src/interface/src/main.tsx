// Entrada da janela: conecta ao agente local (ou à demonstração), lê pedidos que vieram na URL e desenha.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { SaApi } from '../../shared/api'
import type { PlanRequest } from '../../shared/types'
import { App } from './App'
import { loadApi } from './api/client'
import { ErroAgente, reivindicarJanela } from './api/http'
import { ouvirInstalacao, registrarServiceWorker } from './pwa'
import { AppProvider } from './state/context'
import { createStore, initialState } from './state/store'
import { telaSemAgente } from './tela-sem-agente'
import './styles/global.css'

const listaDaUrl = (v: string) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 200)

/**
 * Pedido que veio do site, de um link specialist-agent:// ou do terminal (a URL é limpa em seguida):
 * ?instalar=a,b ou ?codigo=SA-... abrem o plano; ?remover=a, ?desligar=a e ?voltar=<chave> abrem a confirmação.
 */
async function pedidoDaUrl(api: SaApi): Promise<PlanRequest | null> {
  const q = new URLSearchParams(location.search)
  const instalar = q.get('instalar')
  const codigo = q.get('codigo')
  const remover = q.get('remover')
  const desligar = q.get('desligar')
  const voltar = q.get('voltar')
  if (!instalar && !codigo && !remover && !desligar && !voltar) return null
  history.replaceState(null, '', location.pathname)
  if (voltar) return /^[\w:@./-]{1,200}$/.test(voltar) ? { ids: [voltar], from: 'link', action: 'rollback' } : null
  if (remover || desligar) {
    const ids = listaDaUrl(remover || desligar || '')
    return ids.length ? { ids, from: 'site', action: remover ? 'remove' : 'disable' } : null
  }
  const ids = instalar ? listaDaUrl(instalar) : await api.decode(codigo || '').catch(() => null)
  // Código que não abre nenhum item vai como está: a janela avisa que não achou, em vez de não fazer nada.
  if (!instalar && codigo && !ids?.length) return { ids: [codigo.slice(0, 80)], from: 'site' }
  return ids?.length ? { ids, from: 'site' } : null
}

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
