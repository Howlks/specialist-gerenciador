import { AccountPage } from '@/features/account/AccountPage'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/account', 'pt')

export default function Page() {
  return <AccountPage />
}
