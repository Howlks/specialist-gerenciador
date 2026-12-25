import { AccountPage } from '@/features/account/AccountPage'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/account', 'en')

export default function Page() {
  return <AccountPage />
}
