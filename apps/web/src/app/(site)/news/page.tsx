import { NewsPage } from '@/features/news/NewsPage'
import { publicConfig } from '@/lib/data.server'
import { NEWS_PAGE } from '@/features/news/news.server'
import { NEWS_ROUTE, pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, NEWS_ROUTE, pageTitle('nav.news'), pageTitle('news.sub'))

export default function Page() {
  return <NewsPage entries={NEWS_PAGE} />
}
