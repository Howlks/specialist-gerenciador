import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('security', 'en')

export default function Page() {
  return <LegalPage page="security" lang="en" />
}
