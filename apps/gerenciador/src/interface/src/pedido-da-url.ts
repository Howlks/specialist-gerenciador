// Pedido que veio na URL da janela: do site, de um link specialist-agent:// ou do terminal.
import type { SaApi } from '../../shared/api'
import type { PlanRequest } from '../../shared/types'

const listaDaUrl = (v: string) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 200)

/**
 * Lê o pedido da URL (que é limpa em seguida): ?instalar=a,b ou ?codigo=SA-... abrem o plano; ?remover=a, ?desligar=a
 * e ?voltar=<chave> abrem a confirmação. ?de=terminal marca o pedido do `abrir` do terminal (origem app), que o plano
 * não pode mostrar como vindo do site.
 */
export async function pedidoDaUrl(api: SaApi): Promise<PlanRequest | null> {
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
  const from = q.get('de') === 'terminal' ? 'app' : 'site'
  const ids = instalar ? listaDaUrl(instalar) : await api.decode(codigo || '').catch(() => null)
  // Código que não abre nenhum item vai como está: a janela avisa que não achou, em vez de não fazer nada.
  if (!instalar && codigo && !ids?.length) return { ids: [codigo.slice(0, 80)], from }
  return ids?.length ? { ids, from } : null
}
