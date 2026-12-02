import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('privacidade', 'en')

export default function Page() {
  return <LegalPage pagina="privacidade" lang="en" />
}
