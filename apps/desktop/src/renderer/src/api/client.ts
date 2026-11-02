// A ponte com o app. Fora do Electron (prévia, capturas de tela) usa a demonstração com dados de exemplo.
import type { SaApi } from '../../../shared/api'

declare global {
  interface Window {
    sa?: SaApi
  }
}

export async function loadApi(): Promise<SaApi | null> {
  if (window.sa) return window.sa
  return __SA_DEMO__ ? (await import('./demo')).createDemoApi() : null
}
