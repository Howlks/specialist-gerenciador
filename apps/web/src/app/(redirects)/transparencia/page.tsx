import { RedirectPage, redirectMetadata } from '@/features/redirect/RedirectPage'

export const metadata = redirectMetadata('/transparencia')

export default function Page() {
  return <RedirectPage from="/transparencia" />
}
