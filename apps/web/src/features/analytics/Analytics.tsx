// Cookieless visit stats, only when the config turns it on: "analytics" with the service name
// (shown in the privacy policy) and "analyticsToken" with the Cloudflare Web Analytics token.
import type { ConfigPublica } from '@/lib/config'

export function Analytics({ config }: { config: ConfigPublica['analytics'] }) {
  if (!config.token || !/cloudflare/i.test(config.nome)) return null
  return <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: config.token })} />
}
