// Claude.ai pages the "Na web" screen opens, and which installed connectors can also work there.
// Paths from the Claude help center: "Use skills in Claude" (Customize > Skills) and "Get started with custom
// connectors using remote MCP" (Customize > Connectors).
import type { Entry } from '../../../shared/types'

export const CLAUDE_SKILLS_URL = 'https://claude.ai/customize/skills'
export const CLAUDE_CONNECTORS_URL = 'https://claude.ai/customize/connectors'

/** Host that only answers on this computer or on the home network: Claude.ai, on the internet, cannot reach it. */
function localHost(host: string) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '')
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '::1' || h === '0.0.0.0') return true
  const ip = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(h)
  if (!ip) return !h.includes('.')
  const [a, b] = [Number(ip[1]), Number(ip[2])]
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254)
}

/**
 * The address of an installed MCP connector that runs on the internet (http or sse over https, on a public host), which
 * Claude.ai can add as a custom connector; null for a connector that runs on this computer (on-the-web.md R22).
 */
export function remoteConnectorUrl(e: Pick<Entry, 'source' | 'transport' | 'description'>): string | null {
  if (e.source !== 'mcp' || (e.transport !== 'http' && e.transport !== 'sse')) return null
  const text = (e.description || '').trim()
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  return url.protocol === 'https:' && !localHost(url.hostname) ? text : null
}
