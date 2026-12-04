import { RedirectPage, redirectMetadata } from '@/features/redirect/RedirectPage'

export const metadata = redirectMetadata('/seguranca')

export default function Page() {
  return <RedirectPage from="/seguranca" />
}
