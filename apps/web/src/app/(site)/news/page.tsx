import { NewsPage } from '@/features/news/NewsPage'
import { publicConfig } from '@/lib/data.server'
import { TEXTS } from '@/lib/i18n/texts'
import { NEWS_PAGE } from '@/features/news/news.server'
import { NEWS_ROUTE, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, NEWS_ROUTE, TEXTS['nav.news'][0], TEXTS['news.sub'][0])

export default function Page() {
  return <NewsPage entries={NEWS_PAGE} />
}
