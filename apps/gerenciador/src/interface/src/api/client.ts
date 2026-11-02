// A ponte com o agente. Na prévia e nas capturas de tela (sem agente), usa a demonstração com dados de exemplo.
import type { SaApi } from '../../../shared/api'
import { criarApiHttp } from './http'

export async function loadApi(): Promise<SaApi> {
  if (__SA_DEMO__) return (await import('./demo')).createDemoApi()
  return criarApiHttp()
}
