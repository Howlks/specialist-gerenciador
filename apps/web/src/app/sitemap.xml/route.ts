import { CATALOG } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { response, sitemapXml } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  return response(sitemapXml(publicConfig().marca.url, CATALOG.atualizadoEm), 'application/xml; charset=utf-8')
}
