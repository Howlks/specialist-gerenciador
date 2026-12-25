import { itemPageMetadata, itemParams, ItemRoute } from '@/features/site-routes/item'

interface Props {
  params: Promise<{ id: string }>
}

// One static page per catalog item; any other id falls into 404.html (site/item-page.md R1).
export const dynamicParams = false

export const generateStaticParams = itemParams

export const generateMetadata = (props: Props) => itemPageMetadata(props, 'pt')

export default function Page(props: Props) {
  return ItemRoute({ ...props, lang: 'pt' })
}
