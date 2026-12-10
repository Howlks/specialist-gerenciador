// The RSS feed of the published newsletters, from catalog/newsletter.json, which the data build writes
// (site/newsletter.md R10; site/routes-and-static-export.md R3). With no issue published the file has no item.
import { publicConfig } from '@/lib/data.server'
import { NEWSLETTERS } from '@/lib/newsletter.server'
import { newsletterFeedXml } from '@/features/files/newsletter-feed'
import { response } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  const { marca } = publicConfig()
  return response(newsletterFeedXml(marca.url, marca.nome, NEWSLETTERS), 'application/rss+xml; charset=utf-8')
}