import { creatorPageMetadata, creatorParams, CreatorRoute } from '@/features/site-routes/creator'

interface Props {
  params: Promise<{ slug: string }>
}

// One static page per creator of the catalog videos; any other name falls into 404.html (site/creator-page.md R1).
export const dynamicParams = false

export const generateStaticParams = creatorParams

export const generateMetadata = (props: Props) => creatorPageMetadata(props, 'en')

export default function Page(props: Props) {
  return CreatorRoute(props)
}
