import { packPageMetadata, packParams, PackRoute } from '@/features/site-routes/pack'

interface Props {
  params: Promise<{ id: string }>
}

// One static page per official pack; any other id falls into 404.html (site/pack-page.md R1).
export const dynamicParams = false

export const generateStaticParams = packParams

export const generateMetadata = (props: Props) => packPageMetadata(props, 'pt')

export default function Page(props: Props) {
  return PackRoute({ ...props, lang: 'pt' })
}
