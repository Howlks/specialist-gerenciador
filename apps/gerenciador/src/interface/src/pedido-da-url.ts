// Request that came in the window URL: from the site, from a specialist-agent:// link or from the terminal.
import type { SaApi } from '../../shared/api'
import type { PlanRequest } from '../../shared/types'

const listaDaUrl = (v: string) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 200)

/**
 * Reads the request from the URL (which is cleared right after): ?instalar=a,b or ?codigo=SA-... open the plan; ?remover=a, ?desligar=a
 * and ?voltar=<chave> open the confirmation. ?de=terminal marks the request from the terminal `abrir` (source app), which the plan
 * must not show as coming from the site.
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
  // A code that opens no item goes as is: the window warns that it found nothing, instead of doing nothing.
  if (!instalar && codigo && !ids?.length) return { ids: [codigo.slice(0, 80)], from }
  return ids?.length ? { ids, from } : null
}
