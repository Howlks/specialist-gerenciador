// Estatísticas de visita sem cookies, só quando o config liga: "analytics" com o nome do serviço
// (aparece na privacidade) e "analyticsToken" com o token do Cloudflare Web Analytics.
import type { ConfigPublica } from '@/lib/config'

export function Analytics({ config }: { config: ConfigPublica['analytics'] }) {
  if (!config.token || !/cloudflare/i.test(config.nome)) return null
  return <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: config.token })} />
}
