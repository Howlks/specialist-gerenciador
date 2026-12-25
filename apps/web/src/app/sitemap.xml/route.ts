import { CATALOG } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { ECOSYSTEM_REPORTS } from '@/lib/ecosystem.server'
import { NEWSLETTERS } from '@/lib/newsletter.server'
import { response, sitemapXml } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  return response(sitemapXml(publicConfig().brand.url, CATALOG.updatedAt, NEWSLETTERS.map((issue) => issue.week), ECOSYSTEM_REPORTS.map((r) => r.quarter)), 'application/xml; charset=utf-8')
}
