// The manager runs on the user's computer (the local agent, at 127.0.0.1). The site does not talk to it:
// it only opens links, and it is the manager that shows the install plan and waits for confirmation. Installing is one command per system.
import type { SistemaOperacional } from '@/lib/catalogo'
import { codigoDoSetup } from '@/lib/codigos'

export const enderecoGerenciador = (porta: number) => `http://127.0.0.1:${porta}/`
export const linkInstalar = (ids: readonly string[], porta: number) => enderecoGerenciador(porta) + '?instalar=' + ids.map(encodeURIComponent).join(',')
export const linkSetup = (ids: readonly string[], prefixo: string, porta: number) => enderecoGerenciador(porta) + '?codigo=' + encodeURIComponent(codigoDoSetup(ids, prefixo))
/** The usual path to remove or disable: the manager shows the confirmation. */
export const linkAcao = (acao: 'remover' | 'desligar', ids: readonly string[], porta: number) => enderecoGerenciador(porta) + `?${acao}=` + ids.map(encodeURIComponent).join(',')

/** The install command for each system, the same as the way Claude Code is installed. */
export function comandoInstalar(os: SistemaOperacional, site: string) {
  const base = (site || 'https://specialistagent.com.br').replace(/\/$/, '')
  return os === 'win' ? `irm ${base}/instalar.ps1 | iex` : `curl -fsSL ${base}/instalar.sh | sh`
}

export const CODIGO_DO_INSTALADOR = 'https://github.com/Howlks/specialist-gerenciador/tree/v3/apps/web/public'

/** The agent package is already published in a Release (it is what the command downloads). */
export const temAgente = (app: { agente: { url: string } }) => !!app.agente.url
