// Request that came in the window URL: from the site, from a specialist-agent:// link or from the terminal.
import { readWindowParameter } from '@specialist-agent/core/window-parameters'
import type { SaApi } from '../../shared/api'
import { isRollbackKey } from '../../shared/rollback-key'
import type { PlanRequest } from '../../shared/types'

const urlList = (v: string) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 200)

/**
 * Reads the request from the URL (which is cleared right after): ?install=a,b or ?code=SA-... open the plan; ?remove=a, ?disable=a
 * and ?rollback=<key> open the confirmation. ?from=terminal marks the request from the terminal `open` (source app), which the plan
 * must not show as coming from the site. Each parameter also reads under its 3.2.0 name (core/window-parameters.ts).
 */
export async function requestFromUrl(api: SaApi): Promise<PlanRequest | null> {
  const q = new URLSearchParams(location.search)
  const install = readWindowParameter(q, 'install')
  const code = readWindowParameter(q, 'code')
  const remove = readWindowParameter(q, 'remove')
  const disable = readWindowParameter(q, 'disable')
  const rollback = readWindowParameter(q, 'rollback')
  if (!install && !code && !remove && !disable && !rollback) return null
  history.replaceState(null, '', location.pathname)
  if (rollback) return isRollbackKey(rollback) ? { ids: [rollback], from: 'link', action: 'rollback' } : null
  if (remove || disable) {
    const ids = urlList(remove || disable || '')
    return ids.length ? { ids, from: 'site', action: remove ? 'remove' : 'disable' } : null
  }
  const from = readWindowParameter(q, 'from') === 'terminal' ? 'app' : 'site'
  const ids = install ? urlList(install) : await api.decode(code || '').catch(() => null)
  // A code that opens no item goes as is: the window warns that it found nothing, instead of doing nothing.
  if (!install && code && !ids?.length) return { ids: [code.slice(0, 80)], from }
  return ids?.length ? { ids, from } : null
}
