// The JSON Feed of the news page (site/news.md R8; site/routes-and-static-export.md R3).
import { publicConfig } from '@/lib/data.server'
import { NEWS } from '@/features/news/news.server'
import { newsFeedJson } from '@/features/files/news-feed'
import { response } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  const { brand } = publicConfig()
  return response(newsFeedJson(brand.url, brand.name, NEWS), 'application/feed+json; charset=utf-8')
}
