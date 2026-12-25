import { newsletterPageMetadata, newsletterParams, NewsletterRoute } from '@/features/site-routes/newsletter'

interface Props {
  params: Promise<{ week?: string[] }>
}

// The list and the issues in one route: `/newsletter` is the page with no week, and each published issue is one more.
// Two routes would not build, because the static export refuses a dynamic route with no page to generate and the site
// can have no published issue (site/newsletter.md R3). Any other address falls into 404.html.
export const dynamicParams = false

export const generateStaticParams = newsletterParams

export const generateMetadata = (props: Props) => newsletterPageMetadata(props, 'en')

export default function Page(props: Props) {
  return NewsletterRoute(props)
}
