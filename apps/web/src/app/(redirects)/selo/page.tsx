import { RedirectPage, redirectMetadata } from '@/features/redirect/RedirectPage'

export const metadata = redirectMetadata('/selo')

export default function Page() {
  return <RedirectPage from="/selo" />
}
