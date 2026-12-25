import { NewsPage } from '@/features/news/NewsPage'
import { NEWS_PAGE } from '@/features/news/news.server'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/news', 'en')

export default function Page() {
  return <NewsPage entries={NEWS_PAGE} />
}
