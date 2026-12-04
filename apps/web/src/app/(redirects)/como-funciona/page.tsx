import { RedirectPage, redirectMetadata } from '@/features/redirect/RedirectPage'

export const metadata = redirectMetadata('/como-funciona')

export default function Page() {
  return <RedirectPage from="/como-funciona" />
}
