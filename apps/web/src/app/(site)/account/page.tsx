import type { Metadata } from 'next'
import { AccountPage } from '@/features/account/AccountPage'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, routeMetadata } from '@/lib/seo'

// Filled in the browser from the account state: the page has nothing of its own in the build, so it is noindex and not in
// the sitemap, like /pack (docs/specs/site/account-page.md R1).
export const metadata: Metadata = { ...routeMetadata(publicConfig().marca, '/account', pageTitle('account.page')), robots: { index: false, follow: true } }

export default function Page() {
  return <AccountPage />
}