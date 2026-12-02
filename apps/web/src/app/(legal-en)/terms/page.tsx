import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('termos', 'en')

export default function Page() {
  return <LegalPage pagina="termos" lang="en" />
}
