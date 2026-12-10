import { CATALOG } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { NEWSLETTERS } from '@/lib/newsletter.server'
import { response, sitemapXml } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  return response(sitemapXml(publicConfig().marca.url, CATALOG.atualizadoEm, NEWSLETTERS.map((issue) => issue.week)), 'application/xml; charset=utf-8')
}
