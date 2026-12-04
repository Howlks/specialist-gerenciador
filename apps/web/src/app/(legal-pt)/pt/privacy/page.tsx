import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('privacy', 'pt')

export default function Page() {
  return <LegalPage page="privacy" lang="pt" />
}
