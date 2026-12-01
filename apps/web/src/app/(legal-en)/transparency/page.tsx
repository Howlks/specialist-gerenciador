import { LegalPage, legalMetadata } from '@/features/legal/LegalPage'

export const metadata = legalMetadata('transparencia', 'en')

export default function Page() {
  return <LegalPage pagina="transparencia" lang="en" />
}
