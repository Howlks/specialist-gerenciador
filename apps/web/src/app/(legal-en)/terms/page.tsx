import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('terms', 'en')

export default function Page() {
  return <LegalPage page="terms" lang="en" />
}
