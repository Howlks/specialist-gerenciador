import { RedirectPage, redirectMetadata } from '@/features/redirect/RedirectPage'

export const metadata = redirectMetadata('/apoie')

export default function Page() {
  return <RedirectPage from="/apoie" />
}
