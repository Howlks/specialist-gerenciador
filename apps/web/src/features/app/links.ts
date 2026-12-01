// O gerenciador roda no computador da pessoa (o agente local, em 127.0.0.1). O site não conversa com ele:
// só abre links, e é o gerenciador que mostra o plano e espera a confirmação. A instalação é um comando por sistema.
import type { SistemaOperacional } from '@/lib/catalogo'
import { codigoDoSetup } from '@/lib/codigos'

export const enderecoGerenciador = (porta: number) => `http://127.0.0.1:${porta}/`
export const linkInstalar = (ids: readonly string[], porta: number) => enderecoGerenciador(porta) + '?instalar=' + ids.map(encodeURIComponent).join(',')
export const linkSetup = (ids: readonly string[], prefixo: string, porta: number) => enderecoGerenciador(porta) + '?codigo=' + encodeURIComponent(codigoDoSetup(ids, prefixo))
/** O caminho de sempre para remover ou desligar: o gerenciador mostra a confirmação. */
export const linkAcao = (acao: 'remover' | 'desligar', ids: readonly string[], porta: number) => enderecoGerenciador(porta) + `?${acao}=` + ids.map(encodeURIComponent).join(',')

/** O comando de instalação de cada sistema, igual ao jeito de instalar o Claude Code. */
export function comandoInstalar(os: SistemaOperacional, site: string) {
  const base = (site || 'https://specialistagent.com.br').replace(/\/$/, '')
  return os === 'win' ? `irm ${base}/instalar.ps1 | iex` : `curl -fsSL ${base}/instalar.sh | sh`
}

export const CODIGO_DO_INSTALADOR = 'https://github.com/Howlks/specialist-gerenciador/tree/v3/apps/web/public'

/** O pacote do agente já está publicado numa Release (é o que o comando baixa). */
export const temAgente = (app: { agente: { url: string } }) => !!app.agente.url
