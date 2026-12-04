import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('transparency', 'en')

export default function Page() {
  return <LegalPage page="transparency" lang="en" />
}
