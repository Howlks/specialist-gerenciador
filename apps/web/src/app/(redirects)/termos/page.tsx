import { RedirectPage, redirectMetadata } from '@/features/redirect/RedirectPage'

export const metadata = redirectMetadata('/termos')

export default function Page() {
  return <RedirectPage from="/termos" />
}
