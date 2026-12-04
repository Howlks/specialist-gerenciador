import { RedirectPage, redirectMetadata } from '@/features/redirect/RedirectPage'

export const metadata = redirectMetadata('/privacidade')

export default function Page() {
  return <RedirectPage from="/privacidade" />
}
