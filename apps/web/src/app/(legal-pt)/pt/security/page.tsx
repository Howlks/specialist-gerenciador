import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('security', 'pt')

export default function Page() {
  return <LegalPage page="security" lang="pt" />
}
